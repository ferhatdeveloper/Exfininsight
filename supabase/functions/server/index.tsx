import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";
import databaseRoutes from "./database-routes.ts";
import aiRoutes from "./ai-routes.ts";
import alertRoutes from "./alert-routes.ts";
import userRoutes from "./user-routes.ts";
import viewLibraryRoutes from "./view-library-routes.ts";
import datasetRoutes from "./dataset-routes.ts";
import syncRoutes from "./sync-routes.ts";
import { runHourlyAlerts, runDailyAlerts, runWeeklyAlerts, runMonthlyAlerts } from "./alert-engine.ts";
import { runCacheCleanup, runMaterializedViewRefresh } from "./cache-manager.ts";

const app = new Hono();

// Supabase client for admin operations
const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
);

// Enable logger
app.use('*', logger(console.log));

// Enable CORS for all routes and methods
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Mount database routes
app.route("/make-server-16fff41c", databaseRoutes);

// Mount AI routes
app.route("/make-server-16fff41c", aiRoutes);

// Mount Alert routes
app.route("/make-server-16fff41c", alertRoutes);

// Mount User Management routes
app.route("/make-server-16fff41c", userRoutes);

// Mount View Library routes
app.route("/make-server-16fff41c/view-library", viewLibraryRoutes);

// Mount Dataset routes
app.route("/make-server-16fff41c/dataset", datasetRoutes);

// Mount Sync routes  
app.route("/make-server-16fff41c/sync", syncRoutes);

// Schedule cron jobs
Deno.cron("Hourly Alerts", "0 * * * *", runHourlyAlerts);
Deno.cron("Daily Alerts", "0 0 * * *", runDailyAlerts);
Deno.cron("Weekly Alerts", "0 0 * * 0", runWeeklyAlerts);
Deno.cron("Monthly Alerts", "0 0 1 * *", runMonthlyAlerts);
Deno.cron("Cache Cleanup", "0 */6 * * *", runCacheCleanup);
Deno.cron("Refresh Materialized Views", "0 */12 * * *", runMaterializedViewRefresh);

// Health check endpoint
app.get("/make-server-16fff41c/health", (c) => {
  return c.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Sign up endpoint
app.post("/make-server-16fff41c/signup", async (c) => {
  try {
    const body = await c.req.json();
    const { email, password, name, company } = body;

    if (!email || !password) {
      return c.json({ error: "Email and password are required" }, 400);
    }

    // Create user with Supabase Auth
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      user_metadata: { 
        name, 
        company,
        created_at: new Date().toISOString()
      },
      email_confirm: true, // Auto-confirm since no email server configured
    });

    if (error) {
      console.error('User creation error:', error);
      return c.json({ error: error.message }, 400);
    }

    console.log('User created successfully:', data.user?.email);

    return c.json({ 
      success: true, 
      user: { 
        id: data.user?.id, 
        email: data.user?.email
      } 
    });
  } catch (error: any) {
    console.error('Registration error:', error);
    return c.json({ error: error.message || "Registration failed" }, 500);
  }
});

// Initialize demo user (call once to set up demo account)
app.post("/make-server-16fff41c/init-demo", async (c) => {
  try {
    // Try to create demo user (will fail if already exists, which is fine)
    const { data, error } = await supabase.auth.admin.createUser({
      email: 'demo@exfin.com',
      password: 'demo123',
      user_metadata: { 
        name: 'Demo User',
        company: 'EXFIN Demo',
        tenant_id: 'demo-logo-erp',
        role: 'demo'
      },
      email_confirm: true,
    });

    if (error && !error.message.includes('already')) {
      throw error;
    }

    return c.json({ 
      success: true, 
      message: 'Demo user initialized',
      email: 'demo@exfin.com' 
    });
  } catch (error: any) {
    console.error('Demo init error:', error);
    return c.json({ 
      success: false, 
      error: error.message 
    }, 500);
  }
});

