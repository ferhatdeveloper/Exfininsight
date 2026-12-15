-- LOGO user sync + report ACL

ALTER TABLE users ADD COLUMN IF NOT EXISTS logo_usercode TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';

DO $$ BEGIN
  ALTER TABLE users
    ADD CONSTRAINT users_source_check
    CHECK (source IN ('manual', 'logo_sync'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_tenant_logo_usercode
  ON users (tenant_id, lower(logo_usercode))
  WHERE logo_usercode IS NOT NULL AND logo_usercode <> '';

CREATE TABLE IF NOT EXISTS user_report_permissions (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  allowed_categories TEXT[] NOT NULL DEFAULT '{}',
  allowed_report_ids TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_report_permissions_updated
  ON user_report_permissions (updated_at DESC);

COMMENT ON COLUMN users.logo_usercode IS 'LOGO ERP user code used for sync identity';
COMMENT ON COLUMN users.source IS 'manual | logo_sync';
COMMENT ON TABLE user_report_permissions IS
  'Empty arrays = no reports for role=user; tenant_admin/platform_superadmin bypass in app';
