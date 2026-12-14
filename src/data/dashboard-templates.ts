import { DashboardTemplate } from '@/types/dashboard';
import { operationalDashboardPreset } from '@/data/operational-dashboard-preset';
import { preparedPanelPresets } from '@/data/prepared-panel-presets';

function liveTemplateFromPreset(
  preset: (typeof preparedPanelPresets)[number],
): DashboardTemplate {
  return {
    id: preset.id,
    name: preset.name,
    description: preset.description,
    category: preset.category,
    thumbnail: '',
    dataSource: 'LOGO',
    live: true,
    charts: preset.widgets.map((w) => ({
      id: w.id,
      type:
        w.kind === 'line' || w.kind === 'bar' || w.kind === 'kpi' || w.kind === 'table'
          ? w.kind
          : 'table',
      title: w.title,
      dataSource: `API:${w.queryId}`,
      query: w.queryId,
      apiQueryId: w.queryId,
      color: w.color || '#0f766e',
      data: [],
    })),
    layouts: preset.widgets.map((w, i) => ({
      i: w.id,
      x: (i % 4) * 3,
      y: Math.floor(i / 4) * 3,
      w: w.kind === 'kpi' ? 3 : 6,
      h: w.kind === 'kpi' ? 2 : 4,
    })),
  };
}

