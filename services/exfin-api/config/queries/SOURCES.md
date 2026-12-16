# Sorgu havuzu — kaynaklar / attribution

## Birincil çalışma modeli

- **Source of truth:** bu dizindeki YAML/JSON + (opsiyonel) Postgres `logo_query_catalog`
- **Uzak senkron (opsiyonel):** private GitHub Contents API — `QUERIES_GITHUB_TOKEN` (gizli PAT, `contents:read`).  
  `POST /api/v1/queries/pool/sync-github` veya `QUERIES_GITHUB_SYNC_ON_START=true`.  
  `pool_nl_saved.yaml` yerel kalır; raw URL kullanılmaz (token log/UI’da gösterilmez).
- **Çalıştırma:** yalnızca **MSSQL** (+ API query cache)
- **Logo Object:** havuz `/run` yolunda **çağrılmaz**; Object meşgul edilmez
- **Okuma = MSSQL** (`LOGO_OBJECT_READ_VIA_OBJECT=false` varsayılan; get_table opt-in)
- **Yazma = Object** (`LOGO_OBJECT_WRITE_ENABLED` + `/documents` veya hibrit `/write-from-query`)
- Idle: `LOGO_OBJECT_IDLE_POLICY` + `LOGO_OBJECT_MAX_CONCURRENT` (varsayılan tek yazma; Rabbit opsiyonel)
- Object yalnızca `LOGO_OBJECT_ENABLED=true` iken nadir admin / yazma (`/logo/object/*`)
- MSSQL DML yok

### Firma / dönem — sabit şablon kuralı

- **Sorgular sabittir:** havuzda firma başına kopya SQL yok; `LG_001_` / `LG_002_` gibi sabit firma numarası yazılmaz.
- **Runtime değişkenler:** yalnızca `{FirmNo}` (ve şablonda varsa `{Period}` / tarih).
- **`/queries/{id}/run`:** `firm_no` / `period` query param, `X-Firm-No` header veya bağlantı/tenant varsayılanından gelir; aynı `sql_template` tüm firmalar için render edilir.
- Kart tabloları dönem bağımsızdır: `LG_{FirmNo}_CLCARD`, `LG_{FirmNo}_ITEMS`, `LG_{FirmNo}_KSCARD`, `LG_{FirmNo}_BNCARD`.
- Hareket / fiş tabloları dönemlidir: `LG_{FirmNo}_{Period}_STLINE`, `LG_{FirmNo}_{Period}_INVOICE`, vb.

## Dış kaynaklar

Tablo adları ve CLFLINE TRCODE/MODULENR eşlemeleri:

