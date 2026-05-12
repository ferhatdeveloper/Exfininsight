# 📊 EXFIN Insight - Dashboard Builder & Pivot Table Kullanım Kılavuzu

## 🎯 Özellikler

### 1. ✨ Demo Verileri Yükleme
**Nerede**: Dashboard Galerisinde (Dashboards tab)

**Nasıl Kullanılır**:
1. "Dashboards" sekmesine gidin
2. Sağ üstte **"Demo Verileri Yükle"** butonuna tıklayın (Sparkles ✨ ikonu)
3. 4 hazır dashboard otomatik olarak yüklenecek:
   - 📊 LOGO Yönetici Paneli
   - 🛍️ NEBIM Perakende Paneli
   - 💰 Finans Analiz Paneli
   - 📦 Stok Yönetim Paneli

**Özellikler**:
- LocalStorage'a kalıcı olarak kaydedilir
- Duplicate kontrolü vardır (aynı demo tekrar yüklenmez)
- 40+ hazır widget içerir
- Gerçekçi ERP verileriyle doldurulmuştur

---

## 🛠️ Dashboard Builder

### Yeni Dashboard Oluşturma

#### 1. Başlangıç
```
Dashboards → "Yeni Dashboard" butonu → Dashboard Builder açılır
```

#### 2. Temel Ayarlar
- **Dashboard Adı**: Üst toolbar'da inline edit
- **Açıklama**: Settings → Açıklama alanı
- **Kategori**: Satış, Stok, Finans, Müşteri, Özel
- **Veri Kaynağı**: LOGO ERP, NEBIM V3, Karma

#### 3. Widget Ekleme

##### A) Standart Widget Ekle
```
Secondary Toolbar → "Widget Ekle" butonu
```

**Widget Tipleri**:
- **KPI Card**: Tek sayı metrik (ciro, müşteri sayısı, vb.)
- **Line Chart**: Trend çizgisi (aylık satış, hareket)
- **Bar Chart**: Çubuk grafik (kategori karşılaştırma)
- **Pie Chart**: Pasta grafik (dağılım yüzdeleri)
- **Area Chart**: Alan grafik (kümülatif görünüm)

##### B) Pivot Table Ekle
```
Secondary Toolbar → "Pivot Table Ekle" butonu
```

**Demo Pivot Table Verisi**:
- Kategori × Ay bazında satış analizi
- Otomatik toplama/ortalama/sayma
- Interaktif sıralama
- CSV export desteği

---

## 📊 Pivot Table Özellikleri

### Yapılandırma

#### 1. Satırlar (Rows)
- Pivot tablonun sol tarafındaki gruplamalar
- Örnek: Kategori, Müşteri, Ürün

#### 2. Sütunlar (Columns)
- Pivot tablonun üst tarafındaki gruplamalar
- Örnek: Ay, Yıl, Bölge

#### 3. Değerler (Values)
- Hesaplanacak numerik alanlar
- Örnek: Tutar, Miktar, Kar

#### 4. Toplama Yöntemi (Aggregation)
```
- Toplam (Sum): Değerleri topla
- Ortalama (Avg): Ortalamasını al
- Sayı (Count): Kayıt sayısını say
- Minimum (Min): En küçük değer
- Maksimum (Max): En büyük değer
```

### Örnek Kullanım

#### Senaryo 1: Aylık Kategori Satışları
```
Satırlar: category (Kategori)
Sütunlar: month (Ay)
Değerler: amount (Tutar)
Toplama: sum (Toplam)

Sonuç:
           Ocak    Şubat   Mart    Toplam
Elektronik 45,000  52,000  48,000  145,000
Tekstil    38,000  41,000  39,000  118,000
Gıda       62,000  68,000  65,000  195,000
───────────────────────────────────────────
Toplam    145,000 161,000 152,000  458,000
```

#### Senaryo 2: Ortalama Sepet Tutarı
```
Satırlar: store (Mağaza)
Sütunlar: payment_type (Ödeme Türü)
Değerler: basket_amount (Sepet Tutarı)
Toplama: avg (Ortalama)
```

### Özellikler

✅ **Interaktif Sıralama**
- Herhangi bir sütun başlığına tıklayın
- Artan/Azalan sıralama toggle

✅ **Genel Toplam**
- Her satır için satır toplamı
- Her sütun için sütun toplamı
- Genel toplam (sağ alt köşe)

✅ **CSV Export**
- "CSV İndir" butonu
- Excel'de açılabilir format
- Türkçe karakter desteği

---

## 🎨 Layout Yönetimi

### Grid Sistemi
- **12 Sütunlu Grid**: Esnek düzenleme
- **80px Satır Yüksekliği**: Standart birim
- **16px Margin**: Widgetlar arası boşluk

