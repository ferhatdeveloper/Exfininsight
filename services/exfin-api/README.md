# EXFIN Insight API (`services/exfin-api`)

FastAPI servisi: LOGO ERP sorgularını **sorgu havuzu + MSSQL** ile yürütür.

## Dağıtım modeli (önemli)

| Parça | Nerede | Ne |
|--------|--------|-----|
| **`ExfinApiSetup.exe`** | **Veri sunucusu** (MSSQL / LOGO Object’in olduğu Windows) | Kurulum sihirbazı: MSSQL, **Object DLL yolu**, port, Windows Service |
| **EXFIN API (runtime)** | Aynı veri sunucusu | `:8000` — BI istemcileri buraya bağlanır |
| **BI UI / Electron** | Kullanıcı PC / ofis | Sadece `VITE_EXFIN_API_URL=http://<sunucu-ip>:8000` |

```text
[ BI istemci ]  --HTTP-->  [ ExfinApi @ ERP sunucu ]  -->  MSSQL / Object DLL
```

### Veri sunucusuna kurulum (NSIS + WinForms — RetailEX modeli)

```powershell
# Build (Windows: .NET 8 SDK + NSIS)
cd services\exfin-api\installer
.\build.ps1
# → output\EXFIN.API-Setup-1.0.0.exe

# ERP / MSSQL sunucusunda yönetici olarak çalıştır
# NSIS dosyaları kurar → WinForms Setup açılır (MSSQL + Object DLL + Service)
```

Detay: [`installer/README.md`](installer/README.md)

Yedek (Python Tkinter / PyInstaller): `scripts\server_setup_wizard.py` · `scripts\build-setup-exe.ps1`  
Servis yalnızca: `installer\install-service.ps1` veya `scripts\install-windows-service.ps1`

## Multi-firma (SaaS)

Her firma (`tenant_code`) kendi MSSQL ve (opsiyonel) Logo kullanıcı/şifresine sahiptir.
Kimlik bilgileri **API ile kaydedilir**; sabit tek firma `.env` yolu yalnızca tek-tenant/dev yedeğidir.

| Method | Path | Açıklama |
|--------|------|----------|
| POST | `/api/v1/connections` | Firma bağlantısı oluştur / güncelle |
| GET | `/api/v1/connections` | Liste (şifreler `***`) |
| PATCH/DELETE | `/api/v1/connections/{id}` | Güncelle / sil |
| PUT | `/api/v1/tenants/{code}/connection` | Kod ile upsert |
| GET | `/api/v1/tenants/{code}/connection` | Kod ile getir |
| POST | `/api/v1/connections/test` | MSSQL test |

İstek header’ları: `X-Tenant-Code` veya `X-Firm-Code`, `X-Firm-No`, `X-Period`.

Saklama: Postgres `logo_connections` (`POSTGRES_URL` + migration `003_logo_connections_mssql.sql`) veya yerel şifreli `data/firm_connections.json`. Şifreler Fernet (`CREDENTIALS_ENCRYPTION_KEY` / `JWT_SECRET`).

## Logo Object meşgul edilmez

| Yol | Ne yapar | Logo Object? |
|-----|----------|-------------|
| **Havuz list / run** | `GET/POST /api/v1/queries…` | **Hayır** — yalnızca MSSQL + cache |
| **Ham SQL** | `POST /api/v1/database/execute` | **Hayır** (yalnız SELECT; DML yok) |
| **Object okuma** | `/logo/object/get-table` vb. | Opt-in (`READ_VIA_OBJECT`; varsayılan **kapalı**) |
| **Object yazma** | `/logo/object/documents` | Evet (`WRITE_ENABLED`; varsayılan kapalı) |
| **Hibrit yazma** | `/logo/object/write-from-query` | MSSQL oku → Object yaz (`WRITE_ENABLED`) |

**Source of truth:** `config/queries/*.yaml` (+ isteğe bağlı Postgres `logo_query_catalog`).  
Okuma her zaman MSSQL. Object yazma ayrı flag + idle (`IDLE_POLICY` / `MAX_CONCURRENT=1`).

**Şema hafızası:** ugurozpinar/Logo tam import → `db/seed/logo_schema/010_*.sql` (NL→SQL).  
**Object DLL:** `config/object/object_dll_catalog.json` → `GET /api/v1/logo/object/schema` (yazma; NL→SQL değil).  
**Logo REST:** `config/logo-rest/logo_rest_catalog.json` → `GET /api/v1/logo/rest/schema` (ayrı kanal; NL→SQL değil).  
**Cursor global:** `~/.cursor/skills/logo-erp` + `docs/logo-erp-knowledge.md`.

## Realtime (SSE + cache — yerel mirror yok)

