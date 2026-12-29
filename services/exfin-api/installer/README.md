# EXFIN Insight API — Kurulum paketi (NSIS + WinForms)

RetailEX DeskApp / Portable modeline benzer **hafif** Windows kurulum:

| Parça | Rol |
|--------|-----|
| **`EXFIN.API-Setup-*.exe`** | NSIS installer (yeni kurulum `Program Files\EXFIN\API`; bozuk InsightAPI ağacına yazılmaz, `.env` ve `data` taşınır) |
| **`ExfinApi.Setup.exe`** | WinForms — ilk kurulum + login |
| **API runtime** | `ExfinApi.exe` (PyInstaller self-contained) + `app/` / `config/` |

```text
[ BI istemci ] --HTTP--> [ Bu paket @ ERP sunucu ] --> MSSQL / Object DLL
                              |  SSE events
                              v
                         Redis (opsiyonel onbellek)
                              |
                    RabbitMQ (opsiyonel ağır rapor job)
```

## Karar notu (realtime + kuyruk)

- **SSE + Redis** — canlı olaylar `/api/v1/realtime/events` (EventSource); sorgu önbelleği `REDIS_URL` veya bellek TTL. Bu karar sabit.
- **RabbitMQ (opsiyonel)** — yalnızca ağır async rapor job (`RABBITMQ_URL`, `POST /api/v1/jobs/reports` + `scripts/rabbit_worker.py`). Boş URL = graceful disable; zorunlu bağımlılık değil. SignalR / yerel ERP mirror yok.

## Ekranlar (Setup EXE)

### İlk kurulum (sihirbaz)

1. **Firma** — Firma adı / kod → RetailEX merkez. Lisans / max kullanıcı ve **Logo kullanıcı, şifre, firma, dönem** merkezden okunur (şifre yalnızca kayıt anahtarlı `POST /api/merkez/tenant-logo-secrets`). Alanlar dolduktan sonra yerelde düzenlenip Kaydet ile yazılabilir.
2. **Entegrasyonlar** — Birden fazla MSSQL dataset (ör. LOGO2026 @ `127.0.0.1` + LOGO2025 @ `192.168.1.10`). Ekle / Düzenle / Sil / Test / Varsayılan. Her satır `firm_connections.json` + login’de ayrı seçenek.
3. **Object DLL** — Okuma: MSSQL. Opsiyonel “Yazma: Object”, “Object ile okuma (önerilmez)”, idle policy / max concurrent (`WRITE_ENABLED`, `READ_VIA_OBJECT`; MSSQL DML açılmaz).
4. **API & servis** — Port, Logo firma no / dönem, LocalSystem Windows Service, AUTH_REQUIRED, **Firewall TCP (varsayılan seçili)**.
5. **Redis / RQ / Deploy** — Opsiyonel `REDIS_URL`, `RABBITMQ_URL` (+ `ExfinApiWorker`), Dokploy webhook (`DOKPLOY_WEBHOOK_URL`).
6. **Sunucu** — Windows host: oturumlar, sign-out, servis restart, sunucu yeniden başlatma, yerel şifre, kurulu programlar, performans. Admin JWT / API_KEY. Login ekranında **Sunucu** aynı paneli açar.

Web **Server Code** = Hub firma kodu (küçük harf). SQL: `db/seed/merkez/011_exfin_tenant_registry_license.sql`.

### Login (kurulum sonrası — RetailEX benzeri)

Firma kodu **önce sorulmaz** (web’de Server Code → Hub URL).

1. **Kimlik** — Logo kullanıcı + şifre (+ hub API port).
2. **Dataset / şube seç** — `POST /api/v1/auth/logo-identify` listesi (DB adı + isteğe bağlı ayrı `api_base_url`).
3. **Bağlan** — Seçilen API’ye `POST /api/v1/auth/logo-login` → JWT. Oturum `data/user_session.json` (`firmCode` + `apiBaseUrl`).

Tek dataset varsa adım 2 atlanır. Kurulum tamamsa EXE doğrudan **Login** açar; `--setup` ile sihirbaz tekrarlanır.

**Sunucu** (Login alt çubuk): bağlı Windows oturumları, bağlantı kes / oturum kapat, servis listesi / restart, yerel şifre, program listesi, performans. Yeniden başlatma, servis restart ve oturum kapatma onay ister. `ExfinApi` restart yanıt sonrası gecikmelidir. API `ExfinApi` LocalSystem olarak çalışmalıdır.

