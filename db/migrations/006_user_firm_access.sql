-- EXFIN Insight — kullanıcı ↔ firma/şube (multi-API endpoint) ilişkisi
-- RetailEX allowed_firm_nrs benzeri; her satır ayrı API URL / tenant olabilir.

ALTER TABLE logo_connections ADD COLUMN IF NOT EXISTS api_base_url TEXT DEFAULT '';

COMMENT ON COLUMN logo_connections.api_base_url IS
  'Bu bağlantıya ait EXFIN API taban URL (şube). Boş = yerel kurulum.';

CREATE TABLE IF NOT EXISTS user_firm_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  connection_id UUID REFERENCES logo_connections(id) ON DELETE SET NULL,
  firm_code TEXT NOT NULL,
  branch_label TEXT NOT NULL DEFAULT '',
  api_base_url TEXT NOT NULL DEFAULT '',
  firm_no TEXT DEFAULT '001',
  period TEXT DEFAULT '01',
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT user_firm_access_firm_code_chk CHECK (length(trim(firm_code)) >= 2)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_firm_access_user_firm_api
  ON user_firm_access (
    user_id,
    lower(firm_code),
    lower(COALESCE(NULLIF(trim(api_base_url), ''), 'local'))
  );

CREATE INDEX IF NOT EXISTS idx_user_firm_access_user
  ON user_firm_access (user_id)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_user_firm_access_tenant
  ON user_firm_access (tenant_id)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_user_firm_access_logo_user
  ON user_firm_access (user_id, firm_code);

COMMENT ON TABLE user_firm_access IS
  'Kullanıcının erişebildiği firma/şubeler; api_base_url ile multi-API (şube) endpoint';
