# Logo Object DLL catalog seed

Object **yazma / hibrit** metadata — MSSQL rapor şemasından ayrı.

## Dosya

- `object_dll_catalog.json` — document types, create_document alanları, write-from-query map ipuçları, script API, get_table opt-in, fixture alanları

Kaynak kopya (API runtime): `services/exfin-api/config/object/object_dll_catalog.json`

## Yenileme

```bash
python3 scripts/generate_object_dll_catalog.py
```

Adapter + fixture XML’den üretir; uydurma yok.

## AI erişimi

| Yol | Kullanım |
|-----|----------|
| `GET /api/v1/logo/object/schema` | Exfin API (COM yok) |
| `GET /logo/object-schema` | Auth gateway |
| `POST /ai/nl-to-sql` | **Object eklenmez** — yalnızca `logo_*` MSSQL hafızası |

Object varsayılan kapalı; okuma MSSQL; MSSQL DML yok.