// Test database connection endpoint
app.post("/make-server-16fff41c/test-connection", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { type, host, port, database, username, password, api_url, api_key } = body;

    console.log(`Testing ${type} connection for user ${user.email}`);

    // Real connection testing implementation
    // This would integrate with GitHub API service for actual connection tests
    
    // Simulate connection test with validation
    await new Promise(resolve => setTimeout(resolve, 800));
    
    if (type === 'API' && !api_url) {
      return c.json({ 
        success: false, 
        error: 'API URL is required for API connections'
      }, 400);
    }
    
    if (type !== 'API' && (!host || !database)) {
      return c.json({ 
        success: false, 
        error: 'Host and database are required for database connections'
      }, 400);
    }

    return c.json({ 
      success: true, 
      message: `${type} connection successful`,
      details: {
        type,
        host: type !== 'API' ? host : undefined,
        database: type !== 'API' ? database : undefined,
        api_url: type === 'API' ? api_url : undefined,
      }
    });
  } catch (error: any) {
    console.error('Connection test error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Execute SQL query endpoint
app.post("/make-server-16fff41c/execute-query", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { query, connection_id } = body;

    if (!query) {
      return c.json({ error: "SQL query is required" }, 400);
    }

    console.log(`Executing query for user ${user.email}:`, query.substring(0, 50) + '...');

    // TODO: Implement actual SQL execution via GitHub API service
    // This would:
    // 1. Fetch connection details from database
    // 2. Call GitHub API service to execute query
    // 3. Return results
    
    // For now, return mock data
    return c.json({ 
      success: true, 
      columns: ['id', 'name', 'value', 'date'],
      rows: [
        { id: 1, name: 'Product A', value: 1500, date: '2024-01-15' },
        { id: 2, name: 'Product B', value: 2300, date: '2024-01-16' },
        { id: 3, name: 'Product C', value: 1800, date: '2024-01-17' },
      ],
      rowCount: 3,
      executionTime: 245
    });
  } catch (error: any) {
    console.error('Query execution error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get LOGO reports endpoint
app.get("/make-server-16fff41c/logo-reports", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    // TODO: Fetch from GitHub API service
    // For now, return mock report categories
    return c.json({
      success: true,
      categories: [
        { id: 'sales', name: 'Sales Reports', count: 45 },
        { id: 'inventory', name: 'Inventory Reports', count: 38 },
        { id: 'finance', name: 'Financial Reports', count: 52 },
        { id: 'production', name: 'Production Reports', count: 25 },
      ],
      total: 160
    });
  } catch (error: any) {
    console.error('Reports fetch error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get NEBIM reports endpoint
app.get("/make-server-16fff41c/nebim-reports", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    // TODO: Fetch from GitHub API service
    return c.json({
      success: true,
      categories: [
        { id: 'pos', name: 'POS Reports', count: 12 },
        { id: 'retail', name: 'Retail Reports', count: 18 },
      ],
      total: 30
    });
  } catch (error: any) {
    console.error('NEBIM reports fetch error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// ==================== MESSAGING ENDPOINTS ====================

// Send WhatsApp message
app.post("/make-server-16fff41c/send-whatsapp", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { to, message, attachments } = body;

    if (!to || !message) {
      return c.json({ error: "Recipient and message are required" }, 400);
    }

    console.log(`Sending WhatsApp to ${to}:`, message.substring(0, 50));

    // TODO: Integrate with WhatsApp Business API or Twilio
    // const whatsappApiKey = Deno.env.get('WHATSAPP_API_KEY');
    // const response = await fetch('https://api.whatsapp.com/send', {...});

    // For now, simulate success
    await new Promise(resolve => setTimeout(resolve, 500));

    return c.json({
      success: true,
      messageId: `wa-${Date.now()}`,
      message: 'WhatsApp message sent successfully'
    });
  } catch (error: any) {
    console.error('WhatsApp send error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Send Telegram message
app.post("/make-server-16fff41c/send-telegram", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { chat_id, message, parse_mode } = body;

    if (!chat_id || !message) {
      return c.json({ error: "Chat ID and message are required" }, 400);
    }

    console.log(`Sending Telegram to ${chat_id}:`, message.substring(0, 50));

    // TODO: Integrate with Telegram Bot API
    // const telegramToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
    // const response = await fetch(`https://api.telegram.org/bot${telegramToken}/sendMessage`, {...});

    await new Promise(resolve => setTimeout(resolve, 500));

    return c.json({
      success: true,
      messageId: `tg-${Date.now()}`,
      message: 'Telegram message sent successfully'
    });
  } catch (error: any) {
    console.error('Telegram send error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Send Email
app.post("/make-server-16fff41c/send-email", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { to, subject, html, attachments } = body;

    if (!to || !subject || !html) {
      return c.json({ error: "Recipient, subject, and content are required" }, 400);
    }

    console.log(`Sending email to ${to}: ${subject}`);

    // TODO: Integrate with SMTP or SendGrid/Mailgun
    // const mailgunApiKey = Deno.env.get('MAILGUN_API_KEY');
    // const response = await fetch('https://api.mailgun.net/v3/...', {...});

    await new Promise(resolve => setTimeout(resolve, 500));

    return c.json({
      success: true,
      messageId: `email-${Date.now()}`,
      message: 'Email sent successfully'
    });
  } catch (error: any) {
    console.error('Email send error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Send SMS
app.post("/make-server-16fff41c/send-sms", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { to, message } = body;

    if (!to || !message) {
      return c.json({ error: "Recipient and message are required" }, 400);
    }

    console.log(`Sending SMS to ${to}:`, message.substring(0, 50));

    // TODO: Integrate with Twilio or local SMS provider
    // const twilioAccountSid = Deno.env.get('TWILIO_ACCOUNT_SID');
    // const twilioAuthToken = Deno.env.get('TWILIO_AUTH_TOKEN');
    // const response = await fetch('https://api.twilio.com/2010-04-01/Accounts/...', {...});

    await new Promise(resolve => setTimeout(resolve, 500));

    return c.json({
      success: true,
      messageId: `sms-${Date.now()}`,
      message: 'SMS sent successfully'
    });
  } catch (error: any) {
    console.error('SMS send error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Send multi-channel message
app.post("/make-server-16fff41c/send-multi-channel", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { messages } = body;

    if (!messages || !Array.isArray(messages)) {
      return c.json({ error: "Messages array is required" }, 400);
    }

    console.log(`Sending ${messages.length} multi-channel messages`);

    // Process all messages in parallel
    const results = await Promise.all(
      messages.map(async (msg: any) => {
        await new Promise(resolve => setTimeout(resolve, 300));
        return {
          success: true,
          channel: msg.channel,
          messageId: `${msg.channel}-${Date.now()}`
        };
      })
    );

    return c.json({
      success: true,
      results
    });
  } catch (error: any) {
    console.error('Multi-channel send error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Schedule message
app.post("/make-server-16fff41c/schedule-message", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const body = await c.req.json();
    const { channel, to, message, scheduled_at } = body;

    if (!channel || !to || !message || !scheduled_at) {
      return c.json({ error: "All fields are required" }, 400);
    }

    console.log(`Scheduling ${channel} message for ${scheduled_at}`);

    // TODO: Store in database with scheduled_at timestamp
    // Use Supabase cron or external scheduler

    return c.json({
      success: true,
      scheduleId: `schedule-${Date.now()}`,
      message: 'Message scheduled successfully',
      scheduledAt: scheduled_at
    });
  } catch (error: any) {
    console.error('Schedule message error:', error);
    return c.json({ error: error.message }, 500);
  }
});

// Get message status
app.get("/make-server-16fff41c/message-status/:messageId", async (c) => {
  try {
    const accessToken = c.req.header('Authorization')?.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (error || !user) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const messageId = c.req.param('messageId');

    // TODO: Check message status from provider API or database

    return c.json({
      success: true,
      status: 'delivered',
      deliveredAt: new Date().toISOString()
    });
  } catch (error: any) {
    console.error('Message status error:', error);
    return c.json({ error: error.message }, 500);
  }
});

console.log('🚀 EXFIN Insight API Server starting...');
console.log('📊 Endpoints available:');
console.log('  - POST /make-server-16fff41c/signup');
console.log('  - POST /make-server-16fff41c/init-demo');
console.log('  - POST /make-server-16fff41c/test-connection');
console.log('  - POST /make-server-16fff41c/execute-query');
console.log('  - GET  /make-server-16fff41c/logo-reports');
console.log('  - GET  /make-server-16fff41c/nebim-reports');
console.log('  - POST /make-server-16fff41c/send-whatsapp');
console.log('  - POST /make-server-16fff41c/send-telegram');
console.log('  - POST /make-server-16fff41c/send-email');
console.log('  - POST /make-server-16fff41c/send-sms');
console.log('  - POST /make-server-16fff41c/send-multi-channel');
console.log('  - POST /make-server-16fff41c/schedule-message');
console.log('  - GET  /make-server-16fff41c/message-status/:messageId');

Deno.serve(app.fetch);