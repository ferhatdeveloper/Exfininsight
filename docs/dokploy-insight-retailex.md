# EXFIN Insight — Dokploy + insight.retailex.app

Kısa runbook. Hostinger SSH kullanılmaz. DNS mutate için kullanıcı onayı gerekir.

## Mimari

```text
Tarayıcı  https://insight.retailex.app
    │
    ├─ SPA (Dokploy: insight_frontend, nginx :80)
    ├─ /__retailex-api/*  →  https://api.retailex.app   (merkez tenant_registry)
    └─ /api /health      →  cookie exfin_hub_host ile Hub
                              Server Code → tenant_registry.exfin_api_url
                              cookie yoksa 401 (varsayılan tenant yok)

RetailEX merkez: Dokploy proje Rex → compose RetailEX
  retailex.app → retailex_frontend
  api.retailex.app → api_gateway → postgrest_merkez
```

Login: Server Code → `https://api.retailex.app/merkez/tenant_registry` → `exfin_api_url` → Hub doğrulama.

`api.retailex.app` CORS yalnızca `https://retailex.app` origin’ine izin verir. Bu yüzden Insight, merkezi **aynı origin** `/__retailex-api` ile okur.

Hub API çoğu kurulumda Insight origin’ine `Access-Control-Allow-Origin` vermez. Bu yüzden BI, Hub’a doğrudan değil same-origin `/api` + cookie ile gider. Cookie yokken `/api` sabit bir Hub’a gitmez.

## DNS (henüz yok)

`retailex.app` NS: Hostinger (`dns-parking.com`). Cloudflare zone değil.

Öneri (onay sonrası, Hostinger DNS paneli):

| Ad | Tip | Değer |
|----|-----|--------|
| `insight` | A | `72.60.182.107` (retailex.app / api ile aynı Dokploy sunucusu) |

TTL varsayılan. Kayıt yokken Let’s Encrypt çalışmaz.

## Dokploy adımları

1. Değişiklikleri `main`’e alın (commit/push kullanıcı onayı ile).
2. Dokploy → **Create Project** → ad: `EXFIN Insight`.
3. **Create Service** → **Application** (önerilen) veya Compose.
4. GitHub: hesap `RexERP`, repo `ferhatdeveloper/Exfininsight`, branch `main`.
5. Build type: **Dockerfile** → `Dockerfile.frontend`.  
   Compose kullanılıyorsa path: `./docker-compose.dokploy.yml`.
6. Environment (build + runtime):

```env
VITE_AUTH_BYPASS=false
VITE_EXFIN_API_URL=
VITE_MERKEZ_REST_URL=https://api.retailex.app/merkez
```

`EXFIN_API_PROXY_TARGET` boşaltın veya silin. Varsayılan Hub yoktur.

7. **Domains** → Host: `insight.retailex.app`, Path `/`, Container port `80`, HTTPS, Let’s Encrypt.
8. DNS kaydı doğrulanınca **Deploy**. İlk deploy yıkıcı değil (yeni servis); sonraki **Rebuild/Redeploy** için ayrıca onaylayın.
9. Kontrol:
   - `https://insight.retailex.app/healthz` → `ok`
   - `https://insight.retailex.app/__retailex-api/merkez/tenant_registry?select=code,exfin_api_url&limit=1`
   - Login: Server Code → merkez `tenant_registry` → `exfin_api_url`

Auth gateway / Postgres logo memory zorunlu değil. İstenirse compose `--profile memory` + güçlü `POSTGRES_PASSWORD` / `JWT_SECRET`. Redis Hub tarafında opsiyoneldir.

## Riskler

- **nikhal.lanly.app** şu an Exfin Hub değil (`/docs` başka bir servis). Server Code `nikhal` login’de reddedilmeli; tunnel hedefini ExfinApi’ye alın.
- **insight.lanly.app** hâlâ Mac/Vite tunnel. Üretim kesiti `insight.retailex.app` + Dokploy.
- **VITE_AUTH_BYPASS=true** üretimde kapalı kalmalı.
- Windows Hub imajı eskiyse CORS regex’inde `retailex.app` olmayabilir; same-origin proxy bunu aşar. Hub binary güncellemesi yine önerilir.
- Cookie yokken `GET /api/...` **401** döner; SPA login Server Code adımına yönlendirir.