ERP satırları **sürekli SQLite/local mirror ile sync edilmez**. Kaynak: sorgu havuzu + MSSQL; sonuçlar `QUERY_CACHE_TTL_SEC` TTL cache’te tutulur. Realtime = cache invalidation + tenant/firm SSE.

| Method | Path | Açıklama |
|--------|------|----------|
| GET | `/api/v1/realtime/events?tenant=&firm_no=` | SSE abonelik (`cache_invalidated`, `query_ready`, `heartbeat`, `alert_tick`) |
| POST | `/api/v1/realtime/invalidate` | Body: `tenant_code`, `firm_no?`, `query_id?`, `cache_key?` — cache temizle + SSE |
| POST | `/api/v1/realtime/alert-tick` | Opsiyonel `alert_tick` yayını |
| GET | `/api/v1/realtime/status` | Hub + poller durumu |

**Abone ol:**

```bash
# AUTH_REQUIRED=false (dev)
curl -N 'http://localhost:8000/api/v1/realtime/events?tenant=ACME&firm_no=002' \
  -H 'X-Tenant-Code: ACME'

# EventSource header gönderemez → token query param
# new EventSource('/api/v1/realtime/events?tenant=ACME&access_token=JWT')
```

**Invalidate:**

```bash
curl -s -X POST http://localhost:8000/api/v1/realtime/invalidate \
  -H 'Content-Type: application/json' \
  -H 'X-Tenant-Code: ACME' \
  -d '{"tenant_code":"ACME","firm_no":"002","query_id":"logo-001"}'
```

Cross-tenant yayın yok: kanal `TENANT` / `TENANT:firm_no`; başka tenant’ın cache’i silinmez / SSE gitmez.

**Opsiyonel poller (varsayılan kapalı):** seçili havuz `query_id` + açık tenant listesi ile fingerprint kontrolü. `REALTIME_POLLER_MAX_CONCURRENT` varsayılan **1** (LOGO DB’yi ezmemek için). Tenant listesi boşsa poller no-op.

Frontend: `src/lib/realtime-client.ts`

## RabbitMQ (opsiyonel — ağır rapor job)

Realtime kararı **değişmez**: canlı olaylar SSE; önbellek Redis/TTL. RabbitMQ yalnızca uzun süren rapor işlerini kuyruğa almak için.

| Env | Örnek | Not |
|-----|--------|-----|
| `RABBITMQ_URL` | `amqp://guest:guest@127.0.0.1:5672/` | Boş = kapalı (API ayağa kalkar) |
| `RABBITMQ_REPORT_QUEUE` | `exfin.report.jobs` | Durable kuyruk adı |

**Kurulum (API ile aynı ağ):**

1. Broker’ı API’nin erişebildiği host’ta açın (ör. `docker-compose.yml` içindeki yorumlu `rabbitmq` servisini açın, veya LAN’da RabbitMQ).
2. `services/exfin-api/.env` → `RABBITMQ_URL=amqp://user:pass@<broker-host>:5672/`
3. API’yi yeniden başlatın; `GET /api/v1/health` → `rabbitmq.enabled`.
4. Worker (ayrı süreç): `ExfinApi.exe --worker` veya `python scripts/rabbit_worker.py`  
   Windows Setup’ta “RabbitMQ kullan” → NSSM servisi `ExfinApiWorker` otomatik.
5. Enqueue: `POST /api/v1/jobs/reports` `{ "query_id": "logo-001", "tenant_code": "ACME" }`

Yoksa: sync `/queries/.../run` aynen çalışır; job endpoint `queued: false` döner.

## Port ayarı

Varsayılan **8000**; tamamen yapılandırılabilir:

| Kaynak | Anahtar |
|--------|---------|
| Ortam / `.env` | `API_PORT` **veya** `PORT` **veya** `UVICORN_PORT` |
| `config/config.yaml` | `port: 8000` |
| Windows NSSM | `install-windows-service.ps1 -Port 8080` (veya `.env` okur) |
| Docker | `-e API_PORT=8080 -p 8080:8080` |

```bash
# örnek
API_PORT=8080 python run.py
# veya
uvicorn app.main:app --host 0.0.0.0 --port ${API_PORT:-8000}
```

## Geliştirme

```bash
cd services/exfin-api
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# LOGO_OBJECT_ENABLED=false kalsın
# Multi-firma: bağlantıyı API ile kaydedin (aşağıdaki örnek); MSSQL_* yalnızca dev fallback
python run.py
# veya: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Firma kaydı örneği:

```bash
curl -s -X POST http://localhost:8000/api/v1/connections \
  -H 'Content-Type: application/json' \
  -d '{
    "tenant_code": "ACME",
    "name": "ACME Logo DB",
    "firm_no": "002",
    "period": "01",
    "mssql": {
      "host": "10.0.0.5",
      "port": 1433,
      "database": "LOGO_ACME",
      "username": "logo_ro",
      "password": "secret",
      "driver": "ODBC Driver 17 for SQL Server"
    },
    "logo": {
      "username": "LOGOUSER",
      "password": "logopass",
      "firm_no": "002",
      "period": "01"
    }
  }'

