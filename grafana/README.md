# Grafana — opsiyonel ops / metrics embed

> **Önemli:** Ana rapor ve BI deneyimi **Insight-native dashboard**’dadır (React + API query pool).
> Satış / stok / cari için Grafana stack kurmak zorunlu değildir. Grafana yalnızca Prometheus
> `/metrics`, altyapı sağlığı ve opsiyonel embed paneller içindir.

## Grafana — anonim embed (login yok)

EXFIN panelleri Grafana’yı **iframe / kiosk** ile gösterir. Son kullanıcı **Grafana kullanıcı/şifre girmez**; EXFIN oturumu (tenant JWT) yeterlidir.

Desen RetailEX ile aynıdır: anonim **Editor**, `allow_embedding`, login formu kapalı.

## Ortam bayrakları (docker-compose)

| Değişken | Değer | Anlamı |
|----------|--------|--------|
| `GF_AUTH_ANONYMOUS_ENABLED` | `true` | Login olmadan erişim |
| `GF_AUTH_ANONYMOUS_ORG_ROLE` | `Editor` | RetailEX ile aynı (Explore / hazır panolar) |
| `GF_AUTH_ANONYMOUS_ORG_NAME` | `Main Org.` | Varsayılan org |
| `GF_AUTH_DISABLE_LOGIN_FORM` | `true` | Login UI kapalı |
| `GF_USERS_ALLOW_SIGN_UP` | `false` | Kayıt yok |
| `GF_SECURITY_ALLOW_EMBEDDING` | `true` | EXFIN iframe |
| `GF_AUTH_BASIC_ENABLED` | `true` | Opsiyonel API basic auth (UI login kapalı) |
| `GF_USERS_VIEWERS_CAN_EDIT` | `true` | Anonim Editor deneyimi |
| `GF_EXPLORE_ENABLED` | `true` | Explore açık |
| `GF_SECURITY_COOKIE_SAMESITE` | `lax` (dev) / `none` (HTTPS cross-origin) | Embed çerez |
| `GF_SECURITY_COOKIE_SECURE` | `false` (dev HTTP) / `true` (HTTPS) | Secure cookie |
| `GF_SECURITY_ADMIN_USER` / `_PASSWORD` | ops | Yalnızca operasyon (compose env) |

Aynı ayarlar `grafana/grafana.ini` içinde de vardır (compose `GF_*` ezer).

## Multi-tenant (SaaS)

- Grafana tarafında **tek org** (`orgId=1`) — kiracı başına ayrı Grafana org yok (RetailEX gibi).
- EXFIN oturumu + `grafana_embeds.tenant_id` tercihleri ayırır.
- Embed URL’ye `var-firm` / `var-period` / `var-tenant` eklenir; gelecekteki ERP panoları şablon değişkeniyle filtreler.
- Ops (Prometheus) panosu şu an küresel metrik; tenant filtresi gerekmez.

## Kullanıcı paneli nasıl açar? (login yok)

1. `docker compose up -d grafana` (veya tüm stack).
2. EXFIN → **Ayarlar → Grafana** — iframe otomatik yüklenir.
3. Doğrudan tarayıcı (kiosk, anonim):
   - Dashboard: `http://localhost:3002/d/exfin-ops/exfin-ops?orgId=1&theme=light&kiosk`
   - Tek panel: `http://localhost:3002/d-solo/exfin-ops/exfin-ops?orgId=1&panelId=1&theme=light&kiosk`
4. Login formu kapalıdır; anonim **Editor** ile içerik gelir. Admin UI beklenmez.

`VITE_GRAFANA_URL` (varsayılan `http://localhost:3002`) embed taban adresidir. Üretimde aynı-origin için nginx `/__grafana` (RetailEX) veya `grafana/proxy/nginx-auth-proxy.snippet.conf`.

## Güvenlik uyarısı

- Anonim Grafana’yı **internete açık bırakmayın.** Tercihen VPN / internal VLAN veya EXFIN reverse proxy.
- Admin şifresi compose env’dedir; login formu kapalı olduğu için pratikte ağ erişimi + volume/CLI ile yönetilir.
- Prometheus da dışarıya açılmamalıdır.

## Opsiyonel: Auth proxy (gelecek)

EXFIN JWT doğrulayan bir proxy, Grafana’ya `X-WEBAUTH-USER` basarsa login formu olmadan kullanıcı eşlemesi yapılabilir. Minimal nginx örneği: [`proxy/nginx-auth-proxy.snippet.conf`](proxy/nginx-auth-proxy.snippet.conf). Şu an **çalışan yol anonim embed**’dir; proxy zorunlu değildir.

## Yeniden başlatma

```bash
docker compose up -d grafana
# veya
docker compose restart grafana
```

## Doğrulama (login duvarı yok)

1. Incognito: `http://localhost:3002/d/exfin-ops/exfin-ops?orgId=1&kiosk&theme=light` → pano açılmalı, `/login` yok.
2. EXFIN Ayarlar → Grafana iframe → aynı içerik; kullanıcı/şifre formu görünmemeli.
3. `curl -sI 'http://localhost:3002/d/exfin-ops/exfin-ops?orgId=1&kiosk'` → `X-Frame-Options: deny` olmamalı (`allow_embedding`).
