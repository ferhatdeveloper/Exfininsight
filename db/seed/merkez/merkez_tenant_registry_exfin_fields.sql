-- merkez_db.tenant_registry: EXFIN Insight alanları
-- Çalıştır: psql -d merkez_db -f db/seed/merkez/merkez_tenant_registry_exfin_fields.sql
-- veya RetailEX bridge: POST /api/merkez/ensure-exfin-columns

SET client_encoding = 'UTF8';

ALTER TABLE public.tenant_registry ADD COLUMN IF NOT EXISTS exfin_api_url TEXT;
ALTER TABLE public.tenant_registry ADD COLUMN IF NOT EXISTS license_expiry DATE;
ALTER TABLE public.tenant_registry ADD COLUMN IF NOT EXISTS max_users INTEGER DEFAULT 5;
ALTER TABLE public.tenant_registry ADD COLUMN IF NOT EXISTS firm_locked BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.tenant_registry ADD COLUMN IF NOT EXISTS default_logo_username TEXT;

COMMENT ON COLUMN public.tenant_registry.exfin_api_url IS
  'EXFIN Insight Hub API tabanı (http://host:8000) — Web Server Code çözümü';
COMMENT ON COLUMN public.tenant_registry.license_expiry IS
  'Lisans bitiş tarihi — merkezden yönetilir; Setup sadece okur';
COMMENT ON COLUMN public.tenant_registry.max_users IS
  'İzin verilen kullanıcı sayısı — merkezden yönetilir';
COMMENT ON COLUMN public.tenant_registry.firm_locked IS
  'true ise code / display_name değiştirilemez (Setup ikinci açılış)';
COMMENT ON COLUMN public.tenant_registry.default_logo_username IS
  'Varsayılan Logo kullanıcı (ör. ADMIN). Şifre tenant_logo_secrets içindedir.';

-- Mevcut EXFIN satırlarını kilitle (opsiyonel güvenlik)
-- UPDATE public.tenant_registry SET firm_locked = true WHERE notes ILIKE '%EXFIN%' AND firm_locked IS DISTINCT FROM true;

SELECT pg_notify('pgrst', 'reload schema');
