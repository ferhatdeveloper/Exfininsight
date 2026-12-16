# Merkez DB — EXFIN Insight tenant kaydı

Kaynak gerçeklik: RetailEX `merkez_db.public.tenant_registry`.

## Ne yapar?

WinForms Setup (**Kaydet ve kur**) firma adı/kodunu merkeze yazar:

1. PostgREST RPC: `register_exfin_insight_tenant` (token: `exfin-insight-register-v1`)
2. veya RetailEX bridge: `POST /api/merkez/tenant-upsert` (Dokploy bridge redeploy sonrası)

Bir kez yazılınca `firm_locked=true` — ad/kod WinForms’ta kilitli; lisans (`license_expiry`) ve `max_users` yalnızca merkezden yönetilir.

Web login **Server Code** = firma kodu (küçük harf, örn. `marjan`).

## Ops (bir kez)

Dokploy → RetailEX **bridge** Redeploy (DDL + RPC `ensure-exfin-columns` ile gelir).

Elle SQL:

```bash
psql -d merkez_db -f 011_exfin_tenant_registry_license.sql
# veya RetailEX: retailex/database/scripts/merkez_tenant_registry_add_exfin_license.sql
```

Token değiştirmek için: `UPDATE exfin_provision_config SET register_token = '...' WHERE id = 1;`
