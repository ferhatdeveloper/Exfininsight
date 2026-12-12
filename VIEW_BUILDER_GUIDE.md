# 📊 EXFIN Insight - View Builder & Advanced Report Search Kullanım Kılavuzu

## 🎯 Yeni Özellikler (v25.2.0)

### 1. 🔍 **Canlı Rapor Arama (Live Search)**
### 2. ☑️ **Çoklu Rapor Seçimi ve Sütun Listesi**
### 3. 🗄️ **View Builder - SSMS Stil Görünüm Tasarımcısı**

---

## 🔍 1. Canlı Rapor Arama

### Özellikler

✅ **Debounced Search** - 300ms gecikme ile optimize edilmiş arama  
✅ **Multi-Field Search** - Rapor adı, açıklama, tablo, kategori, kod  
✅ **Real-time Results** - Anlık sonuç güncelleme  
✅ **Result Count** - "X rapor bulundu" bilgisi  
✅ **No Results State** - Sonuç bulunamadığında kullanıcı yönlendirmesi

### Kullanım

```
1. ERP Raporları sekmesine git
2. Üst arama çubuğuna yaz (örn: "cari")
3. 300ms sonra otomatik filtrele
4. Sonuçlar LOGO ve NEBIM arasında filtrelenir
```

### Arama Kapsamı

```javascript
// Arama yapılan alanlar:
- report.name           // "Cari Kart Raporu"
- report.description    // "Cari hesap kartlarının detaylı listesi"
- report.category       // "finance"
- report.table          // "LG_CLCARD"
- report.code           // "REP001"
```

### Örnek Aramalar

| Arama | Bulunan Raporlar |
|-------|------------------|
| `cari` | Tüm cari hesap raporları |
| `finance` | Finans kategorisindeki raporlar |
| `LG_INVOICE` | Fatura tablosu kullanan raporlar |
| `stok analiz` | Stok analizi içeren raporlar |

---

## ☑️ 2. Çoklu Rapor Seçimi

### Aktivasyon

```
Arama çubuğunun sağındaki "Çoklu Seçim" butonuna tıklayın
```

### Özellikler

#### A) Tekli Seçim
- Her rapor kartındaki checkbox'ı tıklayın
- Seçili raporlar mavi/yeşil çerçeveli olur
- Seçim sayısı üstte görünür

#### B) Toplu Seçim
```
"Tümünü Seç" butonu → Görünür tüm raporları seçer
Kategori bazlı filtreleme aktif olabilir
```

#### C) Seçimi Temizle
```
"Temizle" butonu → Tüm seçimleri kaldır
```

### Seçim Toolbar

Raporlar seçildiğinde açılan mavi toolbar:

```
┌─────────────────────────────────────────────────────┐
│ 5 rapor seçildi [Temizle]                          │
│                    [Sütunları Görüntüle] [View Oluştur] │
└─────────────────────────────────────────────────────┘
```

### Sütunları Görüntüle

```
1. En az 1 rapor seç
2. "Sütunları Görüntüle" butonuna tıkla
3. Modal açılır ve ortak sütunlar listelenir
```

#### Sütun Listesi Özellikleri

```
┌───────────────────────────────────────┐
│ Seçili Raporların Sütunları           │
│ 5 rapordan toplanan sütunlar          │
├───────────────────────────────────────┤
│ ☑ LOGICALREF - INT (5 raporda)       │
│ ☑ DATE_ - DATETIME (4 raporda)       │
│ ☑ AMOUNT - DECIMAL (3 raporda)       │
│ ☑ CLIENTREF - INT (2 raporda)        │
│ ☐ DESCRIPTION - VARCHAR (1 raporda)  │
└───────────────────────────────────────┘
```

**Bilgiler**:
- Sütun adı
- Veri tipi
- Kaç raporda geçtiği
- Seçim checkbox'ı

### View Oluştur İş Akışı

```
1. Raporları seç (örn: 3 satış raporu)
2. "View Oluştur" butonuna tıkla
3. View Builder açılır
4. Seçili raporların tabloları otomatik eklenir
5. Join ilişkilerini tanımla
6. Sütunları seç
7. View oluştur
```

---

## 🗄️ 3. View Builder - Görünüm Tasarımcısı

### SSMS Benzeri Deneyim

View Builder, SQL Server Management Studio'daki View Designer'a benzer bir visual interface sağlar.

### Açma Yolları

#### Yol 1: Ana Menüden
```
Dashboard Manager → View Builder sekmesi
```

