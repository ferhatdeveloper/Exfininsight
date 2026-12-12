-- EXFIN Insight — per-tenant MSSQL + Logo credentials on logo_connections
-- Multi-firma: her tenant_code kendi DB / Logo kimlik bilgilerine sahip.

-- Allow MSSQL-only connections (REST URL optional)
ALTER TABLE logo_connections ALTER COLUMN rest_base_url DROP NOT NULL;
ALTER TABLE logo_connections ALTER COLUMN rest_base_url SET DEFAULT '';

ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS tenant_code TEXT;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_host TEXT;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_port INTEGER DEFAULT 1433;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_database TEXT;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_user TEXT;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_password_encrypted TEXT;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_driver TEXT
  DEFAULT 'ODBC Driver 17 for SQL Server';
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_encrypt BOOLEAN DEFAULT false;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_trust_server_certificate BOOLEAN DEFAULT true;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS mssql_options JSONB DEFAULT '{}'::jsonb;

-- Logo REST / Object optional credentials (separate from MSSQL)
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS logo_username TEXT;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS logo_password_encrypted TEXT;
ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS logo_token_encrypted TEXT;

-- Backfill tenant_code from tenants when possible
UPDATE logo_connections lc
SET tenant_code = upper(t.code)
FROM tenants t
WHERE lc.tenant_id = t.id
  AND (lc.tenant_code IS NULL OR lc.tenant_code = '');

CREATE UNIQUE INDEX IF NOT EXISTS uq_logo_connections_tenant_code_active
  ON logo_connections (lower(tenant_code))
  WHERE is_active = true AND tenant_code IS NOT NULL AND tenant_code <> '';

CREATE INDEX IF NOT EXISTS idx_logo_connections_tenant_code
  ON logo_connections (lower(tenant_code));

COMMENT ON TABLE logo_connections IS
  'Per-tenant/firma LOGO + MSSQL connection credentials (passwords encrypted at rest)';
