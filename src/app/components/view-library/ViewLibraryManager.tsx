import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Checkbox } from '@/app/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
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
} from '@/app/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import {
  Database,
  Download,
  Upload,
  Trash2,
  Code,
  Search,
  Loader2,
  CheckCircle,
  FolderOpen,
  Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import { getApiUrl, getAuthHeader } from '@/utils/supabase/info';

interface View {
  schemaName: string;
  viewName: string;
  fullName: string;
  definition: string;
  tags?: string[];
  description?: string;
  savedAt?: string;
}

interface SavedView extends View {
  connectionName: string;
}

interface Connection {
  name: string;
  type: string;
  host: string;
  database: string;
}

export function ViewLibraryManager() {
  const [activeTab, setActiveTab] = useState('browse');
  const [connections, setConnections] = useState<Connection[]>([]);
  const [selectedConnection, setSelectedConnection] = useState<string>('');
  const [views, setViews] = useState<View[]>([]);
  const [selectedViews, setSelectedViews] = useState<Set<string>>(new Set());
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [deployDialogOpen, setDeployDialogOpen] = useState(false);
  const [selectedViewToDeploy, setSelectedViewToDeploy] = useState<SavedView | null>(null);
  const [targetConnection, setTargetConnection] = useState('');
  const [newSchemaName, setNewSchemaName] = useState('');
  const [newViewName, setNewViewName] = useState('');

  useEffect(() => {
    loadConnections();
    loadSavedViews();
  }, []);

  const loadConnections = async () => {
    try {
      const response = await fetch(getApiUrl('/api/connections'), {
        headers: getAuthHeader(),
      });
      if (response.success && response.data) {
        setConnections(data.connections || []);
      }
    } catch (error) {
      // Silent fail - fallback mode expected when backend is unavailable
      console.debug('[ViewLibrary] Backend unavailable, fallback mode active');
    }
  };

  const loadViewsForConnection = async (connectionName: string) => {
    setLoading(true);
    try {
      const response = await fetch(getApiUrl('/view-library/list-views'), {
        method: 'POST',
        headers: getAuthHeader(),
        body: JSON.stringify({ connectionName }),
      });

      const data = await response.json();
      if (data.success) {
        setViews(data.views);
        setSelectedViews(new Set());
        toast.success(`${data.views.length} view bulundu`);
      } else {
        toast.error(data.error || 'Viewler yüklenemedi');
      }
    } catch (error) {
      console.error('Failed to load views:', error);
      toast.error('Viewler yüklenirken hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const loadSavedViews = async () => {
    try {
      const response = await fetch(getApiUrl('/view-library/library'), {
        headers: getAuthHeader(),
      });

      const data = await response.json();
      if (data.success) {
        setSavedViews(data.views);
      }
    } catch (error) {
      // Silent fail - fallback mode expected when backend is unavailable
      console.debug('[ViewLibrary] Backend unavailable, fallback mode active');
    }
  };

  const handleSelectView = (fullName: string, checked: boolean) => {
    const newSelected = new Set(selectedViews);
    if (checked) {
      newSelected.add(fullName);
    } else {
      newSelected.delete(fullName);
    }
    setSelectedViews(newSelected);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedViews(new Set(filteredViews.map(v => v.fullName)));
    } else {
      setSelectedViews(new Set());
    }
  };

  const handleSaveSelectedViews = async () => {
    if (selectedViews.size === 0) {
      toast.error('Lütfen en az bir view seçin');
      return;
    }

    const viewsToSave = views.filter(v => selectedViews.has(v.fullName));

    setLoading(true);
    try {
      const response = await fetch(getApiUrl('/view-library/save-views'), {
        method: 'POST',
        headers: getAuthHeader(),
        body: JSON.stringify({
          connectionName: selectedConnection,
          views: viewsToSave,
        }),
      });

      const data = await response.json();
      if (data.success) {
        toast.success(data.message);
        loadSavedViews();
        setSelectedViews(new Set());
      } else {
        toast.error(data.error || 'Kaydedilemedi');
      }
    } catch (error) {
      console.error('Failed to save views:', error);
      toast.error('Kaydetme sırasında hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSavedView = async (view: SavedView) => {
    if (!confirm(`"${view.fullName}" view'ını kütüphaneden silmek istediğinize emin misiniz?`)) {
      return;
    }

    try {
      const response = await fetch(
        getApiUrl(`/view-library/library/${view.connectionName}/${encodeURIComponent(view.fullName)}`),
        {
          method: 'DELETE',
          headers: getAuthHeader(),
        }
      );

      const data = await response.json();
      if (data.success) {
        toast.success('View kütüphaneden silindi');
        loadSavedViews();
      } else {
        toast.error(data.error || 'Silinemedi');
      }
    } catch (error) {
      console.error('Failed to delete view:', error);
      toast.error('Silme işlemi başarısız');
    }
  };

  const handleOpenDeployDialog = (view: SavedView) => {
    setSelectedViewToDeploy(view);
    setNewSchemaName(view.schemaName);
    setNewViewName(view.viewName);
    setTargetConnection('');
    setDeployDialogOpen(true);
  };

  const handleDeployView = async () => {
    if (!selectedViewToDeploy || !targetConnection) {
      toast.error('Lütfen hedef bağlantı seçin');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(getApiUrl('/view-library/deploy-view'), {
        method: 'POST',
        headers: getAuthHeader(),
        body: JSON.stringify({
          sourceConnectionName: selectedViewToDeploy.connectionName,
          sourceViewFullName: selectedViewToDeploy.fullName,
          targetConnectionName: targetConnection,
          newSchemaName: newSchemaName || selectedViewToDeploy.schemaName,
          newViewName: newViewName || selectedViewToDeploy.viewName,
        }),
      });

      const data = await response.json();
      if (data.success) {
        toast.success(data.message);
        setDeployDialogOpen(false);
      } else {
        toast.error(data.error || 'Deploy işlemi başarısız');
      }
    } catch (error) {
      console.error('Failed to deploy view:', error);
      toast.error('Deploy sırasında hata oluştu');
    } finally {
      setLoading(false);
    }
  };

  const filteredViews = views.filter(
    v =>
      v.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.schemaName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.viewName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredSavedViews = savedViews.filter(
    v =>
      v.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.connectionName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h2 className="text-3xl font-bold mb-2">View Kütüphanesi</h2>
        <p className="text-slate-600">
          Veritabanlarındaki view'ları keşfedin, kaydedin ve farklı firmalarda kullanın
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="browse">View'ları Keşfet</TabsTrigger>
          <TabsTrigger value="library">
            Kütüphanem ({savedViews.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="browse" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Bağlantı Seç</CardTitle>
              <CardDescription>
                View'ları görmek için bir veri kaynağı seçin
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Veri Kaynağı</Label>
                  <Select
                    value={selectedConnection}
                    onValueChange={(value) => {
                      setSelectedConnection(value);
                      loadViewsForConnection(value);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Bağlantı seçin..." />
                    </SelectTrigger>
                    <SelectContent>
                      {connections.map((conn) => (
                        <SelectItem key={conn.name} value={conn.name}>
                          <div className="flex items-center gap-2">
                            <Database className="w-4 h-4" />
                            <span>{conn.name}</span>
                            <Badge variant="outline" className="ml-2">
                              {conn.type}
                            </Badge>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {selectedConnection && (
                  <div className="space-y-2">
                    <Label>Ara</Label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <Input
                        placeholder="View ara..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>
                )}
              </div>

              {selectedConnection && views.length > 0 && (
                <div className="flex items-center justify-between pt-4 border-t">
                  <div className="flex items-center gap-4">
                    <Checkbox
                      checked={
                        filteredViews.length > 0 &&
                        selectedViews.size === filteredViews.length
                      }
                      onCheckedChange={handleSelectAll}
                      id="select-all"
                    />
                    <Label htmlFor="select-all" className="cursor-pointer">
                      Tümünü Seç ({filteredViews.length} view)
                    </Label>
                  </div>
                  <Button
                    onClick={handleSaveSelectedViews}
                    disabled={selectedViews.size === 0 || loading}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Kaydediliyor...
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 mr-2" />
                        Seçili View'ları Kaydet ({selectedViews.size})
                      </>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {loading && views.length === 0 ? (
            <Card>
              <CardContent className="flex items-center justify-center p-12">
                <div className="text-center">
                  <Loader2 className="w-12 h-12 mx-auto mb-4 text-blue-600 animate-spin" />
                  <p className="text-muted-foreground">View'lar yükleniyor...</p>
                </div>
              </CardContent>
            </Card>
          ) : filteredViews.length > 0 ? (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">Seç</TableHead>
                    <TableHead>Schema</TableHead>
                    <TableHead>View Adı</TableHead>
                    <TableHead>Tam Adı</TableHead>
                    <TableHead className="w-24">İşlem</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredViews.map((view) => (
                    <TableRow key={view.fullName}>
                      <TableCell>
                        <Checkbox
                          checked={selectedViews.has(view.fullName)}
                          onCheckedChange={(checked) =>
                            handleSelectView(view.fullName, checked as boolean)
                          }
                        />
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{view.schemaName}</Badge>
                      </TableCell>
                      <TableCell className="font-medium">{view.viewName}</TableCell>
                      <TableCell className="text-slate-600">{view.fullName}</TableCell>
                      <TableCell>
                        <Dialog>
                          <Button variant="ghost" size="sm" asChild>
                            <button>
                              <Code className="w-4 h-4" />
                            </button>
                          </Button>
                          <DialogContent className="max-w-3xl">
                            <DialogHeader>
                              <DialogTitle>{view.fullName}</DialogTitle>
                              <DialogDescription>View Definition</DialogDescription>
                            </DialogHeader>
                            <div className="bg-slate-900 text-slate-100 p-4 rounded-lg overflow-x-auto">
                              <pre className="text-sm">{view.definition}</pre>
                            </div>
                          </DialogContent>
                        </Dialog>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          ) : selectedConnection ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center p-12 text-center">
                <FolderOpen className="w-16 h-16 mb-4 text-slate-300" />
                <h3 className="text-lg font-semibold mb-2">View Bulunamadı</h3>
                <p className="text-slate-600 max-w-md">
                  {searchTerm
                    ? 'Arama kriterinize uygun view bulunamadı.'
                    : 'Bu bağlantıda hiç view bulunmuyor.'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center justify-center p-12 text-center">
                <Database className="w-16 h-16 mb-4 text-slate-300" />
                <h3 className="text-lg font-semibold mb-2">Bağlantı Seçin</h3>
                <p className="text-slate-600 max-w-md">
                  View'ları görmek için yukarıdan bir veri kaynağı seçin
                </p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="library" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Kayıtlı View'lar</CardTitle>
                  <CardDescription>
                    Kütüphanenizde {savedViews.length} adet view var
                  </CardDescription>
                </div>
                <div className="w-64">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <Input
                      placeholder="Kütüphanede ara..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
          </Card>

          {filteredSavedViews.length > 0 ? (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kaynak Bağlantı</TableHead>
                    <TableHead>Schema</TableHead>
                    <TableHead>View Adı</TableHead>
                    <TableHead>Kaydedilme</TableHead>
                    <TableHead className="text-right">İşlemler</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSavedViews.map((view) => (
                    <TableRow key={`${view.connectionName}_${view.fullName}`}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Database className="w-4 h-4 text-slate-400" />
                          <span className="font-medium">{view.connectionName}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{view.schemaName}</Badge>
                      </TableCell>
                      <TableCell className="font-medium">{view.viewName}</TableCell>
                      <TableCell className="text-slate-600 text-sm">
                        {view.savedAt
                          ? new Date(view.savedAt).toLocaleDateString('tr-TR')
                          : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Dialog>
                            <Button variant="ghost" size="sm" asChild>
                              <button>
                                <Code className="w-4 h-4" />
                              </button>
                            </Button>
                            <DialogContent className="max-w-3xl">
                              <DialogHeader>
                                <DialogTitle>{view.fullName}</DialogTitle>
                                <DialogDescription>View Definition</DialogDescription>
                              </DialogHeader>
                              <div className="bg-slate-900 text-slate-100 p-4 rounded-lg overflow-x-auto">
                                <pre className="text-sm">{view.definition}</pre>
                              </div>
                            </DialogContent>
                          </Dialog>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenDeployDialog(view)}
                          >
                            <Upload className="w-4 h-4" />
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteSavedView(view)}
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          ) : (
            <Card>
              <CardContent className="flex flex-col items-center justify-center p-12 text-center">
                <FolderOpen className="w-16 h-16 mb-4 text-slate-300" />
                <h3 className="text-lg font-semibold mb-2">
                  {searchTerm ? 'Sonuç Bulunamadı' : 'Kütüphane Boş'}
                </h3>
                <p className="text-slate-600 max-w-md mb-6">
                  {searchTerm
                    ? 'Arama kriterinize uygun view bulunamadı.'
                    : 'Henüz hiç view kaydetmediniz. "View\'ları Keşfet" sekmesinden başlayın.'}
                </p>
                {!searchTerm && (
                  <Button onClick={() => setActiveTab('browse')}>
                    <Database className="w-4 h-4 mr-2" />
                    View'ları Keşfet
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Deploy Dialog */}
      <Dialog open={deployDialogOpen} onOpenChange={setDeployDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>View'ı Başka Firmaya Deploy Et</DialogTitle>
            <DialogDescription>
              Bu view'ı başka bir veritabanına kopyalayın
            </DialogDescription>
          </DialogHeader>

          {selectedViewToDeploy && (
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 rounded-lg border">
                <p className="text-sm text-slate-600 mb-1">Kaynak View</p>
                <p className="font-medium">{selectedViewToDeploy.fullName}</p>
                <p className="text-sm text-slate-500">
                  from {selectedViewToDeploy.connectionName}
                </p>
              </div>

              <div className="space-y-2">
                <Label>Hedef Bağlantı *</Label>
                <Select value={targetConnection} onValueChange={setTargetConnection}>
                  <SelectTrigger>
                    <SelectValue placeholder="Hedef bağlantı seçin..." />
                  </SelectTrigger>
                  <SelectContent>
                    {connections
                      .filter((c) => c.name !== selectedViewToDeploy.connectionName)
                      .map((conn) => (
                        <SelectItem key={conn.name} value={conn.name}>
                          <div className="flex items-center gap-2">
                            <Database className="w-4 h-4" />
                            {conn.name}
                          </div>
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Yeni Schema Adı</Label>
                  <Input
                    value={newSchemaName}
                    onChange={(e) => setNewSchemaName(e.target.value)}
                    placeholder={selectedViewToDeploy.schemaName}
                  />
                  <p className="text-xs text-slate-500">
                    Boş bırakılırsa: {selectedViewToDeploy.schemaName}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Yeni View Adı</Label>
                  <Input
                    value={newViewName}
                    onChange={(e) => setNewViewName(e.target.value)}
                    placeholder={selectedViewToDeploy.viewName}
                  />
                  <p className="text-xs text-slate-500">
                    Boş bırakılırsa: {selectedViewToDeploy.viewName}
                  </p>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeployDialogOpen(false)}
              disabled={loading}
            >
              İptal
            </Button>
            <Button onClick={handleDeployView} disabled={loading || !targetConnection}>
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Deploy Ediliyor...
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Deploy Et
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}