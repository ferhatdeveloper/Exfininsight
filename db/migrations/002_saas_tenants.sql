-- EXFIN Insight — SaaS multi-tenancy (tenants + tenant-scoped users + RLS)

-- ==================== TENANTS ====================
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'trial')),
  logo_firm_no TEXT DEFAULT '001',
  default_period TEXT DEFAULT '01',
  plan TEXT DEFAULT 'standard',
  limits JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_code ON tenants (lower(code));

INSERT INTO tenants (id, code, name, status, logo_firm_no, default_period, plan, limits)
VALUES
  (
    '10000000-0000-0000-0000-000000000001',
    'DEMO',
    'Demo Firma',
    'active',
    '001',
    '01',
    'standard',
    '{"max_users": 25}'::jsonb
  ),
  (
    '10000000-0000-0000-0000-000000000002',
    'ACME',
    'ACME Ticaret A.Ş.',
    'active',
    '002',
    '01',
    'pro',
    '{"max_users": 100}'::jsonb
  )
ON CONFLICT (code) DO NOTHING;

-- ==================== USERS → TENANT FK ====================
-- Drop global email uniqueness (recreate as tenant-scoped)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_key;

-- Drop legacy CHECK before normalizing roles (admin → tenant_admin)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;

UPDATE users SET role = 'tenant_admin' WHERE role = 'admin';
UPDATE users SET role = 'user' WHERE role IS NULL OR role = '';

ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('platform_superadmin', 'tenant_admin', 'user'));

-- Migrate tenant_id TEXT → UUID FK
ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id_uuid UUID;

UPDATE users
SET tenant_id_uuid = '10000000-0000-0000-0000-000000000001'::uuid
WHERE tenant_id_uuid IS NULL
  AND (
    tenant_id IS NULL
    OR tenant_id = 'default'
    OR tenant_id = '10000000-0000-0000-0000-000000000001'
  );

UPDATE users
SET tenant_id_uuid = tenant_id::uuid
WHERE tenant_id_uuid IS NULL
  AND tenant_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

UPDATE users
SET tenant_id_uuid = '10000000-0000-0000-0000-000000000001'::uuid
WHERE tenant_id_uuid IS NULL;

ALTER TABLE users DROP COLUMN IF EXISTS tenant_id;
ALTER TABLE users RENAME COLUMN tenant_id_uuid TO tenant_id;
ALTER TABLE users ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE users ALTER COLUMN tenant_id SET DEFAULT '10000000-0000-0000-0000-000000000001'::uuid;

DO $$ BEGIN
  ALTER TABLE users
    ADD CONSTRAINT users_tenant_id_fkey
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE users
    ADD CONSTRAINT users_tenant_email_unique UNIQUE (tenant_id, email);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_users_tenant ON users (tenant_id);

-- DEMO platform ops admin + keep firm_no aligned with tenant
UPDATE users
SET
  role = 'platform_superadmin',
  tenant_id = '10000000-0000-0000-0000-000000000001',
  firm_no = '001',
  updated_at = NOW()
WHERE id = '00000000-0000-0000-0000-000000000001'
   OR email = 'admin@exfin.com';

-- ACME sample tenant admin
INSERT INTO users (id, email, password_hash, name, role, firm_no, tenant_id, is_active)
VALUES (
  '00000000-0000-0000-0000-000000000002',
  'admin@acme.com',
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
  'ACME Admin',
  'tenant_admin',
  '002',
  '10000000-0000-0000-0000-000000000002',
  true
)
ON CONFLICT ON CONSTRAINT users_tenant_email_unique DO NOTHING;

INSERT INTO user_preferences (user_id, language, theme)
VALUES ('00000000-0000-0000-0000-000000000002', 'tr', 'light')
ON CONFLICT (user_id) DO NOTHING;

