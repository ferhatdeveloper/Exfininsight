# Logo Object XML fixtures (opsiyonel)

Örnek XML yapılar anonimleştirilmiş Logo Object örnekleridir.

| Klasör | Kök etiket | Amaç |
|--------|------------|------|
| `SALES_INVOICES/` | `SALES_INVOICES` | Satış faturası Object XML örneği |
| `DAT_LOCAL/` | `DAT_LOCAL` | Yerel stok/ambar hareketi slip örneği |
| `STORAGE_TRANSFER/` | `STORAGE_TRANSFER` | Ambar transfer slip örneği |

## Önemli

- **Varsayılan kapalı:** `LOGO_OBJECT_ENABLED=false`
- **Okuma:** MSSQL (`READ_VIA_OBJECT=false`); Object get_table önerilmez
- **Yazma kapalı:** `LOGO_OBJECT_WRITE_ENABLED=false` — `POST /documents` veya hibrit `POST /write-from-query`
- Havuz raporları (`GET/POST /api/v1/queries/*/run`) **MSSQL-only**; bu fixture’lar `/run` yoluna bağlanmaz.
- Idle: `IDLE_POLICY=serialize` + `MAX_CONCURRENT=1` (Object tek yazma). MSSQL DML yok.
- WMS, PrinterServices veya canlı müşteri verisi taşınmaz; örnekler şema referansıdır.
- **Catalog:** fixture alanları `config/object/object_dll_catalog.json` içine script ile aktarılır; `GET /api/v1/logo/object/schema`.

## Kullanım

```bash
# Object kapalı kalmalı (önerilen)
# LOGO_OBJECT_ENABLED=false

# Rapor için havuz:
curl -s 'http://localhost:8000/api/v1/queries/logo-045/run?firm_no=001&period=01&BaslangicTarihi=2026-01-01&BitisTarihi=2026-12-31' \
  -H 'Authorization: Bearer <token>' -H 'X-Tenant-Code: ACME'
```
