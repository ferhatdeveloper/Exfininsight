# Analiz rapor fikirleri → sorgu havuzu

Kaynak: saha rapor başlıkları ve Logo ERP standart analiz ihtiyaçları.
Binary rapor motoru port edilmedi; `/queries/*/run` yalnızca MSSQL.

## Eşleme (logo-051…062)

| Konu | Query id |
|------|----------|
| En çok satılan stok | `logo-051` |
| En çok alınan stok | `logo-052` |
| En çok satış cari | `logo-053` |
| En çok alım cari | `logo-054` |
| Hareketsiz cari | `logo-055` |
| Hareketsiz stok | `logo-056` |
| Hizmet fatura | `logo-057` |
| Stoklu cari ekstre | `logo-058` |
| Genel analiz (aylık) | `logo-059` |
| Tahsilat listesi | `logo-060` |
| Tahsilat Raporu (Mind) | `logo-109` |
| Satıcı günlük | `logo-061` |
| Fiş maliyet | `logo-062` |

Havuz: `pool_analiz_raporlari.yaml`. Seed: `db/seed/logo_schema/004_analiz_query_catalog.sql`.
