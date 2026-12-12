import { useState } from 'react';
import { ChartWidget } from './ChartWidget';
import { ChartEditorPanel } from './ChartEditorPanel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { useI18n } from '@/i18n';
import { Dashboard, ChartConfig, LayoutItem } from '@/types/dashboard';
import { 
  Database, 
  FolderOpen, 
  Search, 
  Calendar, 
  RefreshCw, 
  Download,
  FileBarChart,
  Users,
  Package,
  ShoppingCart,
  FileText,
  Wallet,
  CreditCard
} from 'lucide-react';
import GridLayout from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { SQLLabEditor } from '@/app/components/sql-lab/SQLLabEditor';
import { DataSourceModal } from '@/app/components/data-sources/DataSourceModal';
import { AIChatPanel } from '@/app/components/ai/AIChatPanel';

interface ReportCategory {
  id: string;
  name: string;
  icon: any;
  reports: Report[];
  expanded?: boolean;
}

interface Report {
  id: string;
  name: string;
  category: string;
  charts: ChartConfig[];
  layouts: LayoutItem[];
}

interface ERPDashboardProps {
  initialDashboard?: Dashboard;
  onBack?: () => void;
  onEdit?: () => void;
}

export function ERPDashboard({ initialDashboard, onBack, onEdit }: ERPDashboardProps = {}) {
  const { t } = useI18n();
  const [isDataSourceModalOpen, setIsDataSourceModalOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isSQLLabOpen, setIsSQLLabOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [selectedChart, setSelectedChart] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<string>('logo-cari-analiz');
  const [selectedDataSource, setSelectedDataSource] = useState<string>('LOGO');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState({ start: '2025-01-01', end: '2025-01-22' });

  // LOGO ERP Raporları
  const logoCategories: ReportCategory[] = [
    {
      id: 'logo-cari',
      name: 'Cari Hesap',
      icon: Users,
      expanded: true,
      reports: [
        {
          id: 'logo-cari-analiz',
          name: 'Cari Hesap Analizi',
          category: 'LOGO - Cari Hesap',
          charts: [
            {
              id: 'cari-bakiye',
              type: 'bar',
              title: 'Cari Hesap Bakiyeleri',
              dataSource: 'LOGO ERP',
              query: 'SELECT DEFINITION_, DEBIT, CREDIT FROM LG_CLCARD',
              color: '#1e3a8a',
              data: [
                { name: 'ABC Ltd', value: 250000 },
                { name: 'XYZ A.Ş', value: 180000 },
                { name: 'DEF Tic', value: 95000 },
                { name: 'GHI San', value: 75000 },
                { name: 'JKL Ltd', value: 45000 },
              ]
            },
            {
              id: 'cari-trend',
              type: 'line',
              title: 'Aylık Cari Hesap Hareketi',
              dataSource: 'LOGO ERP',
              query: 'SELECT MONTH, SUM(AMOUNT) FROM LG_CLFLINE GROUP BY MONTH',
              color: '#06b6d4',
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
              id: 'cari-kpi',
              type: 'kpi',
              title: 'Toplam Alacak',
              dataSource: 'LOGO ERP',
              query: 'SELECT SUM(DEBIT) FROM LG_CLCARD',
              color: '#10b981',
              data: [{ value: 1645000, change: 8.3 }]
            },
          ],
          layouts: [
            { i: 'cari-bakiye', x: 0, y: 0, w: 8, h: 4, minW: 4, minH: 3 },
            { i: 'cari-trend', x: 8, y: 0, w: 4, h: 4, minW: 3, minH: 3 },
            { i: 'cari-kpi', x: 0, y: 4, w: 4, h: 2, minW: 2, minH: 2 },
          ]
        },
        {
          id: 'logo-cari-yaslama',
          name: 'Cari Yaşlandırma Raporu',
          category: 'LOGO - Cari Hesap',
          charts: [],
          layouts: []
        }
      ]
    },
    {
      id: 'logo-stok',
      name: 'Stok Yönetimi',
      icon: Package,
      expanded: false,
      reports: [
        {
          id: 'logo-stok-analiz',
          name: 'Stok Durum Analizi',
          category: 'LOGO - Stok',
          charts: [
            {
              id: 'stok-durum',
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
            {
              id: 'stok-hareket',
              type: 'area',
              title: 'Stok Giriş-Çıkış Hareketi',
              dataSource: 'LOGO ERP',
              query: 'SELECT DATE, IN_QTY, OUT_QTY FROM LG_STLINE',
              color: '#f59e0b',
              data: [
                { name: 'Oca', value: 1200 },
                { name: 'Şub', value: 1450 },
                { name: 'Mar', value: 1350 },
                { name: 'Nis', value: 1600 },
                { name: 'May', value: 1550 },
                { name: 'Haz', value: 1700 },
              ]
            },
            {
              id: 'stok-kpi',
              type: 'kpi',
              title: 'Toplam Stok Değeri',
              dataSource: 'LOGO ERP',
              query: 'SELECT SUM(AMOUNT) FROM LG_ITEMS',
              color: '#ef4444',
              data: [{ value: 2850000, change: 5.2 }]
            },
          ],
          layouts: [
            { i: 'stok-durum', x: 0, y: 0, w: 4, h: 4, minW: 3, minH: 3 },
            { i: 'stok-hareket', x: 4, y: 0, w: 6, h: 4, minW: 4, minH: 3 },
            { i: 'stok-kpi', x: 10, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
          ]
        },
        {
          id: 'logo-stok-devir',
          name: 'Stok Devir Hızı',
          category: 'LOGO - Stok',
          charts: [],
          layouts: []
        }
      ]
    },
    {
      id: 'logo-satis',
      name: 'Satış Raporları',
      icon: ShoppingCart,
      expanded: false,
      reports: [
        {
          id: 'logo-satis-analiz',
          name: 'Satış Analizi',
          category: 'LOGO - Satış',
          charts: [
            {
              id: 'satis-aylik',
              type: 'line',
              title: 'Aylık Satış Trendi',
              dataSource: 'LOGO ERP',
              query: 'SELECT MONTH, SUM(NETTOTAL) FROM LG_INVOICE GROUP BY MONTH',
              color: '#06b6d4',
              data: [
                { name: 'Oca', value: 850000 },
                { name: 'Şub', value: 920000 },
                { name: 'Mar', value: 980000 },
                { name: 'Nis', value: 1050000 },
                { name: 'May', value: 1120000 },
                { name: 'Haz', value: 1080000 },
              ]
            },
            {
              id: 'satis-kategori',
              type: 'bar',
              title: 'Kategori Bazlı Satışlar',
              dataSource: 'LOGO ERP',
              query: 'SELECT CATEGORY, SUM(AMOUNT) FROM LG_INVOICE_LINE',
              color: '#1e3a8a',
              data: [
                { name: 'Elektronik', value: 450000 },
                { name: 'Tekstil', value: 380000 },
                { name: 'Gıda', value: 520000 },
                { name: 'Mobilya', value: 280000 },
                { name: 'Diğer', value: 170000 },
              ]
            },
            {
              id: 'satis-kpi',
              type: 'kpi',
              title: 'Bu Ay Satış',
              dataSource: 'LOGO ERP',
              query: 'SELECT SUM(NETTOTAL) FROM LG_INVOICE WHERE MONTH = 1',
              color: '#10b981',
              data: [{ value: 1080000, change: 12.8 }]
            },
          ],
          layouts: [
            { i: 'satis-aylik', x: 0, y: 0, w: 6, h: 4, minW: 4, minH: 3 },
            { i: 'satis-kategori', x: 6, y: 0, w: 4, h: 4, minW: 3, minH: 3 },
            { i: 'satis-kpi', x: 10, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
          ]
        }
      ]
    },
    {
      id: 'logo-fatura',
      name: 'Fatura İşlemleri',
      icon: FileText,
      expanded: false,
      reports: [
        {
          id: 'logo-fatura-rapor',
          name: 'Fatura Raporu',
          category: 'LOGO - Fatura',
          charts: [],
          layouts: []
        }
      ]
    },
    {
      id: 'logo-kasa',
      name: 'Kasa/Banka',
      icon: Wallet,
      expanded: false,
      reports: [
        {
          id: 'logo-kasa-rapor',
          name: 'Kasa Hareketleri',
          category: 'LOGO - Kasa',
          charts: [],
          layouts: []
        }
      ]
    }
  ];

  // NEBIM V3 Raporları
  const nebimCategories: ReportCategory[] = [
    {
      id: 'nebim-satis',
      name: 'Satış Raporları',
      icon: ShoppingCart,
      expanded: true,
      reports: [
        {
          id: 'nebim-satis-analiz',
          name: 'Satış Performans Analizi',
          category: 'NEBIM V3 - Satış',
          charts: [
            {
              id: 'nebim-gunluk',
              type: 'line',
              title: 'Günlük Satış Trendi',
              dataSource: 'NEBIM V3',
              query: 'SELECT Date, SUM(Amount) FROM SaleTransactions GROUP BY Date',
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
              id: 'nebim-magaza',
              type: 'bar',
              title: 'Mağaza Bazlı Satışlar',
              dataSource: 'NEBIM V3',
              query: 'SELECT StoreName, SUM(Amount) FROM Sales GROUP BY StoreName',
              color: '#1e3a8a',
              data: [
                { name: 'Merkez Mağaza', value: 180000 },
                { name: 'AVM Şubesi', value: 150000 },
                { name: 'Online', value: 120000 },
                { name: 'Outlet', value: 85000 },
              ]
            },
            {
              id: 'nebim-kpi',
              type: 'kpi',
              title: 'Bugün Satış',
              dataSource: 'NEBIM V3',
              query: 'SELECT SUM(Amount) FROM SaleTransactions WHERE Date = TODAY',
              color: '#10b981',
              data: [{ value: 51000, change: 7.2 }]
            },
          ],
          layouts: [
            { i: 'nebim-gunluk', x: 0, y: 0, w: 6, h: 4, minW: 4, minH: 3 },
            { i: 'nebim-magaza', x: 6, y: 0, w: 4, h: 4, minW: 3, minH: 3 },
            { i: 'nebim-kpi', x: 10, y: 0, w: 2, h: 2, minW: 2, minH: 2 },
          ]
        }
      ]
    },
    {
      id: 'nebim-stok',
      name: 'Stok Raporları',
      icon: Package,
      expanded: false,
      reports: [
        {
          id: 'nebim-stok-analiz',
          name: 'Stok Analizi',
          category: 'NEBIM V3 - Stok',
          charts: [
            {
              id: 'nebim-stok-seviye',
              type: 'bar',
              title: 'Mağaza Stok Seviyeleri',
              dataSource: 'NEBIM V3',
              query: 'SELECT Store, StockQty FROM Inventory',
              color: '#8b5cf6',
              data: [
                { name: 'Merkez', value: 5400 },
                { name: 'AVM', value: 3200 },
                { name: 'Outlet', value: 2100 },
                { name: 'Depo', value: 8900 },
              ]
            },
            {
              id: 'nebim-kritik-stok',
              type: 'kpi',
              title: 'Kritik Stok Ürün',
              dataSource: 'NEBIM V3',
              query: 'SELECT COUNT(*) FROM Inventory WHERE Qty < MinQty',
              color: '#ef4444',
              data: [{ value: 23, change: -15.2 }]
            },
          ],
          layouts: [
            { i: 'nebim-stok-seviye', x: 0, y: 0, w: 8, h: 4, minW: 4, minH: 3 },
            { i: 'nebim-kritik-stok', x: 8, y: 0, w: 4, h: 2, minW: 2, minH: 2 },
          ]
        }
      ]
    },
    {
      id: 'nebim-musteri',
      name: 'Müşteri Analizi',
      icon: Users,
      expanded: false,
      reports: [
        {
          id: 'nebim-musteri-analiz',
          name: 'Müşteri Sadakat Analizi',
          category: 'NEBIM V3 - Müşteri',
          charts: [],
          layouts: []
        }
      ]
    },
    {
      id: 'nebim-pos',
      name: 'POS Raporları',
      icon: CreditCard,
      expanded: false,
      reports: [
        {
          id: 'nebim-pos-rapor',
          name: 'POS Hareketleri',
          category: 'NEBIM V3 - POS',
          charts: [],
          layouts: []
        }
      ]
    }
  ];

  const [logoState, setLogoState] = useState(logoCategories);
  const [nebimState, setNebimState] = useState(nebimCategories);

  const currentCategories = selectedDataSource === 'LOGO' ? logoState : nebimState;
  const setCurrentCategories = selectedDataSource === 'LOGO' ? setLogoState : setNebimState;

  const currentReport = [...logoState, ...nebimState]
    .flatMap(cat => cat.reports)
    .find(r => r.id === selectedReport);

  const toggleCategory = (categoryId: string) => {
    setCurrentCategories(cats =>
      cats.map(cat =>
        cat.id === categoryId ? { ...cat, expanded: !cat.expanded } : cat
      )
    );
  };

  const handleEditChart = (chartId: string) => {
    setSelectedChart(chartId);
    setIsEditorOpen(true);
  };

  const handleUpdateChart = (updatedChart: ChartConfig) => {
    // Update chart in current report
  };

  return (
    <div className="bg-slate-50 flex flex-col h-full">
      {/* Show SQL Lab or Dashboard */}
      {isSQLLabOpen ? (
        <div className="flex-1 overflow-hidden">
          <SQLLabEditor />
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Top Filter Bar - with Report Selector */}
          <div className="bg-white border-b border-slate-200">
            <div className="px-6 py-3 flex items-center gap-4">
              {/* Data Source Selector */}
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-muted-foreground" />
                <Select value={selectedDataSource} onValueChange={setSelectedDataSource}>
                  <SelectTrigger className="w-40 h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LOGO">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4" />
                        LOGO ERP
                      </div>
                    </SelectItem>
                    <SelectItem value="NEBIM">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4" />
                        NEBIM V3
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Report Category & Selector */}
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-muted-foreground" />
                <Select 
                  value={selectedReport} 
                  onValueChange={setSelectedReport}
                >
                  <SelectTrigger className="w-80 h-9">
                    <SelectValue placeholder="Rapor seçin..." />
                  </SelectTrigger>
                  <SelectContent>
                    {currentCategories.map((category) => (
                      <div key={category.id}>
                        <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground bg-slate-50 flex items-center gap-2">
                          <category.icon className="w-3.5 h-3.5" />
                          {category.name}
                        </div>
                        {category.reports.map((report) => (
                          <SelectItem key={report.id} value={report.id}>
                            <div className="flex items-center gap-2">
                              <FileBarChart className="w-3.5 h-3.5" />
                              {report.name}
                            </div>
                          </SelectItem>
                        ))}
                      </div>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Search */}
              <div className="flex-1 max-w-md">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Rapor ara..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9"
                  />
                </div>
              </div>

              {/* Date Range */}
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <Input
                  type="date"
                  value={dateFilter.start}
                  onChange={(e) => setDateFilter({ ...dateFilter, start: e.target.value })}
                  className="w-36 h-9"
                />
                <span className="text-muted-foreground">-</span>
                <Input
                  type="date"
                  value={dateFilter.end}
                  onChange={(e) => setDateFilter({ ...dateFilter, end: e.target.value })}
                  className="w-36 h-9"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 ml-auto">
                <Button variant="outline" size="sm" className="h-9">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Yenile
                </Button>
                <Button variant="outline" size="sm" className="h-9">
                  <Download className="w-4 h-4 mr-2" />
                  Dışa Aktar
                </Button>
              </div>
            </div>
          </div>

          {/* Dashboard Area */}
          <div className="flex-1 overflow-auto p-6">
            {currentReport && currentReport.charts.length > 0 ? (
              <>
                <div className="mb-4">
                  <h2 className="text-primary">{currentReport.name}</h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    {currentReport.category} • {dateFilter.start} - {dateFilter.end}
                  </p>
                </div>

                <GridLayout
                  className="layout"
                  layout={currentReport.layouts}
                  cols={12}
                  rowHeight={80}
                  width={1600}
                  isDraggable={false}
                  isResizable={false}
                >
                  {currentReport.charts.map((chart) => (
                    <div key={chart.id} className="bg-white rounded-lg shadow-sm border border-slate-200">
                      <ChartWidget
                        chart={chart}
                        onEdit={handleEditChart}
                        onDelete={() => {}}
                      />
                    </div>
                  ))}
                </GridLayout>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <FolderOpen className="w-16 h-16 text-slate-300 mb-4" />
                <h3 className="mb-2 text-slate-900">Rapor seçin</h3>
                <p className="text-muted-foreground max-w-sm">
                  Üst menüden görüntülemek istediğiniz raporu seçin
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <DataSourceModal
        isOpen={isDataSourceModalOpen}
        onClose={() => setIsDataSourceModalOpen(false)}
      />

      <AIChatPanel isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />

      {isEditorOpen && selectedChart && currentReport && (
        <ChartEditorPanel
          chart={currentReport.charts.find(c => c.id === selectedChart)!}
          onClose={() => setIsEditorOpen(false)}
          onUpdate={handleUpdateChart}
        />
      )}
    </div>
  );
}

function Label({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <label className={`text-sm font-medium ${className}`}>{children}</label>;
}