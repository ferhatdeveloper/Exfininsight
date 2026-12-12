# LogoPlus / MBT rapor fikirleri (.repx envanteri → havuz)

Kaynak: TransferNow dump `LogoPlus/` — **130** `.repx` dosya (Design 57 + Setup/Design 49 + NewReports 23 + kök 1); **57 unique** basename.  
`.frx` / `.rpt` **yok**. DevExpress/MBTReport EXE/DLL **port edilmedi** — dosya adı + XML etiketleri (örn. GenelAnaliz, TahsilatListesi).

## Klasörler

| Klasör | Adet | Not |
|--------|------|-----|
| `LogoPlus/Design` | 57 | Birincil dizayn seti (+ görseller) |
| `LogoPlus/Setup/Design` | 49 | Setup kopyası (çoğu Design ile aynı) |
| `LogoPlus/NewReports` | 23 | Güncel/override raporlar |
| `LogoPlus/` (kök) | 1 | `CariHareketListe.repx` |
| `LogoPlus/mbtReport` | — | MBTReport.exe + DevExpress DLL (kopyalanmaz) |
| `LogoPlus/UserReports` | — | Visit.db3 (CRM ziyaret; havuz dışı) |

## Kategori özeti (unique Design)

| Kategori | Adet | Örnek |
|----------|------|--------|
| Cari | 9 | CariExtre, CariBakiyeListe, StokluCariExtre |
| Stok / ambar | 10 | StokBakiye, StokHareketListe, EncokSatilanStok |
| Fatura | 14 | SatisFaturaListesi, AlisFatura, HizmetFaturaListesi |
| Sipariş | 7 | SiparisListesi, BekleyenSiparisler, ORDER |
| İrsaliye | 3 | IrsaliyeListesi, SatisIrsaliye, AlisIrsaliye |
| Kasa | 2 | KasaHareketRapor, NakitTahsilat |
| Çek / tahsilat | 5 | TahsilatListesi, CekTahsilat, MusteriCekSenetListe |
| Analiz | 2 | GenelAnaliz, FisMaliyet |
| Satıcı / ziyaret | 3 | SaticiGunlukRapor, ZiyaretListesi |
| Özel / yazdırma | 2+ | CustomView*, ZETEM*, TestFatura |

## Eşleme tablosu (unique → pool id)

| Rapor (.repx) | Pool id | Tür |
|---------------|---------|-----|
| CariExtre | `logo-003` | mevcut |
| StokluCariExtre | `logo-058` | **yeni MBT** |
| CariBakiyeListe | `logo-002` | mevcut |
| CariHareketListe | `logo-003`, `logo-022` | mevcut |
| HareketGormeyenCariler | `logo-055` | **yeni MBT** |
| EncokSatisYapilanCari | `logo-053` | **yeni MBT** |
| EncokAlimYapilanCari | `logo-054` | **yeni MBT** |
| StokBakiye / StokEnvanter | `logo-007` | mevcut |
| DepodakiUrunler / UrunHangiDepolarda | `logo-007` | mevcut |
| StokHareketListe / StokHareketListe2 | `logo-008` | mevcut |
| HareketGormeyenStoklar | `logo-056` | **yeni MBT** |
| EncokSatilanStok | `logo-051` | **yeni MBT** |
| EncokAlinanStok | `logo-052` | **yeni MBT** |
| AmbarFisi | `logo-023`, `logo-047` | mevcut |
| SatisFaturaListesi / _Ozet | `logo-011`, `logo-045` | mevcut |
| SatisFatura / SALES INVOICE / Prosista / SeriLot / TestFatura | `logo-012`, `logo-046` | yazdırma→detay |
| AlisFaturaListesi / AlisFatura / _Ozet | `logo-016` | mevcut |
| HizmetFaturaListesi / _Ozet | `logo-057` | **yeni MBT** |
| ZETEM INVOICE / PROFORMA | `logo-045` | yazdırma dizaynı |
| SiparisListesi / SatisSiparis / AlisSiparis / ORDER* | `logo-024`, `logo-043` | mevcut |
| BekleyenSiparisler | `logo-050` | mevcut |
| SatisSiparisResimli | `logo-043` / `logo-044` | liste+satır |
| IrsaliyeListesi / SatisIrsaliye / AlisIrsaliye | `logo-047`, `logo-048` | mevcut |
| KasaHareketRapor / NakitTahsilat | `logo-018`, `logo-026` | mevcut |
| TahsilatListesi | `logo-060` | **yeni MBT** |
| TahsilatDizayn / CekTahsilat / SenetTahsilat / KrediKartTahsilat | `logo-028`, `logo-032`, `logo-019` | yazdırma→finans |
| MusteriCekSenetListe | `logo-028` | mevcut |
| GenelAnaliz | `logo-059` | **yeni MBT** |
| FisMaliyet | `logo-062` | **yeni MBT** |
| SaticiGunlukRapor | `logo-061` | **yeni MBT** |
| SaticiRotaRapor | — | rota/CRM; havuzda yok |
| ZiyaretListesi | — | Visit.db3 CRM; havuzda yok |
| CustomView / CustomView1 | — | özel görünüm |
| CariStokTercih | — | tercih/UI; SQL yok |

**Özet:** 57 unique → **48** havuz sorgusuna eşlendi (mevcut + yeni); **9** bilinçli dışı (CRM/özel/UI).  
Yeni şablonlar: `pool_mbt_logoplus.yaml` (`logo-051`…`logo-062`). Postgres seed: `db/seed/logo_schema/004_mbt_logoplus_query_catalog.sql`.

Grafana stub: `grafana/dashboards/exfin-reporting-ideas.json`.
