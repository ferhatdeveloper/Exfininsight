# 🎨 Apache Superset Dashboard Workflow - EXFIN Insight

## 📖 Overview

Bu dokümantasyon, Apache Superset'in **resmi dashboard oluşturma workflow'unu** EXFIN Insight'a nasıl entegre ettiğimizi açıklar.

**Referans**: https://superset.apache.org/docs/using-superset/creating-your-first-dashboard/

---

## 🔄 Superset Workflow (Orijinal)

```
1. Dataset Seç (Explore Data)
   ↓
2. Chart Oluştur (Create Chart)
   ↓
3. Visualization Tipi Seç (Bar, Line, Pie, vs.)
   ↓
4. Metrics & Dimensions Yapılandır
   ↓
5. Filters & Customization
   ↓
6. Chart'ı Kaydet (Save to Dashboard)
   ↓
7. Dashboard Düzenle (Edit Mode)
   ↓
8. Drag-Drop Layout
   ↓
9. Dashboard Publish
```

---

## ✅ EXFIN Insight Implementation

### 1. **Explore Data** 🔍

**Path**: `/explore`  
**Component**: `/src/app/components/explore/ExploreData.tsx`

#### Özellikler:
- ✅ Dataset listesi görüntüleme
- ✅ Search & filter (database, type)
- ✅ Dataset preview (columns, metrics, usage)
- ✅ Certified badge gösterimi
- ✅ Physical vs Virtual dataset ayırımı
- ✅ "Create Chart" butonu

#### UI Yapısı:
```tsx
┌─────────────────────────────────────────────────────────────┐
│ Explore Data                     [Yeni Dataset Oluştur]    │
├─────────────────────────────────────────────────────────────┤
│ 🔍 [Search...           ] [Database: All ▼]                │
├─────────────────────────────────────────────────────────────┤
│ ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│ │ 📊 Dataset 1 │  │ 🔮 Dataset 2 │  │ 📊 Dataset 3 │      │
│ │ Physical     │  │ Virtual      │  │ Physical     │      │
│ │ LOGO_ERP     │  │ LOGO_ERP     │  │ NEBIM_V3     │      │
│ │ 6 cols       │  │ 4 cols       │  │ 8 cols       │      │
│ │ 3 metrics    │  │ 2 metrics    │  │ 4 metrics    │      │
│ │ 45 charts    │  │ 12 charts    │  │ 15 charts    │      │
│ │              │  │              │  │              │      │
│ │ [Create Chart]│ │ [Create Chart]│ │ [Create Chart]│     │
│ └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
```

#### Kullanım:
```typescript
// Dataset seç
handleDatasetSelect(dataset) → Chart Type Picker açılır

// Chart Type seç
handleChartTypeSelect('bar') → ChartBuilder'a navigate

// State:
{
  datasetId: '1',
  datasetName: 'logo_sales_invoice',
  chartType: 'bar',
  columns: [...],
  metrics: [...]
}
```

---

### 2. **Chart Type Picker** 🎨

**Dialog**: Chart Type seçim modal'ı

#### Desteklenen Tipler:
- 📊 **Bar Chart** - Kategori karşılaştırma
- 📈 **Line Chart** - Zaman serisi trendler
- 🥧 **Pie Chart** - Oran gösterimi
- 📋 **Table** - Detaylı veri tablosu
- 📉 **Area Chart** - Kümülatif trendler

#### UI:
```tsx
┌─────────────────────────────────────────────────────────────┐
│ Choose a Visualization Type                                 │
│ Dataset: logo_sales_invoice                                 │
├─────────────────────────────────────────────────────────────┤
│ ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐    │
│ │ 📊       │  │ 📈       │  │ 🥧       │  │ 📋       │    │
│ │ Bar Chart│  │Line Chart│  │Pie Chart │  │  Table   │    │
│ │          │  │          │  │          │  │          │    │
│ │Kategorileri│ │Zaman serisi││ Oranları │ │Detaylı veri│  │
│ │karşılaştır│ │trendleri │  │göstermek │  │görünümü  │    │
│ └──────────┘  └──────────┘  └──────────┘  └──────────┘    │
└─────────────────────────────────────────────────────────────┘
```

---

### 3. **Chart Builder** 🛠️

**Path**: `/chart/create`  
**Component**: `/src/app/components/chart/ChartBuilder.tsx`

#### Layout:
```
┌─────────────────────────────────────────────────────────────┐
│ ← Back  [📊 New Bar Chart] [logo_sales_invoice] [Run][Save]│
├──────────────┬──────────────────────────────────────────────┤
│              │                                              │
│ LEFT PANEL   │        RIGHT PANEL (PREVIEW)                │
│              │                                              │
│ 📊 Dataset   │                                              │
│   - Columns  │          📊 Chart Preview                   │
│   - Metrics  │                                              │
│              │        (Recharts component)                 │
│ 🔧 Query     │                                              │
│   X Axis     │                                              │
│   Y Axis     │                                              │
│   Filters    │                                              │
│   Order By   │                                              │
│   Limit      │                                              │
│              │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

#### Configuration Options:

**X Axis (Dimension)**:
```tsx
<Select>
  {columns.map(col => (
    <SelectItem value={col.name}>
      {col.name} ({col.type})
    </SelectItem>
  ))}