# Sonra sorguları bu firma bağlantısıyla çalıştırın:
curl -s "http://localhost:8000/api/v1/queries/logo-001/run?firm_no=002&period=01" \
  -H 'X-Tenant-Code: ACME'
```

Health: `http://localhost:<PORT>/api/v1/health`

Gateway (repo kök `.env`):

```env
EXFIN_API_URL=http://host.docker.internal:8000
VITE_EXFIN_API_URL=http://localhost:8000
```

## Sorgu havuzu (pool)

Dosyalar: `config/queries/pool_*.yaml` — attribution: `config/queries/SOURCES.md`  
(Tablo adları: [ugurozpinar/Logo Tablo Açıklamaları](https://github.com/ugurozpinar/Logo/blob/master/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/README.md))

| Method | Path | Açıklama |
|--------|------|----------|
| GET | `/api/v1/queries` | Havuzu listele |
| GET | `/api/v1/queries/pool` | Aynı (alias) |
| GET | `/api/v1/queries/{id}` | Tek kayıt |
| GET | `/api/v1/queries/{id}/run?firm_no=&period=&date_from=&date_to=` | MSSQL çalıştır |
| POST | `/api/v1/queries/{id}/run` | Body: firm_no, period, date_from/to |
| POST | `/api/v1/database/execute` | Ham SQL (MSSQL) |
| POST | `/api/v1/logo/object/generate-query` | Şablon üret (varsayılan Object yok) |

Tenant header’ları: `X-Tenant-Code` / `X-Firm-Code`, `X-Firm-No`, `X-Period` —
havuz `/run` ve `database/execute` **çözülen firma MSSQL** bağlantısını kullanır.

## Logo Object (opsiyonel, nadir)

```env
LOGO_OBJECT_ENABLED=false          # önerilen
LOGO_OBJECT_WRITE_ENABLED=false    # Yazma: Object (opsiyonel)
LOGO_OBJECT_READ_VIA_OBJECT=false  # Object ile okuma (önerilmez)
LOGO_OBJECT_IDLE_POLICY=serialize  # serialize | reject | queue
LOGO_OBJECT_MAX_CONCURRENT=1       # tek yazma varsayılan
# LOGO_OBJECT_WRITE_QUEUE=exfin.object.writes
# LOGO_OBJECT_DLL_PATH=C:\LOGO\TIGERWINGS\LOBJECTS.dll
# LOGO_OBJECT_PROGID=UnityObjects.UnityApplication
# LOGO_OBJECT_CUSTOM_METHODS=NewDocument,Post,Apply
```

Python COM bağlantı özeti: `docs/logo-object-python.md`  
(regsvr32 / LOBJECTS.exe /RegServer / 32–64 bit).

### Nasıl açılır

1. WinForms Setup → **3. Object** → `Logo Object etkin` + DLL yolu  
2. **DLL'i kaydet (regsvr32)** (yönetici) → ProgID: `UnityObjects.UnityApplication`  
3. **Yazma: Object (opsiyonel)** tik → `LOGO_OBJECT_WRITE_ENABLED=true`  
4. (Önerilmez) **Object ile okuma** → `LOGO_OBJECT_READ_VIA_OBJECT=true`  
5. Idle: `serialize` + max 1 (veya `queue` + RabbitMQ)  
6. Servisi yeniden başlat; `GET /api/v1/logo/object/status`

**Okuma: MSSQL.** Açıkken bile havuz `/run` Object çağırmaz. Yazma kapalıyken `403`. **MSSQL DML açılmaz.**

| Method | Path | Flag |
|--------|------|------|
| GET | `/api/v1/logo/object/status` | auth |
| GET | `/api/v1/logo/object/schema` | Object DLL catalog (COM yok; NL→SQL birincil değil) |
| POST | `/api/v1/logo/object/documents` | ENABLED + WRITE |
| POST | `/api/v1/logo/object/write-from-query` | ENABLED + WRITE (MSSQL→Object) |
| POST | `/api/v1/logo/object/execute` | ENABLED; okuma opt-in; yazma allowlist |
| POST | `/api/v1/logo/object/generate-query` | şablon (Object yok) |

## Windows Service

```powershell
cd C:\path\to\Exfininsight-main\services\exfin-api
.\scripts\install-windows-service.ps1
# veya: .\scripts\install-windows-service.ps1 -Port 8080
```

## Ana endpoint’ler (özet)

| Method | Path | Açıklama |
|--------|------|----------|
| GET | `/api/v1/health` | Sağlık |
| GET | `/api/v1/host/*` | **Windows host yönetimi** (admin JWT / API_KEY; AUTH_REQUIRED kapalı olsa da kimlik ister) |
| GET/POST | `/api/v1/connections` | **Firma MSSQL/Logo bağlantıları** |
| PUT | `/api/v1/tenants/{code}/connection` | Kod ile bağlantı upsert |
| GET | `/api/v1/companies/companies` | Firmalar |
| POST | `/api/v1/database/execute` | Ham SQL — çözülen firma MSSQL |
| GET | `/api/v1/queries` | **Havuz listesi** |
| GET/POST | `/api/v1/queries/{id}/run` | **Havuzdan çalıştır (firma MSSQL)** |
| GET | `/api/v1/realtime/events` | **SSE** (tenant/firm; mirror yok) |
| POST | `/api/v1/realtime/invalidate` | Cache invalidate + SSE |
| GET/POST | `/api/v1/logo/object/*` | Opsiyonel Object (kapalıysa 501) |
| POST | `/api/v1/logo/object/documents` | Belge yazma (WRITE_ENABLED; MSSQL DML yok) |
| GET | `/metrics` | Prometheus |

## Docker (opsiyonel)

```bash
docker build -t exfin-api .
docker run --env-file .env -e API_PORT=8000 -p 8000:8000 exfin-api
# farklı port: -e API_PORT=8080 -p 8080:8080
```

Logo Object container içinde yok; MSSQL + havuz kullanılır.

## Güvenlik

- `.env` ve `data/firm_connections.json` commit etmeyin.
- MSSQL / Logo şifreleri Fernet ile saklanır; API yanıtlarında `***`.
- Log’larda parola yazılmaz (yalnızca host/database).
- Execute yalnızca SELECT/WITH (DDL/DML engelli).
- Üretimde `ALLOW_ENV_CONNECTION_FALLBACK=false` ve güçlü `CREDENTIALS_ENCRYPTION_KEY` kullanın.
- `/api/v1/host/*` yalnızca admin JWT (Logo ADMIN) veya `API_KEY`. Normal kullanıcı 403. Parola loglanmaz.
- Host işlemleri NSSM `ExfinApi` hesabı **LocalSystem** iken çalışır (oturum, restart, yerel şifre). Kısıtlı hesapta Win32 5/1314.

## Windows host yönetimi

WinForms: Setup sekmesi **6. Sunucu** veya Login → **Sunucu**. Yıkıcı işlemler onay + `confirm=true`.

Bu uçlar WinForms’a gömülü iş kuralı değildir; kimliği doğrulanmış HTTP sözleşmesidir. İleride **ayrı bir mobil uygulama** birden fazla EXFIN API host’unu (`tenant_registry.exfin_api_url` / `PUBLIC_API_URL`) aynı `/api/v1/host/*` yollarıyla yönetebilir. Mobil uygulama bu sürümde yoktur. Her başarılı yanıtta `server` nesnesi vardır: `server_id`, `hostname`, `tenant_code`, `tenant_name`, `api_port`, `public_api_url`.

Kimlik: her host için ayrı admin JWT veya o sunucunun `API_KEY` değeri. Normal kullanıcı 403.

| Method | Path | Açıklama |
|--------|------|----------|
| GET | `/api/v1/host/status` | Platform + yetki notu + `server` kimliği |
| GET | `/api/v1/host/sessions` | Oturumlar (`qwinsta` / WTS) |
| POST | `/api/v1/host/sessions/{id}/disconnect` | Bağlantıyı kes (`confirm=true`; oturum 0 yasak) |
| POST | `/api/v1/host/sessions/{id}/logoff` | Sign out (`confirm=true`) |
| POST | `/api/v1/host/restart` | Windows yeniden başlat (`confirm=true`, `delay_sec`) |
| GET | `/api/v1/host/users` | Yerel Windows kullanıcıları |
| POST | `/api/v1/host/users/{username}/password` | Yerel şifre (`confirm=true`; parola yanıtta yok) |
| GET | `/api/v1/host/programs` | Kurulu programlar (Uninstall 32/64) |
| GET | `/api/v1/host/performance` | CPU, RAM, disk, uptime, üst süreçler |
| GET | `/api/v1/host/services` | Windows servisleri (ad, görünen ad, durum, start type) |
| POST | `/api/v1/host/services/{name}/start` | Servisi başlat |
| POST | `/api/v1/host/services/{name}/stop` | Servisi durdur (`confirm=true`; kritik OS için `confirm_critical=true`) |
| POST | `/api/v1/host/services/{name}/restart` | Servisi yeniden başlat (`confirm=true`) |

`ExfinApi` / `ExfinInsightApi` stop/restart HTTP yanıtından sonra gecikmeli uygulanır. `ExfinApiWorker` ve `ExfinCloudflared` normal restart edilir. Kritik OS servisleri ek onay ister.

Windows dışında bu uçlar 501 döner.
