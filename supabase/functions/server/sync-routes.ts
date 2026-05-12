import { Hono } from 'npm:hono';
import { createClient } from 'npm:@supabase/supabase-js@2';

const syncRouter = new Hono();

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

/**
 * Full sync - tüm tabloyu döndür
 */
syncRouter.post('/full', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const { connectionName, tableName } = await c.req.json();

    if (!connectionName || !tableName) {
      return c.json({ error: 'Missing parameters' }, 400);
    }

    console.log(`Full sync requested: ${connectionName}.${tableName} by ${user.email}`);

    // Bağlantı bilgilerini al (KV store'dan)
    const connectionKey = `connection:${connectionName}`;
    const connectionData = await kv.get(connectionKey);

    if (!connectionData) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const connection = JSON.parse(connectionData);

    // Mock data döndür (gerçek implementasyonda PostgreSQL'e bağlan)
    const records = await fetchMockTableData(connection, tableName);
    const columns = await getMockTableColumns(tableName);

    return c.json({
      success: true,
      connectionName,
      tableName,
      records,
      columns,
      totalRecords: records.length,
      syncType: 'full',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Full sync error:', error);
    return c.json({ error: 'Full sync failed', message: error.message }, 500);
  }
});

/**
 * Incremental sync - sadece değişenleri döndür
 */
syncRouter.post('/incremental', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const { connectionName, tableName, lastSyncTime } = await c.req.json();

    if (!connectionName || !tableName || !lastSyncTime) {
      return c.json({ error: 'Missing parameters' }, 400);
    }

    console.log(`Incremental sync: ${connectionName}.${tableName} since ${lastSyncTime}`);

    // Mock değişen kayıtlar
    const records = await fetchMockChangedRecords(tableName, lastSyncTime);
    const deletedRecords: any[] = [];

    return c.json({
      success: true,
      connectionName,
      tableName,
      records,
      deletedRecords,
      totalChanges: records.length,
      totalDeletes: deletedRecords.length,
      syncType: 'incremental',
      lastSyncTime,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Incremental sync error:', error);
    return c.json({ error: 'Incremental sync failed', message: error.message }, 500);
  }
});

/**
 * Metadata endpoint - tablo bilgilerini döndür
 */
syncRouter.post('/metadata', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const { connectionName, tableName } = await c.req.json();

    const columns = await getMockTableColumns(tableName);
    const primaryKey = 'id';
    const rowCount = 1000;

    return c.json({
      success: true,
      connectionName,
      tableName,
      columns,
      primaryKey,
      rowCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Metadata fetch error:', error);
    return c.json({ error: 'Failed to fetch metadata', message: error.message }, 500);
  }
});

/**
 * Batch sync - birden fazla tabloyu senkronize et
 */
syncRouter.post('/batch', async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return c.json({ error: 'Unauthorized' }, 401);
    }

    const { connectionName, tables, syncType = 'full' } = await c.req.json();

    if (!connectionName || !tables || !Array.isArray(tables)) {
      return c.json({ error: 'Invalid parameters' }, 400);
    }

    console.log(`Batch sync: ${connectionName}, ${tables.length} tables, type: ${syncType}`);

    const results = [];

    for (const tableConfig of tables) {
      try {
        let records;
        if (syncType === 'incremental' && tableConfig.lastSyncTime) {
          records = await fetchMockChangedRecords(tableConfig.name, tableConfig.lastSyncTime);
        } else {
          records = await fetchMockTableData({}, tableConfig.name);
        }

        results.push({
          tableName: tableConfig.name,
          success: true,
          recordCount: records.length,
          records,
        });
      } catch (error: any) {
        results.push({
          tableName: tableConfig.name,
          success: false,
          error: error.message,
        });
      }
    }

    return c.json({
      success: true,
      connectionName,
      syncType,
      results,
      totalTables: tables.length,
      successCount: results.filter((r) => r.success).length,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Batch sync error:', error);
    return c.json({ error: 'Batch sync failed', message: error.message }, 500);
  }
});

/**
 * Health check
 */
syncRouter.get('/health', (c) => {
  return c.json({
    status: 'healthy',
    service: 'sync-engine',
    timestamp: new Date().toISOString(),
  });
});

// ============== Mock Fonksiyonlar (Development) ==============

async function fetchMockTableData(connection: any, tableName: string) {
  // Mock data generator
  const count = 100;
  const records = [];

  for (let i = 1; i <= count; i++) {
    records.push({
      id: i,
      name: `Item ${i}`,
      value: Math.floor(Math.random() * 10000),
      category: ['A', 'B', 'C'][Math.floor(Math.random() * 3)],
      created_date: new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000).toISOString(),
      modified_date: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
  }

  return records;
}

async function fetchMockChangedRecords(tableName: string, lastSyncTime: string) {
  // Sadece son değişenleri döndür (mock)
  const count = 10;
  const records = [];

  for (let i = 1; i <= count; i++) {
    records.push({
      id: 1000 + i,
      name: `Updated Item ${i}`,
      value: Math.floor(Math.random() * 10000),
      category: ['A', 'B', 'C'][Math.floor(Math.random() * 3)],
      created_date: new Date(lastSyncTime).toISOString(),
      modified_date: new Date().toISOString(),
    });
  }

  return records;
}

async function getMockTableColumns(tableName: string) {
  return [
    { name: 'id', type: 'int', nullable: false },
    { name: 'name', type: 'varchar', nullable: false },
    { name: 'value', type: 'decimal', nullable: true },
    { name: 'category', type: 'varchar', nullable: true },
    { name: 'created_date', type: 'datetime', nullable: true },
    { name: 'modified_date', type: 'datetime', nullable: true },
  ];
}

export default syncRouter;