// Pre-built dashboard templates for EXFIN Insight
export const dashboardTemplates: DashboardTemplate[] = [
  {
    id: operationalDashboardPreset.id,
    name: operationalDashboardPreset.name,
    description: operationalDashboardPreset.description,
    category: operationalDashboardPreset.category,
    thumbnail: '',
    dataSource: 'LOGO',
    live: true,
    charts: operationalDashboardPreset.widgets.map((w) => ({
      id: w.id,
      type: w.kind === 'line' || w.kind === 'bar' || w.kind === 'kpi' || w.kind === 'table' ? w.kind : 'table',
      title: w.title,
      dataSource: `API:${w.queryId}`,
      query: w.queryId,
      apiQueryId: w.queryId,
      color: w.color || '#0f766e',
      data: [],
    })),
    layouts: operationalDashboardPreset.widgets.map((w, i) => ({
      i: w.id,
      x: (i % 4) * 3,
      y: Math.floor(i / 4) * 3,
      w: w.kind === 'kpi' ? 3 : 6,
      h: w.kind === 'kpi' ? 2 : 4,
    })),
  },
  ...preparedPanelPresets.map(liveTemplateFromPreset),
  {
    id: 'template-executive-overview',
    name: 'Yönetici Özet Dashboard',
    description: 'Satış, stok ve finansal göstergelerin toplu görünümü',
    category: 'Yönetim',
    thumbnail: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=400',
    dataSource: 'LOGO',
    charts: [
      {
        id: 'exec-sales-kpi',
        type: 'kpi',
        title: 'Toplam Satış',
        dataSource: 'LOGO ERP',
        query: 'SELECT SUM(NETTOTAL) FROM LG_INVOICE',
        color: '#10b981',
        data: [{ value: 5450000, change: 12.4 }]
      },
      {
        id: 'exec-profit-kpi',
        type: 'kpi',
        title: 'Net Kar',
        dataSource: 'LOGO ERP',
        query: 'SELECT SUM(PROFIT) FROM LG_INVOICE',
        color: '#06b6d4',
        data: [{ value: 1280000, change: 8.7 }]
      },
      {
        id: 'exec-inventory-kpi',
        type: 'kpi',
        title: 'Stok Değeri',
        dataSource: 'LOGO ERP',
        query: 'SELECT SUM(VALUE) FROM LG_ITEMS',
        color: '#8b5cf6',
        data: [{ value: 3200000, change: -2.3 }]
      },
      {
        id: 'exec-receivables-kpi',
        type: 'kpi',
        title: 'Alacaklar',
        dataSource: 'LOGO ERP',
        query: 'SELECT SUM(DEBIT) FROM LG_CLCARD',
        color: '#f59e0b',
        data: [{ value: 2150000, change: 5.6 }]
      },
      {
        id: 'exec-monthly-trend',
        type: 'line',
        title: 'Aylık Satış Trendi',
        dataSource: 'LOGO ERP',
        query: 'SELECT MONTH, SUM(AMOUNT) FROM LG_INVOICE GROUP BY MONTH',
        color: '#06b6d4',
        data: [
          { name: 'Oca', value: 850000 },
          { name: 'Şub', value: 920000 },
          { name: 'Mar', value: 880000 },
          { name: 'Nis', value: 1050000 },
          { name: 'May', value: 1120000 },
          { name: 'Haz', value: 1080000 },
        ]
      },
      {
        id: 'exec-category-sales',
        type: 'bar',
        title: 'Kategori Satışları',
        dataSource: 'LOGO ERP',
        query: 'SELECT CATEGORY, SUM(AMOUNT) FROM LG_INVOICE_LINE GROUP BY CATEGORY',
        color: '#1e3a8a',
        data: [
          { name: 'Elektronik', value: 450000 },
          { name: 'Tekstil', value: 380000 },
          { name: 'Gıda', value: 520000 },
          { name: 'Mobilya', value: 280000 },
        ]
      },
    ],
    layouts: [
      { i: 'exec-sales-kpi', x: 0, y: 0, w: 3, h: 2 },
      { i: 'exec-profit-kpi', x: 3, y: 0, w: 3, h: 2 },
      { i: 'exec-inventory-kpi', x: 6, y: 0, w: 3, h: 2 },
      { i: 'exec-receivables-kpi', x: 9, y: 0, w: 3, h: 2 },
      { i: 'exec-monthly-trend', x: 0, y: 2, w: 8, h: 4 },
      { i: 'exec-category-sales', x: 8, y: 2, w: 4, h: 4 },
    ]
  },
  {
    id: 'template-sales-performance',
    name: 'Satış Performans Dashboard',
    description: 'Detaylı satış analizi ve performans metrikleri',
    category: 'Satış',
    thumbnail: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400',
    dataSource: 'LOGO',
    charts: [
      {
        id: 'sales-daily',
        type: 'area',
        title: 'Günlük Satış Performansı',
        dataSource: 'LOGO ERP',
        query: 'SELECT DATE, SUM(AMOUNT) FROM LG_INVOICE GROUP BY DATE',
        color: '#06b6d4',
        data: [
          { name: '17/01', value: 45000 },
          { name: '18/01', value: 52000 },
          { name: '19/01', value: 48000 },
          { name: '20/01', value: 55000 },
          { name: '21/01', value: 58000 },
          { name: '22/01', value: 51000 },
        ]
      },
      {
        id: 'sales-rep',
        type: 'bar',
        title: 'Satış Temsilcisi Performansı',
        dataSource: 'LOGO ERP',
        query: 'SELECT SALESMAN, SUM(AMOUNT) FROM LG_INVOICE GROUP BY SALESMAN',
        color: '#1e3a8a',
        data: [
          { name: 'Ahmet Y.', value: 380000 },
          { name: 'Ayşe K.', value: 420000 },
          { name: 'Mehmet S.', value: 350000 },
          { name: 'Fatma D.', value: 310000 },
        ]
      },
      {
        id: 'sales-channel',
        type: 'pie',
        title: 'Satış Kanalı Dağılımı',
        dataSource: 'LOGO ERP',
        query: 'SELECT CHANNEL, SUM(AMOUNT) FROM LG_INVOICE GROUP BY CHANNEL',
        color: '#8b5cf6',
        data: [
          { name: 'Mağaza', value: 45 },
          { name: 'Online', value: 30 },
          { name: 'Toptan', value: 15 },
          { name: 'Bayiler', value: 10 },
        ]
      },
      {
        id: 'sales-target-kpi',
        type: 'kpi',
        title: 'Hedef Gerçekleşme',
        dataSource: 'LOGO ERP',
        query: 'SELECT ACHIEVEMENT_RATE FROM SALES_TARGETS',
        color: '#10b981',
        data: [{ value: 94.5, change: 4.2 }]
      },
    ],
    layouts: [
      { i: 'sales-daily', x: 0, y: 0, w: 8, h: 4 },
      { i: 'sales-target-kpi', x: 8, y: 0, w: 4, h: 2 },
      { i: 'sales-channel', x: 8, y: 2, w: 4, h: 4 },
      { i: 'sales-rep', x: 0, y: 4, w: 8, h: 4 },
    ]
  },
  {
    id: 'template-inventory-control',
    name: 'Stok Kontrol Dashboard',
    description: 'Stok seviyeleri, hareketleri ve kritik stok uyarıları',
    category: 'Stok',
    thumbnail: 'https://images.unsplash.com/photo-1553413077-190dd305871c?w=400',
    dataSource: 'LOGO',
    charts: [
      {
        id: 'inv-levels',
        type: 'bar',
        title: 'Depo Stok Seviyeleri',
        dataSource: 'LOGO ERP',
        query: 'SELECT WAREHOUSE, SUM(QTY) FROM LG_ITEMS GROUP BY WAREHOUSE',
        color: '#1e3a8a',
        data: [
          { name: 'Merkez Depo', value: 12500 },
          { name: 'Bölge Depo 1', value: 8300 },
          { name: 'Bölge Depo 2', value: 6700 },
          { name: 'Transit', value: 2100 },
        ]
      },
      {
        id: 'inv-movement',
        type: 'area',
        title: 'Stok Hareket Trendi',
        dataSource: 'LOGO ERP',
        query: 'SELECT DATE, IN_QTY, OUT_QTY FROM LG_STLINE',
        color: '#06b6d4',
        data: [
          { name: '17/01', value: 450 },
          { name: '18/01', value: 520 },
          { name: '19/01', value: 480 },
          { name: '20/01', value: 590 },
          { name: '21/01', value: 630 },
          { name: '22/01', value: 580 },
        ]
      },
      {
        id: 'inv-critical',
        type: 'kpi',
        title: 'Kritik Stok Ürünleri',
        dataSource: 'LOGO ERP',
        query: 'SELECT COUNT(*) FROM LG_ITEMS WHERE QTY < MIN_QTY',
        color: '#ef4444',
        data: [{ value: 23, change: -15.2 }]
      },
      {
        id: 'inv-turnover',
        type: 'kpi',
        title: 'Stok Devir Hızı',
        dataSource: 'LOGO ERP',
        query: 'SELECT AVG(TURNOVER_RATE) FROM LG_ITEMS',
        color: '#10b981',
        data: [{ value: 8.4, change: 2.1 }]
      },
      {
        id: 'inv-category',
        type: 'pie',
        title: 'Stok Kategori Dağılımı',
        dataSource: 'LOGO ERP',
        query: 'SELECT CATEGORY, COUNT(*) FROM LG_ITEMS GROUP BY CATEGORY',
        color: '#8b5cf6',
        data: [
          { name: 'Hammadde', value: 35 },
          { name: 'Yarı Mamul', value: 25 },
          { name: 'Mamul', value: 30 },
          { name: 'Ticari Mal', value: 10 },
        ]
      },
    ],
    layouts: [
      { i: 'inv-critical', x: 0, y: 0, w: 3, h: 2 },
      { i: 'inv-turnover', x: 3, y: 0, w: 3, h: 2 },
      { i: 'inv-levels', x: 6, y: 0, w: 6, h: 4 },
      { i: 'inv-movement', x: 0, y: 2, w: 6, h: 4 },
      { i: 'inv-category', x: 6, y: 4, w: 6, h: 4 },
    ]
  },
  {
    id: 'template-financial-overview',
    name: 'Finansal Durum Dashboard',
    description: 'Cari hesap, nakit akışı ve finansal sağlık göstergeleri',
    category: 'Finans',
    thumbnail: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?w=400',
    dataSource: 'LOGO',
    charts: [
      {
        id: 'fin-receivables',
        type: 'kpi',
        title: 'Toplam Alacaklar',
        dataSource: 'LOGO ERP',
        query: 'SELECT SUM(DEBIT) FROM LG_CLCARD',
        color: '#06b6d4',
        data: [{ value: 2150000, change: 5.6 }]
      },
      {
        id: 'fin-payables',
        type: 'kpi',
        title: 'Toplam Borçlar',
        dataSource: 'LOGO ERP',
        query: 'SELECT SUM(CREDIT) FROM LG_CLCARD',
        color: '#ef4444',
        data: [{ value: 1680000, change: -3.2 }]
      },
      {
        id: 'fin-cashflow',
        type: 'area',
        title: 'Nakit Akışı',
        dataSource: 'LOGO ERP',
        query: 'SELECT MONTH, CASH_IN, CASH_OUT FROM LG_CASHFLOW',
        color: '#10b981',
        data: [
          { name: 'Oca', value: 450000 },
          { name: 'Şub', value: 520000 },
          { name: 'Mar', value: 480000 },
          { name: 'Nis', value: 590000 },
          { name: 'May', value: 630000 },
          { name: 'Haz', value: 580000 },
        ]
      },
      {
        id: 'fin-aging',
        type: 'bar',
        title: 'Alacak Yaşlandırma',
        dataSource: 'LOGO ERP',
        query: 'SELECT AGE_GROUP, SUM(AMOUNT) FROM AR_AGING',
        color: '#1e3a8a',
        data: [
          { name: '0-30 gün', value: 850000 },
          { name: '31-60 gün', value: 620000 },
          { name: '61-90 gün', value: 420000 },
          { name: '90+ gün', value: 260000 },
        ]
      },
    ],
    layouts: [
      { i: 'fin-receivables', x: 0, y: 0, w: 3, h: 2 },
      { i: 'fin-payables', x: 3, y: 0, w: 3, h: 2 },
      { i: 'fin-cashflow', x: 6, y: 0, w: 6, h: 4 },
      { i: 'fin-aging', x: 0, y: 2, w: 6, h: 4 },
    ]
  },
  {
    id: 'template-nebim-retail',
    name: 'NEBIM Perakende Dashboard',
    description: 'Mağaza satışları, POS işlemleri ve müşteri analizi',
    category: 'Perakende',
    thumbnail: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=400',
    dataSource: 'NEBIM',
    charts: [
      {
        id: 'nebim-store-sales',
        type: 'bar',
        title: 'Mağaza Satışları',
        dataSource: 'NEBIM V3',
        query: 'SELECT Store, SUM(Amount) FROM Sales GROUP BY Store',
        color: '#1e3a8a',
        data: [
          { name: 'Merkez Mağaza', value: 180000 },
          { name: 'AVM Şubesi', value: 150000 },
          { name: 'Online', value: 120000 },
          { name: 'Outlet', value: 85000 },
        ]
      },
      {
        id: 'nebim-daily-trend',
        type: 'line',
        title: 'Günlük Satış Trendi',
        dataSource: 'NEBIM V3',
        query: 'SELECT Date, SUM(Amount) FROM Sales',
        color: '#06b6d4',
        data: [
          { name: '17/01', value: 45000 },
          { name: '18/01', value: 52000 },
          { name: '19/01', value: 48000 },
          { name: '20/01', value: 55000 },
          { name: '21/01', value: 58000 },
          { name: '22/01', value: 51000 },
        ]
      },
      {
        id: 'nebim-today-sales',
        type: 'kpi',
        title: 'Bugün Satış',
        dataSource: 'NEBIM V3',
        query: 'SELECT SUM(Amount) FROM Sales WHERE Date = TODAY',
        color: '#10b981',
        data: [{ value: 51000, change: 7.2 }]
      },
      {
        id: 'nebim-transactions',
        type: 'kpi',
        title: 'Toplam İşlem',
        dataSource: 'NEBIM V3',
        query: 'SELECT COUNT(*) FROM Transactions WHERE Date = TODAY',
        color: '#8b5cf6',
        data: [{ value: 287, change: 12.3 }]
      },
    ],
    layouts: [
      { i: 'nebim-today-sales', x: 0, y: 0, w: 3, h: 2 },
      { i: 'nebim-transactions', x: 3, y: 0, w: 3, h: 2 },
      { i: 'nebim-daily-trend', x: 6, y: 0, w: 6, h: 4 },
      { i: 'nebim-store-sales', x: 0, y: 2, w: 6, h: 4 },
    ]
  },
];