Host yönetimi `GET/POST /api/v1/host/*` üzerindedir (admin JWT / API_KEY). WinForms bu API’yi çağırır. Çoklu sunucu mobil yöneticisi ayrı ve ilerideki iştir; her Windows kutusu kendi API host’udur.

### Multi-dataset (tek Hub) + Multi-API (çok Hub)

**A — Tek ExfinApi (Hub), birden fazla MSSQL DB**

- Setup → Entegrasyonlar → Ekle (ör. LOGO2026 host `127.0.0.1`, LOGO2025 host `192.168.1.10`).
- Kayıt: `data/firm_connections.json` (her biri ayrı `tenant_code` + ayrı `mssql_host` olabilir).
- Varsayılan satır → `.env` `MSSQL_*`.
- Login: aynı Hub’da dataset seçimi; Logo ERP kullanıcı + şifre (Object COM Login / REST token). Boş Logo alanları kurulumdaki servis hesabına düşer.
- Örnek şablon: `docs/examples/firm_connections.dual-host.example.json` (şifre placeholder).
- Detay / adımlar: `docs/multi-api-datasets.md`.
- **İki SQL host** (ör. Hub `.9` / LOGO2026 + DATA `.10` / LOGO2025): iki satır manuel; keşif yalnızca aynı server DB’lerini gösterir. Firewall `.9` → `.10:1433`. Web Hub URL: `http://192.168.1.9:8000`. Detay: `docs/multi-api-datasets.md`.

**B — Birden fazla Hub API**

- Her sunucuda ayrı Setup → ayrı Server Code (`tenant_registry.exfin_api_url`).
- veya `api_base_url` / `user_firm_access` ile şube URL’leri.
- Web: Server Code ile Hub seç; identify sonrası uzak şube satırları da gelir.

Detay: `docs/multi-api-datasets.md`.

## Build (Windows)

```powershell
# Gereksinim
choco install nsis dotnet-8.0-sdk
# opsiyonel servis yöneticisi
choco install nssm

cd services\exfin-api\installer
.\build.ps1
.\build.ps1 -Version 1.0.34
```

Çıktı: `installer\output\EXFIN.API-Setup-<version>.exe`

## Sunucuda kurulum

1. Setup EXE’yi **veri çekilecek Windows sunucuya** kopyala  
2. Yönetici olarak çalıştır (NSIS)  
3. WinForms: Firma adı → Merkez MSSQL → (opsiyonel) **3. Object** → Kaydet ve kur  
   - Object: DLL yolu + **DLL'i kaydet (regsvr32)** + ProgID `UnityObjects.UnityApplication`  
   - Path çift-escape olmamalı (`C:\LOGO\...`); Setup 1.0.34+ normalize eder  
   - Firewall tik (varsayılan): inbound TCP API port (`ExfinApi`)  
   - Redis / RabbitMQ opsiyonel; Rabbit doluysa `ExfinApiWorker` (`ExfinApi.exe --worker`)  
   - Dokploy webhook opsiyonel: uzak query pool redeploy (SSH yok)  
4. Login: Logo user/pass → firma/şube seç → JWT  
5. Health: `http://127.0.0.1:8000/api/v1/health`  
6. BI istemci `.env`: `VITE_EXFIN_API_URL=http://<sunucu-ip>:8000`  
7. Object COM özeti: `docs/logo-object-python.md`

### Uzak query pool (Dokploy)

- Setup’ta webhook URL → kurulum bitince POST  
- Elle: `DOKPLOY_WEBHOOK_URL=... ./scripts/trigger-dokploy-redeploy.sh`  
- Yoksa: Dokploy UI → Application → **Redeploy**

## Klasörler

```
installer/
  ExfinApi.Setup/     # .NET 8 WinForms (self-contained single-file)
  setup.nsi           # NSIS
  build.ps1
  prepare-payload.ps1
  install-service.ps1
  uninstall-service.ps1
  payload/            # stage (gitignore içerik)
  output/             # NSIS çıktısı
```

## Notlar

- MessageBox metinleri ASCII (RetailEX NSIS Türkçe bozulmasın kuralı).  
- WinForms UI Türkçe/ASCII karışık; tema RetailEX `UiTheme` (slate + EXFIN navy).  
- Yerel kayıtlar: `data/firm_profile.json`, `data/firm_connections.json`, `data/user_session.json`.  
