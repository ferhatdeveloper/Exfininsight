import { Hono } from 'npm:hono';
import { DatabaseConnector, DatabaseConfig } from './database-connector.ts';
import * as kv from './kv_store.tsx';

const app = new Hono();

// Store connection configs in KV store
app.post('/api/connections', async (c) => {
  try {
    const body = await c.req.json();
    const { name, config } = body as { name: string; config: DatabaseConfig };

    // Test connection first
    const connector = new DatabaseConnector(config);
    const isValid = await connector.testConnection();

    if (!isValid) {
      return c.json({ error: 'Connection test failed' }, 400);
    }

    // Save connection config
    const connectionId = `connection:${name}`;
    await kv.set(connectionId, config);

    return c.json({ 
      success: true, 
      message: 'Connection saved successfully',
      connectionId 
    });
  } catch (error) {
    console.error('Save connection error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get all connections
app.get('/api/connections', async (c) => {
  try {
    const connections = await kv.getByPrefix('connection:');
    return c.json({ connections });
  } catch (error) {
    console.error('Get connections error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Delete connection
app.delete('/api/connections/:name', async (c) => {
  try {
    const name = c.req.param('name');
    const connectionId = `connection:${name}`;
    await kv.del(connectionId);
    return c.json({ success: true });
  } catch (error) {
    console.error('Delete connection error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Test connection
app.post('/api/connections/test', async (c) => {
  try {
    const config = await c.req.json() as DatabaseConfig;
    const connector = new DatabaseConnector(config);
    const isValid = await connector.testConnection();

    return c.json({ 
      success: isValid,
      message: isValid ? 'Connection successful' : 'Connection failed'
    });
  } catch (error) {
    console.error('Test connection error:', error);
    return c.json({ 
      success: false,
      error: error.message 
    }, 500);
  }
});

// Execute query
app.post('/api/query', async (c) => {
  try {
    const { connectionName, sql } = await c.req.json();
    const connectionId = `connection:${connectionName}`;
    const config = await kv.get(connectionId) as DatabaseConfig;

    if (!config) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const connector = new DatabaseConnector(config);
    const result = await connector.executeQuery(sql);

    return c.json(result);
  } catch (error) {
    console.error('Query execution error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get schema
app.get('/api/schema/:connectionName', async (c) => {
  try {
    const connectionName = c.req.param('connectionName');
    const connectionId = `connection:${connectionName}`;
    const config = await kv.get(connectionId) as DatabaseConfig;

    if (!config) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const connector = new DatabaseConnector(config);
    const schema = await connector.getSchema();

    return c.json(schema);
  } catch (error) {
    console.error('Schema retrieval error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get table columns
app.get('/api/schema/:connectionName/:tableName', async (c) => {
  try {
    const connectionName = c.req.param('connectionName');
    const tableName = c.req.param('tableName');
    const connectionId = `connection:${connectionName}`;
    const config = await kv.get(connectionId) as DatabaseConfig;

    if (!config) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const connector = new DatabaseConnector(config);
    const columns = await connector.getTableColumns(tableName);

    return c.json({ columns });
  } catch (error) {
    console.error('Column retrieval error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get sample data
app.get('/api/sample/:connectionName/:tableName', async (c) => {
  try {
    const connectionName = c.req.param('connectionName');
    const tableName = c.req.param('tableName');
    const limit = parseInt(c.req.query('limit') || '10');
    
    const connectionId = `connection:${connectionName}`;
    const config = await kv.get(connectionId) as DatabaseConfig;

    if (!config) {
      return c.json({ error: 'Connection not found' }, 404);
    }

    const connector = new DatabaseConnector(config);
    const result = await connector.getSampleData(tableName, limit);

    return c.json(result);
  } catch (error) {
    console.error('Sample data retrieval error:', error);
    return c.json({ error: error.message }, 500);
  }
});

export default app;
