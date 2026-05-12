-- EXFIN Insight - Initial Database Schema
-- Multi-tenant ERP BI Platform

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==================== DATABASE CONNECTIONS ====================
CREATE TABLE database_connections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  tenant_id VARCHAR(255),
  name VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL CHECK (type IN ('MSSQL', 'PostgreSQL', 'API')),
  
  -- Database Connection Fields
  host VARCHAR(255),
  port INTEGER,
  database VARCHAR(255),
  username VARCHAR(255),
  password_encrypted TEXT,
  
  -- API Connection Fields
  api_url TEXT,
  api_key_encrypted TEXT,
  
  -- Metadata
  is_active BOOLEAN DEFAULT true,
  is_default BOOLEAN DEFAULT false,
  last_test_at TIMESTAMP,
  last_test_status VARCHAR(50),
  last_test_error TEXT,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  CONSTRAINT unique_user_connection_name UNIQUE (user_id, name)
);

-- RLS Policies for database_connections
ALTER TABLE database_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own connections" 
  ON database_connections FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own connections" 
  ON database_connections FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own connections" 
  ON database_connections FOR UPDATE 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own connections" 
  ON database_connections FOR DELETE 
  USING (auth.uid() = user_id);

-- ==================== USER PREFERENCES ====================
CREATE TABLE user_preferences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  
  -- UI Preferences
  theme VARCHAR(20) DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'auto')),
  language VARCHAR(20) DEFAULT 'tr' CHECK (language IN ('tr', 'en', 'ar', 'ku-sorani')),
  timezone VARCHAR(100) DEFAULT 'Europe/Istanbul',
  
  -- Dashboard Preferences
  default_dashboard_id UUID,
  auto_refresh_interval INTEGER DEFAULT 300, -- seconds
  
  -- Notification Preferences
  email_notifications BOOLEAN DEFAULT true,
  in_app_notifications BOOLEAN DEFAULT true,
  
  -- Custom Settings (JSON)
  custom_settings JSONB DEFAULT '{}',
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own preferences" 
  ON user_preferences FOR ALL 
  USING (auth.uid() = user_id);

-- ==================== DASHBOARDS ====================
CREATE TABLE dashboards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category VARCHAR(100) DEFAULT 'custom',
  
  -- Dashboard Configuration
  charts JSONB DEFAULT '[]',
  layouts JSONB DEFAULT '{}',
  filters JSONB DEFAULT '{}',
  
  -- Data Source
  data_source VARCHAR(100),
  connection_id UUID REFERENCES database_connections(id) ON DELETE SET NULL,
  
  -- Metadata
  is_favorite BOOLEAN DEFAULT false,
  is_template BOOLEAN DEFAULT false,
  is_public BOOLEAN DEFAULT false,
  thumbnail TEXT,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  last_viewed_at TIMESTAMP
);

ALTER TABLE dashboards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own dashboards" 
  ON dashboards FOR SELECT 
  USING (auth.uid() = user_id OR is_public = true);

CREATE POLICY "Users can create own dashboards" 
  ON dashboards FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own dashboards" 
  ON dashboards FOR UPDATE 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own dashboards" 
  ON dashboards FOR DELETE 
  USING (auth.uid() = user_id);

-- ==================== QUERY HISTORY ====================
CREATE TABLE query_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id UUID REFERENCES database_connections(id) ON DELETE SET NULL,
  
  -- Query Details
  query_text TEXT NOT NULL,
  query_type VARCHAR(50), -- 'select', 'insert', 'update', 'delete', 'ai-generated'
  
  -- Execution Results
  status VARCHAR(50) NOT NULL, -- 'success', 'error', 'cancelled'
  rows_affected INTEGER,
  execution_time_ms INTEGER,
  error_message TEXT,
  
  -- AI Context (if AI-generated)
  natural_language_input TEXT,
  ai_explanation TEXT,
  
  -- Metadata
  is_favorite BOOLEAN DEFAULT false,
  
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE query_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own query history" 
  ON query_history FOR SELECT 
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create query history" 
  ON query_history FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

-- ==================== SAVED REPORTS ====================
CREATE TABLE saved_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id UUID REFERENCES database_connections(id) ON DELETE SET NULL,
  
  -- Report Details
  name VARCHAR(255) NOT NULL,
  description TEXT,
  report_type VARCHAR(50), -- 'logo', 'nebim', 'custom'
  category VARCHAR(100),
  
  -- Report Configuration
  template_id VARCHAR(100),
  query_text TEXT,
  parameters JSONB DEFAULT '{}',
  
  -- Visualization
  chart_type VARCHAR(50),
  chart_config JSONB DEFAULT '{}',
  
  -- Scheduling
  is_scheduled BOOLEAN DEFAULT false,
  schedule_cron VARCHAR(100),
  schedule_recipients TEXT[], -- email addresses
  
  -- Metadata
  is_favorite BOOLEAN DEFAULT false,
  last_run_at TIMESTAMP,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE saved_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own reports" 
  ON saved_reports FOR ALL 
  USING (auth.uid() = user_id);