#### Yol 2: Rapor Seçiminden
```
ERP Raporları → Çoklu Seçim → View Oluştur
```

---

## 📊 View Builder Arayüzü

### 4 Ana Sekme

```
┌─────────────────────────────────────────────────────┐
│ [Tablolar] [Sütunlar] [Join İlişkileri] [SQL Önizleme] │
└─────────────────────────────────────────────────────┘
```

---

## 📋 SEKME 1: Tablolar

### Sol Panel - Kullanılabilir Tablolar

```
┌─────────────────────────────────┐
│ Kullanılabilir Tablolar          │
│ [Tablo ara...]                  │
├─────────────────────────────────┤
│ dbo.LG_INVOICE                  │
│ 8 sütun • 45,230 satır     [+]  │
├─────────────────────────────────┤
│ dbo.LG_CLCARD                   │
│ 7 sütun • 3,420 satır      [+]  │
├─────────────────────────────────┤
│ dbo.LG_ITEMS                    │
│ 7 sütun • 8,750 satır      [+]  │
└─────────────────────────────────┘
```

**Özellikler**:
- Arama fonksiyonu
- Tablo adı ve schema
- Sütun sayısı
- Satır sayısı (mock data)
- Ekleme butonu

### Sağ Panel - Seçili Tablolar

```
┌─────────────────────────────────┐
│ Seçili Tablolar (3)             │
├─────────────────────────────────┤
│ dbo.LG_INVOICE                  │
│ Alias: lg_invoice • 5/8 sütun   │
│                             [🗑] │
├─────────────────────────────────┤
│ dbo.LG_CLCARD                   │
│ Alias: lg_clcard • 3/7 sütun    │
│                             [🗑] │
└─────────────────────────────────┘
```

**Özellikler**:
- Alias gösterimi
- Seçili sütun sayısı
- Silme butonu

---

## 📋 SEKME 2: Sütunlar

Her tablo için ayrı bir card:

```
┌────────────────────────────────────────────────────┐
│ dbo.LG_INVOICE                                     │
│ 5 / 8 sütun seçili          [Tümünü Seç] [Temizle]│
├────────────────────────────────────────────────────┤
│ Seç │ Sütun Adı     │ Tip        │ Nullable │ Key │
├─────┼───────────────┼────────────┼──────────┼─────┤
│ ☑   │ LOGICALREF    │ INT        │ NOT NULL │ PK  │
│ ☑   │ DATE_         │ DATETIME   │ NOT NULL │     │
│ ☑   │ FICHENO       │ VARCHAR(50)│ NOT NULL │     │
│ ☑   │ CLIENTREF     │ INT        │ NOT NULL │ FK  │
│ ☑   │ NETTOTAL      │ DECIMAL    │ NOT NULL │     │
│ ☐   │ GROSSTOTAL    │ DECIMAL    │ NOT NULL │     │
│ ☐   │ DISCRATE      │ DECIMAL    │ NULL     │     │
│ ☐   │ TRCODE        │ SMALLINT   │ NOT NULL │     │
└─────┴───────────────┴────────────┴──────────┴─────┘
```

### Sütun Bilgileri

- **Seç**: Checkbox ile seçim
- **Sütun Adı**: Field adı
- **Tip**: Veri tipi badge
- **Nullable**: NULL/NOT NULL badge
- **Key**: PK (Primary Key) / FK (Foreign Key) badge

### Toplu İşlemler

```
[Tümünü Seç] → Tablonun tüm sütunlarını seç
[Temizle]    → Tablonun tüm seçimlerini kaldır
```

---

## 📋 SEKME 3: Join İlişkileri

### Join Ekleme

```
┌────────────────────────────────────────────────────┐
│ Join İlişkileri              [+ Yeni Join]        │
└────────────────────────────────────────────────────┘
```

### Join Konfigürasyonu

```
┌──────────────────────────────────────────────────────────┐
│ [lg_invoice ▼] [CLIENTREF ▼] [INNER ▼] [LOGICALREF ▼] [lg_clcard ▼] │
│                                                     [🗑] │
├──────────────────────────────────────────────────────────┤
│ lg_invoice.CLIENTREF = lg_clcard.LOGICALREF              │
└──────────────────────────────────────────────────────────┘
```

#### Join Elemanları

1. **Sol Tablo** - Select dropdown
2. **Sol Sütun** - Select dropdown (tablonun sütunları)
3. **Join Tipi** - INNER / LEFT / RIGHT / FULL
4. **Sağ Sütun** - Select dropdown
5. **Sağ Tablo** - Select dropdown
6. **Silme Butonu**