</Select>
```

**Y Axis (Metric)**:
```tsx
<Select>
  {metrics.map(metric => (
    <SelectItem value={metric.name}>
      {metric.name}
      <div>{metric.expression}</div>
    </SelectItem>
  ))}
</Select>
```

**Filters**:
```tsx
[
  {
    column: 'CUSTOMER_TYPE',
    operator: '=',
    value: 'RETAIL'
  },
  {
    column: 'INVOICE_DATE',
    operator: '>',
    value: '2024-01-01'
  }
]
```

#### Actions:

**Run Query**:
```typescript
handleRunQuery() {
  // 1. Validate X/Y axis selected
  // 2. Build SQL query from config
  // 3. Execute via API
  // 4. Update preview with results
  // 5. Render chart (Recharts)
}
```

**Save Chart**:
```typescript
handleSaveChart() {
  // 1. Open save dialog
  // 2. Get chart name
  // 3. Optional: Select dashboard
  // 4. POST /api/charts/create
  // 5. Navigate to dashboard
}
```

---

### 4. **Dashboard Builder** 📊

**Path**: `/dashboard/create`  
**Component**: `/src/app/components/dashboard/DashboardBuilder.tsx`

#### Features:
- ✅ **Tab System** - Multiple tabs per dashboard
- ✅ **Row-based Layout** - Definable row heights
- ✅ **12-Grid System** - Flexible column widths
- ✅ **Drag-Drop** (via @dnd-kit)
- ✅ **Edit/View Mode** toggle
- ✅ **Add Chart** to rows
- ✅ **Remove Chart** from rows

#### Yapı:
```typescript
interface Dashboard {
  id: string;
  name: string;
  tabs: DashboardTab[];
}

interface DashboardTab {
  id: string;
  name: string;
  rows: DashboardRow[];
}

interface DashboardRow {
  id: string;
  height: number; // px
  charts: RowChart[];
}

interface RowChart {
  chart_id: string;
  width: number; // 1-12 grid
}
```

#### UI Layout:
```
┌─────────────────────────────────────────────────────────────┐
│ [New Dashboard Name]            [Edit Mode ▼] [Preview][Save]│
├─────────────────────────────────────────────────────────────┤
│ [Tab 1] [Tab 2] [Tab 3] [+ Add Tab]                        │
├─────────────────────────────────────────────────────────────┤
│ Row 1 (Height: 400px | Grid: 12/12) [Add Chart] [Delete]   │
│ ┌───────────────────┬───────────────────┬───────────────┐   │
│ │ Chart 1 (8 cols)  │ Chart 2 (4 cols)  │               │   │
│ │  📊 Bar Chart     │  📈 Line Chart    │               │   │
│ │                   │                   │               │   │
│ └───────────────────┴───────────────────┘               │   │
├─────────────────────────────────────────────────────────────┤
│ Row 2 (Height: 300px | Grid: 6/12) [Add Chart] [Delete]    │
│ ┌───────────────────────────────────────┐                   │
│ │ Chart 3 (6 cols)                      │                   │
│ │  🥧 Pie Chart                         │                   │
│ │                                       │                   │
│ └───────────────────────────────────────┘                   │
├─────────────────────────────────────────────────────────────┤
│ [+ Add Row]                                                 │
└─────────────────────────────────────────────────────────────┘
```

#### Workflow:

**1. Add Tab**:
```typescript
handleAddTab() {
  const newTab = {
    id: `tab_${Date.now()}`,
    name: 'Tab Name',
    rows: []
  };
  setTabs([...tabs, newTab]);
}
```

**2. Add Row**:
```typescript
handleAddRow() {
  const newRow = {
    id: `row_${Date.now()}`,
    height: 400, // px
    charts: []
  };
  // Add to current tab
}
```

**3. Add Chart to Row**:
```typescript
handleAddChartToRow(chartId, width) {
  // Check if row has space (max 12 grid)
  const usedWidth = row.charts.reduce((sum, c) => sum + c.width, 0);
  if (usedWidth + width > 12) {
    toast.error('Row full');
    return;
  }
  
  // Add chart
  row.charts.push({
    chart_id: chartId,
    width: width // 3, 4, 6, 8, 12 cols
  });
}
```

**4. Grid Widths**:
```
3 cols  = 1/4 width (25%)
4 cols  = 1/3 width (33%)
6 cols  = 1/2 width (50%)
8 cols  = 2/3 width (66%)
12 cols = Full width (100%)
```

**5. Save Dashboard**:
```typescript
handleSaveDashboard() {
  const dashboard = {
    id: `dash_${Date.now()}`,
    name: dashboardName,
    tabs: tabs,
    created_at: new Date().toISOString()
  };
  
  // POST /api/dashboards/create
  await saveDashboard(dashboard);
}
```

---

## 🎯 Complete User Journey

### Scenario: "Aylık Satış Raporu Oluştur"

**Adım 1: Explore Data**
```
1. /explore sayfasına git
2. "logo_sales_invoice" dataset'ini seç
3. "Create Chart" butonuna tıkla
```

**Adım 2: Chart Type Seç**
```
4. Chart Type Picker açılır
5. "Bar Chart" seç
6. ChartBuilder'a yönlendir
```

**Adım 3: Chart Yapılandır**
```
7. X Axis: INVOICE_DATE (MONTH) seç
8. Y Axis: total_revenue (SUM(TOTAL_AMOUNT)) seç
9. Filter ekle: INVOICE_DATE > '2024-01-01'
10. Order By: INVOICE_DATE DESC
11. Limit: 12 (son 12 ay)
```

**Adım 4: Preview & Save**
```
12. "Run Query" → Chart preview görüntülenir
13. "Save" → Chart adı: "Monthly Revenue 2024"
14. Dashboard seç: "Sales Dashboard"
15. Kaydet
```

**Adım 5: Dashboard'da Görüntüle**
```
16. /dashboards → "Sales Dashboard" aç
17. Chart otomatik eklendi
18. Edit Mode → Row yüksekliği ayarla
19. Chart genişliği değiştir (8 cols)
20. Dashboard'u kaydet
```

---

## 📐 Grid System

### 12-Column Layout

```
┌─┬─┬─┬─┬─┬─┬─┬─┬─┬─┬─┬─┐
│1│2│3│4│5│6│7│8│9│10│11│12│
└─┴─┴─┴─┴─┴─┴─┴─┴─┴─┴─┴─┘

