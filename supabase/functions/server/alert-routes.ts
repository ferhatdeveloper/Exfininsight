import { Hono } from 'npm:hono';
import * as kv from './kv_store.tsx';
import { AlertEngine } from './alert-engine.ts';
import type { Alert } from './alert-engine.ts';

const app = new Hono();

// Create alert
app.post('/api/alerts', async (c) => {
  try {
    const alertData = await c.req.json();

    const alert: Alert = {
      id: Date.now().toString(),
      ...alertData,
      enabled: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await kv.set(`alert:${alert.id}`, alert);

    return c.json({ success: true, alert });
  } catch (error) {
    console.error('Create alert error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get all alerts
app.get('/api/alerts', async (c) => {
  try {
    const alerts = await kv.getByPrefix('alert:');
    return c.json({ alerts });
  } catch (error) {
    console.error('Get alerts error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get alert by ID
app.get('/api/alerts/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const alert = await kv.get(`alert:${id}`);

    if (!alert) {
      return c.json({ error: 'Alert not found' }, 404);
    }

    return c.json({ alert });
  } catch (error) {
    console.error('Get alert error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Update alert
app.put('/api/alerts/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const updates = await c.req.json();

    const existing = await kv.get(`alert:${id}`);
    if (!existing) {
      return c.json({ error: 'Alert not found' }, 404);
    }

    const updated: Alert = {
      ...existing,
      ...updates,
      id,
      updatedAt: new Date(),
    };

    await kv.set(`alert:${id}`, updated);

    return c.json({ success: true, alert: updated });
  } catch (error) {
    console.error('Update alert error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Delete alert
app.delete('/api/alerts/:id', async (c) => {
  try {
    const id = c.req.param('id');
    await kv.del(`alert:${id}`);

    return c.json({ success: true });
  } catch (error) {
    console.error('Delete alert error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Test alert
app.post('/api/alerts/:id/test', async (c) => {
  try {
    const id = c.req.param('id');
    const alert = await kv.get(`alert:${id}`) as Alert;

    if (!alert) {
      return c.json({ error: 'Alert not found' }, 404);
    }

    const engine = new AlertEngine();
    const triggered = await engine.evaluateAlert(alert);

    return c.json({ 
      success: true, 
      triggered,
      message: triggered ? 'Alert would be triggered' : 'Alert would not be triggered'
    });
  } catch (error) {
    console.error('Test alert error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get alert history
app.get('/api/alerts/:id/history', async (c) => {
  try {
    const id = c.req.param('id');
    const triggers = await kv.getByPrefix(`alert_trigger:${id}:`);

    // Sort by triggered time (newest first)
    triggers.sort((a, b) => 
      new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime()
    );

    return c.json({ triggers });
  } catch (error) {
    console.error('Get alert history error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Manually trigger alert evaluation
app.post('/api/alerts/:id/evaluate', async (c) => {
  try {
    const id = c.req.param('id');
    const alert = await kv.get(`alert:${id}`) as Alert;

    if (!alert) {
      return c.json({ error: 'Alert not found' }, 404);
    }

    const engine = new AlertEngine();
    const triggered = await engine.evaluateAlert(alert);

    return c.json({ 
      success: true, 
      triggered,
      lastTriggered: alert.lastTriggered
    });
  } catch (error) {
    console.error('Evaluate alert error:', error);
    return c.json({ error: error.message }, 500);
  }
});

export default app;
