# Sorgu havuzu — kaynaklar / attribution

## Birincil çalışma modeli

- **Source of truth:** bu dizindeki YAML/JSON + (opsiyonel) Postgres `logo_query_catalog`
- **Çalıştırma:** yalnızca **MSSQL** (+ API query cache)
- **Logo Object:** havuz `/run` yolunda **çağrılmaz**; Object meşgul edilmez
- Object yalnızca `LOGO_OBJECT_ENABLED=true` iken nadir admin (`/logo/object/*`, opsiyonel generate stub)

### Firma / dönem — sabit şablon kuralı

- **Sorgular sabittir:** havuzda firma başına kopya SQL yok; `LG_001_` / `LG_002_` gibi sabit firma numarası yazılmaz.
- **Runtime değişkenler:** yalnızca `{FirmNo}` (ve şablonda varsa `{Period}` / tarih).
- **`/queries/{id}/run`:** `firm_no` / `period` query param, `X-Firm-No` header veya bağlantı/tenant varsayılanından gelir; aynı `sql_template` tüm firmalar için render edilir.
- Kart tabloları dönem bağımsızdır: `LG_{FirmNo}_CLCARD`, `LG_{FirmNo}_ITEMS`, `LG_{FirmNo}_KSCARD`, `LG_{FirmNo}_BNCARD`.
- Hareket / fiş tabloları dönemlidir: `LG_{FirmNo}_{Period}_STLINE`, `LG_{FirmNo}_{Period}_INVOICE`, vb.

## Dış kaynaklar

Tablo adları ve CLFLINE TRCODE/MODULENR eşlemeleri:

- [ugurozpinar/Logo — Tablo Açıklamaları](https://github.com/ugurozpinar/Logo/blob/master/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/README.md)
- Örnek SQL (şablonlaştırıldı): `banka_hareketleri.sql`, `cekler.sql` aynı repoda
- Logo Objects sorgu deseni (admin stub): Unity `NewQuery` + `Statement` + `OpenDirect` / `SQLClause`  
  (Logo Edge / Tiger uyarlama dokümanları — polaris.logo.cloud)

### Eryaz ZEUS (TransferNow dump — LOGO BI şablonları)

- **Kaynak dosya:** `Eryaz/WebHost/ZeusSetupSqlScripts.json` (`ErpTypeCode=LOGO`, Ids **2001–2011**)
- **Ne alındı:** CLIENT / PRODUCT / BARCODE görünüm mantığı; sipariş / fatura / irsaliye başlık–detay SELECT yüzeyleri
- **Ne alınmadı:** NETSIS/NATRA/MIKRO scriptleri; WMS prosedür create; `FN_VirgulAyirici` runtime bağımlılığı; inetpub / appsettings sırları; Telerik/DevExpress/PrinterServices
- **Placeholder dönüşümü:** `LG_{LogoCompany}` → `LG_{FirmNo}`; `LG_{LogoCompany}_{LogoTerm}` → `LG_{FirmNo}_{Period}`
- **Havuz dosyası:** `pool_zeus_logo.yaml` (`logo-040` … `logo-050`)
- **Attribution:** Eryaz ZEUS SQL **şablonları uyarlandı**; tescilli WMS uygulama kodu kopyalanmadı.

### ZEUS_LOGO_TRANSFER XML

- Örnek Object XML: `services/exfin-api/fixtures/logo_object/` (`SALES_INVOICES`, `DAT_LOCAL`, `STORAGE_TRANSFER`)
- Object varsayılan **kapalı**; raporlama birincil yolu MSSQL havuzu.

### LogoPlus / MBT rapor başlıkları

- **Kaynak:** TransferNow `LogoPlus/Design|NewReports|Setup/Design` — **130** `.repx` (57 unique); `.frx`/`.rpt` yok
- **Ne alındı:** dosya adları + XML etiketleri (GenelAnaliz / TahsilatListesi alanları) → MSSQL SELECT şablonları
- **Ne alınmadı:** `MBTReport.exe`, DevExpress DLL, Management.exe, PrinterServices, UserReports Visit.db3, DatabaseConfig.mim / sırlar
- **Havuz dosyası:** `pool_mbt_logoplus.yaml` (`logo-051` … `logo-062`) + mevcut `logo-*` eşlemeleri
- **Seed:** `db/seed/logo_schema/004_mbt_logoplus_query_catalog.sql`
- **Envanter / eşleme:** `report_ideas_logoplus.md` (+ Grafana stub)
- Binary rapor motoru port edilmedi; `/queries/*/run` yalnızca MSSQL.

## Not

`LG_XXX` / `LG_XXX_XX` naming firma ve döneme göre değişir. Şablonlarda `{FirmNo}` ve `{Period}` kullanılır.
Bazı kart tabloları dönem bağımsızdır (`LG_{FirmNo}_ITEMS`, `LG_{FirmNo}_CLCARD`, `LG_{FirmNo}_KSCARD`).

Seed-only senkron: `logo-010`, `logo-013`, `logo-014`, `logo-015`, `logo-017`, `logo-021` YAML havuzunda da yer alır (`pool_stok.yaml` / `pool_fatura_siparis.yaml`).
