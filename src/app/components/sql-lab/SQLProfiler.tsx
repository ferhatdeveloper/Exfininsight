import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Textarea } from '@/app/components/ui/textarea';
import { Input } from '@/app/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Label } from '@/app/components/ui/label';
import { 
  Play, 
  BarChart3, 
  LineChart, 
  PieChart as PieChartIcon, 
  Table2,
  TrendingUp,
  Zap,
  Download,
  Sparkles,
  Activity,
  ArrowLeft
} from 'lucide-react';
import { ChartConfig } from '@/types/dashboard';
import { 
  LineChart as RechartsLine, 
  BarChart, 
  PieChart, 
  Line, 
  Bar, 
  Pie, 
  Cell,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer 
} from 'recharts';
import { toast } from 'sonner';

interface SQLProfilerResult {
  data: any[];
  columns: string[];
  rowCount: number;
  executionTime: number;
  suggestedCharts: ChartConfig[];
}

interface SQLProfilerProps {
  onBack?: () => void;
}

export function SQLProfiler({ onBack }: SQLProfilerProps) {
  const [sqlQuery, setSqlQuery] = useState('');
  const [selectedDatabase, setSelectedDatabase] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [result, setResult] = useState<SQLProfilerResult | null>(null);
  const [selectedVisualization, setSelectedVisualization] = useState<'table' | 'line' | 'bar' | 'pie'>('table');
  const [chartTitle, setChartTitle] = useState('');

  // Mock databases
  const databases = [
    { value: 'logo-firm001', label: 'LOGO - Firma 001' },
    { value: 'logo-firm002', label: 'LOGO - Firma 002' },
    { value: 'nebim-store001', label: 'NEBIM - Mağaza 001' },
    { value: 'nebim-store002', label: 'NEBIM - Mağaza 002' },
  ];

  // Sample SQL templates
  const sqlTemplates = [
    {
      name: 'Cari Bakiye',
      query: `SELECT 
  CODE AS Kod,
  DEFINITION_ AS CariAdi,
  DEBIT AS Borc,
  CREDIT AS Alacak,
  (DEBIT - CREDIT) AS Bakiye
FROM LG_001_CLCARD
WHERE ACTIVE = 1
ORDER BY (DEBIT - CREDIT) DESC`
    },
    {
      name: 'Aylık Satış',
      query: `SELECT 
  FORMAT(DATE_, 'yyyy-MM') AS Ay,
  SUM(NETTOTAL) AS ToplamSatis,
  COUNT(*) AS FaturaSayisi
FROM LG_001_INVOICE
WHERE DATE_ >= DATEADD(month, -12, GETDATE())
GROUP BY FORMAT(DATE_, 'yyyy-MM')
ORDER BY Ay`
    },
    {
      name: 'Stok Durum',
      query: `SELECT 
  CODE AS StokKodu,
  NAME AS StokAdi,
  ONHAND AS MevcutMiktar,
  RESERVED AS RezerveMiktar,
  (ONHAND - RESERVED) AS KullanilabilirMiktar
FROM LG_001_ITEMS
WHERE ONHAND > 0
ORDER BY ONHAND DESC`
    }
  ];

  const handleExecute = () => {
    if (!sqlQuery.trim()) {
      toast.error('Lütfen bir SQL sorgusu girin');
      return;
    }

    if (!selectedDatabase) {
      toast.error('Lütfen bir veritabanı seçin');
      return;
    }

    setIsExecuting(true);

    // TODO: Use real API
    // For now, show message to use SQL Lab instead
    setTimeout(() => {
      setIsExecuting(false);
      toast.info('SQL Profiler artık SQL Lab ile birleştirildi', {
        description: 'Lütfen SQL Lab sekmesini kullanın - gerçek API bağlantısı orada mevcut',
        duration: 5000,
      });
    }, 500);
  };

  const handleLoadTemplate = (template: typeof sqlTemplates[0]) => {
    setSqlQuery(template.query);
    setChartTitle(template.name);
    toast.info(`Şablon yüklendi: ${template.name}`);
  };

  const handleExportToCSV = () => {
    if (!result) return;
    
    // Create CSV content
    const csvContent = [
      result.columns.join(','),
      ...result.data.map(row => result.columns.map(col => row[col]).join(','))
    ].join('\n');

    // Download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `query_result_${Date.now()}.csv`;
    link.click();
    toast.success('CSV dosyası indirildi');
  };

  const renderVisualization = () => {
    if (!result || result.data.length === 0) return null;

    const colors = ['#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899'];

    switch (selectedVisualization) {
      case 'line':
        const lineDataKey = result.columns.find(col => 
          typeof result.data[0][col] === 'number' && !col.toLowerCase().includes('id')
        ) || result.columns[1];
        const lineXKey = result.columns[0];

        return (
          <ResponsiveContainer width="100%" height={400}>
            <RechartsLine data={result.data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={lineXKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey={lineDataKey} stroke="#06b6d4" strokeWidth={2} />
            </RechartsLine>
          </ResponsiveContainer>
        );

      case 'bar':
        const barDataKey = result.columns.find(col => 
          typeof result.data[0][col] === 'number' && !col.toLowerCase().includes('id')
        ) || result.columns[1];
        const barXKey = result.columns[0];

        return (
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={result.data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={barXKey} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey={barDataKey} fill="#10b981" />
            </BarChart>
          </ResponsiveContainer>
        );

      case 'pie':
        const pieValueKey = result.columns.find(col => 
          typeof result.data[0][col] === 'number' && !col.toLowerCase().includes('id')
        ) || result.columns[1];
        const pieNameKey = result.columns[0];

        const pieData = result.data.map((item, index) => ({
          name: item[pieNameKey],
          value: item[pieValueKey]
        }));

        return (
          <ResponsiveContainer width="100%" height={400}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={(entry) => entry.name}
                outerRadius={120}
                fill="#8884d8"
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        );

      case 'table':
      default:
        return (
          <div className="overflow-auto max-h-[400px]">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  {result.columns.map((col) => (
                    <th key={col} className="px-4 py-3 text-left font-semibold text-slate-700 border-b">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.data.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 border-b">
                    {result.columns.map((col) => (
                      <td key={col} className="px-4 py-3 text-slate-600">
                        {typeof row[col] === 'number' 
                          ? row[col].toLocaleString('tr-TR')
                          : row[col]
                        }
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Top Bar */}
      {onBack && (
        <div className="bg-white border-b border-slate-200 px-6 py-3">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Geri
          </Button>
        </div>
      )}
      
      <div className="flex flex-1 overflow-hidden">
      {/* Left Panel - SQL Editor */}
      <div className="w-1/2 flex flex-col border-r border-slate-200 bg-white">
        <div className="p-6 border-b border-slate-200">
          <div className="flex items-center gap-3 mb-4">
            <Zap className="w-6 h-6 text-blue-600" />
            <div>
              <h2 className="text-xl font-semibold text-slate-900">SQL Profiler</h2>
              <p className="text-sm text-slate-500">SQL'den anlık rapor üret</p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <Label>Veritabanı</Label>
              <Select value={selectedDatabase} onValueChange={setSelectedDatabase}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue placeholder="Veritabanı seçin..." />
                </SelectTrigger>
                <SelectContent>
                  {databases.map((db) => (
                    <SelectItem key={db.value} value={db.value}>
                      {db.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Grafik Başlığı</Label>
              <Input
                value={chartTitle}
                onChange={(e) => setChartTitle(e.target.value)}
                placeholder="Rapor başlığı..."
                className="mt-1.5"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col p-6">
          <div className="flex items-center justify-between mb-3">
            <Label>SQL Sorgusu</Label>
            <div className="text-xs text-slate-500">Şablonlar:</div>
          </div>
          
          <div className="flex gap-2 mb-3">
            {sqlTemplates.map((template) => (
              <Button
                key={template.name}
                variant="outline"
                size="sm"
                onClick={() => handleLoadTemplate(template)}
                className="text-xs"
              >
                <Sparkles className="w-3 h-3 mr-1" />
                {template.name}
              </Button>
            ))}
          </div>

          <Textarea
            value={sqlQuery}
            onChange={(e) => setSqlQuery(e.target.value)}
            placeholder="SQL sorgunuzu yazın..."
            className="flex-1 font-mono text-sm"
            style={{ minHeight: '300px' }}
          />

          <div className="mt-4 flex gap-2">
            <Button
              onClick={handleExecute}
              disabled={isExecuting}
              className="gap-2"
            >
              {isExecuting ? (
                <>
                  <Activity className="w-4 h-4 animate-spin" />
                  Çalıştırılıyor...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Sorguyu Çalıştır
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Right Panel - Results & Visualization */}
      <div className="flex-1 flex flex-col">
        {result ? (
          <>
            <div className="p-6 border-b border-slate-200 bg-white">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {chartTitle || 'Sorgu Sonuçları'}
                  </h3>
                  <p className="text-sm text-slate-500">
                    {result.rowCount} satır • {result.executionTime.toFixed(0)}ms
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={handleExportToCSV}>
                    <Download className="w-4 h-4 mr-2" />
                    CSV İndir
                  </Button>
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  variant={selectedVisualization === 'table' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedVisualization('table')}
                >
                  <Table2 className="w-4 h-4 mr-2" />
                  Tablo
                </Button>
                {result.suggestedCharts.some(c => c.type === 'line') && (
                  <Button
                    variant={selectedVisualization === 'line' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedVisualization('line')}
                  >
                    <LineChart className="w-4 h-4 mr-2" />
                    Çizgi
                  </Button>
                )}
                {result.suggestedCharts.some(c => c.type === 'bar') && (
                  <Button
                    variant={selectedVisualization === 'bar' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedVisualization('bar')}
                  >
                    <BarChart3 className="w-4 h-4 mr-2" />
                    Çubuk
                  </Button>
                )}
                {result.suggestedCharts.some(c => c.type === 'pie') && (
                  <Button
                    variant={selectedVisualization === 'pie' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedVisualization('pie')}
                  >
                    <PieChartIcon className="w-4 h-4 mr-2" />
                    Pasta
                  </Button>
                )}
              </div>
            </div>

            <div className="flex-1 p-6 overflow-auto">
              {renderVisualization()}
            </div>

            {result.suggestedCharts.length > 0 && (
              <div className="p-6 border-t border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp className="w-4 h-4 text-blue-600" />
                  <span className="text-sm font-semibold text-slate-700">
                    Önerilen Görselleştirmeler
                  </span>
                </div>
                <div className="flex gap-2">
                  {result.suggestedCharts.map((chart) => (
                    <div key={chart.id} className="flex items-center gap-2 text-xs text-slate-600 bg-white px-3 py-2 rounded border">
                      {chart.type === 'line' && <LineChart className="w-3 h-3" />}
                      {chart.type === 'bar' && <BarChart3 className="w-3 h-3" />}
                      {chart.type === 'pie' && <PieChartIcon className="w-3 h-3" />}
                      {chart.title}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center max-w-md">
              <Zap className="w-16 h-16 text-slate-300 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-slate-900 mb-2">
                SQL Sorgunuzu Çalıştırın
              </h3>
              <p className="text-slate-500 mb-4">
                SQL sorgusu yazın veya şablonları kullanın, anlık rapor ve grafik oluşturun
              </p>
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-left">
                <p className="text-xs font-semibold text-blue-900 mb-2">💡 Özellikler:</p>
                <ul className="text-xs text-blue-700 space-y-1">
                  <li>• Otomatik grafik önerileri</li>
                  <li>• Tablo, çizgi, çubuk, pasta görselleştirme</li>
                  <li>• CSV dışa aktarma</li>
                  <li>• LOGO & NEBIM SQL şablonları</li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}