- [ugurozpinar/Logo — Tablo Açıklamaları](https://github.com/ugurozpinar/Logo/blob/master/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/README.md)
- **Tam import (script):** `scripts/import_logo_schema_from_github.py` → `db/seed/logo_schema/010_ugurozpinar_full_tables.sql` + `logo_schema_catalog.json` + `clfline_trcode_map.json`
  - Tüm README tablo listesi + açıklamalar; `LG_ITEMS` / `LG_STLINE` tam kolon; diğer tablolarda curated kolon veya `LOGICALREF` stub
  - Attribution: ugurozpinar/Logo (seed başlığında korunur)
- Örnek SQL (şablonlaştırıldı): `banka_hareketleri.sql`, `cekler.sql` aynı repoda
- Logo Objects sorgu deseni (admin stub): Unity `NewQuery` + `Statement` + `OpenDirect` / `SQLClause`  
  (Logo Edge / Tiger uyarlama dokümanları — polaris.logo.cloud)

### Logo Object DLL catalog (yazma şeması — NL→SQL birincil değil)

- **Dosya:** `services/exfin-api/config/object/object_dll_catalog.json` (+ kopya `db/seed/logo_object/`)
- **Üretim:** `scripts/generate_object_dll_catalog.py` (adapter + fixture XML; uydurma yok)
- **API:** `GET /api/v1/logo/object/schema` (COM çağırmaz; Object kapalıyken de okunur)
- **Auth gateway:** `GET /logo/object-schema` — write/hibrit AI context; `POST /ai/nl-to-sql` prompt’una **eklenmez**
- İçerik: document type allowlist, create_document / write-from-query alanları, script stub, get_table opt-in, fixture alan ipuçları

### Logo REST / Tiger REST catalog (ayrı kanal — NL→SQL birincil değil)

- **Dosya:** `services/exfin-api/config/logo-rest/logo_rest_catalog.json` (+ `db/seed/logo_rest/`)
- **Üretim:** `scripts/generate_logo_rest_catalog.py` (Exfin proxy kodu + Polaris auth sample + YK resource map; DTO uydurma yok)
- **API:** `GET /api/v1/logo/rest/schema` · auth `GET /logo/rest-schema`
- **Unknown:** resmi OpenAPI repoda yok; `/S/` legacy bilinmiyor; resource DTO alanları live ExpandLevel gerektirir
- Global Cursor skill: `~/.cursor/skills/logo-erp/SKILL.md` · pointer: `docs/logo-erp-knowledge.md`

### LOGO BI şablonları (sipariş / fatura / irsaliye)

- **Ne alındı:** CLIENT / PRODUCT / BARCODE görünüm mantığı; sipariş / fatura / irsaliye başlık–detay SELECT yüzeyleri
- **Ne alınmadı:** Üçüncü parti WMS prosedür create; runtime UDF bağımlılıkları; harici uygulama sırları
- **Placeholder dönüşümü:** `LG_{LogoCompany}` → `LG_{FirmNo}`; `LG_{LogoCompany}_{LogoTerm}` → `LG_{FirmNo}_{Period}`
- **Havuz dosyası:** `pool_logo_templates.yaml` (`logo-040` … `logo-050`)
- **Attribution:** LOGO MSSQL SELECT şablonları (uyarlanmış)

### Logo Object XML örnekleri

- Örnek Object XML: `services/exfin-api/fixtures/logo_object/` (`SALES_INVOICES`, `DAT_LOCAL`, `STORAGE_TRANSFER`)
- Object varsayılan **kapalı**; raporlama birincil yolu MSSQL havuzu.

### Analiz raporları (logo-051…062)

- **Ne alındı:** operasyonel analiz SELECT şablonları (en çok satılan, hareketsiz, tahsilat, genel analiz, …)
- **Havuz dosyası:** `pool_analiz_raporlari.yaml` (`logo-051` … `logo-062`)
- **Seed:** `db/seed/logo_schema/004_analiz_query_catalog.sql`
- **Envanter / eşleme:** `report_ideas_analiz.md` (+ Grafana stub)
- Binary rapor motoru port edilmedi; `/queries/*/run` yalnızca MSSQL.

### Saha / özel raporlar

- **Havuz dosyası:** `pool_custom_reports.yaml` (`logo-063` … `logo-071`)
- Müşteri SQL dosyalarından genelleştirildi: sabit firma no, test cari/stok filtreleri ve UPDATE scriptleri alınmadı.
- İsimler dosya adına göre değil (örn. “Cari bazlı aylık satış satırları”, “Ambar stok miktar ve değer”).

### Saha Excel paket (logo-089…100)

- **Havuz dosyası:** `pool_saha_excel_reports.yaml`
- Bölgesel satış, plasiyer, banka, borç-alacak, kasa ekstresi, satış kârlılık, stok/müşteri aylık
- **logo-100:** Qlik Kasa Analizi (genel durum) — özel sheet `KasaAnaliziSheet`
- Mind Hub: Satış / Finans / Stok / Plasiyer / Kasa Analizi
- Seed: `db/seed/logo_schema/006_saha_excel_query_catalog.sql`

### Muhasebe / yönetici standart (logo-079…086)

- **Havuz dosyası:** `pool_muhasebe_standart.yaml`
- Mizan, bilanço özeti, gelir tablosu, hesap bakiyesi, dönem karşılaştırma, kasa/çek/banka bakiyeleri
- Şema notu: `EMFLINE` → `DEBIT`/`CREDIT`; `CLFLINE`/`KSLINES`/`BNFLINE` → `SIGN`+`AMOUNT`

### Dönem özeti / dönem sonu (logo-102…108)

- **Havuz dosyası:** `pool_donem_ozet.yaml`
- KDV özeti, KDV hesap (191/391), cari risk aşımı, nakit pozisyon, stok maliyet, muavin özet, kârlılık KPI
- Seed: `db/seed/logo_schema/007_donem_ozet_catalog.sql`
- Para birimi etiketi: IQD / `L_CURRENCYLIST.CURCODE` — TRY etiketi yok
- Hazır paneller: Yönetici özet · Dönem paneli · Cari risk · Nakit · Stok & maliyet · Plasiyer

### Tahsilat Raporu Mind (logo-109)

- **Havuz dosyası:** `pool_tahsilat_raporu.yaml`
- CLFLINE tahsilat (TRCODE 1/3/4/20); SIGN+AMOUNT; TRCURR→L_CURRENCYLIST; CITY→LOCATION
- Mind sheet: müşteri / plasiyer+lokasyon / günlük tablolar + yıl/ay/lokasyon/plasiyer filtre
- Seed: `db/seed/logo_schema/008_tahsilat_query_catalog.sql`
- `logo-060` Tahsilat Listesi CLFLINE + IQD/USD ile güçlendirildi

### Eksik raporlar BLOK B (logo-114…117)

- **Havuz dosyası:** `pool_eksik_raporlar.yaml`
- Vade planı (`L_VADE_PLANI` PAYTRANS), banka mutabakat (`L_BANKA_MUTABAKAT`), iade analiz (`L_IADE_ANALIZ`), ödeme listesi (`L_ODEME_LISTESI` TRCODE 2/21)
- Seed: `db/seed/logo_schema/009_eksik_raporlar_catalog.sql`
- Mind Hub: cari risk / nakit / plasiyer / tahsilat sheet’leri

### Eksik rapor paketi BLOK A (logo-110…113)

- **Havuz dosyası:** `pool_eksik_raporlar_a.yaml` — çek/senet portföy satır detay (`logo-110`), dövizli cari ekstre (`logo-111`), açık sipariş durum (`logo-112`), sipariş→sevk/fatura (`logo-113`). Seed: `009_eksik_raporlar_catalog.sql`. Mind: nakit / cari risk / sipariş. KDV yok; TRY etiketi yok.

### Eksik raporlar BLOK C (logo-118…121)

- **Havuz dosyası:** `pool_eksik_raporlar.yaml`
- Seri/lot (`L_SERI_LOT_STOK`), konsinye (`L_KONSINYE_STOK`), iskonto sapma (`L_ISKONTO_SAPMA`), sayım/transfer (`L_SAYIM_TRANSFER_FARK`)
- Şema notu: `SLTRANS`/`SERILOT`/`SNLOT` seed’de yok → logo-118 `STLINE.SPECODE` best-effort
- Seed: `db/seed/logo_schema/009_eksik_raporlar_catalog.sql`
- Mind Hub: Stok & maliyet sheet’leri (118–121)

### Eksik raporlar BLOK D (logo-122…126)

- **Havuz dosyası:** `pool_eksik_raporlar.yaml`
- Muavin detay (`L_MUAVIN_DETAY`), masraf merkezi özet (`L_MASRAF_MERKEZI_KAR`), dönem kapanış kontrol (`L_DONEM_KAPANIS_KONTROL`), üretim fire/WIP (`L_URETIM_FIRE_WIP`), sabit kıymet 25x (`L_SABIT_KIYMET`)
- KDV (191/391/matrah) yok; `EMFLINE` → `DEBIT`/`CREDIT`
- Şema notu: `DEMIRBAS`/`FAREG`/`POLYMER` seed’de yok → logo-125 `WORKORD`; logo-126 `EMUHACC` 25x
- Seed: `db/seed/logo_schema/009_eksik_raporlar_catalog.sql`
- Mind Hub: Dönem paneli (122/123/124/126) · Üretim (125)

### KDV ek paket (logo-127…129) — sonda

- **Havuz dosyası:** `pool_donem_ozet.yaml` (mevcut 102/103’e ek)
- Satır detay (`L_KDV_SATIR_DETAY`), aylık trend (`L_KDV_AYLIK_TREND`), beyanname kontrol STLINE vs 191/391 (`L_KDV_BEYAN_KONTROL`)
- Seed: `009_eksik_raporlar_catalog.sql`
- Mind Hub: Dönem paneli KDV sheet’leri

## Not

`LG_XXX` / `LG_XXX_XX` naming firma ve döneme göre değişir. Şablonlarda `{FirmNo}` ve `{Period}` kullanılır.
Bazı kart tabloları dönem bağımsızdır (`LG_{FirmNo}_ITEMS`, `LG_{FirmNo}_CLCARD`, `LG_{FirmNo}_KSCARD`).

Seed-only senkron: `logo-010`, `logo-013`, `logo-014`, `logo-015`, `logo-017`, `logo-021` YAML havuzunda da yer alır (`pool_stok.yaml` / `pool_fatura_siparis.yaml`).