-- ==================== META TABLES tenant_id → UUID ====================
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'logo_connections',
    'dashboards',
    'charts',
    'datasets',
    'saved_queries',
    'query_result_cache',
    'ai_provider_settings',
    'grafana_embeds'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS tenant_id_uuid UUID', t);
    EXECUTE format(
      'UPDATE %I SET tenant_id_uuid = %L::uuid
       WHERE tenant_id_uuid IS NULL
         AND (tenant_id IS NULL OR tenant_id::text IN (%L, %L))',
      t,
      '10000000-0000-0000-0000-000000000001',
      'default',
      '10000000-0000-0000-0000-000000000001'
    );
    EXECUTE format(
      'UPDATE %I SET tenant_id_uuid = tenant_id::uuid
       WHERE tenant_id_uuid IS NULL
         AND tenant_id::text ~* %L',
      t,
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    );
    EXECUTE format(
      'UPDATE %I SET tenant_id_uuid = %L::uuid WHERE tenant_id_uuid IS NULL',
      t,
      '10000000-0000-0000-0000-000000000001'
    );
    EXECUTE format('ALTER TABLE %I DROP COLUMN IF EXISTS tenant_id', t);
    EXECUTE format('ALTER TABLE %I RENAME COLUMN tenant_id_uuid TO tenant_id', t);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id SET NOT NULL', t);
    EXECUTE format(
      'ALTER TABLE %I ALTER COLUMN tenant_id SET DEFAULT %L::uuid',
      t,
      '10000000-0000-0000-0000-000000000001'
    );
    BEGIN
      EXECUTE format(
        'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE',
        t,
        t || '_tenant_id_fkey'
      );
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON %I (tenant_id)', 'idx_' || t || '_tenant', t);
  END LOOP;
END $$;

-- Recreate cache unique after column rewrite
ALTER TABLE query_result_cache DROP CONSTRAINT IF EXISTS query_result_cache_tenant_id_cache_key_key;
DO $$ BEGIN
  ALTER TABLE query_result_cache
    ADD CONSTRAINT query_result_cache_tenant_id_cache_key_key UNIQUE (tenant_id, cache_key);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ==================== JWT HELPERS + RLS ====================
CREATE OR REPLACE FUNCTION request_jwt_claim(claim text)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::json ->> claim, '');
$$;

CREATE OR REPLACE FUNCTION request_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(request_jwt_claim('tenant_id'), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION request_app_role()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(request_jwt_claim('app_role'), '');
$$;

CREATE OR REPLACE FUNCTION is_platform_superadmin()
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT request_app_role() = 'platform_superadmin';
$$;

CREATE OR REPLACE FUNCTION tenant_matches(row_tenant uuid)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT is_platform_superadmin()
      OR (request_tenant_id() IS NOT NULL AND row_tenant = request_tenant_id());
$$;

-- Enable RLS on tenant-scoped tables
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'tenants',
    'users',
    'logo_connections',
    'dashboards',
    'charts',
    'datasets',
    'saved_queries',
    'query_result_cache',
    'ai_provider_settings',
    'grafana_embeds',
    'user_preferences',
    'audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- Tenants: members see own; superadmin sees all
DROP POLICY IF EXISTS tenants_select ON tenants;
CREATE POLICY tenants_select ON tenants
  FOR SELECT TO exfin_user, exfin_admin
  USING (is_platform_superadmin() OR id = request_tenant_id());

DROP POLICY IF EXISTS tenants_write_super ON tenants;
CREATE POLICY tenants_write_super ON tenants
  FOR ALL TO exfin_admin
  USING (is_platform_superadmin())
  WITH CHECK (is_platform_superadmin());

-- Users: same tenant (no password via grants below)
DROP POLICY IF EXISTS users_tenant_select ON users;
CREATE POLICY users_tenant_select ON users
  FOR SELECT TO exfin_user, exfin_admin
  USING (tenant_matches(tenant_id));

DROP POLICY IF EXISTS users_tenant_write ON users;
CREATE POLICY users_tenant_write ON users
  FOR INSERT TO exfin_admin
  WITH CHECK (tenant_matches(tenant_id) OR is_platform_superadmin());

DROP POLICY IF EXISTS users_tenant_update ON users;
CREATE POLICY users_tenant_update ON users
  FOR UPDATE TO exfin_admin
  USING (tenant_matches(tenant_id) OR is_platform_superadmin())
  WITH CHECK (tenant_matches(tenant_id) OR is_platform_superadmin());

DROP POLICY IF EXISTS users_tenant_delete ON users;
CREATE POLICY users_tenant_delete ON users
  FOR DELETE TO exfin_admin
  USING (tenant_matches(tenant_id) OR is_platform_superadmin());

-- Generic tenant isolation for meta tables
DO $$
DECLARE
  t text;
  pol text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'logo_connections',
    'dashboards',
    'charts',
    'datasets',
    'saved_queries',
    'query_result_cache',
    'ai_provider_settings',
    'grafana_embeds'
  ]
  LOOP
    pol := t || '_tenant_all';
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', pol, t);
    EXECUTE format(
      'CREATE POLICY %I ON %I
         FOR ALL TO exfin_user, exfin_admin
         USING (tenant_matches(tenant_id))
         WITH CHECK (tenant_matches(tenant_id))',
      pol, t
    );
  END LOOP;
