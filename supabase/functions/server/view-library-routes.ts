import { Hono } from 'npm:hono';
import * as kv from './kv_store.tsx';
import { DatabaseConnector } from './database-connector.ts';

const app = new Hono();

// View kütüphanesi için prefix
const VIEW_LIBRARY_PREFIX = 'view_library_';
const SAVED_VIEWS_PREFIX = 'saved_views_';

// Bağlantıdaki tüm view'ları listele
app.post('/list-views', async (c) => {
  try {
    const { connectionName } = await c.req.json();
    
    if (!connectionName) {
      return c.json({ error: 'Connection name is required' }, 400);
    }

    // Bağlantı bilgilerini al
    const connectionKey = `db_connection_${connectionName}`;
    const connection = await kv.get(connectionKey);

    if (!connection) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const connector = new DatabaseConnector(connection);
    const testResult = await connector.testConnection();

    if (!testResult.success) {
      return c.json({ error: testResult.error }, 500);
    }

    // View'ları listele
    let views = [];
    
    if (connection.type === 'mssql') {
      const query = `
        SELECT 
          s.name AS schema_name,
          v.name AS view_name,
          m.definition AS view_definition
        FROM sys.views v
        INNER JOIN sys.schemas s ON v.schema_id = s.schema_id
        INNER JOIN sys.sql_modules m ON v.object_id = m.object_id
        WHERE v.is_ms_shipped = 0
        ORDER BY s.name, v.name
      `;
      const result = await connector.executeQuery(query);
      views = result.rows || [];
    } else if (connection.type === 'postgresql') {
      const query = `
        SELECT 
          schemaname AS schema_name,
          viewname AS view_name,
          definition AS view_definition
        FROM pg_views
        WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
        ORDER BY schemaname, viewname
      `;
      const result = await connector.executeQuery(query);
      views = result.rows || [];
    } else if (connection.type === 'mysql') {
      const query = `
        SELECT 
          TABLE_SCHEMA AS schema_name,
          TABLE_NAME AS view_name,
          VIEW_DEFINITION AS view_definition
        FROM information_schema.VIEWS
        WHERE TABLE_SCHEMA NOT IN ('mysql', 'information_schema', 'performance_schema', 'sys')
        ORDER BY TABLE_SCHEMA, TABLE_NAME
      `;
      const result = await connector.executeQuery(query);
      views = result.rows || [];
    }

    await connector.close();

    return c.json({
      success: true,
      views: views.map((v: any) => ({
        schemaName: v.schema_name,
        viewName: v.view_name,
        definition: v.view_definition,
        fullName: `${v.schema_name}.${v.view_name}`,
      })),
    });
  } catch (error) {
    console.error('Error listing views:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Seçili view'ları kütüphaneye kaydet
app.post('/save-views', async (c) => {
  try {
    const { connectionName, views } = await c.req.json();
    
    if (!connectionName || !views || !Array.isArray(views)) {
      return c.json({ error: 'Invalid request' }, 400);
    }

    // Her view'ı ayrı ayrı kaydet
    for (const view of views) {
      const key = `${VIEW_LIBRARY_PREFIX}${connectionName}_${view.fullName}`;
      await kv.set(key, {
        connectionName,
        schemaName: view.schemaName,
        viewName: view.viewName,
        fullName: view.fullName,
        definition: view.definition,
        savedAt: new Date().toISOString(),
        tags: view.tags || [],
        description: view.description || '',
      });
    }

    return c.json({
      success: true,
      message: `${views.length} view kütüphaneye kaydedildi`,
    });
  } catch (error) {
    console.error('Error saving views:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Kütüphanedeki tüm view'ları listele
app.get('/library', async (c) => {
  try {
    const viewsData = await kv.getByPrefix(VIEW_LIBRARY_PREFIX);
    
    const views = viewsData.map((item: any) => item.value);
    
    // Connection'a göre grupla
    const grouped = views.reduce((acc: any, view: any) => {
      if (!acc[view.connectionName]) {
        acc[view.connectionName] = [];
      }
      acc[view.connectionName].push(view);
      return acc;
    }, {});

    return c.json({
      success: true,
      views,
      grouped,
      total: views.length,
    });
  } catch (error) {
    console.error('Error getting library:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Kütüphaneden view sil
app.delete('/library/:connectionName/:viewFullName', async (c) => {
  try {
    const connectionName = c.req.param('connectionName');
    const viewFullName = c.req.param('viewFullName');
    
    const key = `${VIEW_LIBRARY_PREFIX}${connectionName}_${viewFullName}`;
    await kv.del(key);

    return c.json({
      success: true,
      message: 'View kütüphaneden silindi',
    });
  } catch (error) {
    console.error('Error deleting view:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Kütüphanedeki view'ı başka bir bağlantıya deploy et
app.post('/deploy-view', async (c) => {
  try {
    const { sourceConnectionName, sourceViewFullName, targetConnectionName, newSchemaName, newViewName } = await c.req.json();
    
    if (!sourceConnectionName || !sourceViewFullName || !targetConnectionName) {
      return c.json({ error: 'Missing required parameters' }, 400);
    }

    // Kayıtlı view'ı al
    const key = `${VIEW_LIBRARY_PREFIX}${sourceConnectionName}_${sourceViewFullName}`;
    const savedView = await kv.get(key);

    if (!savedView) {
      return c.json({ error: 'View not found in library' }, 404);
    }

    // Hedef bağlantıyı al
    const targetConnection = await kv.get(`db_connection_${targetConnectionName}`);

    if (!targetConnection) {
      return c.json({ error: 'Target connection not found' }, 404);
    }

    // View'ı oluştur
    const connector = new DatabaseConnector(targetConnection);
    const testResult = await connector.testConnection();

    if (!testResult.success) {
      return c.json({ error: testResult.error }, 500);
    }

    const finalSchemaName = newSchemaName || savedView.schemaName;
    const finalViewName = newViewName || savedView.viewName;
    const fullViewName = `${finalSchemaName}.${finalViewName}`;

    // View oluşturma sorgusu
    let createQuery = '';
    
    if (targetConnection.type === 'mssql') {
      createQuery = `
        IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = '${finalSchemaName}')
        BEGIN
          EXEC('CREATE SCHEMA [${finalSchemaName}]');
        END;
        
        IF EXISTS (SELECT * FROM sys.views WHERE name = '${finalViewName}' AND schema_id = SCHEMA_ID('${finalSchemaName}'))
        BEGIN
          DROP VIEW [${finalSchemaName}].[${finalViewName}];
        END;
        
        EXEC('CREATE VIEW [${finalSchemaName}].[${finalViewName}] AS ${savedView.definition}');
      `;
    } else if (targetConnection.type === 'postgresql') {
      createQuery = `
        CREATE SCHEMA IF NOT EXISTS ${finalSchemaName};
        
        DROP VIEW IF EXISTS ${finalSchemaName}.${finalViewName};
        
        CREATE VIEW ${finalSchemaName}.${finalViewName} AS ${savedView.definition};
      `;
    } else if (targetConnection.type === 'mysql') {
      createQuery = `
        CREATE OR REPLACE VIEW ${finalSchemaName}.${finalViewName} AS ${savedView.definition};
      `;
    }

    await connector.executeQuery(createQuery);
    await connector.close();

    // Deployment kaydı tut
    const deploymentKey = `${SAVED_VIEWS_PREFIX}${targetConnectionName}_${fullViewName}`;
    await kv.set(deploymentKey, {
      sourceConnectionName,
      sourceViewFullName,
      targetConnectionName,
      schemaName: finalSchemaName,
      viewName: finalViewName,
      fullName: fullViewName,
      definition: savedView.definition,
      deployedAt: new Date().toISOString(),
    });

    return c.json({
      success: true,
      message: `View başarıyla ${targetConnectionName} bağlantısına deploy edildi`,
      viewName: fullViewName,
    });
  } catch (error) {
    console.error('Error deploying view:', error);
    return c.json({ error: error.message }, 500);
  }
});

export default app;
