import { AIChatPanel } from '../ai-chat/AIChatPanel';
import { ChartWidget } from './ChartWidget';
import { ChartEditorPanel } from './ChartEditorPanel';
import { ChartConfig, LayoutItem } from '@/types/dashboard';
import 'react-grid-layout/css/styles.css';

export function FlexibleDashboard() {
  const [isDataSourceModalOpen, setIsDataSourceModalOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [selectedChart, setSelectedChart] = useState<string | null>(null);
  
  // Sample layout
  const [layout, setLayout] = useState<LayoutItem[]>([
    { i: 'chart1', x: 0, y: 0, w: 6, h: 3, minW: 3, minH: 2 },
    { i: 'chart2', x: 6, y: 0, w: 6, h: 3, minW: 3, minH: 2 },
    { i: 'chart3', x: 0, y: 3, w: 4, h: 3, minW: 2, minH: 2 },
    { i: 'chart4', x: 4, y: 3, w: 4, h: 3, minW: 2, minH: 2 },
    { i: 'chart5', x: 8, y: 3, w: 4, h: 3, minW: 2, minH: 2 },
  ]);

  // Sample chart configurations
  const [charts, setCharts] = useState<ChartConfig[]>([
    {
      id: 'chart1',
      type: 'line',
      title: 'Aylık Satış Trendi',
      dataSource: 'LOGO ERP',
      query: 'SELECT * FROM sales_monthly',
      color: '#06b6d4',
      data: [
        { name: 'Oca', value: 4000 },
        { name: 'Şub', value: 3000 },
        { name: 'Mar', value: 5000 },
        { name: 'Nis', value: 4500 },
        { name: 'May', value: 6000 },
        { name: 'Haz', value: 5500 },
      ]
    },
    {
      id: 'chart2',
      type: 'bar',
      title: 'Kategori Bazlı Satışlar',
      dataSource: 'LOGO ERP',
      query: 'SELECT * FROM sales_by_category',
      color: '#1e3a8a',
      data: [
        { name: 'Elektronik', value: 12000 },
        { name: 'Giyim', value: 8000 },
        { name: 'Gıda', value: 15000 },
        { name: 'Mobilya', value: 6000 },
      ]
    },
    {
      id: 'chart3',
      type: 'kpi',
      title: 'Toplam Satış',
      dataSource: 'LOGO ERP',
      query: 'SELECT SUM(amount) FROM sales',
      color: '#10b981',
      data: [{ value: 456789, change: 12.5 }]
    },
    {
      id: 'chart4',
      type: 'pie',
      title: 'Bölge Dağılımı',
      dataSource: 'LOGO ERP',
      query: 'SELECT * FROM sales_by_region',
      color: '#8b5cf6',
      data: [
        { name: 'İstanbul', value: 35 },
        { name: 'Ankara', value: 25 },
        { name: 'İzmir', value: 20 },
        { name: 'Diğer', value: 20 },
      ]
    },
    {
      id: 'chart5',
      type: 'area',
      title: 'Kar Marjı Trendi',
      dataSource: 'LOGO ERP',
      query: 'SELECT * FROM profit_margin',
      color: '#f59e0b',
      data: [
        { name: 'Oca', value: 25 },
        { name: 'Şub', value: 28 },
        { name: 'Mar', value: 32 },
        { name: 'Nis', value: 30 },
        { name: 'May', value: 35 },
        { name: 'Haz', value: 33 },
      ]
    },
  ]);

  const handleLayoutChange = (newLayout: LayoutItem[]) => {
    setLayout(newLayout);
  };

  const handleEditChart = (chartId: string) => {
    setSelectedChart(chartId);
    setIsEditorOpen(true);
  };

  const handleDeleteChart = (chartId: string) => {
    setCharts(charts.filter(c => c.id !== chartId));
    setLayout(layout.filter(l => l.i !== chartId));
  };

  const handleAddChart = () => {
    const newId = `chart${charts.length + 1}`;
    const newChart: ChartConfig = {
      id: newId,
      type: 'bar',
      title: 'Yeni Grafik',
      dataSource: 'Veri Kaynağı Seç',
      query: 'SELECT * FROM table',
      color: '#06b6d4',
      data: []
    };
    
    const newLayoutItem: LayoutItem = {
      i: newId,
      x: (layout.length * 3) % 12,
      y: Infinity,
      w: 4,
      h: 3,
      minW: 2,
      minH: 2
    };

    setCharts([...charts, newChart]);
    setLayout([...layout, newLayoutItem]);
    setSelectedChart(newId);
    setIsEditorOpen(true);
  };

  const handleUpdateChart = (updatedChart: ChartConfig) => {
    setCharts(charts.map(c => c.id === updatedChart.id ? updatedChart : c));
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Topbar */}
      <DashboardTopbar onOpenDataSources={() => setIsDataSourceModalOpen(true)} />

      {/* Dashboard Controls */}
      <div className="border-b bg-white">
        <div className="max-w-[1800px] mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-primary">Satış Performans Dashboard</h1>
              <p className="text-sm text-muted-foreground mt-1">
                Drag & drop ile özelleştirilebilir dashboard deneyimi
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddChart}
              >
                <Plus className="w-4 h-4 mr-2" />
                Grafik Ekle
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsChatOpen(true)}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <BarChart3 className="w-4 h-4 mr-2" />
                AI Analiz
              </Button>
              <Button
                variant="outline"
                size="sm"
              >
                <Save className="w-4 h-4 mr-2" />
                Kaydet
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Dashboard Grid */}
      <div className="max-w-[1800px] mx-auto px-6 py-6">
        <GridLayout
          className="layout"
          layout={layout}
          cols={12}
          rowHeight={80}
          width={1752}
          onLayoutChange={handleLayoutChange}
          draggableHandle=".drag-handle"
          resizeHandles={['se', 'sw', 'ne', 'nw']}
        >
          {charts.map((chart) => (
            <div key={chart.id} className="bg-white rounded-lg shadow-sm border border-slate-200">
              <ChartWidget
                chart={chart}
                onEdit={handleEditChart}
                onDelete={handleDeleteChart}
              />
            </div>
          ))}
        </GridLayout>

        {charts.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <LayoutGrid className="w-16 h-16 text-slate-300 mb-4" />
            <h3 className="mb-2 text-slate-900">Dashboard boş</h3>
            <p className="text-muted-foreground mb-6 max-w-sm">
              Yeni grafik ekleyerek dashboard'unuzu oluşturmaya başlayın
            </p>
            <Button onClick={handleAddChart}>
              <Plus className="w-4 h-4 mr-2" />
              İlk Grafiğinizi Ekleyin
            </Button>
          </div>
        )}
      </div>

      {/* Modals & Panels */}
      <DataSourceModal
        isOpen={isDataSourceModalOpen}
        onClose={() => setIsDataSourceModalOpen(false)}
      />

      <AIChatPanel isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />

      {isEditorOpen && selectedChart && (
        <ChartEditorPanel
          chart={charts.find(c => c.id === selectedChart)!}
          onClose={() => setIsEditorOpen(false)}
          onUpdate={handleUpdateChart}
        />
      )}
    </div>
  );
}