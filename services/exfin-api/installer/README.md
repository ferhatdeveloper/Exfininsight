# EXFIN Insight API — Kurulum paketi (NSIS + WinForms)

RetailEX DeskApp / Portable modeline benzer **hafif** Windows kurulum:

| Parça | Rol |
|--------|-----|
| **`EXFIN.InsightAPI-Setup-*.exe`** | NSIS installer (dosyaları `Program Files\EXFIN\InsightAPI` altına koyar) |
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

1. **Firma** — Firma adı bir kez → RetailEX `tenant_registry` (Server Code); sonra ad/kod kilitli. Lisans / max kullanıcı merkezden okunur.
2. **Merkez DB** — Logo / katalog MSSQL (ERP). RetailEX yazımı: PostgREST RPC veya `retailex.app/api/merkez/*` bridge.
3. **Object DLL** — Okuma: MSSQL. Opsiyonel “Yazma: Object”, “Object ile okuma (önerilmez)”, idle policy / max concurrent (`WRITE_ENABLED`, `READ_VIA_OBJECT`; MSSQL DML açılmaz).
4. **API & servis** — Port, Logo firma no / dönem, LocalSystem Windows Service, AUTH_REQUIRED, **Firewall TCP (varsayılan seçili)**.
5. **Redis / RQ / Deploy** — Opsiyonel `REDIS_URL`, `RABBITMQ_URL` (+ `ExfinApiWorker`), Dokploy webhook (`DOKPLOY_WEBHOOK_URL`).

Web **Server Code** = firma kodu (küçük harf). SQL: `db/seed/merkez/011_exfin_tenant_registry_license.sql`.

### Login (kurulum sonrası — RetailEX benzeri)

Firma kodu **önce sorulmaz**.

1. **Kimlik** — Logo kullanıcı + şifre (+ hub API port).
2. **Firma / şube seç** — `POST /api/v1/auth/logo-identify` ile erişilebilir listesi (her satır ayrı `api_base_url` olabilir).
3. **Bağlan** — Seçilen API’ye `POST /api/v1/auth/logo-login` → JWT. Oturum `data/user_session.json` (`firmCode` + `apiBaseUrl`).

Tek firma varsa adım 2 atlanır. Kurulum tamamsa EXE doğrudan **Login** açar; `--setup` ile sihirbaz tekrarlanır.

### Multi-API (şube)

- Merkez DB: `user_firm_access` (kullanıcı ↔ tenant/şube) + `logo_connections.api_base_url`.
- Aynı kullanıcı birden fazla şube API’sine (ör. `http://sube1:8000`, `http://sube2:8000`) atanabilir.
- Identify hub’dan çalışır; seçim sonrası JWT hedef şube API’sinden alınır.

## Build (Windows)

```powershell
# Gereksinim
choco install nsis dotnet-8.0-sdk
# opsiyonel servis yöneticisi
choco install nssm

cd services\exfin-api\installer
.\build.ps1
.\build.ps1 -Version 1.0.15
```

Çıktı: `installer\output\EXFIN.InsightAPI-Setup-<version>.exe`

## Sunucuda kurulum

1. Setup EXE’yi **veri çekilecek Windows sunucuya** kopyala  
2. Yönetici olarak çalıştır (NSIS)  
3. WinForms: Firma adı → Merkez MSSQL → Kaydet ve kur (LocalSystem servis)  
   - Firewall tik (varsayılan): inbound TCP API port (`ExfinApi`)  
   - Redis / RabbitMQ opsiyonel; Rabbit doluysa `ExfinApiWorker` (`ExfinApi.exe --worker`)  
   - Dokploy webhook opsiyonel: uzak query pool redeploy (SSH yok)  
4. Login: Logo user/pass → firma/şube seç → JWT  
5. Health: `http://127.0.0.1:8000/api/v1/health`  
6. BI istemci `.env`: `VITE_EXFIN_API_URL=http://<sunucu-ip>:8000`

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
