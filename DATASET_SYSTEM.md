# 📊 EXFIN Insight - Dataset Yönetim Sistemi

## 🎯 Datasets Nedir?

**Dataset**, veri kaynakları (LOGO ERP, NEBIM V3, vs.) ile görselleştirmeler (chart'lar) arasında bir **soyutlama katmanı**dır. Apache Superset'in en önemli özelliklerinden biridir.

### Analoji ile Anlatım:

```
Düşünün ki bir müşteri analizi dashboard'u yapıyorsunuz:

❌ DATASET OLMADAN:
Her chart için ayrı SQL yazmak zorunda kalırsınız:
  - Chart 1: SELECT customer_name, SUM(amount) FROM invoices...
  - Chart 2: SELECT customer_name, COUNT(*) FROM invoices...
  - Chart 3: SELECT customer_name, AVG(amount) FROM invoices...

Problem: 
  - Tekrar tekrar aynı JOIN'ler
  - Her chart'ta SQL yazmak
  - Değişiklik zor (3 yerde güncelleme)
  - Metrics tutarsızlığı

✅ DATASET İLE:
1 kere dataset oluşturursunuz: "customer_sales_analytics"
  - Kolonlar: customer_name, total_revenue, order_count
  - Metrics: SUM(amount), COUNT(*), AVG(amount)

Tüm chart'lar bu dataset'i kullanır:
  - Chart 1: customer_sales_analytics → total_revenue
  - Chart 2: customer_sales_analytics → order_count
  - Chart 3: customer_sales_analytics → avg_order_value

Avantaj:
  ✅ Tek yerden yönetim
  ✅ Tutarlı metrikler
  ✅ Hızlı chart oluşturma
  ✅ Cache'leme
```

---

## 🏗️ Dataset Tipleri

### 1. Physical Dataset (Fiziksel)

Gerçek veritabanı tabloları veya view'ları:

```sql
-- Tablo adı: LG_INVOICE
-- Dataset adı: logo_sales_invoice
-- Doğrudan tabloya bağlı
```

**Kullanım Alanları**:
- Master data tabloları (Müşteriler, Stok Kartları)
- Transactional tablolar (Faturalar, Siparişler)
- ERP sistem tabloları

**Örnek**:
```json
{
  "name": "logo_sales_invoice",
  "type": "physical",
  "database": "LOGO_ERP_PROD",
  "schema": "dbo",
  "table_name": "LG_INVOICE"
}
```

### 2. Virtual Dataset (Sanal)

SQL sorguları ile oluşturulmuş mantıksal dataset'ler:

```sql
-- SQL Query:
SELECT 
  c.CUSTOMER_CODE,
  c.CUSTOMER_NAME,
  COUNT(i.INVOICE_ID) as invoice_count,
  SUM(i.TOTAL_AMOUNT) as total_revenue,
  AVG(i.TOTAL_AMOUNT) as avg_order_value
FROM LG_CUSTOMER c
LEFT JOIN LG_INVOICE i ON c.CUSTOMER_CODE = i.CUSTOMER_CODE
WHERE i.INVOICE_DATE >= DATEADD(YEAR, -1, GETDATE())
GROUP BY c.CUSTOMER_CODE, c.CUSTOMER_NAME
```

**Kullanım Alanları**:
- Kompleks JOIN'ler
- Aggregation'lar
- Business logic
- Hesaplanmış alanlar

**Örnek**:
```json
{
  "name": "customer_analytics_1year",
  "type": "virtual",
  "database": "LOGO_ERP_PROD",
  "sql_query": "SELECT c.CUSTOMER_CODE, ..."
}
```

---

## 📦 Dataset Bileşenleri

### 1. Columns (Kolonlar)

Dataset'teki her kolon için tanımlamalar:

```typescript
interface DatasetColumn {
  name: string;              // Kolon adı (CUSTOMER_CODE)
  type: string;              // Veri tipi (varchar, int, decimal)
  is_dimension: boolean;     // GROUP BY'da kullanılabilir mi?
  is_filterable: boolean;    // Filter olarak kullanılabilir mi?
  description?: string;      // Açıklama
}
```

**Dimension vs Metric**:
- **Dimension**: Kategorik alanlar (Müşteri Adı, Ürün Kategorisi, Tarih)
- **Metric**: Sayısal hesaplamalar (Toplam Ciro, Ortalama Sipariş)

### 2. Metrics (Metrikler)

Hesaplanmış KPI'lar:

```typescript
interface DatasetMetric {
  name: string;              // Metric adı (total_revenue)
  expression: string;        // SQL ifadesi (SUM(TOTAL_AMOUNT))
  description?: string;      // Açıklama
  format?: string;           // Format (currency, number, percent)
}
```

**Örnekler**:
```javascript
{
  name: 'total_revenue',
  expression: 'SUM(TOTAL_AMOUNT)',
  description: 'Toplam ciro (KDV dahil)',
  format: 'currency'
}

{
  name: 'customer_count',
  expression: 'COUNT(DISTINCT CUSTOMER_CODE)',
  format: 'number'
}

{
  name: 'conversion_rate',
  expression: 'SUM(CASE WHEN STATUS = "COMPLETED" THEN 1 ELSE 0 END) / COUNT(*) * 100',
  format: 'percent'
}
```

---

## 🚀 EXFIN Insight'ta Dataset Kullanımı

### Use Case 1: Dashboard Oluşturma

**Senaryo**: Satış dashboard'u oluşturuyorsunuz

**Adım 1: Dataset Oluştur**
```
Dataset: logo_sales_monthly
Type: Virtual
SQL:
  SELECT 
    YEAR(INVOICE_DATE) as year,
    MONTH(INVOICE_DATE) as month,
    CUSTOMER_TYPE,
    SUM(TOTAL_AMOUNT) as revenue,
    COUNT(INVOICE_ID) as invoice_count
  FROM LG_INVOICE
  GROUP BY YEAR(INVOICE_DATE), MONTH(INVOICE_DATE), CUSTOMER_TYPE

Metrics:
  - total_revenue: SUM(revenue)
  - avg_monthly_revenue: AVG(revenue)
  - growth_rate: (SUM(revenue) - LAG(SUM(revenue))) / LAG(SUM(revenue)) * 100
```

**Adım 2: Chart'ları Oluştur**
- **Bar Chart**: `logo_sales_monthly` → X: month, Y: total_revenue
- **Line Chart**: `logo_sales_monthly` → X: month, Y: growth_rate
- **Pie Chart**: `logo_sales_monthly` → Slice: CUSTOMER_TYPE, Value: total_revenue

**Adım 3: Dashboard'a Ekle**
- 3 chart da `logo_sales_monthly` dataset'ini kullanır
- Dataset değişirse (örn: KDV hariç hesaplama), hepsi otomatik güncellenir

---

### Use Case 2: View Library ile Entegrasyon

**Senaryo**: Firmalar arası dataset paylaşımı

```
Firma A:
  - View: custom_inventory_view (stok yaşlandırma analizi)
  - View Library'e kaydet

Firma B:
  - View Library'den indir
  - Otomatik dataset oluştur: "imported_inventory_analysis"
  - Chart'larda kullan
```

**Entegrasyon**:
```typescript
// View Library'den dataset oluştur
async function createDatasetFromView(viewLibraryItem) {
  return {
    name: `imported_${viewLibraryItem.name}`,
    type: 'virtual',
    database: 'CURRENT_CONNECTION',
    sql_query: viewLibraryItem.sql,
    description: `Imported from View Library: ${viewLibraryItem.name}`,
    columns: viewLibraryItem.columns,
    metrics: [], // Kullanıcı sonra ekler
    source: 'view_library',
    source_id: viewLibraryItem.id
  };
}
```

---

## 🎨 Dataset Manager UI

### Ana Ekran

```
┌─────────────────────────────────────────────────────────────┐
│ Dataset Yönetimi                     [İçe Aktar] [Yeni]    │
├─────────────────────────────────────────────────────────────┤
│ 🔍 [Search: logo_sales...           ] [Filter: All Types]  │
├─────────────────────────────────────────────────────────────┤
│ [Total: 12] [Physical: 7] [Virtual: 5] [Certified: 3]      │
├─────────────────────────────────────────────────────────────┤
│ Name                Type      Database     Usage  Actions   │
├─────────────────────────────────────────────────────────────┤
│ 📊 logo_sales_invoice                                       │
│    Physical         LOGO_ERP  45 charts  [👁️ 📋 ✏️ 🗑️]      │
├─────────────────────────────────────────────────────────────┤
│ 🔮 customer_analytics                                       │
│    Virtual          LOGO_ERP  12 charts  [👁️ 📋 ✏️ 🗑️]      │
└─────────────────────────────────────────────────────────────┘
```

### Dataset Detay Dialog

```
┌─────────────────────────────────────────────────────────────┐
│ 📊 logo_sales_invoice                             [Shield]  │
│ Satış faturaları - tüm detayları içerir                     │
├─────────────────────────────────────────────────────────────┤
│ [Kolonlar] [Metrikler] [SQL] [Bilgi]                        │
├─────────────────────────────────────────────────────────────┤
│ Kolonlar (6):                                               │
│   INVOICE_ID       int         [Dimension] [Filterable]     │
│   CUSTOMER_CODE    varchar     [Dimension] [Filterable]     │
│   TOTAL_AMOUNT     decimal     [Metric]    [Filterable]     │
│   INVOICE_DATE     datetime    [Dimension] [Filterable]     │
├─────────────────────────────────────────────────────────────┤
│ Metrikler (3):                                              │
│   total_revenue:  SUM(TOTAL_AMOUNT)       [currency]        │
│   invoice_count:  COUNT(INVOICE_ID)       [number]          │
│   avg_value:      AVG(TOTAL_AMOUNT)       [currency]        │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔧 API Endpoints

### Dataset CRUD

```bash
# List all datasets
GET /make-server-16fff41c/dataset/list
Authorization: Bearer {token}

Response:
{
  "success": true,
  "datasets": [...],
  "total": 12
}

# Get single dataset
GET /make-server-16fff41c/dataset/:id
Authorization: Bearer {token}

Response:
{
  "success": true,
  "dataset": {
    "id": "ds_123",
    "name": "logo_sales_invoice",
    "type": "physical",
    "columns": [...],
    "metrics": [...]
  }
}

# Create dataset
POST /make-server-16fff41c/dataset/create
Authorization: Bearer {token}
Body:
{
  "name": "logo_inventory_items",
  "type": "physical",
  "database": "LOGO_ERP_PROD",
  "schema": "dbo",
  "table_name": "LG_ITEMS"
}

# Update dataset
PUT /make-server-16fff41c/dataset/:id
Authorization: Bearer {token}
Body:
{
  "description": "Updated description",
  "certified": true
}

# Delete dataset
DELETE /make-server-16fff41c/dataset/:id
Authorization: Bearer {token}

# Duplicate dataset
POST /make-server-16fff41c/dataset/:id/duplicate
Authorization: Bearer {token}
```

### Metrics Management

```bash
# Add/Update metric
POST /make-server-16fff41c/dataset/:id/metrics
Authorization: Bearer {token}
Body:
{
  "name": "total_revenue",
  "expression": "SUM(TOTAL_AMOUNT)",
  "description": "Toplam ciro",
  "format": "currency"
}
```

### Dataset Usage

```bash
# Get dataset usage (which charts use it)
GET /make-server-16fff41c/dataset/:id/usage
Authorization: Bearer {token}

Response:
{
  "success": true,
  "usage": {
    "charts": [
      { "id": "chart_1", "name": "Monthly Revenue", "type": "bar" },
      { "id": "chart_2", "name": "Sales Trend", "type": "line" }
    ],
    "dashboards": [
      { "id": "dash_1", "name": "Sales Dashboard" }
    ],
    "totalUsage": 2
  }
}
```

### Preview Data

```bash
# Preview dataset data
POST /make-server-16fff41c/dataset/:id/preview
Authorization: Bearer {token}
Body:
{
  "limit": 100
}

Response:
{
  "success": true,
  "preview": {
    "columns": ["INVOICE_ID", "CUSTOMER_CODE", "TOTAL_AMOUNT"],
    "rows": [
      { "INVOICE_ID": 1, "CUSTOMER_CODE": "C001", "TOTAL_AMOUNT": 1500 },
      { "INVOICE_ID": 2, "CUSTOMER_CODE": "C002", "TOTAL_AMOUNT": 2300 }
    ],
    "rowCount": 100
  }
}
```

---

## 🔗 Chart - Dataset İlişkisi

### Chart Oluşturma Workflow

```typescript
// 1. Dataset seç
const dataset = await fetchDataset('logo_sales_invoice');

// 2. Chart oluştur
const chart = {
  id: 'chart_123',
  name: 'Monthly Revenue',
  type: 'bar',
  dataset_id: dataset.id,
  
  // Visualization config
  config: {
    x_axis: 'INVOICE_DATE',  // Dimension (dataset kolonundan)
    y_axis: 'total_revenue',  // Metric (dataset metriğinden)
    filters: [
      { column: 'CUSTOMER_TYPE', operator: '=', value: 'RETAIL' }
    ],
    groupBy: ['MONTH(INVOICE_DATE)'],
    orderBy: ['INVOICE_DATE ASC']
  }
};

// 3. Dashboard'a ekle
dashboard.charts.push(chart);
```

---

## 💡 Best Practices

### 1. Dataset İsimlendirme

```
❌ Kötü:
  - dataset1
  - view_table
  - temp_data

✅ İyi:
  - logo_sales_invoice
  - nebim_inventory_daily
  - customer_analytics_1year
```

### 2. Virtual Dataset Performans

```sql
-- ❌ Yavaş: Her seferinde hesaplama
SELECT 
  CUSTOMER_CODE,
  SUM(AMOUNT) as total,
  AVG(AMOUNT) as avg,
  COUNT(*) as cnt
FROM HUGE_TABLE
GROUP BY CUSTOMER_CODE

-- ✅ Hızlı: Materialized view kullan
CREATE MATERIALIZED VIEW customer_summary AS
SELECT ...

-- Dataset'te:
{
  "type": "physical",
  "table_name": "customer_summary"
}
```

### 3. Metric Tutarlılığı

```javascript
// ❌ Her chart'ta farklı hesaplama
Chart 1: SUM(TOTAL_AMOUNT)
Chart 2: SUM(NET_AMOUNT)
Chart 3: SUM(GROSS_AMOUNT)

// ✅ Dataset'te standart metrik
Dataset Metrics:
  total_revenue: SUM(TOTAL_AMOUNT) -- KDV dahil
  net_revenue: SUM(NET_AMOUNT)     -- KDV hariç
  gross_revenue: SUM(GROSS_AMOUNT) -- İndirim öncesi
```

### 4. Multi-tenant Security

```typescript
// Her dataset tenant'a ait
{
  "id": "ds_123",
  "name": "logo_sales_invoice",
  "tenant_id": "company_abc",
  "owner_id": "user_456"
}

// API'de tenant kontrolü
app.get('/dataset/:id', async (c) => {
  const dataset = await getDataset(id);
  
  if (dataset.tenant_id !== user.tenant_id) {
    return c.json({ error: 'Unauthorized' }, 403);
  }
  
  return c.json({ dataset });
});
```

---

## 📊 Mevcut Dashboard Yapısı ile Entegrasyon

### Dashboard Tab Yapısı

```typescript
// Mevcut yapınız:
interface Dashboard {
  id: string;
  name: string;
  tabs: Array<{
    id: string;
    name: string;
    charts: Chart[];
  }>;
}

// Dataset entegrasyonu:
interface Chart {
  id: string;
  name: string;
  type: 'bar' | 'line' | 'pie';
  dataset_id: string;  // ✅ Dataset referansı
  config: {
    x_axis: string;    // Dataset kolonu
    y_axis: string;    // Dataset metriği
    filters: Filter[];
  };
}
```

### Row Yapısı ile Entegrasyon

```typescript
// Özel dashboard row'ları
interface DashboardRow {
  id: string;
  height: number;
  charts: Array<{
    chart_id: string;
    width: number; // 12 grid system
    dataset_id: string; // Her chart kendi dataset'ini kullanabilir
  }>;
}

// Örnek:
const salesDashboard = {
  rows: [
    {
      height: 400,
      charts: [
        { 
          chart_id: 'revenue_chart', 
          width: 8, 
          dataset_id: 'logo_sales_invoice' 
        },
        { 
          chart_id: 'customer_count', 
          width: 4, 
          dataset_id: 'logo_customers' 
        }
      ]
    },
    {
      height: 300,
      charts: [
        { 
          chart_id: 'inventory_chart', 
          width: 12, 
          dataset_id: 'logo_inventory_items' 
        }
      ]
    }
  ]
};
```

---

## 🎯 Sonraki Adımlar

### 1. Chart Builder Entegrasyonu

```typescript
// Chart Builder'da dataset seçici ekle
<DatasetSelector 
  onSelect={(dataset) => {
    setAvailableColumns(dataset.columns);
    setAvailableMetrics(dataset.metrics);
  }}
/>

<ColumnSelector 
  columns={availableColumns} 
  metrics={availableMetrics}
  onSelectX={(col) => setXAxis(col)}
  onSelectY={(metric) => setYAxis(metric)}
/>
```

### 2. Logo/NEBIM Hazır Dataset'ler

```typescript
const LOGO_PREBUILT_DATASETS = [
  {
    name: 'logo_sales_invoice',
    description: 'Satış Faturaları',
    table: 'LG_INVOICE',
    metrics: ['total_revenue', 'invoice_count', 'avg_value']
  },
  {
    name: 'logo_inventory',
    description: 'Stok Kartları',
    table: 'LG_ITEMS',
    metrics: ['stock_value', 'item_count', 'avg_unit_price']
  }
  // ... 190+ rapor için dataset'ler
];
```

### 3. Cache & Performance

```typescript
// Dataset sonuçlarını cache'le
const cachedData = await redis.get(`dataset:${datasetId}:preview`);

if (!cachedData) {
  const data = await executeDatasetQuery(dataset);
  await redis.set(`dataset:${datasetId}:preview`, JSON.stringify(data), 3600);
}
```

---

**© 2024 EXFIN Insight - Enterprise BI Platform**
