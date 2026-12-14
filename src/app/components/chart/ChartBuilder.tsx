import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Badge } from '@/app/components/ui/badge';
import { Separator } from '@/app/components/ui/separator';
import {
  Save,
  Play,
  Loader2,
  Plus,
  X,
  Settings,
  Eye,
  Download,
  BarChart3,
  LineChart,
  PieChart,
  Table as TableIcon,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BarChart,
  Bar,
  LineChart as RechartsLine,
  Line,
  PieChart as RechartsPie,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { exfinApi } from '@/lib/exfin-api';

interface Column {
  name: string;
  type: string;
}

interface Metric {
  name: string;
  expression: string;
}

interface Filter {
  id: string;
  column: string;
  operator: string;
  value: string;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

const OPERATORS = [
  { value: '=', label: 'Equals (=)' },
  { value: '!=', label: 'Not Equals (!=)' },
  { value: '>', label: 'Greater than (>)' },
  { value: '<', label: 'Less than (<)' },
  { value: '>=', label: 'Greater or Equal (>=)' },
  { value: '<=', label: 'Less or Equal (<=)' },
  { value: 'LIKE', label: 'Contains (LIKE)' },
  { value: 'IN', label: 'In List (IN)' },
];

export function ChartBuilder() {
  const location = useLocation();
  const navigate = useNavigate();

  const {
    datasetId,
    datasetName,
    chartType: initialChartType,
    columns: initialColumns,
    metrics: initialMetrics,
  } = location.state || {};

  const [chartName, setChartName] = useState(`New ${initialChartType || 'bar'} Chart`);
  const [chartType, setChartType] = useState(initialChartType || 'bar');
  const [columns, setColumns] = useState<Column[]>(initialColumns || []);
  const [metrics, setMetrics] = useState<Metric[]>(initialMetrics || []);

  // Chart configuration
  const [xAxis, setXAxis] = useState<string>('');
  const [yAxis, setYAxis] = useState<string>('');
  const [groupBy, setGroupBy] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [orderBy, setOrderBy] = useState<string>('');
  const [orderDirection, setOrderDirection] = useState<'ASC' | 'DESC'>('DESC');
  const [limit, setLimit] = useState<number>(100);

  // Preview data
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Save dialog
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [selectedDashboard, setSelectedDashboard] = useState<string>('');

  useEffect(() => {
    if (!datasetId) {
      toast.error('Dataset seçilmedi');
      navigate('/dashboards');
    }
  }, [datasetId, navigate]);

  const handleRunQuery = async () => {
    if (!xAxis || !yAxis) {
      toast.error('X ve Y ekseni seçmelisiniz');
      return;
    }

    setLoading(true);
    try {
      // Real API call to execute query
      const response = await exfinApi.post('/api/query', {
        dataset_id: datasetId,
        x_axis: xAxis,
        y_axis: yAxis,
        group_by: groupBy,
        filters: filters,
        order_by: orderBy,
        order_direction: orderDirection,
        limit: limit,
      });

      setPreviewData(response.data);

      toast.success('Query çalıştırıldı');
    } catch (error) {
      console.error('Query execution error:', error);
      toast.error('Query çalıştırılamadı');
    } finally {
      setLoading(false);
    }
  };

  const handleAddFilter = () => {
    const newFilter: Filter = {
      id: `filter_${Date.now()}`,
      column: columns[0]?.name || '',
      operator: '=',
      value: '',
    };
    setFilters([...filters, newFilter]);
  };

  const handleRemoveFilter = (filterId: string) => {
    setFilters(filters.filter((f) => f.id !== filterId));
  };

  const handleUpdateFilter = (filterId: string, field: keyof Filter, value: string) => {
    setFilters(
      filters.map((f) => (f.id === filterId ? { ...f, [field]: value } : f))
    );
  };

  const handleSaveChart = async () => {
    if (!chartName.trim()) {
      toast.error('Chart adı gerekli');
      return;
    }

    try {
      const chartConfig = {
        id: `chart_${Date.now()}`,
        name: chartName,
        type: chartType,
        dataset_id: datasetId,
        dataset_name: datasetName,
        config: {
          x_axis: xAxis,
          y_axis: yAxis,
          group_by: groupBy,
          filters: filters,
          order_by: orderBy,
          order_direction: orderDirection,
          limit: limit,
        },
        created_at: new Date().toISOString(),
      };

      console.log('Saving chart:', chartConfig);

      // API call to save chart
      await exfinApi.post('/api/charts', chartConfig);

      toast.success('Chart kaydedildi');

      if (selectedDashboard) {
        toast.success(`Dashboard'a eklendi: ${selectedDashboard}`);
      }

      setShowSaveDialog(false);

      // Navigate back or to dashboard
      navigate('/dashboards');
    } catch (error) {
      console.error('Save chart error:', error);
      toast.error('Chart kaydedilemedi');
    }
  };

  const renderPreview = () => {
    if (previewData.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center h-full text-center p-12">
          <Eye className="w-16 h-16 mb-4 text-slate-300" />
          <h3 className="text-lg font-semibold mb-2">No Preview Yet</h3>
          <p className="text-slate-600 mb-4">
            Configure your chart and click "Run Query" to see preview
          </p>
          <Button onClick={handleRunQuery} disabled={!xAxis || !yAxis}>
            <Play className="w-4 h-4 mr-2" />
            Run Query
          </Button>
        </div>
      );
    }

    switch (chartType) {
      case 'bar':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={previewData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xAxis} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey={yAxis} fill="#0088FE" />
            </BarChart>
          </ResponsiveContainer>
        );

      case 'line':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <RechartsLine data={previewData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey={xAxis} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey={yAxis} stroke="#00C49F" strokeWidth={2} />
            </RechartsLine>
          </ResponsiveContainer>
        );

      case 'pie':
        return (
          <ResponsiveContainer width="100%" height="100%">
            <RechartsPie>
              <Pie
                data={previewData}
                dataKey={yAxis}
                nameKey={xAxis}
                cx="50%"
                cy="50%"
                outerRadius={120}
                label
              >
                {previewData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </RechartsPie>
          </ResponsiveContainer>
        );

      case 'table':
        return (
          <div className="overflow-auto h-full">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b">
                  <th className="p-2 text-left font-semibold">{xAxis}</th>
                  <th className="p-2 text-right font-semibold">{yAxis}</th>
                </tr>
              </thead>
              <tbody>
                {previewData.map((row, idx) => (
                  <tr key={idx} className="border-b hover:bg-slate-50">
                    <td className="p-2">{row[xAxis]}</td>
                    <td className="p-2 text-right">{row[yAxis]?.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      default:
        return <div>Unknown chart type</div>;
    }
  };

  const getChartIcon = () => {
    switch (chartType) {
      case 'bar':
        return <BarChart3 className="w-5 h-5" />;
      case 'line':
        return <LineChart className="w-5 h-5" />;
      case 'pie':
        return <PieChart className="w-5 h-5" />;
      case 'table':
        return <TableIcon className="w-5 h-5" />;
      case 'area':
        return <TrendingUp className="w-5 h-5" />;
      default:
        return <BarChart3 className="w-5 h-5" />;
    }
  };

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => navigate('/dashboards')}>
              ← Back
            </Button>
            <div className="flex items-center gap-2">
              {getChartIcon()}
              <Input
                value={chartName}
                onChange={(e) => setChartName(e.target.value)}
                className="font-semibold text-lg border-none shadow-none focus-visible:ring-0"
                placeholder="Chart Name"
              />
            </div>
            <Badge variant="outline">{datasetName}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleRunQuery} disabled={loading || !xAxis || !yAxis}>
              {loading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              Run Query
            </Button>
            <Button onClick={() => setShowSaveDialog(true)} disabled={previewData.length === 0}>
              <Save className="w-4 h-4 mr-2" />
              Save
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel - Configuration */}
        <div className="w-96 border-r bg-slate-50 overflow-y-auto">
          <div className="p-4 space-y-4">
            {/* Dataset Info */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Dataset</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-medium">{datasetName}</p>
                <p className="text-sm text-slate-600 mt-1">
                  {columns.length} columns • {metrics.length} metrics
                </p>
              </CardContent>
            </Card>

            {/* Query Configuration */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Query</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* X Axis */}
                <div>
                  <Label>X Axis (Dimension)</Label>
                  <Select value={xAxis} onValueChange={setXAxis}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Select column" />
                    </SelectTrigger>
                    <SelectContent>
                      {columns.map((col) => (
                        <SelectItem key={col.name} value={col.name}>
                          {col.name} <span className="text-xs text-slate-500">({col.type})</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Y Axis */}
                <div>
                  <Label>Y Axis (Metric)</Label>
                  <Select value={yAxis} onValueChange={setYAxis}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Select metric" />
                    </SelectTrigger>
                    <SelectContent>
                      {metrics.map((metric) => (
                        <SelectItem key={metric.name} value={metric.name}>
                          {metric.name}
                          <div className="text-xs text-slate-500 mt-1">{metric.expression}</div>
                        </SelectItem>
                      ))}
                      {columns
                        .filter((col) => col.type === 'decimal' || col.type === 'int')
                        .map((col) => (
                          <SelectItem key={col.name} value={col.name}>
                            {col.name} <span className="text-xs text-slate-500">({col.type})</span>
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                {/* Filters */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <Label>Filters</Label>
                    <Button variant="outline" size="sm" onClick={handleAddFilter}>
                      <Plus className="w-3 h-3 mr-1" />
                      Add
                    </Button>
                  </div>
                  <div className="space-y-2">
                    {filters.map((filter) => (
                      <div key={filter.id} className="flex gap-2 items-start">
                        <div className="flex-1 space-y-2">
                          <Select
                            value={filter.column}
                            onValueChange={(val) => handleUpdateFilter(filter.id, 'column', val)}
                          >
                            <SelectTrigger className="h-8 text-sm">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {columns.map((col) => (
                                <SelectItem key={col.name} value={col.name}>
                                  {col.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select
                            value={filter.operator}
                            onValueChange={(val) => handleUpdateFilter(filter.id, 'operator', val)}
                          >
                            <SelectTrigger className="h-8 text-sm">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {OPERATORS.map((op) => (
                                <SelectItem key={op.value} value={op.value}>
                                  {op.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input
                            placeholder="Value"
                            value={filter.value}
                            onChange={(e) => handleUpdateFilter(filter.id, 'value', e.target.value)}
                            className="h-8 text-sm"
                          />
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveFilter(filter.id)}
                          className="mt-1"
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* Sort & Limit */}
                <div>
                  <Label>Order By</Label>
                  <div className="flex gap-2 mt-1">
                    <Select value={orderBy} onValueChange={setOrderBy}>
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Column" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        {columns.map((col) => (
                          <SelectItem key={col.name} value={col.name}>
                            {col.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select value={orderDirection} onValueChange={(val: any) => setOrderDirection(val)}>
                      <SelectTrigger className="w-24">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ASC">ASC</SelectItem>
                        <SelectItem value="DESC">DESC</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label>Limit</Label>
                  <Input
                    type="number"
                    value={limit}
                    onChange={(e) => setLimit(parseInt(e.target.value) || 100)}
                    className="mt-1"
                    min={1}
                    max={10000}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Right Panel - Preview */}
        <div className="flex-1 bg-white p-6">
          <div className="h-full border rounded-lg bg-slate-50">{renderPreview()}</div>
        </div>
      </div>

      {/* Save Dialog */}
      <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save Chart</DialogTitle>
            <DialogDescription>Save this chart and add it to a dashboard</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>Chart Name</Label>
              <Input
                value={chartName}
                onChange={(e) => setChartName(e.target.value)}
                placeholder="My Awesome Chart"
                className="mt-1"
              />
            </div>

            <div>
              <Label>Add to Dashboard (Optional)</Label>
              <Select value={selectedDashboard} onValueChange={setSelectedDashboard}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select dashboard" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="no_dashboard">Don't add to dashboard</SelectItem>
                  <SelectItem value="dash_1">Sales Dashboard</SelectItem>
                  <SelectItem value="dash_2">Inventory Dashboard</SelectItem>
                  <SelectItem value="dash_3">Financial Dashboard</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSaveDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveChart}>
              <Save className="w-4 h-4 mr-2" />
              Save Chart
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}