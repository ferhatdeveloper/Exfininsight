-- EXFIN Insight — PostgreSQL meta + LOGO schema memory (no Supabase, no KV)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Roles for PostgREST
DO $$ BEGIN
  CREATE ROLE authenticator NOINHERIT LOGIN PASSWORD 'exfin_authenticator';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE ROLE exfin_anon NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE ROLE exfin_user NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE ROLE exfin_admin NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

GRANT exfin_anon TO authenticator;
GRANT exfin_user TO authenticator;
GRANT exfin_admin TO authenticator;

-- ==================== USERS ====================
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  firm_no TEXT DEFAULT '001',
  tenant_id TEXT DEFAULT 'default',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==================== USER PREFERENCES ====================
CREATE TABLE IF NOT EXISTS user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE UNIQUE,
  theme TEXT DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'auto')),
  language TEXT DEFAULT 'tr',
  timezone TEXT DEFAULT 'Europe/Istanbul',
  default_dashboard_id UUID,
  auto_refresh_interval INTEGER DEFAULT 300,
  grafana_base_url TEXT,
  custom_settings JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==================== LOGO CONNECTIONS ====================
CREATE TABLE IF NOT EXISTS logo_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  tenant_id TEXT DEFAULT 'default',
  name TEXT NOT NULL,
  rest_base_url TEXT NOT NULL,
  firm_no TEXT DEFAULT '001',
  period TEXT DEFAULT '01',
  username TEXT,
  password_encrypted TEXT,
  api_key_encrypted TEXT,
  use_exfin_gateway BOOLEAN DEFAULT false,
  exfin_api_url TEXT,
  is_active BOOLEAN DEFAULT true,
  is_default BOOLEAN DEFAULT false,
  last_test_at TIMESTAMPTZ,
  last_test_status TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==================== DASHBOARDS / CHARTS ====================
CREATE TABLE IF NOT EXISTS dashboards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT DEFAULT 'default',
  name TEXT NOT NULL,
  description TEXT,
  category TEXT DEFAULT 'custom',
  layout JSONB DEFAULT '[]'::jsonb,
  charts JSONB DEFAULT '[]'::jsonb,
  filters JSONB DEFAULT '{}'::jsonb,
  is_favorite BOOLEAN DEFAULT false,
  is_template BOOLEAN DEFAULT false,
  grafana_dashboard_uid TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS charts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT DEFAULT 'default',
  name TEXT NOT NULL,
  chart_type TEXT NOT NULL,
  dataset_id UUID,
  query_id UUID,
  config JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS datasets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT DEFAULT 'default',
  name TEXT NOT NULL,
  description TEXT,
  source_type TEXT DEFAULT 'logo_query',
  table_name TEXT,
  sql_template TEXT,
  metrics JSONB DEFAULT '[]'::jsonb,
  dimensions JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==================== SAVED QUERIES ====================
CREATE TABLE IF NOT EXISTS saved_queries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT DEFAULT 'default',
  name TEXT NOT NULL,
  description TEXT,
  sql_text TEXT NOT NULL,
  erp_type TEXT DEFAULT 'LOGO',
  firm_no TEXT,
  period TEXT,
  source TEXT DEFAULT 'manual',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==================== QUERY RESULT CACHE ====================
CREATE TABLE IF NOT EXISTS query_result_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT DEFAULT 'default',
  cache_key TEXT NOT NULL,
  sql_text TEXT,
  result_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  row_count INTEGER DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (tenant_id, cache_key)
);

CREATE INDEX IF NOT EXISTS idx_query_result_cache_expires ON query_result_cache (expires_at);

-- ==================== LOGO SCHEMA MEMORY ====================
CREATE TABLE IF NOT EXISTS logo_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  description_tr TEXT,
  firm_period_pattern TEXT DEFAULT 'LG_{firm}_{period}_*',
  is_period_table BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS logo_columns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name TEXT NOT NULL REFERENCES logo_tables(name) ON DELETE CASCADE,
  column_name TEXT NOT NULL,
  data_type TEXT,
  is_pk BOOLEAN DEFAULT false,
  is_fk BOOLEAN DEFAULT false,
  description_tr TEXT,
  UNIQUE (table_name, column_name)
);

CREATE TABLE IF NOT EXISTS logo_relations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_table TEXT NOT NULL REFERENCES logo_tables(name) ON DELETE CASCADE,
  from_column TEXT NOT NULL,
  to_table TEXT NOT NULL REFERENCES logo_tables(name) ON DELETE CASCADE,
  to_column TEXT NOT NULL,
  relation_type TEXT DEFAULT 'many_to_one',
  description_tr TEXT
);

CREATE TABLE IF NOT EXISTS logo_query_catalog (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  subcategory TEXT,
  table_name TEXT,
  description_tr TEXT,
  sql_template TEXT NOT NULL,
  parameters JSONB DEFAULT '["firm_no","period"]'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS logo_schema_refresh_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_by UUID REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL,
  tables_upserted INTEGER DEFAULT 0,
  message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==================== AI PROVIDER SETTINGS ====================
CREATE TABLE IF NOT EXISTS ai_provider_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT DEFAULT 'default',
  provider TEXT NOT NULL CHECK (provider IN ('openai', 'openrouter')),
  model TEXT NOT NULL,
  api_key_encrypted TEXT,
  base_url TEXT,
  enabled BOOLEAN DEFAULT false,
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, provider)
);

-- ==================== AUDIT ====================
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT,
  resource_id TEXT,
  meta JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS grafana_embeds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT DEFAULT 'default',
  name TEXT NOT NULL,
  grafana_base_url TEXT NOT NULL,
  dashboard_uid TEXT NOT NULL,
  panel_id INTEGER,
  embed_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Grants
GRANT USAGE ON SCHEMA public TO exfin_anon, exfin_user, exfin_admin;

GRANT SELECT ON logo_tables, logo_columns, logo_relations, logo_query_catalog TO exfin_anon, exfin_user, exfin_admin;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  users, user_preferences, logo_connections, dashboards, charts, datasets,
  saved_queries, query_result_cache, ai_provider_settings, audit_logs,
  grafana_embeds, logo_schema_refresh_log
TO exfin_user, exfin_admin;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  logo_tables, logo_columns, logo_relations, logo_query_catalog
TO exfin_admin;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO exfin_admin;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO exfin_user, exfin_admin;

-- Default admin (password: admin123 — bcrypt-compatible placeholder hash; auth service re-hashes)
INSERT INTO users (id, email, password_hash, name, role, firm_no)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'admin@exfin.com',
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
  'Admin User',
  'admin',
  '001'
) ON CONFLICT (email) DO NOTHING;

INSERT INTO user_preferences (user_id, language, theme)
VALUES ('00000000-0000-0000-0000-000000000001', 'tr', 'light')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO ai_provider_settings (user_id, provider, model, enabled, is_default)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'openai', 'gpt-4o', true, true),
  ('00000000-0000-0000-0000-000000000001', 'openrouter', 'openai/gpt-4o', false, false)
ON CONFLICT (user_id, provider) DO NOTHING;