-- ==================== REPORT EXECUTIONS ====================
CREATE TABLE report_executions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID REFERENCES saved_reports(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Execution Details
  status VARCHAR(50) NOT NULL, -- 'running', 'completed', 'failed'
  started_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP,
  execution_time_ms INTEGER,
  
  -- Results
  row_count INTEGER,
  result_data JSONB,
  error_message TEXT,
  
  -- Delivery (if scheduled)
  delivery_status VARCHAR(50),
  delivery_error TEXT
);

ALTER TABLE report_executions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own report executions" 
  ON report_executions FOR SELECT 
  USING (auth.uid() = user_id);

-- ==================== NOTIFICATIONS ====================
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  type VARCHAR(50) NOT NULL, -- 'info', 'success', 'warning', 'error'
  title VARCHAR(255) NOT NULL,
  message TEXT,
  
  -- Related Entity
  entity_type VARCHAR(50), -- 'report', 'dashboard', 'connection'
  entity_id UUID,
  
  -- Status
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMP,
  
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own notifications" 
  ON notifications FOR ALL 
  USING (auth.uid() = user_id);

-- ==================== AUDIT LOGS ====================
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  
  -- Event Details
  event_type VARCHAR(100) NOT NULL, -- 'login', 'query_execute', 'dashboard_create', etc.
  event_category VARCHAR(50), -- 'auth', 'data', 'dashboard', 'admin'
  
  -- Context
  resource_type VARCHAR(50),
  resource_id UUID,
  
  -- Details
  event_data JSONB DEFAULT '{}',
  ip_address INET,
  user_agent TEXT,
  
  -- Result
  status VARCHAR(50), -- 'success', 'failure'
  error_message TEXT,
  
  created_at TIMESTAMP DEFAULT NOW()
);

-- No RLS on audit logs (admin only access)
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role can manage audit logs" 
  ON audit_logs FOR ALL 
  USING (auth.jwt() ->> 'role' = 'service_role');

-- ==================== INDEXES ====================

-- database_connections
CREATE INDEX idx_db_connections_user_id ON database_connections(user_id);
CREATE INDEX idx_db_connections_type ON database_connections(type);
CREATE INDEX idx_db_connections_active ON database_connections(is_active);

-- dashboards
CREATE INDEX idx_dashboards_user_id ON dashboards(user_id);
CREATE INDEX idx_dashboards_category ON dashboards(category);
CREATE INDEX idx_dashboards_favorite ON dashboards(user_id, is_favorite);
CREATE INDEX idx_dashboards_public ON dashboards(is_public);

-- query_history
CREATE INDEX idx_query_history_user_id ON query_history(user_id);
CREATE INDEX idx_query_history_connection_id ON query_history(connection_id);
CREATE INDEX idx_query_history_created_at ON query_history(created_at DESC);

-- saved_reports
CREATE INDEX idx_saved_reports_user_id ON saved_reports(user_id);
CREATE INDEX idx_saved_reports_type ON saved_reports(report_type);
CREATE INDEX idx_saved_reports_scheduled ON saved_reports(is_scheduled);

-- notifications
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(user_id, is_read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);

-- audit_logs
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_event_type ON audit_logs(event_type);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- ==================== TRIGGERS ====================

-- Update timestamps automatically
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_database_connections_updated_at BEFORE UPDATE ON database_connections
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_preferences_updated_at BEFORE UPDATE ON user_preferences
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_dashboards_updated_at BEFORE UPDATE ON dashboards
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_saved_reports_updated_at BEFORE UPDATE ON saved_reports
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ==================== INITIAL DATA ====================

-- Create default preferences for demo user
INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES (
  'demo-user-uuid-placeholder',
  'demo@exfin.com',
  crypt('demo123', gen_salt('bf')),
  NOW(),
  '{"provider":"email","providers":["email"]}',
  '{"name":"Demo User","company":"EXFIN Demo","role":"demo"}',
  NOW(),
  NOW()
)
ON CONFLICT (email) DO NOTHING;

COMMENT ON TABLE database_connections IS 'Stores user database and API connections for LOGO/NEBIM/Custom ERP systems';
COMMENT ON TABLE user_preferences IS 'User UI preferences, language, theme, and notification settings';
COMMENT ON TABLE dashboards IS 'User-created custom dashboards with charts and layouts';
COMMENT ON TABLE query_history IS 'History of all SQL queries executed by users';
COMMENT ON TABLE saved_reports IS 'User-saved reports with scheduling capabilities';
COMMENT ON TABLE report_executions IS 'Execution history and results of scheduled reports';
COMMENT ON TABLE notifications IS 'In-app notifications for users';
COMMENT ON TABLE audit_logs IS 'System-wide audit trail for compliance and security';