3 cols  = ├───┤
4 cols  = ├────┤
6 cols  = ├──────┤
8 cols  = ├────────┤
12 cols = ├────────────┤
```

### Layout Examples:

**Example 1: 2 charts (8+4)**:
```
┌─────────────────┬───────┐
│ Chart A (8 cols)│ Chart │
│                 │ B (4) │
└─────────────────┴───────┘
```

**Example 2: 3 charts (4+4+4)**:
```
┌───────┬───────┬───────┐
│Chart A│Chart B│Chart C│
│ (4)   │ (4)   │ (4)   │
└───────┴───────┴───────┘
```

**Example 3: Mixed (6+3+3)**:
```
┌────────────┬─────┬─────┐
│  Chart A   │Chart│Chart│
│   (6 cols) │ B(3)│ C(3)│
└────────────┴─────┴─────┘
```

---

## 🔧 Technical Implementation

### Dependencies Added:

```json
{
  "react-router-dom": "^7.1.3",
  "@dnd-kit/core": "^6.3.1",
  "@dnd-kit/sortable": "^9.0.0",
  "@dnd-kit/utilities": "^3.2.2"
}
```

### File Structure:

```
/src/app/components/
├── explore/
│   └── ExploreData.tsx        (750 lines)
├── chart/
│   └── ChartBuilder.tsx       (850 lines)
├── dashboard/
│   └── DashboardBuilder.tsx   (650 lines)
└── dataset/
    └── DatasetManager.tsx     (650 lines)
```

### Routing (to be added to App.tsx):

```tsx
import { BrowserRouter, Routes, Route } from 'react-router-dom';

<BrowserRouter>
  <Routes>
    <Route path="/" element={<Dashboard />} />
    <Route path="/explore" element={<ExploreData />} />
    <Route path="/chart/create" element={<ChartBuilder />} />
    <Route path="/dashboard/create" element={<DashboardBuilder />} />
    <Route path="/datasets" element={<DatasetManager />} />
    <Route path="/dashboards" element={<DashboardList />} />
  </Routes>
</BrowserRouter>
```

---

## 🚀 Next Steps

### 1. Routing Integration
- [ ] Add react-router to App.tsx
- [ ] Create navigation menu
- [ ] Add breadcrumbs

### 2. Chart Library Expansion
- [ ] Add more chart types (Scatter, Histogram, Heatmap)
- [ ] Advanced customization (colors, labels, legends)
- [ ] Export functionality (PNG, PDF, CSV)

### 3. Dashboard Features
- [ ] Filter sync across charts
- [ ] Dashboard templates (LOGO/NEBIM pre-built)
- [ ] Refresh intervals
- [ ] Public sharing

### 4. Performance
- [ ] Dataset result caching
- [ ] Chart query optimization
- [ ] Lazy loading for large dashboards

---

## 📚 References

- **Apache Superset Docs**: https://superset.apache.org/docs/
- **Recharts**: https://recharts.org/
- **React Router**: https://reactrouter.com/
- **DnD Kit**: https://dndkit.com/

---

**© 2024 EXFIN Insight - Superset-inspired BI Platform**
