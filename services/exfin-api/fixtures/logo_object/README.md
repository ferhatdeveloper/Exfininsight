# Logo Object XML fixtures (opsiyonel)

Örnek XML yapıları **ZEUS_LOGO_TRANSFER** transfer dump’ından uyarlandı (anonimleştirilmiş kodlar).

| Klasör | Kök etiket | Amaç |
|--------|------------|------|
| `SALES_INVOICES/` | `SALES_INVOICES` | Satış faturası Object XML örneği |
| `DAT_LOCAL/` | `DAT_LOCAL` | Yerel stok/ambar hareketi slip örneği |
| `STORAGE_TRANSFER/` | `STORAGE_TRANSFER` | Ambar transfer slip örneği |

## Önemli

- **Varsayılan kapalı:** `LOGO_OBJECT_ENABLED=false`
- Havuz raporları (`GET/POST /api/v1/queries/*/run`) **MSSQL-only**; bu fixture’lar `/run` yoluna bağlanmaz.
- Object yolu yalnızca nadir admin: `/api/v1/logo/object/*` (flag açıkken).
- WMS, PrinterServices veya canlı müşteri verisi taşınmaz; örnekler şema referansıdır.

## Kullanım

```bash
# Object kapalı kalmalı (önerilen)
# LOGO_OBJECT_ENABLED=false

# Rapor için havuz:
curl -s 'http://localhost:8000/api/v1/queries/logo-045/run?firm_no=001&period=01&BaslangicTarihi=2026-01-01&BitisTarihi=2026-12-31' \
  -H 'Authorization: Bearer <token>' -H 'X-Tenant-Code: ACME'
```
