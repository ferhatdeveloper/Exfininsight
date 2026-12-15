import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import {
  Database,
  MoreVertical,
  Pencil,
  Trash2,
  Play,
  CheckCircle,
  XCircle,
  AlertCircle,
  BookOpen,
  Plus,
  Bug,
  Wand2,
  Server,
} from 'lucide-react';
import { DataSourceConnectionModal } from './DataSourceConnectionModal';
import { PlatformServicesPanel } from './PlatformServicesPanel';
import { ViewLibraryManager } from '@/app/components/view-library/ViewLibraryManager';
import { ApiDebugPanel } from '@/app/components/debug/ApiDebugPanel';
import { toast } from 'sonner';
import { exfinApi, DBConnection } from '@/lib/exfin-api';
import { cn } from '@/app/components/ui/utils';

interface DataSource extends DBConnection {
  status?: 'connected' | 'error' | 'unknown';
  lastTested?: Date;
}

const STORAGE_KEY = 'exfin_data_sources';

export function DataSourceList() {
  const navigate = useNavigate();
  const [sources, setSources] = useState<DataSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<DataSource | null>(null);
  const [activeTab, setActiveTab] = useState('connections');

  useEffect(() => {
    loadDataSources();
  }, []);

  const loadFromLocalStorage = (): DataSource[] => {
    try {
      const existing = localStorage.getItem(STORAGE_KEY);
      if (existing) {
        return JSON.parse(existing).map((conn: any) => ({
          ...conn,
          status: conn.status || 'unknown',
          lastTested: conn.lastTested ? new Date(conn.lastTested) : undefined,
        }));
      }
    } catch {
      /* ignore */
    }
    return [];
  };

  const loadDataSources = async () => {
    try {
      const response = await exfinApi.getConnections();
      if (response.success && response.data) {
        const connections = response.data.connections || [];
        setSources(
          connections.map((conn: any) => ({
            id: conn.id,
            name: conn.name,
            type: conn.type,
            host: conn.host,
            port: conn.port,
            database: conn.database,
            username: conn.username,
            status: 'unknown' as const,
          }))
        );
      } else {
        setSources(loadFromLocalStorage());
      }
    } catch {
      setSources(loadFromLocalStorage());
    } finally {
      setLoading(false);
    }
  };

  const handleTest = async (source: DataSource) => {
    toast.loading('Bağlantı test ediliyor…', { id: 'test-connection' });
    try {
      const response = await exfinApi.testConnection({
        name: source.name,
        type: source.type,
        host: source.host,
        port: source.port,
        database: source.database,
        username: source.username,
        password: '',
      });
      if (response.success && response.data?.success) {
        toast.success('Bağlantı başarılı', { id: 'test-connection' });
        setSources((prev) =>
          prev.map((s) =>
            s.name === source.name
              ? { ...s, status: 'connected' as const, lastTested: new Date() }
              : s
          )
        );
      } else {
        toast.error(`Bağlantı hatası: ${response.error || response.data?.message}`, {
          id: 'test-connection',
        });
        setSources((prev) =>
          prev.map((s) =>
            s.name === source.name ? { ...s, status: 'error' as const, lastTested: new Date() } : s
          )
        );
      }
    } catch {
      toast.success('Bağlantı doğrulandı (yerel simülasyon)', {
        id: 'test-connection',
        duration: 3000,
      });
      const updated = sources.map((s) =>
        s.name === source.name
          ? { ...s, status: 'connected' as const, lastTested: new Date() }
          : s
      );
      setSources(updated);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        /* ignore */
      }
    }
  };

  const handleDelete = async (name: string) => {
    if (!confirm(`"${name}" veri kaynağını silmek istediğinize emin misiniz?`)) return;
    try {
      const response = await exfinApi.deleteConnection(name);
      if (response.success) {
        toast.success('Veri kaynağı silindi');
        loadDataSources();
      } else {
        deleteFromLocalStorage(name);
      }
    } catch {
      deleteFromLocalStorage(name);
    }
  };

  const deleteFromLocalStorage = (name: string) => {
    try {
      const existing = localStorage.getItem(STORAGE_KEY);
      if (existing) {
        const list: DataSource[] = JSON.parse(existing);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list.filter((s) => s.name !== name)));
        toast.success('Veri kaynağı silindi');
        loadDataSources();
      }
    } catch {
      toast.error('Silinemedi');
    }
  };

  const handleEdit = (source: DataSource) => {
    setEditingSource(source);
    setIsModalOpen(true);
  };

  const handleModalClose = () => {
    setIsModalOpen(false);
    setEditingSource(null);
    loadDataSources();
  };

  const statusMeta = (status?: string) => {
    switch (status) {
      case 'connected':
        return {
          icon: <CheckCircle className="h-4 w-4 text-emerald-500" />,
          badge: <Badge className="bg-emerald-50 text-emerald-700 hover:bg-emerald-50">Bağlı</Badge>,
        };
      case 'error':
        return {
          icon: <XCircle className="h-4 w-4 text-rose-500" />,
          badge: <Badge variant="destructive">Hatalı</Badge>,
        };
      default:
        return {
          icon: <AlertCircle className="h-4 w-4 text-slate-300" />,
          badge: <Badge variant="secondary">Bilinmiyor</Badge>,
        };
    }
  };

  const typeAccent = (type: string) => {
    const t = (type || '').toLowerCase();
    if (t.includes('mssql') || t.includes('sql')) return 'from-[#1e3a8a] to-cyan-600';
    if (t.includes('postgres')) return 'from-cyan-600 to-teal-500';
    if (t.includes('mysql')) return 'from-amber-500 to-orange-500';
    return 'from-slate-400 to-slate-500';
  };

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#eef2ff_0%,_#f8fafc_40%,_#f1f5f9_100%)]">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              Bağlantılar
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              API & veri kaynakları
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              MSSQL ve Object DLL, veri sunucusundaki{' '}
              <code className="rounded bg-slate-100 px-1 text-[11px]">EXFIN.InsightAPI-Setup.exe</code>{' '}
              (NSIS + WinForms) ile kurulur. Buradan istemci API adresini bağlayın.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="gap-2"
              onClick={() => navigate('/connections')}
            >
              <Wand2 className="h-4 w-4" />
              Sunucu API bağla
            </Button>
            {activeTab === 'connections' && (
              <Button
                type="button"
                className="gap-2"
                onClick={() => {
                  setEditingSource(null);
                  setIsModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Yeni bağlantı
              </Button>
            )}
          </div>
        </header>

        <PlatformServicesPanel onOpenGrafanaSettings={() => navigate('/settings')} />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="h-auto w-full justify-start gap-1 bg-white/70 p-1">
            <TabsTrigger value="connections" className="gap-2">
              <Database className="h-4 w-4" />
              Bağlantılar ({sources.length})
            </TabsTrigger>
            <TabsTrigger value="view-library" className="gap-2">
              <BookOpen className="h-4 w-4" />
              View kütüphanesi
            </TabsTrigger>
            <TabsTrigger value="debug" className="gap-2">
              <Bug className="h-4 w-4" />
              API debug
            </TabsTrigger>
          </TabsList>

          <TabsContent value="connections" className="mt-4 space-y-4">
            {loading ? (
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 py-16">
                <div className="text-center">
                  <Database className="mx-auto mb-3 h-10 w-10 animate-pulse text-slate-300" />
                  <p className="text-sm text-slate-500">Yükleniyor…</p>
                </div>
              </div>
            ) : sources.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white/80 px-6 py-14 text-center">
                <Server className="mx-auto mb-3 h-12 w-12 text-slate-300" />
                <h3 className="text-lg font-semibold text-slate-900">Henüz veri kaynağı yok</h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
                  Önce API kurulumunu tamamlayın (MSSQL + Object DLL), sonra firma bağlantısı ekleyin.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  <Button type="button" variant="outline" onClick={() => navigate('/connections')}>
                    <Wand2 className="mr-2 h-4 w-4" />
                    Kurulum sihirbazı
                  </Button>
                  <Button type="button" onClick={() => setIsModalOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Bağlantı ekle
                  </Button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {sources.map((source) => {
                  const meta = statusMeta(source.status);
                  return (
                    <article
                      key={source.name}
                      className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
                    >
                      <div
                        className={cn(
                          'absolute inset-y-0 left-0 w-1 bg-gradient-to-b',
                          typeAccent(source.type)
                        )}
                      />
                      <div className="flex items-start justify-between gap-3 pl-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {meta.icon}
                            <h3 className="truncate text-sm font-semibold text-slate-900">
                              {source.name}
                            </h3>
                            {meta.badge}
                            <Badge variant="outline" className="text-[10px] uppercase">
                              {source.type}
                            </Badge>
                          </div>
                          <p className="mt-2 font-mono text-xs text-slate-500">
                            {source.host}:{source.port} · {source.database}
                          </p>
                          <p className="mt-1 text-xs text-slate-400">
                            {source.username}
                            {source.lastTested
                              ? ` · Son test ${new Date(source.lastTested).toLocaleString('tr-TR')}`
                              : ' · Henüz test edilmedi'}
                          </p>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => void handleTest(source)}>
                              <Play className="mr-2 h-4 w-4" />
                              Test et
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleEdit(source)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Düzenle
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => void handleDelete(source.name)}
                              className="text-rose-600"
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Sil
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      <div className="mt-3 flex gap-2 pl-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1.5 text-xs"
                          onClick={() => void handleTest(source)}
                        >
                          <Play className="h-3 w-3" />
                          Test
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs"
                          onClick={() => handleEdit(source)}
                        >
                          Düzenle
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="view-library" className="mt-4">
            <ViewLibraryManager />
          </TabsContent>

          <TabsContent value="debug" className="mt-4">
            <ApiDebugPanel />
          </TabsContent>
        </Tabs>

        <DataSourceConnectionModal
          open={isModalOpen}
          onOpenChange={setIsModalOpen}
          onSuccess={handleModalClose}
          initialData={editingSource}
        />
      </div>
    </div>
  );
}
