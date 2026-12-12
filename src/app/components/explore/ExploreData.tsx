import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Badge } from '@/app/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Database, Search, Plus, TrendingUp, BarChart3, LineChart, PieChart, Table } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';

interface Dataset {
  id: string;
  name: string;
  type: 'physical' | 'virtual';
  database: string;
  description?: string;
  columns: Array<{ name: string; type: string }>;
  metrics: Array<{ name: string; expression: string }>;
  usage_count: number;
  certified: boolean;
}

const CHART_TYPES = [
  {
    id: 'bar',
    name: 'Bar Chart',
    icon: BarChart3,
    description: 'Kategorileri karşılaştırmak için',
    color: 'text-blue-600',
  },
  {
    id: 'line',
    name: 'Line Chart',
    icon: LineChart,
    description: 'Zaman serisi trendleri için',
    color: 'text-green-600',
  },
  {
    id: 'pie',
    name: 'Pie Chart',
    icon: PieChart,
    description: 'Oranları göstermek için',
    color: 'text-purple-600',
  },
  {
    id: 'table',
    name: 'Table',
    icon: Table,
    description: 'Detaylı veri görünümü',
    color: 'text-slate-600',
  },
  {
    id: 'area',
    name: 'Area Chart',
    icon: TrendingUp,
    description: 'Kümülatif trendler',
    color: 'text-orange-600',
  },
];

export function ExploreData() {
  const navigate = useNavigate();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDatabase, setSelectedDatabase] = useState('all');
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null);
  const [showChartTypePicker, setShowChartTypePicker] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadDatasets();
  }, []);

  const loadDatasets = async () => {
    setLoading(true);
    try {
      console.log('[EXPLORE] Loading datasets from localStorage...');
      
      // Load from localStorage (shared with Dataset Manager)
      const savedDatasets = localStorage.getItem('exfin-datasets');
      if (savedDatasets) {
        const parsed = JSON.parse(savedDatasets);
        setDatasets(parsed);
        console.log('[EXPLORE] Loaded datasets:', parsed.length);
      } else {
        // Initialize with empty array
        setDatasets([]);
        console.log('[EXPLORE] No datasets found');
        toast.info('Henüz dataset yok. Dataset Manager\'dan oluşturun.');
      }

      // TODO: When API is ready, call:
      // const response = await exfinApi.get('/api/v1/datasets');
      // if (response.success && response.data) {
      //   setDatasets(response.data);
      // }
    } catch (error) {
      console.error('Failed to load datasets:', error);
      toast.error('Datasetler yüklenemedi');
    } finally {
      setLoading(false);
    }
  };

  const filteredDatasets = datasets.filter((dataset) => {
    const matchesSearch =
      dataset.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      dataset.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesDatabase =
      selectedDatabase === 'all' || dataset.database === selectedDatabase;

    return matchesSearch && matchesDatabase;
  });

  const databases = Array.from(new Set(datasets.map((d) => d.database)));

  const handleDatasetSelect = (dataset: Dataset) => {
    setSelectedDataset(dataset);
    setShowChartTypePicker(true);
  };

  const handleChartTypeSelect = (chartType: string) => {
    if (!selectedDataset) return;

    // Navigate to Chart Builder with dataset and chart type
    navigate('/chart/create', {
      state: {
        datasetId: selectedDataset.id,
        datasetName: selectedDataset.name,
        chartType: chartType,
        columns: selectedDataset.columns,
        metrics: selectedDataset.metrics,
      },
    });

    setShowChartTypePicker(false);
  };

  const handleCreateDataset = () => {
    navigate('/datasets');
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold mb-2">Explore Data</h2>
          <p className="text-slate-600">
            Bir dataset seçin ve görselleştirme oluşturmaya başlayın
          </p>
        </div>
        <Button onClick={handleCreateDataset} variant="outline">
          <Plus className="w-4 h-4 mr-2" />
          Yeni Dataset Oluştur
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
          <Input
            placeholder="Dataset ara..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={selectedDatabase} onValueChange={setSelectedDatabase}>
          <SelectTrigger className="w-[250px]">
            <Database className="w-4 h-4 mr-2" />
            <SelectValue placeholder="Veritabanı seç" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm Veritabanları</SelectItem>
            {databases.map((db) => (
              <SelectItem key={db} value={db}>
                {db}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Dataset Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-4 bg-slate-200 rounded mb-4"></div>
                <div className="h-3 bg-slate-100 rounded mb-2"></div>
                <div className="h-3 bg-slate-100 rounded w-2/3"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filteredDatasets.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <Database className="w-16 h-16 mb-4 text-slate-300" />
            <h3 className="text-lg font-semibold mb-2">Dataset Bulunamadı</h3>
            <p className="text-slate-600 max-w-md mb-4">
              Aradığınız kriterlere uygun dataset yok. Yeni bir dataset oluşturarak başlayın.
            </p>
            <Button onClick={handleCreateDataset}>
              <Plus className="w-4 h-4 mr-2" />
              Yeni Dataset Oluştur
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDatasets.map((dataset) => (
            <Card
              key={dataset.id}
              className="cursor-pointer hover:shadow-lg transition-all hover:border-blue-500"
              onClick={() => handleDatasetSelect(dataset)}
            >
              <CardHeader>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Database className="w-5 h-5 text-slate-600" />
                    {dataset.certified && (
                      <Badge
                        variant="outline"
                        className="bg-yellow-50 text-yellow-700 border-yellow-200"
                      >
                        Certified
                      </Badge>
                    )}
                  </div>
                  <Badge
                    variant={dataset.type === 'physical' ? 'default' : 'secondary'}
                    className={
                      dataset.type === 'physical'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-purple-100 text-purple-700'
                    }
                  >
                    {dataset.type === 'physical' ? 'Physical' : 'Virtual'}
                  </Badge>
                </div>
                <CardTitle className="text-lg">{dataset.name}</CardTitle>
                <CardDescription className="text-sm">
                  {dataset.description || 'No description'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Database:</span>
                    <span className="font-medium">{dataset.database}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Columns:</span>
                    <span className="font-medium">{dataset.columns.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Metrics:</span>
                    <span className="font-medium">{dataset.metrics.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Used in:</span>
                    <span className="font-medium">{dataset.usage_count} charts</span>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t">
                  <Button className="w-full" variant="default">
                    <Plus className="w-4 h-4 mr-2" />
                    Create Chart
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Chart Type Picker Dialog */}
      <Dialog open={showChartTypePicker} onOpenChange={setShowChartTypePicker}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Choose a Visualization Type</DialogTitle>
            <DialogDescription>
              Dataset: <span className="font-medium">{selectedDataset?.name}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-4">
            {CHART_TYPES.map((chartType) => {
              const Icon = chartType.icon;
              return (
                <Card
                  key={chartType.id}
                  className="cursor-pointer hover:shadow-lg transition-all hover:border-blue-500"
                  onClick={() => handleChartTypeSelect(chartType.id)}
                >
                  <CardContent className="p-6 text-center">
                    <Icon className={`w-12 h-12 mx-auto mb-3 ${chartType.color}`} />
                    <h3 className="font-semibold mb-1">{chartType.name}</h3>
                    <p className="text-xs text-slate-600">{chartType.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}