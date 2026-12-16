# Object DLL catalog

`object_dll_catalog.json` — Logo Object COM/adapter yazma şeması (AI / admin metadata).

- Üretim: `python3 scripts/generate_object_dll_catalog.py`
- Endpoint: `GET /api/v1/logo/object/schema` (Object kapalıyken de; COM çağrılmaz)
- NL→SQL birincil kaynak **değil** — tablo hafızası `logo_*` / ugurozpinar seed