### Join Tipleri

| Join Tipi | Açıklama |
|-----------|----------|
| **INNER** | Her iki tabloda da eşleşen kayıtlar |
| **LEFT**  | Sol tablodaki tüm kayıtlar + sağdaki eşleşenler |
| **RIGHT** | Sağ tablodaki tüm kayıtlar + soldaki eşleşenler |
| **FULL**  | Her iki tablodaki tüm kayıtlar |

### Önizleme

Her join altında SQL benzeri önizleme:

```sql
lg_invoice.CLIENTREF = lg_clcard.LOGICALREF
```

---

## 📋 SEKME 4: SQL Önizleme

```
┌────────────────────────────────────────────┐
│ SQL Önizleme         [Kopyala] [Çalıştır] │
├────────────────────────────────────────────┤
│ CREATE VIEW SalesAnalysis AS               │
│ SELECT                                     │
│   lg_invoice.LOGICALREF,                   │
│   lg_invoice.DATE_,                        │
│   lg_invoice.NETTOTAL,                     │
│   lg_clcard.DEFINITION_,                   │
│   lg_clcard.CITY                           │
│ FROM dbo.LG_INVOICE AS lg_invoice          │
│ INNER JOIN dbo.LG_CLCARD AS lg_clcard      │
│   ON lg_invoice.CLIENTREF = lg_clcard.LOGICALREF │
└────────────────────────────────────────────┘
```

### SQL Yapısı

```sql
CREATE VIEW {ViewName} AS
SELECT
  {alias}.{column1},
  {alias}.{column2},
  ...
FROM {table1} AS {alias1}
{JOIN_TYPE} JOIN {table2} AS {alias2}
  ON {alias1}.{col} = {alias2}.{col}
```

### Butonlar

**Kopyala**:
- SQL'i clipboard'a kopyalar
- Toast notification gösterir

**Çalıştır**:
- View oluşturma simülasyonu (demo mod)
- Production'da gerçek SQL execute edilir
- Success notification

---

## 🎯 Örnek Kullanım Senaryoları

### Senaryo 1: Cari Hesap Raporu Oluşturma

```
Adım 1: Rapor Arama
  → "cari" ara
  → 12 rapor bulundu
  
Adım 2: Raporları Seç
  → Çoklu seçim modu aktif et
  → "Cari Detay Raporu" seç
  → "Cari Hareket Raporu" seç
  → "Cari Bakiye Raporu" seç
  
Adım 3: Sütunları İncele
  → "Sütunları Görüntüle" tıkla
  → Ortak sütunlar: LOGICALREF, CODE, DEFINITION_, BALANCE
  → İhtiyaç olan sütunları seç
  
Adım 4: View Oluştur
  → "View Oluştur" tıkla
  → View Builder açılır
  → Tablolar otomatik eklendi:
    - dbo.LG_CLCARD
    - dbo.LG_CLFICHE
    - dbo.LG_CLFLINE
```

### Senaryo 2: Satış Analiz View'i

```
View Builder → Tablolar Sekmesi

1. Tabloları Ekle:
   - dbo.LG_INVOICE
   - dbo.LG_CLCARD
   - dbo.LG_ITEMS

2. Sütunları Seç:
   LG_INVOICE → DATE_, NETTOTAL, GROSSTOTAL
   LG_CLCARD → DEFINITION_, CITY
   LG_ITEMS → NAME, PRICE

3. Join İlişkileri:
   LG_INVOICE.CLIENTREF = LG_CLCARD.LOGICALREF
   LG_INVOICE.STOCKREF = LG_ITEMS.LOGICALREF

4. SQL Önizleme:
   CREATE VIEW SalesAnalysis AS
   SELECT
     inv.DATE_,
     inv.NETTOTAL,
     cl.DEFINITION_,
     cl.CITY,
     itm.NAME,
     itm.PRICE
   FROM dbo.LG_INVOICE AS inv
   INNER JOIN dbo.LG_CLCARD AS cl
     ON inv.CLIENTREF = cl.LOGICALREF
   INNER JOIN dbo.LG_ITEMS AS itm
     ON inv.STOCKREF = itm.LOGICALREF

5. Çalıştır:
   [Çalıştır] → View oluşturuldu! ✅
```

### Senaryo 3: Stok Hareket Görünümü