### Drag & Drop
```
1. Widget'ın başlığından (drag handle) yakalayın
2. İstenen yere sürükleyin
3. Diğer widgetlar otomatik kayar
```

### Resize
```
1. Widget'ın köşesinden yakalayın
2. Boyutlandırın
3. Minimum boyutlar korunur (minW, minH)
```

### Kilitleme Modu
```
Toolbar → "Kilitli" butonu
- Drag & Drop devre dışı
- Resize devre dışı
- Yanlışlıkla değişiklik önlenir
```

### Önizleme Modu
```
Toolbar → "Önizleme" butonu
- Edit butonları gizlenir
- Temiz görünüm
- Sunum modu
```

---

## 💾 Kaydetme ve Yönetim

### Kaydetme
```
Toolbar → "Kaydet" butonu
- LocalStorage'a kaydedilir
- Otomatik tarih güncelleme
- Dashboard Gallery'de görünür
```

### Dashboard İşlemleri

#### Düzenleme
```
Dashboard Card → ⋮ → "Düzenle"
veya
Dashboard Card'a tıklayın
```

#### Favorilere Ekleme
```
Dashboard Card → ⋮ → "Favorilere Ekle"
- Yıldız ikonu görünür
- "Favoriler" filtresiyle listelenebilir
```

#### Kopyalama
```
Dashboard Card → ⋮ → "Kopyala"
- Aynı widgetlarla yeni dashboard
- İsme "(Kopya)" eklenir
```

#### Silme
```
Dashboard Card → ⋮ → "Sil"
- Kalıcı silme
- Geri alınamaz
```

---

## 📁 Demo Dashboard Detayları

### 1. 📊 LOGO Yönetici Paneli
**Kategori**: Executive  
**Veri Kaynağı**: LOGO ERP  

**İçerik**:
- 4 KPI Card (Ciro, Sipariş, Müşteri, Stok)
- Aylık ciro trendi (Line Chart)
- En çok satan ürünler (Bar Chart)
- Satış kategori dağılımı (Pie Chart)
- Top 5 müşteri (Bar Chart)
- Ödeme yöntemi dağılımı (Area Chart)

**Kullanım**: Genel işletme performansı görünümü

---

### 2. 🛍️ NEBIM Perakende Paneli
**Kategori**: Sales  
**Veri Kaynağı**: NEBIM V3  

**İçerik**:
- 4 KPI Card (Günlük satış, İşlem, Sepet, Sadakat)
- Saatlik satış trendi (Line Chart)
- Mağaza performansı (Bar Chart)
- Ödeme türleri (Pie Chart)
- Kritik stok uyarıları (Bar Chart)

**Kullanım**: Perakende mağaza yönetimi

---

### 3. 💰 Finans Analiz Paneli
**Kategori**: Financial  
**Veri Kaynağı**: LOGO ERP  

**İçerik**:
- 4 KPI Card (Kasa, Alacak, Borç, Kar Marjı)
- Nakit akışı trendi (Area Chart)
- Alacak yaşlandırma (Bar Chart)
- Gider dağılımı (Pie Chart)

**Kullanım**: Finansal sağlık takibi

---

### 4. 📦 Stok Yönetim Paneli
**Kategori**: Inventory  
**Veri Kaynağı**: LOGO ERP  

**İçerik**:
- 4 KPI Card (Stok Değeri, SKU, Kritik Stok, Devir Hızı)
- Kategori bazlı stok değeri (Bar Chart)
- Depo dağılımı (Pie Chart)
- Stok hareket trendi (Line Chart)
- ABC analizi (Bar Chart)

**Kullanım**: Envanter yönetimi ve optimizasyon

---

## 🔧 İleri Seviye Özellikler

### Widget Düzenleme
```
Widget → Edit butonu → ChartEditorPanel
- Başlık değiştirme
- Renk değiştirme
- SQL sorgusu güncelleme
- Veri kaynağı değiştirme
```

### Layout Şablonları (Gelecek Özellik)
- Önceden tanımlı düzenler
- 1-kolona-4-widget
- 2-kolona-6-widget
- 3-kolona-9-widget
- Dashboard-specific layouts

### Tema Desteği (Gelecek Özellik)
- Light/Dark mode
- Özel renk paletleri
- Kurumsal branding

---

## 📊 Veri Akışı

### 1. Mock Data (Şu anki durum)
```javascript
// Demo veriler
data: [
  { name: 'Ocak', value: 45000 },
  { name: 'Şubat', value: 52000 }
]
```

### 2. Gerçek Veri Entegrasyonu (Gelecek)
```javascript
// SQL Sorgusu
query: 'SELECT MONTH, SUM(AMOUNT) FROM LG_INVOICE GROUP BY MONTH'

// API Endpoint
dataSource: '/api/reports/sales-trend'

// Real-time updates
refreshInterval: 30000 // 30 saniye
```

---

## 🎯 Kullanım Senaryoları

