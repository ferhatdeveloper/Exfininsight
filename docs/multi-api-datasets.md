# Çoklu API / dataset mimarisi (EXFIN Insight)

**Karar: A + B birlikte desteklenir.**

| Mod | Ne | Nerede |
|-----|-----|--------|
| **A** Tek Hub API | Bir ExfinApi süreci → birden fazla MSSQL `LG_*` DB (LOGO2026, LOGO2025, …) | Setup **Entegrasyonlar** + `data/firm_connections.json` |
| **B** Çok Hub API | Farklı sunucular / dataset kümeleri | `tenant_registry` Server Code + `exfin_api_url` (veya `api_base_url`) |

Ekran örneği (Integrations listesi): aynı tip (`TigerWings` / SQL Server) altında LOGO2026 ve LOGO2025 satırları — Setup’taki liste buna karşılık gelir. Eski dokümanlarda geçen tek-host LOGO + MARJAN örneği bu modele taşındı: **farklı host’lu iki DATA**.

## A) Tek Hub → çok dataset

```text
[ Web BI ] --Server Code--> tenant_registry.exfin_api_url
                |
                v
         [ ExfinApi Hub @ 192.168.1.9:8000 ]
                |
    firm_connections.json
      ├─ tenant_code=logo2026  host=127.0.0.1 (veya .9)  db=LOGO2026
      └─ tenant_code=logo2025  host=192.168.1.10          db=LOGO2025
                |
         MSSQL sunucusu(lar)  — yerel + LAN DATA
```

1. Setup EXE → **2. Entegrasyonlar** → **Ekle** (ad, kod, host, DB, test).
2. **Varsayılan yap** → `.env` `MSSQL_*` bu satırdan yazılır.
3. Kaydet ve kur → tüm satırlar `data/firm_connections.json`.
4. Web: Server Code = Hub kodu → Logo user/pass → **dataset listesi** (ad + DB).
5. Oturumdayken üst çubuk **DatasetSwitcher** ile başka satıra geç (şifre doğrulama).

Auth: kurulumdaki `logo_username` / `logo_password` (boşsa servis varsayılanı; yerel boşsa merkezdeki Logo servis hesabı) **veya** Logo ERP kullanıcı şifresi (Object COM Login, yoksa REST `POST /api/v1/token`). Identify, kimliği tutan tüm satırları listeler. Merkez şifresi kayıt anahtarı olmadan okunmaz.

API: `GET/POST /api/v1/connections` aynı store’u yönetir.

## B) Çok Hub API

```text
Server Code "hub-a" → https://hub-a.example     → Hub A (kendi connections)
Server Code "hub-b" → https://hub-b.example     → Hub B
```

- Her Windows sunucuda ayrı Setup → ayrı `tenant_registry` kaydı.
- Web login ilk adımda Server Code seçilir; Hub URL merkezden gelir.
- İsteğe bağlı: tek Hub identify cevabında `api_base_url` dolu satırlar (şube) → login hedefi o URL.

Merkez kolonlar: `db/seed/merkez/011_exfin_tenant_registry_license.sql`  
(`exfin_api_url`, `license_expiry`, `max_users`, `firm_locked`, …).

## Pratik seçim

| İhtiyaç | Öneri |
|---------|--------|
| Aynı ERP sunucusu, birden fazla Logo DB | **A** (tek Setup, çok entegrasyon) |
| Farklı lokasyon / VPN / ayrı API süreçleri | **B** (ayrı Server Code) |
| Holding + şube karışık | Hub’da A + şube satırlarında `api_base_url` (B hibrit) |
| Aynı LAN, iki MSSQL host (tek Hub) | **A** — iki `firm_connections` satırı (aşağıdaki örnek) |

## Örnek: tek Hub, iki MSSQL host (LAN)

Topoloji: Hub API + yerel DATA bir makinede; ikinci DATA başka makinede.

| Profil | Host | DB | Rol |
|--------|------|-----|-----|
| Hub API | `192.168.1.9:8000` | — | ExfinApi (Web’in konuştuğu API) |
| LOGO2026 | `127.0.0.1` veya `192.168.1.9` | `LOGO2026` | Yerel DATA (API ile aynı makine) |
| LOGO2025 | `192.168.1.10` | `LOGO2025` | LAN DATA (uzak SQL) |

**Keşif sınırı:** “SQL’deki DATA’lar” / `from-discovery` yalnızca kaynak profilin **aynı SQL Server**’ındaki DB’leri listeler. Kaynak `.9` iken `.10` üzerindeki DB’ler görünmez — ikinci profil **manuel** eklenir (Web: Yeni profil / Setup: Ekle).

Şablon JSON (şifreler placeholder — canlı insert yok):  
[`docs/examples/firm_connections.dual-host.example.json`](examples/firm_connections.dual-host.example.json)

### Kullanıcı adımları — WinForms Setup (.9 üzerinde)

1. Setup → **Entegrasyonlar** → **Ekle**
2. **Profil A (LOGO2026):** Ad `LOGO2026`, Kod `logo2026`, Sunucu `127.0.0.1` (veya `192.168.1.9`), DB `LOGO2026`, SQL user/pass → **Bağlantıyı test et** → Kaydet. İstersen **Varsayılan yap**.
3. **Profil B (LOGO2025):** Yine **Ekle** → Ad `LOGO2025`, Kod `logo2025`, Sunucu `192.168.1.10`, DB `LOGO2025`, SQL user/pass (aynı veya ayrı login) → **Bağlantıyı test et** → Kaydet.
4. Firewall: Hub (`.9`) → DATA (`.10`) **TCP 1433** açık olsun.
5. Kaydet ve kur / servis restart → `data/firm_connections.json` iki satır.

### Kullanıcı adımları — Web Entegrasyonlar

1. BI’yi Hub’a bağla: API URL = `http://192.168.1.9:8000` (veya Server Code → `exfin_api_url`).
2. **Entegrasyonlar** → **Ekle** → kayıtlı profil yoksa / ikinci host için **Yeni profil (manuel SQL)**.
3. Profil A: Server `127.0.0.1` veya `192.168.1.9`, DB `LOGO2026` → **Test** → Kaydet.
4. Tekrar **Ekle** → **Yeni profil**: Server `192.168.1.10`, DB `LOGO2025` → **Test** → Kaydet.
5. Aynı host’ta ekstra DB varsa “SQL’deki DATA’lar” + **Profil olarak ekle** (`from-discovery`) kullanılabilir; **farklı host için keşif yetmez** — manuel şart.
6. Login sonrası **DatasetSwitcher** ile LOGO2026 ↔ LOGO2025 geçişi.

> Not: Geliştirme Mac’inden müşteri LAN SQL’ine (`192.168.1.*`) bağlanılamaz. Kayıtlar Windows Hub’da oluşur; bu repoda yalnızca kod / UX / örnek JSON hazırlanır — canlı insert yok.

## Sürüm / kurulum paketi

WinForms Setup sürümü: `ExfinApi.Setup.csproj` → örn. `1.0.32`.  
GitHub Release: tag `api-setup-v1.0.32` (veya kullandığınız semver) → workflow `EXFIN API Setup Release` → asset `EXFIN.API-Setup-<version>.exe`.

Kullanıcı şu an eski sürüm kuruyorsa: yeni özellikleri almak için **yeni tag + GHA** ile EXE üretin (`1.0.32`+).

Cloudflare Tunnel opt-in yalnızca Setup (Windows sunucu) üzerindedir; web Entegrasyonlar’da salt okunur Public URL gösterilir.