```
1. Rapor Arama:
   "stok hareket" → 8 rapor

2. Seçim:
   Çoklu seçim → 3 rapor seç

3. View Builder:
   Tablolar: LG_STLINE, LG_ITEMS, LG_WAREHOUSE
   
4. Sütunlar:
   ☑ LG_STLINE → DATE_, AMOUNT, PRICE, TOTAL
   ☑ LG_ITEMS → CODE, NAME, ONHAND
   ☑ LG_WAREHOUSE → NAME (as WHNAME)

5. Joins:
   LG_STLINE.STOCKREF = LG_ITEMS.LOGICALREF
   LG_STLINE.SOURCEINDEX = LG_WAREHOUSE.NR

6. View Adı: StockMovementView

7. Oluştur → Başarılı!
```

---

## 🔧 Teknik Detaylar

### Debounced Search Implementasyonu

```typescript
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
}

// Kullanım
const debouncedSearch = useDebounce(searchQuery, 300);
```

### Çoklu Seçim State Yönetimi

```typescript
const [selectedReports, setSelectedReports] = useState<Set<string>>(new Set());

// Toggle report selection
const handleToggleReport = (reportId: string) => {
  const newSelection = new Set(selectedReports);
  if (newSelection.has(reportId)) {
    newSelection.delete(reportId);
  } else {
    newSelection.add(reportId);
  }
  setSelectedReports(newSelection);
};
```

### View SQL Generation

```typescript
const generateSQL = () => {
  const selectedColumns: string[] = [];
  
  selectedTables.forEach(table => {
    table.selectedColumns.forEach(colName => {
      selectedColumns.push(`${table.alias}.${colName}`);
    });
  });

  let sql = 'CREATE VIEW ' + viewName + ' AS\n';
  sql += 'SELECT\n';
  sql += '  ' + selectedColumns.join(',\n  ') + '\n';
  sql += 'FROM ' + selectedTables[0].metadata.fullName + ' AS ' + selectedTables[0].alias + '\n';

  joins.forEach(join => {
    sql += `${join.joinType} JOIN ${rightTable.metadata.fullName} AS ${rightTable.alias}\n`;
    sql += `  ON ${leftTable.alias}.${join.leftColumn} = ${rightTable.alias}.${join.rightColumn}\n`;
  });

  return sql;
};
```

---

## 🎨 UI/UX Özellikleri

### Arama Kutusu

```
┌──────────────────────────────────────────┐
│ 🔍 Canlı arama: rapor adı, açıklama... │
│                                      [×] │
└──────────────────────────────────────────┘
  18 rapor bulundu
  Arama: "cari"
```

- Placeholder metni yönlendirici
- Clear (X) butonu
- Sonuç sayısı gösterimi
- Arama terimi vurgulama

### Seçim Modu Görselleri

**Normal Mod**:
```
┌─────────────────────────┐
│ 📄 Cari Kart Raporu    │
│ Cari hesap kartları...  │
│ [Raporu Çalıştır]       │
└─────────────────────────┘
```

**Seçim Modu**:
```
┌─────────────────────────┐
│ ☑ 📄 Cari Kart Raporu  │ ← Mavi çerçeve
│ Cari hesap kartları...  │
│                         │
└─────────────────────────┘
```

### View Builder Renk Kodları

```
┌─────────────────────────────────────┐
│ Tablolar                             │ ← Açık gri
│ [Sütunlar]                           │ ← Devre dışı (gri)
│ [Join İlişkileri]                    │ ← Devre dışı (gri)
│ SQL Önizleme                         │ ← Mavi (aktif)
└─────────────────────────────────────┘
```

- **Aktif sekme**: Mavi
- **Devre dışı**: Gri (koşul: tablo seçili değil)
- **Hover**: Açık mavi
- **Selected**: Koyu mavi

---

## ⚡ Performans İpuçları

### 1. Debounce Süresi

```typescript
// Optimize edilmiş değerler
300ms  → İyi kullanıcı deneyimi (önerilen)
500ms  → Ağır sorgular için
100ms  → Hafif filtreleme için
```

### 2. Sütun Listesi

```typescript
// Sayfalama önerilir (gelecek özellik)
MAX_COLUMNS_PER_PAGE = 50;
```

### 3. Join Limiti

```typescript
// Çok fazla join performansı düşürür
MAX_JOINS = 10;  // Uyarı ver
RECOMMENDED_JOINS = 3-5;
```

---

## 🚀 Gelecek Özellikler (Roadmap)

### v25.3.0

