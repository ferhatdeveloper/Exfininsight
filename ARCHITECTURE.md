# EXFIN Insight — Mimari

Repo: https://github.com/ferhatdeveloper/Exfininsight

## Stack

- **UI:** Vite + React
- **Meta API:** PostgREST → PostgreSQL (KV yok, Supabase yok)
- **Auth / gateway:** `services/auth` (JWT, LOGO throttle, AI proxy, query cache)
- **EXFIN API (tek FastAPI, port 8000):** `services/exfin-api` — **MSSQL birincil** (LOGO REST gerekmez); Logo Object **opsiyonel** (`LOGO_OBJECT_ENABLED=false` varsayılan); Windows Service kurulumu hazır. Eski `services/logo-api` yalnızca yönlendirme README’sidir.
- **ERP (yedek):** doğrudan LOGO REST — yalnızca `EXFIN_API_URL` yokken
- **AI:** ChatGPT (OpenAI) + OpenRouter; bağlam = `logo_*` hafıza tabloları
- **Ops / embed:** Prometheus + Grafana (**anonim Editor**, login formu kapalı; iframe/kiosk — RetailEX deseni)

## Hızlı ayağa kaldırma

```bash
cp .env.example .env
docker compose up -d --build
npm install
npm run dev
# Opsiyonel EXFIN API:
cd services/exfin-api && pip install -r requirements.txt && uvicorn app.main:app --port 8000
```

- PostgREST: http://localhost:3000
- Auth/gateway: http://localhost:3001
- EXFIN API: http://localhost:8000 — `cd services/exfin-api && uvicorn app.main:app --port 8000`
- Grafana: http://localhost:3002 — **login yok** (anonim Editor + kiosk + allow_embedding); ops admin env ile. Detay: [`grafana/README.md`](grafana/README.md)
- Prometheus: http://localhost:9090
- EXFIN Login: `admin@exfin.com` / `admin123`

Frontend: `VITE_EXFIN_API_URL=http://localhost:8000`  
Auth → API: `EXFIN_API_URL=http://host.docker.internal:8000` (API Windows host’ta ise)

Detay: [`services/exfin-api/README.md`](services/exfin-api/README.md)

## LOGO yük koruması

1. Şema/katalog AI ve UI’da PostgreSQL hafızasından okunur
2. Execute cache (`query_result_cache` + EXFIN API `QUERY_CACHE_TTL_SEC`) + concurrent limit
3. Ağır paneller Grafana embed (anonim Editor; Grafana şifresi istenmez — EXFIN oturumu yeter)
4. Logo Object kapalıyken birincil yol MSSQL (`/api/v1/database/*`); Object endpoint’leri 501

## Realtime (SSE + cache; yerel mirror yok)

ERP satırlarının sürekli local/SQLite mirror’ı **yok**. Kaynak: havuz + MSSQL; UI tazeliği TTL cache + SSE invalidation ile.

- `GET /api/v1/realtime/events?tenant=…&firm_no=…` — `cache_invalidated`, `query_ready`, `heartbeat`, `alert_tick`
- `POST /api/v1/realtime/invalidate` — tenant/firm (+ opsiyonel `query_id` / `cache_key`) cache temizle + aynı kanala SSE
- Multi-tenant izolasyon: cross-tenant broadcast yok
- Opsiyonel poller varsayılan **kapalı**; açıkken `REALTIME_POLLER_MAX_CONCURRENT=1` ve açık tenant/query listesi zorunlu (LOGO’yu ezmemek için)
- Frontend: `src/lib/realtime-client.ts` (EventSource → `?access_token=` notu)

## Grafana (anonim embed)

Kullanıcılar **hiçbir zaman Grafana login görmez**; EXFIN JWT/oturumu yeterlidir.

- Compose / `grafana.ini`: `GF_AUTH_ANONYMOUS_ENABLED=true`, `ORG_ROLE=Editor`, `DISABLE_LOGIN_FORM=true`, `ALLOW_EMBEDDING=true` (RetailEX ile aynı)
- UI: Ayarlar → Grafana → iframe (`/d-solo/…&kiosk` veya `/d/…&kiosk`); `src/lib/grafanaEmbed.ts`
- Multi-tenant: tek Grafana org (`orgId=1`); tercih `grafana_embeds.tenant_id`; URL’de `var-firm` / `var-period`
- Üretim: ağı kısıtla (VPN / `/__grafana` reverse proxy). Opsiyonel auth proxy: `grafana/README.md`
