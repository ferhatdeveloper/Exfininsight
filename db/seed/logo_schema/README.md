# LOGO şema seed (MSSQL tablo hafızası)

Yapı bilgisi — ERP satır verisi yok. AI NL→SQL birincil kaynağı: Postgres `logo_tables` / `logo_columns` / `logo_relations`.

## Dosyalar

| Dosya | Açıklama |
|-------|----------|
| `001_tables_columns.sql` | Curated çekirdek (~46 tablo) |
| `010_ugurozpinar_full_tables.sql` | **Tam import** — ugurozpinar/Logo Tablo Açıklamaları |
| `logo_schema_catalog.json` | Aynı içeriğin JSON hali (doğrulama / tooling) |
| `clfline_trcode_map.json` | CLFLINE TRCODE / MODULENR |
| `002`…`009_*.sql` | Query catalog seed’leri |

## Yenileme

```bash
python3 scripts/import_logo_schema_from_github.py
# ardından Postgres'e: psql "$DATABASE_URL" -f db/seed/logo_schema/010_ugurozpinar_full_tables.sql
```

## Attribution

[ugurozpinar/Logo — Tablo Açıklamaları](https://github.com/ugurozpinar/Logo/blob/master/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/README.md)

## Object DLL

Object yazma şeması **burada değil** — `db/seed/logo_object/` ve `GET /api/v1/logo/object/schema`. NL→SQL prompt’una Object eklenmez.