- [ ] **Saved Views**: Oluşturulan viewleri kaydet
- [ ] **View Templates**: Önceden tanımlı view şablonları
- [ ] **Auto Join Detection**: PK-FK ilişkilerini otomatik tespit
- [ ] **Visual Join Diagram**: ER diagram benzeri görsel
- [ ] **WHERE Clause Builder**: Visual filtre oluşturma
- [ ] **ORDER BY / GROUP BY**: Sıralama ve gruplama desteği
- [ ] **View Preview**: View sonuçlarını önizleme (ilk 100 satır)

### v25.4.0

- [ ] **Materialized Views**: Performanslı view tipleri
- [ ] **Index Recommendations**: Otomatik index önerileri
- [ ] **Query Optimization**: SQL optimizasyon ipuçları
- [ ] **Collaboration**: Ekip ile view paylaşımı
- [ ] **Version Control**: View değişiklik geçmişi

---

## 📝 Best Practices

### ✅ Yapın

1. **Anlamlı View İsimleri**
   ```
   ✅ SalesAnalysisWithCustomerDetails
   ❌ View1
   ```

2. **Sınırlı Sütun Seçimi**
   ```
   ✅ 10-15 sütun seç
   ❌ SELECT * kullanma
   ```

3. **İndeksli Sütunlarla Join**
   ```
   ✅ PK-FK ilişkileri kullan
   ❌ Text sütunlarla join yapma
   ```

4. **Alias Kullanımı**
   ```
   ✅ lg_invoice (kısa ve açık)
   ❌ abcdef123 (anlamsız)
   ```

### ❌ Yapmayın

1. **Çok Fazla Join**
   ```
   ❌ 10+ tablo birleştirme → Yavaş
   ✅ 3-5 tablo → Optimal
   ```

2. **Gereksiz Sütunlar**
   ```
   ❌ Tüm sütunları seç
   ✅ Sadece gerekli sütunları seç
   ```

3. **Karmaşık Join Zincirleri**
   ```
   ❌ A→B→C→D→E (uzun zincir)
   ✅ A→B, A→C (star schema)
   ```

---

## 🐛 Sorun Giderme

### Arama Çalışmıyor

**Sorun**: Arama yazdıkça sonuç gelmiyor  
**Çözüm**: 300ms bekleyin (debounce)

### Çoklu Seçim Aktif Olmuyor

**Sorun**: Checkbox görünmüyor  
**Çözüm**: "Çoklu Seçim" butonuna tıklayın

### Sütunlar Sekmesi Devre Dışı

**Sorun**: Sütunlar sekmesine tıklanamıyor  
**Çözüm**: En az 1 tablo ekleyin

### Join Sekmesi Devre Dışı

**Sorun**: Join sekmesine tıklanamıyor  
**Çözüm**: En az 2 tablo ekleyin

### SQL Önizleme Boş

**Sorun**: SQL görünmüyor  
**Çözüm**: 
1. En az 1 tablo ekleyin
2. Sütun seçin (yoksa * kullanılır)
3. View adı girin

---

## 📊 Karşılaştırma Tablosu

| Özellik | Eski Sistem | Yeni Sistem |
|---------|-------------|-------------|
| Arama Hızı | Manuel filtreleme | 300ms debounced |
| Çoklu Seçim | Yok | ✅ Var |
| Sütun Listesi | Yok | ✅ Var |
| View Builder | Yok | ✅ SSMS benzeri |
| Join Yönetimi | SQL yazma | ✅ Visual interface |
| SQL Önizleme | Yok | ✅ Real-time |
| Live Search | ❌ | ✅ |
| Multi-field Search | ❌ | ✅ |

---

## 📞 Destek ve Yardım

### Hata Bildirimi

```
GitHub Issues → [New Issue]
Konu: [View Builder] Join ilişkisi kaydedilmiyor
Açıklama: ...
Screenshot: ...
```

### Özellik İsteği

```
Feature Request Template:
- Özellik Adı
- Use Case
- Örnek Ekran Görüntüsü
- Beklenen Davranış
```

---

## 🎓 Video Tutorials (Planlanan)

1. **Canlı Arama Kullanımı** (2 dk)
2. **Çoklu Rapor Seçimi ve Sütun Analizi** (5 dk)
3. **View Builder ile İlk View'inizi Oluşturun** (10 dk)
4. **Advanced Join Senaryoları** (15 dk)
5. **Production Best Practices** (20 dk)

---

**EXFIN Insight v25.2.0** - Advanced Report Search & View Builder  
*Made with ❤️ by EXFIN Team*  
*© 2025 All Rights Reserved*
