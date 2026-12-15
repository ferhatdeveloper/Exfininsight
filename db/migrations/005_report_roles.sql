-- Rapor yetki rolleri (tenant-scoped) + kullanıcıya rol atama

CREATE TABLE IF NOT EXISTS report_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  all_reports BOOLEAN NOT NULL DEFAULT false,
  is_system BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT report_roles_tenant_code_unique UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS idx_report_roles_tenant ON report_roles (tenant_id);

CREATE TABLE IF NOT EXISTS report_role_permissions (
  role_id UUID PRIMARY KEY REFERENCES report_roles(id) ON DELETE CASCADE,
  allowed_categories TEXT[] NOT NULL DEFAULT '{}',
  allowed_report_ids TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS report_role_id UUID;

DO $$ BEGIN
  ALTER TABLE users
    ADD CONSTRAINT users_report_role_id_fkey
    FOREIGN KEY (report_role_id) REFERENCES report_roles(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_users_report_role ON users (report_role_id);

COMMENT ON TABLE report_roles IS 'Tenant rapor yetki rolleri (viewer/analyst/manager/özel)';
COMMENT ON COLUMN users.report_role_id IS 'Kullanıcının rapor yetki rolü; user_report_permissions override ile birleşir';

-- Seed system roles for existing tenants
INSERT INTO report_roles (tenant_id, code, name, description, all_reports, is_system)
SELECT t.id, v.code, v.name, v.description, v.all_reports, true
FROM tenants t
CROSS JOIN (
  VALUES
    ('viewer', 'İzleyici', 'Sınırlı görünüm — raporlar admin tarafından seçilir', false),
    ('analyst', 'Analist', 'Operasyonel rapor kategorileri', false),
    ('manager', 'Yönetici (rapor)', 'Geniş kategori erişimi', false),
    ('full', 'Tam erişim', 'Tüm raporlar (app admin değil)', true)
) AS v(code, name, description, all_reports)
ON CONFLICT (tenant_id, code) DO NOTHING;

-- Analyst defaults: common LOGO categories (adjustable in UI)
INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids)
SELECT r.id,
  ARRAY['Cari', 'Stok', 'Satış', 'Kasa/Banka']::text[],
  '{}'::text[]
FROM report_roles r
WHERE r.code = 'analyst' AND r.is_system = true
ON CONFLICT (role_id) DO NOTHING;

INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids)
SELECT r.id,
  ARRAY['Cari', 'Stok', 'Satış', 'Satın Alma', 'Kasa/Banka', 'Muhasebe', 'Finans', 'Yönetici']::text[],
  '{}'::text[]
FROM report_roles r
WHERE r.code = 'manager' AND r.is_system = true
ON CONFLICT (role_id) DO NOTHING;

INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids)
SELECT r.id, '{}'::text[], '{}'::text[]
FROM report_roles r
WHERE r.code IN ('viewer', 'full') AND r.is_system = true
ON CONFLICT (role_id) DO NOTHING;
