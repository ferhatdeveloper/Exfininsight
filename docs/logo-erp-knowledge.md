# Logo ERP knowledge (Exfininsight pointer)

**Canonical agent skill (tüm Cursor projeleri):**  
`~/.cursor/skills/logo-erp/SKILL.md`  
(aynı içerik: `~/.agents/skills/logo-erp/SKILL.md`)

**Global rule:** `~/.cursor/rules/logo-erp.mdc` — Logo işlerinde skill’i oku.

Bu dosya proje içi kısayoldur; tam özet skill’dedir. Detay dump’lar aşağıda.

## Üç katalog

| Katalog | Dosya | Meta endpoint | NL→SQL? |
|---------|-------|---------------|---------|
| MSSQL tablolar | `db/seed/logo_schema/010_ugurozpinar_full_tables.sql` + `logo_schema_catalog.json` | `GET /logo/schema` | Evet |
| Object DLL | `services/exfin-api/config/object/object_dll_catalog.json` | `GET /api/v1/logo/object/schema` · `/logo/object-schema` | Hayır |
| Logo REST | `services/exfin-api/config/logo-rest/logo_rest_catalog.json` | `GET /api/v1/logo/rest/schema` · `/logo/rest-schema` | Hayır |

## Mimari

- Okuma: MSSQL (havuz). Yazma: Object opt-in. REST: ayrı kanal.
- SELECT-only; MSSQL DML yok.
- Attribution: ugurozpinar/Logo; Object adapter; REST = Polaris sample + YK resource map + Exfin proxy kodu.

Yenileme script’leri: `scripts/import_logo_schema_from_github.py`, `generate_object_dll_catalog.py`, `generate_logo_rest_catalog.py`.

Object Python / COM: `docs/logo-object-python.md` (ProgID `UnityObjects.UnityApplication`, regsvr32, bitness).

Ayrıca: `services/exfin-api/config/LOGO_ERP_KNOWLEDGE.md`
