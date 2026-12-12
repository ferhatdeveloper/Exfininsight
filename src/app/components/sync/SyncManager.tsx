import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Progress } from '@/app/components/ui/progress';
import { Switch } from '@/app/components/ui/switch';
import { Label } from '@/app/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/components/ui/table';
import {
  Database,
  RefreshCw,
  CheckCircle,
  XCircle,
  Clock,
  HardDrive,
  Trash2,
  Settings,
  Activity,
} from 'lucide-react';
import { toast } from 'sonner';

interface CacheStats {
  dbPath: string;
  dbSize: string;
  dbSizeBytes: number;
  tables: Array<{
    connection_name: string;
    table_name: string;
    record_count: number;
    last_sync_timestamp: string;
    status: string;
  }>;
  totalRecords: number;
}

interface SyncStats {
  totalSyncs: number;
  successfulSyncs: number;
  failedSyncs: number;
  lastSyncTime: string | null;
  isAutoSyncEnabled: boolean;
  isSyncing: boolean;
  connections: Array<{
    connectionName: string;
    enabled: boolean;
    tablesCount: number;
    syncInterval: number;
  }>;
}

export function SyncManager() {
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [syncStats, setSyncStats] = useState<SyncStats | null>(null);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);

  // Check if running in Electron
  const isElectron = typeof window !== 'undefined' && window.electronAPI;

  useEffect(() => {
    if (isElectron) {
      loadStats();
      setupEventListeners();
    }

    return () => {
      // Cleanup listeners
    };
  }, [isElectron]);

  const loadStats = async () => {
    if (!isElectron) return;

    try {
      const [cache, sync] = await Promise.all([
        window.electronAPI.sqlite.getStats(),
        window.electronAPI.sync.getStats(),
      ]);

      setCacheStats(cache);
      setSyncStats(sync);
      setAutoSyncEnabled(sync.isAutoSyncEnabled);
    } catch (error) {
      console.error('Failed to load stats:', error);
    }
  };

  const setupEventListeners = () => {
    if (!isElectron) return;

    window.electronAPI.sync.onSyncStarted(() => {
      setIsSyncing(true);
      setSyncProgress(0);
      toast.info('Senkronizasyon başladı...');
    });

    window.electronAPI.sync.onSyncCompleted((results: any) => {
      setIsSyncing(false);
      setSyncProgress(100);
      loadStats();

      const successCount = results.filter((r: any) => r.success).length;
      toast.success(`Senkronizasyon tamamlandı: ${successCount}/${results.length} başarılı`);
    });

    window.electronAPI.sync.onTableCompleted((data: any) => {
      toast.success(
        `${data.connectionName}.${data.tableName} senkronize edildi (${data.result.recordsFetched} kayıt)`
      );
    });
  };

  const handleToggleAutoSync = async () => {
    if (!isElectron) return;

    try {
      if (autoSyncEnabled) {
        await window.electronAPI.sync.stopAuto();
        setAutoSyncEnabled(false);
        toast.success('Otomatik senkronizasyon durduruldu');
      } else {
        await window.electronAPI.sync.startAuto(300000); // 5 dakika
        setAutoSyncEnabled(true);
        toast.success('Otomatik senkronizasyon başlatıldı');
      }
    } catch (error) {
      console.error('Toggle auto sync error:', error);
      toast.error('İşlem başarısız oldu');
    }
  };

  const handleManualSync = async () => {
    if (!isElectron || isSyncing) return;

    try {
      setIsSyncing(true);
      await window.electronAPI.sync.syncAll();
    } catch (error) {
      console.error('Manual sync error:', error);
      toast.error('Senkronizasyon başarısız oldu');
      setIsSyncing(false);
    }
  };

  const handleClearCache = async (connectionName: string, tableName: string) => {
    if (!isElectron) return;

    if (!confirm(`${connectionName}.${tableName} cache'ini temizlemek istediğinize emin misiniz?`)) {
      return;
    }

    try {
      const result = await window.electronAPI.sqlite.clearCache(connectionName, tableName);
      if (result) {
        toast.success('Cache temizlendi');
        loadStats();
      }
    } catch (error) {
      console.error('Clear cache error:', error);
      toast.error('Cache temizleme başarısız');
    }
  };

  const handleOptimize = async () => {
    if (!isElectron) return;

    try {
      const result = await window.electronAPI.sqlite.optimize();
      if (result) {
        toast.success('Veritabanı optimize edildi');
        loadStats();
      }
    } catch (error) {
      console.error('Optimize error:', error);
      toast.error('Optimize işlemi başarısız');
    }
  };

  if (!isElectron) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <Database className="w-16 h-16 mb-4 text-slate-300" />
            <h3 className="text-lg font-semibold mb-2">Sadece Masaüstü Uygulamasında</h3>
            <p className="text-slate-600 max-w-md">
              Offline sync özelliği sadece EXFIN Insight masaüstü uygulamasında kullanılabilir.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div>
        <h2 className="text-3xl font-bold mb-2">Offline Senkronizasyon</h2>
        <p className="text-slate-600">
          Uzak sunucu verilerini yerel SQLite veritabanına senkronize edin
        </p>
      </div>

      {/* Sync Status Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Senkronizasyon Durumu</CardTitle>
              <CardDescription>Anlık senkronizasyon ve cache bilgileri</CardDescription>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Switch checked={autoSyncEnabled} onCheckedChange={handleToggleAutoSync} id="auto-sync" />
                <Label htmlFor="auto-sync" className="cursor-pointer">
                  Otomatik Sync
                </Label>
              </div>
              <Button onClick={handleManualSync} disabled={isSyncing}>
                <RefreshCw className={`w-4 h-4 mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Senkronize Ediliyor...' : 'Şimdi Senkronize Et'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isSyncing && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">İlerleme</span>
                <span className="font-medium">{syncProgress}%</span>
              </div>
              <Progress value={syncProgress} className="h-2" />
            </div>
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-50 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <Activity className="w-4 h-4 text-blue-600" />
                <span className="text-sm text-slate-600">Toplam Sync</span>
              </div>
              <p className="text-2xl font-bold">{syncStats?.totalSyncs || 0}</p>
            </div>

            <div className="bg-green-50 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <CheckCircle className="w-4 h-4 text-green-600" />
                <span className="text-sm text-slate-600">Başarılı</span>
              </div>
              <p className="text-2xl font-bold text-green-600">{syncStats?.successfulSyncs || 0}</p>
            </div>

            <div className="bg-red-50 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <XCircle className="w-4 h-4 text-red-600" />
                <span className="text-sm text-slate-600">Başarısız</span>
              </div>
              <p className="text-2xl font-bold text-red-600">{syncStats?.failedSyncs || 0}</p>
            </div>

            <div className="bg-purple-50 p-4 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <Clock className="w-4 h-4 text-purple-600" />
                <span className="text-sm text-slate-600">Son Sync</span>
              </div>
              <p className="text-sm font-medium">
                {syncStats?.lastSyncTime
                  ? new Date(syncStats.lastSyncTime).toLocaleTimeString('tr-TR')
                  : 'Henüz yok'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cache Stats Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Cache İstatistikleri</CardTitle>
              <CardDescription>
                Yerel veritabanı: {cacheStats?.dbSize || '0 MB'} - {cacheStats?.totalRecords || 0}{' '}
                kayıt
              </CardDescription>
            </div>
            <Button variant="outline" onClick={handleOptimize}>
              <Settings className="w-4 h-4 mr-2" />
              Optimize Et
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {cacheStats && cacheStats.tables.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bağlantı</TableHead>
                  <TableHead>Tablo</TableHead>
                  <TableHead className="text-right">Kayıt Sayısı</TableHead>
                  <TableHead>Son Sync</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead className="text-right">İşlem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cacheStats.tables.map((table) => (
                  <TableRow key={`${table.connection_name}_${table.table_name}`}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4 text-slate-400" />
                        <span className="font-medium">{table.connection_name}</span>
                      </div>
                    </TableCell>
                    <TableCell>{table.table_name}</TableCell>
                    <TableCell className="text-right font-mono">
                      {table.record_count.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">
                      {table.last_sync_timestamp
                        ? new Date(table.last_sync_timestamp).toLocaleString('tr-TR')
                        : '-'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={table.status === 'completed' ? 'default' : 'secondary'}
                        className={
                          table.status === 'completed'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-slate-100 text-slate-700'
                        }
                      >
                        {table.status === 'completed' ? 'Tamamlandı' : 'Bekliyor'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleClearCache(table.connection_name, table.table_name)}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="flex flex-col items-center justify-center p-12 text-center">
              <HardDrive className="w-16 h-16 mb-4 text-slate-300" />
              <h3 className="text-lg font-semibold mb-2">Henüz Cache Yok</h3>
              <p className="text-slate-600 max-w-md mb-4">
                Veri senkronizasyonu başlatın ve verileriniz yerel olarak cache'lensin
              </p>
              <Button onClick={handleManualSync}>
                <RefreshCw className="w-4 h-4 mr-2" />
                İlk Senkronizasyonu Başlat
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Connection Details */}
      {syncStats && syncStats.connections.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Bağlantı Ayarları</CardTitle>
            <CardDescription>
              {syncStats.connections.length} bağlantı yapılandırılmış
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {syncStats.connections.map((conn) => (
                <div
                  key={conn.connectionName}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-3 h-3 rounded-full ${
                        conn.enabled ? 'bg-green-500' : 'bg-slate-300'
                      }`}
                    />
                    <div>
                      <p className="font-medium">{conn.connectionName}</p>
                      <p className="text-sm text-slate-600">
                        {conn.tablesCount} tablo - Her {Math.round(conn.syncInterval / 60000)} dakikada
                      </p>
                    </div>
                  </div>
                  <Badge variant={conn.enabled ? 'default' : 'secondary'}>
                    {conn.enabled ? 'Aktif' : 'Pasif'}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// TypeScript global type declaration for Electron API
declare global {
  interface Window {
    electronAPI: {
      sqlite: {
        initialize: () => Promise<boolean>;
        getStats: () => Promise<CacheStats>;
        query: (
          connectionName: string,
          tableName: string,
          whereClause?: string,
          params?: any[]
        ) => Promise<any[]>;
        clearCache: (connectionName: string, tableName: string) => Promise<boolean>;
        optimize: () => Promise<boolean>;
      };
      sync: {
        initialize: (configs: any[]) => Promise<boolean>;
        startAuto: (intervalMs: number) => Promise<any>;
        stopAuto: () => Promise<any>;
        syncAll: () => Promise<any>;
        manualSync: (connectionName: string, tableName: string) => Promise<any>;
        getStats: () => Promise<SyncStats>;
        updateConfig: (connectionName: string, updates: any) => Promise<boolean>;
        onSyncStarted: (callback: () => void) => () => void;
        onSyncCompleted: (callback: (results: any) => void) => () => void;
        onTableCompleted: (callback: (data: any) => void) => () => void;
        onManualStarted: (callback: (data: any) => void) => () => void;
        onManualCompleted: (callback: (data: any) => void) => () => void;
      };
    };
  }
}