### Senaryo 1: Yönetici Özet Raporu
```
1. "Demo Verileri Yükle" ile başlayın
2. "LOGO Yönetici Paneli"ni açın
3. İhtiyaca göre widgetları düzenleyin
4. Kopyalayıp özelleştirin
```

### Senaryo 2: Özel Analiz Paneli
```
1. "Yeni Dashboard" oluşturun
2. KPI Card'lar ekleyin (hedefler)
3. Pivot Table ekleyin (detaylı analiz)
4. Bar/Line chart'larla trendleri gösterin
5. Kaydedin ve takip edin
```

### Senaryo 3: Departman Raporu
```
1. Template dashboard'u kopyalayın
2. İlgili widgetları silin
3. Departman-spesifik widgetlar ekleyin
4. Layout'u optimize edin
5. Favorilere ekleyin
```

---

## 🐛 Sorun Giderme

### Dashboard Görünmüyor
**Çözüm**: LocalStorage'ı kontrol edin
```javascript
// Console'da çalıştırın
localStorage.getItem('exfin-dashboards')
```

### Demo Veriler Yüklenmiyor
**Çözüm**: Sayfa yenilenmiyor olabilir
```
1. "Demo Verileri Yükle" butonuna tıklayın
2. Başarı mesajını bekleyin
3. Sayfa otomatik yenilenecek
```

### Pivot Table Boş Görünüyor
**Çözüm**: PivotConfig eksik olabilir
```javascript
pivotConfig: {
  rows: ['category'],      // Boş olmamalı
  columns: ['month'],      // Boş olmamalı
  values: ['amount'],      // Boş olmamalı
  aggregation: 'sum'       // Geçerli olmalı
}
```

### Layout Bozuk
**Çözüm**: Grid yeniden hesaplanmalı
```
1. Dashboard'u kaydedin
2. Geri çıkın
3. Tekrar açın
```

---

## 📈 Performans İpuçları

### 1. Widget Sayısı
- ✅ Optimal: 6-12 widget
- ⚠️ Dikkat: 12-20 widget
- ❌ Yavaşlama: 20+ widget

### 2. Veri Boyutu
- Pivot Table: Max 1000 satır önerilir
- Chart: Max 100 data point önerilir

### 3. Layout Cache
- Grid hesaplamaları cache'lenir
- Resize sonrası otomatik güncellenir

---

## 🔐 Veri Güvenliği

### LocalStorage
- Max 5-10 MB (browser bağımlı)
- Tarayıcıya özgü (paylaşılmaz)
- Silme: Browser ayarlarından

### Öneri: Backend Entegrasyonu
```
Gelecek özellik:
- Server-side storage
- Kullanıcı bazlı yetkilendirme
- Dashboard paylaşımı
- Version control
```

---

## 🎓 Best Practices

### ✅ Yapın
1. Açıklayıcı dashboard isimleri kullanın
2. Widget başlıklarını anlamlı yapın
3. Renkleri tutarlı seçin (mavi→pozitif, kırmızı→uyarı)
4. KPI'ları üst sırada tutun
5. Detaylı analizleri alta koyun
6. Düzenli aralıklarla kaydedin

### ❌ Yapmayın
1. Çok fazla widget eklemeyin (karışık görünür)
2. Benzer widgetları yan yana koymayın
3. Renkleri rastgele seçmeyin
4. Çok küçük boyutlar kullanmayın (okunamaz)
5. SQL'de SELECT * kullanmayın (yavaş)

---

## 📞 Destek

### Hata Bildirimi
- GitHub Issues
- error.log dosyası ekleyin
- Screenshot paylaşın

### Özellik İsteği
- Detaylı use case açıklayın
- Mockup/wireframe ekleyin
- Benzer örnekler gösterin

---

## 🚀 Yeni Özellikler (Roadmap)

### v25.2.0 (Planlanan)
- [ ] Gerçek veri kaynağı entegrasyonu
- [ ] Advanced pivot table (multi-level grouping)
- [ ] Chart drill-down
- [ ] Export to PDF
- [ ] Email scheduling

### v25.3.0 (Planlanan)
- [ ] Real-time data updates
- [ ] Dashboard versioning
- [ ] Collaborative editing
- [ ] Template marketplace
- [ ] Mobile responsive

---

## 📝 Changelog

### v25.1.0 (22 Ocak 2025)
- ✅ Demo Verileri Yükleme butonu eklendi
- ✅ Pivot Table widget tipi eklendi
- ✅ 4 hazır demo dashboard oluşturuldu
- ✅ Interaktif pivot table özellikleri
- ✅ CSV export desteği
- ✅ Kapsamlı dokümantasyon

---

**EXFIN Insight** - Enterprise BI Platform  
*Made with ❤️ by EXFIN Team*  
*© 2025 All Rights Reserved*
