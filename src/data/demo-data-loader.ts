import { Dashboard, ChartConfig } from '@/types/dashboard';
import { Layout } from 'react-grid-layout';

/**
 * Demo Dashboard verileri için mock data generator
 * localStorage'a örnek dashboardlar yükler
 */

// LOGO ERP Demo Dashboard
const logoDemoDashboard: Dashboard = {
  id: 'demo-logo-executive',
  name: '📊 LOGO Yönetici Paneli',
  description: 'Satış, stok ve finans verilerinin toplu görünümü',
  category: 'executive',
  dataSource: 'LOGO',
  isFavorite: true,
  isTemplate: false,
  createdAt: new Date('2025-01-15'),
  updatedAt: new Date('2025-01-22'),
  charts: [
    // KPI Cards
    {
      id: 'kpi-revenue',
      type: 'kpi',
      title: 'Bu Ay Ciro',
      dataSource: 'LOGO ERP',
      query: 'SELECT SUM(NETTOTAL) FROM LG_INVOICE WHERE MONTH(DATE) = MONTH(GETDATE())',
      color: '#10b981',
      data: [{ value: 4850000, change: 15.3 }]
    },
    {
      id: 'kpi-orders',
      type: 'kpi',
      title: 'Sipariş Sayısı',
      dataSource: 'LOGO ERP',
      query: 'SELECT COUNT(*) FROM LG_ORDERS WHERE STATUS = 1',
      color: '#06b6d4',
      data: [{ value: 342, change: 8.7 }]
    },
    {
      id: 'kpi-customers',
      type: 'kpi',
      title: 'Aktif Müşteri',
      dataSource: 'LOGO ERP',
      query: 'SELECT COUNT(DISTINCT CLCARD_REF) FROM LG_INVOICE',
      color: '#8b5cf6',
      data: [{ value: 1247, change: 5.2 }]
    },
    {
      id: 'kpi-stock-value',
      type: 'kpi',
      title: 'Stok Değeri',
      dataSource: 'LOGO ERP',
      query: 'SELECT SUM(ONHAND * PRICE) FROM LG_ITEMS',
      color: '#f59e0b',
      data: [{ value: 3420000, change: -2.4 }]
    },
    // Charts
    {
      id: 'chart-revenue-trend',
      type: 'line',
      title: 'Aylık Ciro Trendi (Son 6 Ay)',
      dataSource: 'LOGO ERP',
      query: 'SELECT MONTH(DATE) AS Month, SUM(NETTOTAL) AS Revenue FROM LG_INVOICE GROUP BY MONTH(DATE)',
      color: '#06b6d4',
      data: [
        { name: 'Ağustos', value: 3850000 },
        { name: 'Eylül', value: 4120000 },
        { name: 'Ekim', value: 4380000 },
        { name: 'Kasım', value: 4550000 },
        { name: 'Aralık', value: 4920000 },
        { name: 'Ocak', value: 4850000 }
      ]
    },
    {
      id: 'chart-top-products',
      type: 'bar',
      title: 'En Çok Satan 10 Ürün',
      dataSource: 'LOGO ERP',
      query: 'SELECT TOP 10 ITEMNAME, SUM(AMOUNT) FROM LG_INVOICE_LINE GROUP BY ITEMNAME',
      color: '#1e3a8a',
      data: [
        { name: 'Ürün A', value: 450000 },
        { name: 'Ürün B', value: 380000 },
        { name: 'Ürün C', value: 320000 },
        { name: 'Ürün D', value: 285000 },
        { name: 'Ürün E', value: 260000 },
        { name: 'Ürün F', value: 235000 },
        { name: 'Ürün G', value: 210000 },
        { name: 'Ürün H', value: 195000 },
        { name: 'Ürün I', value: 175000 },
        { name: 'Ürün J', value: 160000 }
      ]
    },
    {
      id: 'chart-category-dist',
      type: 'pie',
      title: 'Satış Kategori Dağılımı',
      dataSource: 'LOGO ERP',
      query: 'SELECT CATEGORY, SUM(AMOUNT) FROM LG_INVOICE_LINE GROUP BY CATEGORY',
      color: '#8b5cf6',
      data: [
        { name: 'Elektronik', value: 35 },
        { name: 'Tekstil', value: 25 },
        { name: 'Gıda', value: 20 },
        { name: 'Mobilya', value: 12 },
        { name: 'Diğer', value: 8 }
      ]
    },
    {
      id: 'chart-customer-top',
      type: 'bar',
      title: 'En Yüksek Cirolu 5 Müşteri',
      dataSource: 'LOGO ERP',
      query: 'SELECT TOP 5 DEFINITION_, SUM(NETTOTAL) FROM LG_INVOICE GROUP BY DEFINITION_',
      color: '#10b981',
      data: [
        { name: 'ABC Ltd. Şti.', value: 850000 },
        { name: 'XYZ A.Ş.', value: 720000 },
        { name: 'DEF Ticaret', value: 650000 },
        { name: 'GHI Sanayi', value: 580000 },
        { name: 'JKL Dağıtım', value: 520000 }
      ]
    },
    {
      id: 'chart-payment-methods',
      type: 'area',
      title: 'Ödeme Yöntemi Dağılımı',
      dataSource: 'LOGO ERP',
      query: 'SELECT PAYMENTTYPE, COUNT(*) FROM LG_INVOICE GROUP BY PAYMENTTYPE',
      color: '#f59e0b',
      data: [
        { name: 'Nakit', value: 120 },
        { name: 'Kredi Kartı', value: 180 },
        { name: 'Havale/EFT', value: 95 },
        { name: 'Çek', value: 45 },
        { name: 'Açık Hesap', value: 62 }
      ]
    }
  ],
  layouts: [
    // KPI Row
    { i: 'kpi-revenue', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'kpi-orders', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'kpi-customers', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'kpi-stock-value', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    // Charts Row 1
    { i: 'chart-revenue-trend', x: 0, y: 2, w: 8, h: 4, minW: 4, minH: 3 },
    { i: 'chart-category-dist', x: 8, y: 2, w: 4, h: 4, minW: 3, minH: 3 },
    // Charts Row 2
    { i: 'chart-top-products', x: 0, y: 6, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'chart-customer-top', x: 6, y: 6, w: 6, h: 4, minW: 4, minH: 3 },
    // Charts Row 3
    { i: 'chart-payment-methods', x: 0, y: 10, w: 12, h: 3, minW: 6, minH: 3 }
  ]
};

// NEBIM V3 Demo Dashboard
const nebimDemoDashboard: Dashboard = {
  id: 'demo-nebim-retail',
  name: '🛍️ NEBIM Perakende Paneli',
  description: 'Mağaza satışları, stok ve müşteri analizleri',
  category: 'sales',
  dataSource: 'NEBIM',
  isFavorite: false,
  isTemplate: false,
  createdAt: new Date('2025-01-18'),
  updatedAt: new Date('2025-01-22'),
  charts: [
    {
      id: 'nebim-kpi-daily-sales',
      type: 'kpi',
      title: 'Bugünkü Satış',
      dataSource: 'NEBIM V3',
      query: 'SELECT SUM(Amount) FROM SaleTransactions WHERE Date = CAST(GETDATE() AS DATE)',
      color: '#10b981',
      data: [{ value: 58750, change: 12.4 }]
    },
    {
      id: 'nebim-kpi-transactions',
      type: 'kpi',
      title: 'İşlem Sayısı',
      dataSource: 'NEBIM V3',
      query: 'SELECT COUNT(*) FROM SaleTransactions WHERE Date = CAST(GETDATE() AS DATE)',
      color: '#06b6d4',
      data: [{ value: 234, change: 8.1 }]
    },
    {
      id: 'nebim-kpi-avg-basket',
      type: 'kpi',
      title: 'Ortalama Sepet',
      dataSource: 'NEBIM V3',
      query: 'SELECT AVG(Amount) FROM SaleTransactions WHERE Date = CAST(GETDATE() AS DATE)',
      color: '#8b5cf6',
      data: [{ value: 251, change: 3.7 }]
    },
    {
      id: 'nebim-kpi-loyalty',
      type: 'kpi',
      title: 'Sadakat Üyesi',
      dataSource: 'NEBIM V3',
      query: 'SELECT COUNT(*) FROM Customers WHERE LoyaltyCard = 1',
      color: '#f59e0b',
      data: [{ value: 4582, change: 15.8 }]
    },
    {
      id: 'nebim-hourly-sales',
      type: 'line',
      title: 'Saatlik Satış Trendi (Bugün)',
      dataSource: 'NEBIM V3',
      query: 'SELECT DATEPART(HOUR, Time) AS Hour, SUM(Amount) FROM SaleTransactions GROUP BY DATEPART(HOUR, Time)',
      color: '#06b6d4',
      data: [
        { name: '09:00', value: 2100 },
        { name: '10:00', value: 3500 },
        { name: '11:00', value: 4200 },
        { name: '12:00', value: 5800 },
        { name: '13:00', value: 6500 },
        { name: '14:00', value: 7200 },
        { name: '15:00', value: 6800 },
        { name: '16:00', value: 7500 },
        { name: '17:00', value: 8200 },
        { name: '18:00', value: 6900 }
      ]
    },
    {
      id: 'nebim-store-performance',
      type: 'bar',
      title: 'Mağaza Performansı',
      dataSource: 'NEBIM V3',
      query: 'SELECT StoreName, SUM(Amount) FROM SaleTransactions GROUP BY StoreName',
      color: '#1e3a8a',
      data: [
        { name: 'Merkez Mağaza', value: 185000 },
        { name: 'AVM Şubesi', value: 152000 },
        { name: 'Cadde Mağazası', value: 138000 },
        { name: 'Online', value: 125000 },
        { name: 'Outlet', value: 89000 }
      ]
    },
    {
      id: 'nebim-payment-types',
      type: 'pie',
      title: 'Ödeme Türleri',
      dataSource: 'NEBIM V3',
      query: 'SELECT PaymentType, COUNT(*) FROM Payments GROUP BY PaymentType',
      color: '#10b981',
      data: [
        { name: 'Kredi Kartı', value: 45 },
        { name: 'Nakit', value: 30 },
        { name: 'Mobil Ödeme', value: 15 },
        { name: 'Hediye Çeki', value: 7 },
        { name: 'Diğer', value: 3 }
      ]
    },
    {
      id: 'nebim-stock-alerts',
      type: 'bar',
      title: 'Kritik Stok Uyarıları (Mağaza Bazlı)',
      dataSource: 'NEBIM V3',
      query: 'SELECT StoreName, COUNT(*) FROM Inventory WHERE Qty < MinQty GROUP BY StoreName',
      color: '#ef4444',
      data: [
        { name: 'Merkez', value: 23 },
        { name: 'AVM', value: 18 },
        { name: 'Cadde', value: 15 },
        { name: 'Outlet', value: 12 },
        { name: 'Depo', value: 8 }
      ]
    }
  ],
  layouts: [
    // KPI Row
    { i: 'nebim-kpi-daily-sales', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'nebim-kpi-transactions', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'nebim-kpi-avg-basket', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'nebim-kpi-loyalty', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    // Charts
    { i: 'nebim-hourly-sales', x: 0, y: 2, w: 8, h: 4, minW: 4, minH: 3 },
    { i: 'nebim-payment-types', x: 8, y: 2, w: 4, h: 4, minW: 3, minH: 3 },
    { i: 'nebim-store-performance', x: 0, y: 6, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'nebim-stock-alerts', x: 6, y: 6, w: 6, h: 4, minW: 4, minH: 3 }
  ]
};

// Financial Analysis Dashboard
const financeDemoDashboard: Dashboard = {
  id: 'demo-finance-analysis',
  name: '💰 Finans Analiz Paneli',
  description: 'Nakit akışı, karlılık ve finansal oranlar',
  category: 'financial',
  dataSource: 'LOGO',
  isFavorite: true,
  isTemplate: false,
  createdAt: new Date('2025-01-20'),
  updatedAt: new Date('2025-01-22'),
  charts: [
    {
      id: 'fin-kpi-cash',
      type: 'kpi',
      title: 'Kasa/Banka Bakiye',
      dataSource: 'LOGO ERP',
      query: 'SELECT SUM(BALANCE) FROM LG_CASHBANK',
      color: '#10b981',
      data: [{ value: 1850000, change: 7.2 }]
    },
    {
      id: 'fin-kpi-receivables',
      type: 'kpi',
      title: 'Toplam Alacak',
      dataSource: 'LOGO ERP',
      query: 'SELECT SUM(DEBIT) FROM LG_CLCARD WHERE DEBIT > CREDIT',
      color: '#06b6d4',
      data: [{ value: 3420000, change: -5.3 }]
    },
    {
      id: 'fin-kpi-payables',
      type: 'kpi',
      title: 'Toplam Borç',
      dataSource: 'LOGO ERP',
      query: 'SELECT SUM(CREDIT) FROM LG_CLCARD WHERE CREDIT > DEBIT',
      color: '#f59e0b',
      data: [{ value: 2150000, change: 3.8 }]
    },
    {
      id: 'fin-kpi-profit-margin',
      type: 'kpi',
      title: 'Kar Marjı %',
      dataSource: 'LOGO ERP',
      query: 'SELECT (SUM(PROFIT) / SUM(REVENUE)) * 100 FROM LG_INVOICE',
      color: '#8b5cf6',
      data: [{ value: 18.5, change: 2.1 }]
    },
    {
      id: 'fin-cashflow',
      type: 'area',
      title: 'Nakit Akışı Trendi',
      dataSource: 'LOGO ERP',
      query: 'SELECT MONTH(DATE), SUM(AMOUNT) FROM LG_CASHFLOW GROUP BY MONTH(DATE)',
      color: '#10b981',
      data: [
        { name: 'Ağu', value: 450000 },
        { name: 'Eyl', value: 520000 },
        { name: 'Eki', value: 480000 },
        { name: 'Kas', value: 610000 },
        { name: 'Ara', value: 580000 },
        { name: 'Oca', value: 650000 }
      ]
    },
    {
      id: 'fin-aging',
      type: 'bar',
      title: 'Alacak Yaşlandırma',
      dataSource: 'LOGO ERP',
      query: 'SELECT AgeGroup, SUM(Amount) FROM AR_Aging GROUP BY AgeGroup',
      color: '#ef4444',
      data: [
        { name: '0-30 Gün', value: 850000 },
        { name: '31-60 Gün', value: 520000 },
        { name: '61-90 Gün', value: 320000 },
        { name: '91-120 Gün', value: 180000 },
        { name: '120+ Gün', value: 95000 }
      ]
    },
    {
      id: 'fin-expense-breakdown',
      type: 'pie',
      title: 'Gider Dağılımı',
      dataSource: 'LOGO ERP',
      query: 'SELECT ExpenseType, SUM(Amount) FROM LG_EXPENSES GROUP BY ExpenseType',
      color: '#f59e0b',
      data: [
        { name: 'Personel', value: 40 },
        { name: 'Kira', value: 20 },
        { name: 'Pazarlama', value: 15 },
        { name: 'Enerji', value: 12 },
        { name: 'Diğer', value: 13 }
      ]
    }
  ],
  layouts: [
    { i: 'fin-kpi-cash', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'fin-kpi-receivables', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'fin-kpi-payables', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'fin-kpi-profit-margin', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'fin-cashflow', x: 0, y: 2, w: 8, h: 4, minW: 4, minH: 3 },
    { i: 'fin-expense-breakdown', x: 8, y: 2, w: 4, h: 4, minW: 3, minH: 3 },
    { i: 'fin-aging', x: 0, y: 6, w: 12, h: 4, minW: 6, minH: 3 }
  ]
};

// Inventory Management Dashboard
const inventoryDemoDashboard: Dashboard = {
  id: 'demo-inventory',
  name: '📦 Stok Yönetim Paneli',
  description: 'Stok seviyeleri, hareketler ve analizler',
  category: 'inventory',
  dataSource: 'LOGO',
  isFavorite: false,
  isTemplate: false,
  createdAt: new Date('2025-01-19'),
  updatedAt: new Date('2025-01-22'),
  charts: [
    {
      id: 'inv-kpi-total-value',
      type: 'kpi',
      title: 'Toplam Stok Değeri',
      dataSource: 'LOGO ERP',
      query: 'SELECT SUM(ONHAND * PRICE) FROM LG_ITEMS',
      color: '#10b981',
      data: [{ value: 4850000, change: 3.2 }]
    },
    {
      id: 'inv-kpi-sku-count',
      type: 'kpi',
      title: 'Toplam SKU',
      dataSource: 'LOGO ERP',
      query: 'SELECT COUNT(DISTINCT ITEMCODE) FROM LG_ITEMS',
      color: '#06b6d4',
      data: [{ value: 2847, change: 12.5 }]
    },
    {
      id: 'inv-kpi-critical',
      type: 'kpi',
      title: 'Kritik Stok',
      dataSource: 'LOGO ERP',
      query: 'SELECT COUNT(*) FROM LG_ITEMS WHERE ONHAND < MINLEVEL',
      color: '#ef4444',
      data: [{ value: 143, change: -8.4 }]
    },
    {
      id: 'inv-kpi-turnover',
      type: 'kpi',
      title: 'Devir Hızı',
      dataSource: 'LOGO ERP',
      query: 'SELECT AVG(TurnoverRate) FROM LG_ITEMS',
      color: '#8b5cf6',
      data: [{ value: 6.8, change: 5.1 }]
    },
    {
      id: 'inv-category-value',
      type: 'bar',
      title: 'Kategori Bazlı Stok Değeri',
      dataSource: 'LOGO ERP',
      query: 'SELECT CATEGORY, SUM(ONHAND * PRICE) FROM LG_ITEMS GROUP BY CATEGORY',
      color: '#1e3a8a',
      data: [
        { name: 'Hammadde', value: 1850000 },
        { name: 'Yarı Mamul', value: 1250000 },
        { name: 'Mamul', value: 1420000 },
        { name: 'Ticari Mal', value: 330000 }
      ]
    },
    {
      id: 'inv-warehouse-dist',
      type: 'pie',
      title: 'Depo Dağılımı',
      dataSource: 'LOGO ERP',
      query: 'SELECT WAREHOUSENAME, COUNT(*) FROM LG_ITEMS GROUP BY WAREHOUSENAME',
      color: '#8b5cf6',
      data: [
        { name: 'Ana Depo', value: 45 },
        { name: 'Merkez Şube', value: 25 },
        { name: 'Bölge Depo', value: 20 },
        { name: 'Transit', value: 10 }
      ]
    },
    {
      id: 'inv-movement-trend',
      type: 'line',
      title: 'Stok Hareket Trendi',
      dataSource: 'LOGO ERP',
      query: 'SELECT DATE, SUM(IN_QTY) AS In, SUM(OUT_QTY) AS Out FROM LG_STLINE GROUP BY DATE',
      color: '#06b6d4',
      data: [
        { name: 'Ağu', value: 12500 },
        { name: 'Eyl', value: 14200 },
        { name: 'Eki', value: 13800 },
        { name: 'Kas', value: 15600 },
        { name: 'Ara', value: 14900 },
        { name: 'Oca', value: 16200 }
      ]
    },
    {
      id: 'inv-abc-analysis',
      type: 'bar',
      title: 'ABC Analizi',
      dataSource: 'LOGO ERP',
      query: 'SELECT ABCClass, COUNT(*) FROM LG_ITEMS GROUP BY ABCClass',
      color: '#10b981',
      data: [
        { name: 'A Sınıfı (Yüksek)', value: 285 },
        { name: 'B Sınıfı (Orta)', value: 850 },
        { name: 'C Sınıfı (Düşük)', value: 1712 }
      ]
    }
  ],
  layouts: [
    { i: 'inv-kpi-total-value', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'inv-kpi-sku-count', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'inv-kpi-critical', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'inv-kpi-turnover', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
    { i: 'inv-category-value', x: 0, y: 2, w: 6, h: 4, minW: 4, minH: 3 },
    { i: 'inv-warehouse-dist', x: 6, y: 2, w: 6, h: 4, minW: 3, minH: 3 },
    { i: 'inv-movement-trend', x: 0, y: 6, w: 8, h: 4, minW: 4, minH: 3 },
    { i: 'inv-abc-analysis', x: 8, y: 6, w: 4, h: 4, minW: 3, minH: 3 }
  ]
};

/**
 * Demo verileri localStorage'a yükler
 * @returns Yüklenen dashboard sayısı
 */
export function loadDemoData(): number {
  const demoDashboards = [
    logoDemoDashboard,
    nebimDemoDashboard,
    financeDemoDashboard,
    inventoryDemoDashboard
  ];

  // Mevcut dashboardları al
  const existingData = localStorage.getItem('exfin-dashboards');
  let existingDashboards: Dashboard[] = [];

  if (existingData) {
    try {
      existingDashboards = JSON.parse(existingData);
    } catch (e) {
      console.error('Failed to parse existing dashboards', e);
    }
  }

  // Demo dashboardları ekle (duplicate kontrolü)
  const existingIds = new Set(existingDashboards.map(d => d.id));
  const newDashboards = demoDashboards.filter(d => !existingIds.has(d.id));

  if (newDashboards.length > 0) {
    const updated = [...existingDashboards, ...newDashboards];
    localStorage.setItem('exfin-dashboards', JSON.stringify(updated));
    return newDashboards.length;
  }

  return 0;
}

/**
 * Tüm demo verileri siler
 */
export function clearDemoData(): void {
  const demoIds = [
    'demo-logo-executive',
    'demo-nebim-retail',
    'demo-finance-analysis',
    'demo-inventory'
  ];

  const existingData = localStorage.getItem('exfin-dashboards');
  if (existingData) {
    try {
      const dashboards: Dashboard[] = JSON.parse(existingData);
      const filtered = dashboards.filter(d => !demoIds.includes(d.id));
      localStorage.setItem('exfin-dashboards', JSON.stringify(filtered));
    } catch (e) {
      console.error('Failed to clear demo data', e);
    }
  }
}

/**
 * Demo verilerin yüklenip yüklenmediğini kontrol eder
 */
export function isDemoDataLoaded(): boolean {
  const existingData = localStorage.getItem('exfin-dashboards');
  if (!existingData) return false;

  try {
    const dashboards: Dashboard[] = JSON.parse(existingData);
    return dashboards.some(d => d.id.startsWith('demo-'));
  } catch (e) {
    return false;
  }
}

export const demoDashboards = {
  logo: logoDemoDashboard,
  nebim: nebimDemoDashboard,
  finance: financeDemoDashboard,
  inventory: inventoryDemoDashboard
};
