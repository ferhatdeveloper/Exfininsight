-- merkez_db: EXFIN Logo servis hesabı sırları
-- Uygulama: psql -d merkez_db -f db/seed/merkez/012_exfin_logo_secrets.sql
-- veya RetailEX bridge: POST /api/merkez/ensure-exfin-columns
--
-- tenant_registry.default_logo_username zaten vardı (şifresiz).
-- Logo şifresi bu tabloda tutulur; anon / tenant-get dönmez.
-- Okuma: POST https://retailex.app/api/merkez/tenant-logo-secrets
--        body { code, register_token }

CREATE TABLE IF NOT EXISTS public.tenant_logo_secrets (
  code TEXT PRIMARY KEY,
  logo_username TEXT,
  logo_password_encrypted TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.tenant_logo_secrets IS
  'EXFIN Setup Logo servis hesabı. Şifre şifreli; PostgREST anon erişemez.';

REVOKE ALL ON TABLE public.tenant_logo_secrets FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.tenant_logo_secrets FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.tenant_logo_secrets FROM authenticated;
  END IF;
END $$;

SELECT pg_notify('pgrst', 'reload schema');