END $$;

-- Preferences: own user or same-tenant admin
DROP POLICY IF EXISTS user_preferences_own ON user_preferences;
CREATE POLICY user_preferences_own ON user_preferences
  FOR ALL TO exfin_user, exfin_admin
  USING (
    user_id::text = request_jwt_claim('sub')
    OR EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = user_preferences.user_id
        AND tenant_matches(u.tenant_id)
        AND request_app_role() IN ('tenant_admin', 'platform_superadmin')
    )
  )
  WITH CHECK (
    user_id::text = request_jwt_claim('sub')
    OR EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = user_preferences.user_id
        AND tenant_matches(u.tenant_id)
        AND request_app_role() IN ('tenant_admin', 'platform_superadmin')
    )
  );

DROP POLICY IF EXISTS audit_logs_tenant ON audit_logs;
CREATE POLICY audit_logs_tenant ON audit_logs
  FOR SELECT TO exfin_user, exfin_admin
  USING (
    is_platform_superadmin()
    OR user_id::text = request_jwt_claim('sub')
    OR EXISTS (
      SELECT 1 FROM users u
      WHERE u.id = audit_logs.user_id AND tenant_matches(u.tenant_id)
    )
  );

DROP POLICY IF EXISTS audit_logs_insert ON audit_logs;
CREATE POLICY audit_logs_insert ON audit_logs
  FOR INSERT TO exfin_user, exfin_admin
  WITH CHECK (true);

-- ==================== GRANTS ====================
GRANT SELECT ON tenants TO exfin_anon, exfin_user, exfin_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenants TO exfin_admin;

-- Hide password_hash from PostgREST roles
REVOKE ALL ON users FROM exfin_user, exfin_admin;
GRANT SELECT (
  id, email, name, role, firm_no, tenant_id, is_active, created_at, updated_at
) ON users TO exfin_user, exfin_admin;
GRANT INSERT (
  id, email, name, role, firm_no, tenant_id, is_active, password_hash
) ON users TO exfin_admin;
GRANT UPDATE (
  email, name, role, firm_no, tenant_id, is_active, updated_at
) ON users TO exfin_admin;
GRANT DELETE ON users TO exfin_admin;

GRANT USAGE ON SCHEMA public TO exfin_anon, exfin_user, exfin_admin;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  logo_connections, dashboards, charts, datasets,
  saved_queries, query_result_cache, ai_provider_settings,
  grafana_embeds, user_preferences, audit_logs
TO exfin_user, exfin_admin;

GRANT EXECUTE ON FUNCTION request_jwt_claim(text) TO exfin_anon, exfin_user, exfin_admin;
GRANT EXECUTE ON FUNCTION request_tenant_id() TO exfin_anon, exfin_user, exfin_admin;
GRANT EXECUTE ON FUNCTION request_app_role() TO exfin_anon, exfin_user, exfin_admin;
GRANT EXECUTE ON FUNCTION is_platform_superadmin() TO exfin_anon, exfin_user, exfin_admin;
GRANT EXECUTE ON FUNCTION tenant_matches(uuid) TO exfin_anon, exfin_user, exfin_admin;
