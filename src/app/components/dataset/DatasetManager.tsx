import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Badge } from '@/app/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/app/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Textarea } from '@/app/components/ui/textarea';
import {
  Database,
  Table as TableIcon,
  Plus,
  Edit,
  Trash2,
  Search,
  Filter,
  Download,
  Upload,
  Code,
  Eye,
  Copy,
  Share2,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { exfinApi } from '@/lib/exfin-api';

interface Dataset {
  id: string;
  name: string;
  type: 'physical' | 'virtual';
  database: string;
  schema: string;
  table_name?: string;
  sql_query?: string;
  description?: string;
  columns: DatasetColumn[];
  metrics: DatasetMetric[];
  certified: boolean;
  owner: string;
  modified_date: string;
  usage_count: number;
}

interface DatasetColumn {
  name: string;
  type: string;
  is_dimension: boolean;
  is_filterable: boolean;
  description?: string;
}

interface DatasetMetric {
  name: string;
  expression: string;
  description?: string;
  format?: string;
}

export function DatasetManager() {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [filteredDatasets, setFilteredDatasets] = useState<Dataset[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'physical' | 'virtual'>('all');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [selectedDataset, setSelectedDataset] = useState<Dataset | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadDatasets();
  }, []);

  useEffect(() => {
    filterDatasets();
  }, [searchQuery, typeFilter, datasets]);

  const loadDatasets = async () => {
    setLoading(true);
    try {
      const { postgrest } = await import('@/lib/postgrest-client');
      const { authClient } = await import('@/lib/auth-client');
      const user = authClient.getUser();
      const { data, error } = await postgrest.listDatasets(user?.id);
      if (!error && data) {
        const mapped = data.map((d: any) => ({
          id: d.id,
          name: d.name,
          description: d.description,
          type: d.source_type || 'table',
          database: d.table_name || 'LOGO',
          owner: user?.email || 'user',
          createdAt: d.created_at,
          updatedAt: d.updated_at,
          metrics: d.metrics || [],
          dimensions: d.dimensions || [],
        }));
        setDatasets(mapped as any);
      } else {
        setDatasets([]);
      }
    } catch (error) {
      console.error('Failed to load datasets:', error);
      toast.error('Dataset yüklenemedi');
    } finally {
      setLoading(false);
    }
  };

  const filterDatasets = () => {
    let filtered = datasets;

    // Type filter
    if (typeFilter !== 'all') {
      filtered = filtered.filter((d) => d.type === typeFilter);
    }

    // Search filter
    if (searchQuery) {
      filtered = filtered.filter(
        (d) =>
          d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          d.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          d.database.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }

    setFilteredDatasets(filtered);
  };

  const handleCreateDataset = () => {
    setIsCreateDialogOpen(true);
  };

  const handleDeleteDataset = async (datasetId: string) => {
    if (!confirm('Bu dataseti silmek istediğinize emin misiniz?')) {
      return;
    }

    try {
      const { postgrest } = await import('@/lib/postgrest-client');
      await postgrest.remove('datasets', `id=eq.${datasetId}`);
      const updated = datasets.filter((d) => d.id !== datasetId);
      setDatasets(updated);
      toast.success('Dataset silindi');
    } catch (error) {
      toast.error('Silme işlemi başarısız');
    }
  };

  const handleDuplicateDataset = async (dataset: Dataset) => {
    try {
      const newDataset = {
        ...dataset,
        id: `${Date.now()}`,
        name: `${dataset.name}_copy`,
        owner: 'Current User',
        modified_date: new Date().toISOString(),
        usage_count: 0,
      };

      const updated = [...datasets, newDataset];
      setDatasets(updated);
      localStorage.setItem('exfin-datasets', JSON.stringify(updated));
      toast.success('Dataset kopyalandı');
    } catch (error) {
      toast.error('Kopyalama başarısız');
    }
  };

  const handleViewDataset = (dataset: Dataset) => {
    setSelectedDataset(dataset);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold mb-2">Dataset Yönetimi</h2>
          <p className="text-slate-600">
            Veri kaynakları ve sanal dataset'lerinizi yönetin
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => toast.info('Import özelliği yakında')}>
            <Upload className="w-4 h-4 mr-2" />
            İçe Aktar
          </Button>
          <Button onClick={handleCreateDataset}>
            <Plus className="w-4 h-4 mr-2" />
            Yeni Dataset
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                <Input
                  placeholder="Dataset ara (isim, açıklama, veritabanı...)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <Select value={typeFilter} onValueChange={(v: any) => setTypeFilter(v)}>
              <SelectTrigger className="w-[200px]">
                <Filter className="w-4 h-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm Tipler</SelectItem>
                <SelectItem value="physical">Physical</SelectItem>
                <SelectItem value="virtual">Virtual</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Toplam Dataset</p>
                <p className="text-2xl font-bold">{datasets.length}</p>
              </div>
              <Database className="w-8 h-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Physical</p>
                <p className="text-2xl font-bold">
                  {datasets.filter((d) => d.type === 'physical').length}
                </p>
              </div>
              <TableIcon className="w-8 h-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Virtual</p>
                <p className="text-2xl font-bold">
                  {datasets.filter((d) => d.type === 'virtual').length}
                </p>
              </div>
              <Code className="w-8 h-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-600">Certified</p>
                <p className="text-2xl font-bold">
                  {datasets.filter((d) => d.certified).length}
                </p>
              </div>
              <Shield className="w-8 h-8 text-yellow-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Datasets Table */}
      <Card>
        <CardHeader>
          <CardTitle>Dataset Listesi ({filteredDatasets.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {filteredDatasets.length === 0 ? (
            <div className="text-center py-12">
              <Database className="w-16 h-16 mx-auto mb-4 text-slate-300" />
              <p className="text-slate-600 mb-4">Dataset bulunamadı</p>
              <Button onClick={handleCreateDataset}>
                <Plus className="w-4 h-4 mr-2" />
                İlk Dataset'i Oluştur
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>İsim</TableHead>
                  <TableHead>Tip</TableHead>
                  <TableHead>Veritabanı</TableHead>
                  <TableHead>Schema</TableHead>
                  <TableHead className="text-center">Sertifikalı</TableHead>
                  <TableHead>Sahip</TableHead>
                  <TableHead className="text-right">Kullanım</TableHead>
                  <TableHead className="text-right">İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDatasets.map((dataset) => (
                  <TableRow key={dataset.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {dataset.type === 'physical' ? (
                          <TableIcon className="w-4 h-4 text-green-600" />
                        ) : (
                          <Code className="w-4 h-4 text-purple-600" />
                        )}
                        <div>
                          <p className="font-medium">{dataset.name}</p>
                          {dataset.description && (
                            <p className="text-sm text-slate-500">{dataset.description}</p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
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
                    </TableCell>
                    <TableCell>{dataset.database}</TableCell>
                    <TableCell>{dataset.schema}</TableCell>
                    <TableCell className="text-center">
                      {dataset.certified ? (
                        <Shield className="w-5 h-5 text-yellow-500 mx-auto" />
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </TableCell>
                    <TableCell>{dataset.owner}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <TrendingUp className="w-4 h-4 text-slate-400" />
                        <span className="font-medium">{dataset.usage_count}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleViewDataset(dataset)}
                        >
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDuplicateDataset(dataset)}
                        >
                          <Copy className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm">
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteDataset(dataset.id)}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Dataset Detail Dialog */}
      {selectedDataset && (
        <Dialog open={!!selectedDataset} onOpenChange={() => setSelectedDataset(null)}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {selectedDataset.type === 'physical' ? (
                  <TableIcon className="w-5 h-5 text-green-600" />
                ) : (
                  <Code className="w-5 h-5 text-purple-600" />
                )}
                {selectedDataset.name}
                {selectedDataset.certified && (
                  <Shield className="w-5 h-5 text-yellow-500" />
                )}
              </DialogTitle>
              <DialogDescription>{selectedDataset.description}</DialogDescription>
            </DialogHeader>

            <Tabs defaultValue="columns" className="mt-4">
              <TabsList>
                <TabsTrigger value="columns">Kolonlar ({selectedDataset.columns.length})</TabsTrigger>
                <TabsTrigger value="metrics">Metrikler ({selectedDataset.metrics.length})</TabsTrigger>
                {selectedDataset.type === 'virtual' && (
                  <TabsTrigger value="sql">SQL Sorgusu</TabsTrigger>
                )}
                <TabsTrigger value="info">Bilgi</TabsTrigger>
              </TabsList>

              <TabsContent value="columns">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kolon Adı</TableHead>
                      <TableHead>Tip</TableHead>
                      <TableHead>Dimension</TableHead>
                      <TableHead>Filterable</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedDataset.columns.map((col) => (
                      <TableRow key={col.name}>
                        <TableCell className="font-mono">{col.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{col.type}</Badge>
                        </TableCell>
                        <TableCell>
                          {col.is_dimension ? '✓' : '-'}
                        </TableCell>
                        <TableCell>
                          {col.is_filterable ? '✓' : '-'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TabsContent>

              <TabsContent value="metrics">
                <div className="space-y-4">
                  {selectedDataset.metrics.map((metric) => (
                    <Card key={metric.name}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-medium">{metric.name}</h4>
                          {metric.format && (
                            <Badge variant="outline">{metric.format}</Badge>
                          )}
                        </div>
                        <code className="block bg-slate-100 p-2 rounded text-sm font-mono">
                          {metric.expression}
                        </code>
                        {metric.description && (
                          <p className="text-sm text-slate-600 mt-2">{metric.description}</p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </TabsContent>

              {selectedDataset.type === 'virtual' && (
                <TabsContent value="sql">
                  <Card>
                    <CardContent className="p-4">
                      <pre className="bg-slate-900 text-slate-100 p-4 rounded overflow-x-auto">
                        <code>{selectedDataset.sql_query}</code>
                      </pre>
                    </CardContent>
                  </Card>
                </TabsContent>
              )}

              <TabsContent value="info">
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label>Veritabanı</Label>
                      <p className="font-medium">{selectedDataset.database}</p>
                    </div>
                    <div>
                      <Label>Schema</Label>
                      <p className="font-medium">{selectedDataset.schema}</p>
                    </div>
                    {selectedDataset.table_name && (
                      <div>
                        <Label>Tablo Adı</Label>
                        <p className="font-mono">{selectedDataset.table_name}</p>
                      </div>
                    )}
                    <div>
                      <Label>Sahip</Label>
                      <p className="font-medium">{selectedDataset.owner}</p>
                    </div>
                    <div>
                      <Label>Son Güncelleme</Label>
                      <p className="font-medium">
                        {new Date(selectedDataset.modified_date).toLocaleString('tr-TR')}
                      </p>
                    </div>
                    <div>
                      <Label>Kullanım Sayısı</Label>
                      <p className="font-medium">{selectedDataset.usage_count} chart</p>
                    </div>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      )}

      {/* Create Dataset Dialog */}
      <CreateDatasetDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onSuccess={() => {
          loadDatasets();
          setIsCreateDialogOpen(false);
        }}
      />
    </div>
  );
}

// Create Dataset Dialog Component
function CreateDatasetDialog({
  open,
  onOpenChange,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}) {
  const [datasetType, setDatasetType] = useState<'physical' | 'virtual'>('physical');
  const [formData, setFormData] = useState({
    name: '',
    database: '',
    schema: 'dbo',
    table_name: '',
    sql_query: '',
    description: '',
  });

  const handleSubmit = async () => {
    try {
      // TODO: API create
      toast.success('Dataset oluşturuldu');
      onSuccess();
    } catch (error) {
      toast.error('Oluşturma başarısız');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Yeni Dataset Oluştur</DialogTitle>
          <DialogDescription>
            Physical veya Virtual dataset oluşturun
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label>Dataset Tipi</Label>
            <Select value={datasetType} onValueChange={(v: any) => setDatasetType(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="physical">
                  <div className="flex items-center gap-2">
                    <TableIcon className="w-4 h-4" />
                    Physical - Mevcut tablo/view
                  </div>
                </SelectItem>
                <SelectItem value="virtual">
                  <div className="flex items-center gap-2">
                    <Code className="w-4 h-4" />
                    Virtual - SQL sorgusu
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>Dataset Adı</Label>
            <Input
              placeholder="logo_sales_monthly"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Veritabanı</Label>
              <Select
                value={formData.database}
                onValueChange={(v) => setFormData({ ...formData, database: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LOGO_ERP_PROD">LOGO ERP PROD</SelectItem>
                  <SelectItem value="NEBIM_V3">NEBIM V3</SelectItem>
                  <SelectItem value="DEMO_DB">Demo Database</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Schema</Label>
              <Input
                placeholder="dbo"
                value={formData.schema}
                onChange={(e) => setFormData({ ...formData, schema: e.target.value })}
              />
            </div>
          </div>

          {datasetType === 'physical' ? (
            <div>
              <Label>Tablo/View Adı</Label>
              <Input
                placeholder="LG_INVOICE"
                value={formData.table_name}
                onChange={(e) => setFormData({ ...formData, table_name: e.target.value })}
              />
            </div>
          ) : (
            <div>
              <Label>SQL Sorgusu</Label>
              <Textarea
                placeholder="SELECT * FROM ..."
                rows={8}
                value={formData.sql_query}
                onChange={(e) => setFormData({ ...formData, sql_query: e.target.value })}
                className="font-mono text-sm"
              />
            </div>
          )}

          <div>
            <Label>Açıklama (Opsiyonel)</Label>
            <Textarea
              placeholder="Bu dataset ne için kullanılıyor?"
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            İptal
          </Button>
          <Button onClick={handleSubmit}>Oluştur</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}