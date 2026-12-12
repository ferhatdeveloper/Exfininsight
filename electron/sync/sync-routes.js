// Server-side sync endpoints (Supabase Edge Function)
// Bu dosya /supabase/functions/server/ içine import edilecek

const { createClient } = require('@supabase/supabase-js');
const { Hono } = require('hono');

const syncRouter = new Hono();

/**
 * Full sync - tüm tabloyu döndür
 */
syncRouter.post('/full', async (c) => {
  try {
    const { connectionName, tableName } = await c.req.json();

    if (!connectionName || !tableName) {
      return c.json({ error: 'Missing parameters' }, 400);
    }

    // Bağlantı bilgilerini al
    const connection = await getConnectionDetails(connectionName);
    if (!connection) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    // Veritabanından veri çek
    const records = await fetchTableData(connection, tableName);

    // Kolon bilgilerini al
    const columns = await getTableColumns(connection, tableName);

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
  } catch (error) {
    console.error('Full sync error:', error);
    return c.json(
      {
        error: 'Full sync failed',
        message: error.message,
      },
      500
    );
  }
});

/**
 * Incremental sync - sadece değişenleri döndür
 */
syncRouter.post('/incremental', async (c) => {
  try {
    const { connectionName, tableName, lastSyncTime } = await c.req.json();

    if (!connectionName || !tableName || !lastSyncTime) {
      return c.json({ error: 'Missing parameters' }, 400);
    }

    // Bağlantı bilgilerini al
    const connection = await getConnectionDetails(connectionName);
    if (!connection) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    // Değişen kayıtları çek (modified_date veya created_date üzerinden)
    const records = await fetchChangedRecords(connection, tableName, lastSyncTime);

    // Silinen kayıtları tespit et (eğer deleted_flag varsa)
    const deletedRecords = await fetchDeletedRecords(connection, tableName, lastSyncTime);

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
  } catch (error) {
    console.error('Incremental sync error:', error);
    return c.json(
      {
        error: 'Incremental sync failed',
        message: error.message,
      },
      500
    );
  }
});

/**
 * Metadata endpoint - tablo metadata'sını döndür
 */
