# Taşındı → `services/exfin-api`

Bu dizin **artık kullanılmıyor**. Tek kanonik FastAPI servisi:

**[`services/exfin-api`](../exfin-api/)**

| Eski (`logo-api`) | Yeni (`exfin-api`) |
|-------------------|--------------------|
| LOGO REST birincil | **MSSQL birincil** (REST opsiyonel yedek) |
| `ENABLE_OBJECT_DESIGNER` | `LOGO_OBJECT_ENABLED=false` (varsayılan) |
| `/api/v1/object-designer/*` | `/api/v1/logo/object/*` |
| Servis `ExfinLogoApi` | Servis `ExfinApi` |
| Port 8000 | Port **8000** (tek API) |

```bash
cd services/exfin-api
cp .env.example .env
# MSSQL_* doldurun; LOGO_OBJECT_ENABLED=false bırakın
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Windows Service: `services/exfin-api/scripts/install-windows-service.ps1`

Gateway: `EXFIN_API_URL=http://host:8000`