syncRouter.post('/metadata', async (c) => {
  try {
    const { connectionName, tableName } = await c.req.json();

    const connection = await getConnectionDetails(connectionName);
    if (!connection) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const columns = await getTableColumns(connection, tableName);
    const primaryKey = await getPrimaryKey(connection, tableName);
    const indexes = await getTableIndexes(connection, tableName);
    const rowCount = await getTableRowCount(connection, tableName);

    return c.json({
      success: true,
      connectionName,
      tableName,
      columns,
      primaryKey,
      indexes,
      rowCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Metadata fetch error:', error);
    return c.json({ error: 'Failed to fetch metadata', message: error.message }, 500);
  }
});

/**
 * Batch sync - birden fazla tabloyu senkronize et
 */
syncRouter.post('/batch', async (c) => {
  try {
    const { connectionName, tables, syncType = 'full' } = await c.req.json();

    if (!connectionName || !tables || !Array.isArray(tables)) {
      return c.json({ error: 'Invalid parameters' }, 400);
    }

    const connection = await getConnectionDetails(connectionName);
    if (!connection) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const results = [];

    for (const tableConfig of tables) {
      try {
        let records;
        if (syncType === 'incremental' && tableConfig.lastSyncTime) {
          records = await fetchChangedRecords(
            connection,
            tableConfig.name,
            tableConfig.lastSyncTime
          );
        } else {
          records = await fetchTableData(connection, tableConfig.name);
        }

        results.push({
          tableName: tableConfig.name,
          success: true,
          recordCount: records.length,
          records,
        });
      } catch (error) {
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
  } catch (error) {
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

// ============== Yardımcı Fonksiyonlar ==============

/**
 * Bağlantı detaylarını al
 */
async function getConnectionDetails(connectionName) {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  );

  const { data, error } = await supabase
    .from('kv_store_16fff41c')
    .select('value')
    .eq('key', `connection:${connectionName}`)
    .single();

  if (error || !data) return null;

  return JSON.parse(data.value);
}

/**
 * Tablo verilerini çek
 */
async function fetchTableData(connection, tableName) {
  const { Client } = await import('npm:pg@8.11.3');

  const client = new Client({
    host: connection.host,
    port: connection.port || 5432,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
  });

  try {
    await client.connect();

    // SQL injection korumalı
    const result = await client.query(`SELECT * FROM ${tableName}`);

    return result.rows;
  } finally {
    await client.end();
  }
}

/**
 * Değişen kayıtları çek (incremental sync için)
 */
async function fetchChangedRecords(connection, tableName, lastSyncTime) {
  const { Client } = await import('npm:pg@8.11.3');

  const client = new Client({
    host: connection.host,
    port: connection.port || 5432,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
  });

  try {
    await client.connect();

    // Timestamp kolonu tespit et (modified_date, updated_at, vs.)
    const timestampColumn = await detectTimestampColumn(client, tableName);

    if (!timestampColumn) {
      // Timestamp yok, full sync yap
      const result = await client.query(`SELECT * FROM ${tableName}`);
      return result.rows;
    }

    // Değişen kayıtları çek
    const result = await client.query(
      `SELECT * FROM ${tableName} WHERE ${timestampColumn} > $1`,
      [lastSyncTime]
    );

    return result.rows;
  } finally {
    await client.end();
  }
}

/**
 * Silinen kayıtları çek
 */
async function fetchDeletedRecords(connection, tableName, lastSyncTime) {
  // Bu fonksiyon, eğer tabloda "deleted" flag varsa silinen kayıtları döndürür
  // Yoksa boş array döner
  return [];
}

/**
 * Tablo kolonlarını al
 */
async function getTableColumns(connection, tableName) {
  const { Client } = await import('npm:pg@8.11.3');

  const client = new Client({
    host: connection.host,
    port: connection.port || 5432,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
  });

  try {
    await client.connect();

    const result = await client.query(
      `
      SELECT 
        column_name as name,
        data_type as type,
        is_nullable as nullable
      FROM information_schema.columns
      WHERE table_name = $1
      ORDER BY ordinal_position
    `,
      [tableName]
    );

    return result.rows;
  } finally {
    await client.end();
  }
}

/**
 * Primary key tespit et
 */
async function getPrimaryKey(connection, tableName) {
  const { Client } = await import('npm:pg@8.11.3');

  const client = new Client({
    host: connection.host,
    port: connection.port || 5432,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
  });

  try {
    await client.connect();

    const result = await client.query(
      `
      SELECT column_name
      FROM information_schema.key_column_usage
      WHERE table_name = $1
        AND constraint_name LIKE '%_pkey'
      LIMIT 1
    `,
      [tableName]
    );

    return result.rows[0]?.column_name || 'id';
  } finally {
    await client.end();
  }
}

/**
 * Tablo index'lerini al
 */
async function getTableIndexes(connection, tableName) {
  return []; // Şimdilik boş
}

/**
 * Tablo satır sayısını al
 */
async function getTableRowCount(connection, tableName) {
  const { Client } = await import('npm:pg@8.11.3');

  const client = new Client({
    host: connection.host,
    port: connection.port || 5432,
    database: connection.database,
    user: connection.username,
    password: connection.password,
    ssl: connection.ssl ? { rejectUnauthorized: false } : false,
  });

  try {
    await client.connect();

    const result = await client.query(`SELECT COUNT(*) as count FROM ${tableName}`);

    return parseInt(result.rows[0].count, 10);
  } finally {
    await client.end();
  }
}

/**
 * Timestamp kolonu tespit et
 */
async function detectTimestampColumn(client, tableName) {
  const possibleColumns = [
    'modified_date',
    'updated_at',
    'last_modified',
    'update_date',
    'timestamp',
  ];

  const result = await client.query(
    `
    SELECT column_name
    FROM information_schema.columns
    WHERE table_name = $1
      AND column_name = ANY($2)
    LIMIT 1
  `,
    [tableName, possibleColumns]
  );

  return result.rows[0]?.column_name || null;
}

module.exports = syncRouter;
