import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { toast } from 'sonner';
import { exfinApi } from '@/lib/exfin-api';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  PlugZap,
  Server,
} from 'lucide-react';
import { cn } from '@/app/components/ui/utils';

interface DataSource {
  name: string;
  type: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
}

interface DataSourceConnectionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  initialData?: DataSource | null;
}

const STORAGE_KEY = 'exfin_data_sources';

const DB_TYPES = [
  {
    value: 'mssql',
    label: 'MS SQL Server',
    hint: 'LOGO / NEBIM birincil',
    defaultPort: 1433,
    accent: 'from-[#1e3a8a]/10 to-transparent',
  },
  {
    value: 'postgresql',
    label: 'PostgreSQL',
    hint: 'Analitik / meta',
    defaultPort: 5432,
    accent: 'from-cyan-500/10 to-transparent',
  },
  {
    value: 'mysql',
    label: 'MySQL',
    hint: 'Genel SQL',
    defaultPort: 3306,
    accent: 'from-amber-500/10 to-transparent',
  },
] as const;

const emptyForm = (): DataSource => ({
  name: '',
  type: 'mssql',
  host: '',
  port: 1433,
  database: '',
  username: '',
  password: '',
});

export function DataSourceConnectionModal({
  open,
  onOpenChange,
  onSuccess,
  initialData,
}: DataSourceConnectionModalProps) {
  const [formData, setFormData] = useState<DataSource>(emptyForm());
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [backendAvailable, setBackendAvailable] = useState(false);
  const [testOk, setTestOk] = useState<boolean | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormData(
      initialData
        ? {
            name: initialData.name,
            type: initialData.type || 'mssql',
            host: initialData.host,
            port: initialData.port,
            database: initialData.database,
            username: initialData.username,
            password: '',
          }
        : emptyForm()
    );
    setTestOk(null);
    void checkBackend();
  }, [open, initialData]);

  const checkBackend = async () => {
    try {
      const response = await exfinApi.getConnections();
      setBackendAvailable(response.success);
    } catch {
      setBackendAvailable(false);
    }
  };

  const saveToLocalStorage = (data: DataSource) => {
    try {
      const existing = localStorage.getItem(STORAGE_KEY);
      const sources: DataSource[] = existing ? JSON.parse(existing) : [];
      const index = sources.findIndex((s) => s.name === data.name);
      if (index >= 0) sources[index] = data;
      else sources.push(data);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sources));
      return true;
    } catch {
      return false;
    }
  };

  const selectType = (type: string, defaultPort: number) => {
    setFormData((prev) => ({
      ...prev,
      type,
      port: prev.type === type ? prev.port : defaultPort,
    }));
    setTestOk(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (backendAvailable) {
        const response = await exfinApi.saveConnection(formData);
        if (response.success) {
          toast.success(initialData ? 'Bağlantı güncellendi' : 'Bağlantı eklendi');
          onSuccess?.();
          onOpenChange(false);
        } else {
          toast.error(response.error || 'Bir hata oluştu');
        }
      } else {
        const saved = saveToLocalStorage(formData);
        if (saved) {
          toast.success(
            initialData
              ? 'Bağlantı güncellendi (yerel önbellek)'
              : 'Bağlantı eklendi (yerel önbellek)'
          );
          onSuccess?.();
          onOpenChange(false);
        } else {
          toast.error('Bağlantı kaydedilemedi');
        }
      }
    } catch {
      const saved = saveToLocalStorage(formData);
      if (saved) {
        toast.success('Bağlantı yerel önbelleğe kaydedildi');
        onSuccess?.();
        onOpenChange(false);
      } else {
        toast.error('Bağlantı kaydedilemedi');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestOk(null);
    toast.loading('Bağlantı test ediliyor…', { id: 'test' });

    try {
      if (backendAvailable) {
        const response = await exfinApi.testConnection(formData);
        if (response.success && response.data?.success) {
          setTestOk(true);
          toast.success('Bağlantı başarılı', { id: 'test' });
        } else {
          setTestOk(false);
          toast.error(
            `Bağlantı hatası: ${response.error || response.data?.message}`,
            { id: 'test' }
          );
        }
      } else {
        await new Promise((r) => setTimeout(r, 700));
        if (!formData.host || !formData.database || !formData.username) {
          setTestOk(false);
          toast.error('Zorunlu alanları doldurun', { id: 'test' });
          return;
        }
        setTestOk(true);
        toast.success('Alan doğrulaması tamam (EXFIN API yok — simülasyon)', {
          id: 'test',
          duration: 3500,
        });
      }
    } catch {
      if (!formData.host || !formData.database || !formData.username) {
        setTestOk(false);
        toast.error('Zorunlu alanları doldurun', { id: 'test' });
      } else {
        setTestOk(true);
        toast.warning('Test tamamlanamadı; alanlar geçerli görünüyor', { id: 'test' });
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto border-slate-200 p-0 sm:max-w-xl">
        <div className="border-b border-slate-100 bg-gradient-to-br from-[#1e3a8a]/[0.06] via-white to-cyan-50/40 px-6 pb-5 pt-6">
          <DialogHeader className="space-y-1.5 text-left">
            <DialogTitle className="text-xl tracking-tight text-slate-900">
              {initialData ? 'Bağlantıyı düzenle' : 'Yeni veri kaynağı'}
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              MSSQL / PostgreSQL / MySQL — EXFIN API üzerinden test ve kayıt
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 px-6 py-5">
          {!backendAvailable && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/90 px-3.5 py-3 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-medium">EXFIN API çevrimdışı</p>
                <p className="mt-0.5 text-xs text-amber-800/90">
                  Kayıt tarayıcı önbelleğine yazılır. Kalıcı bağlantı için{' '}
                  <code className="rounded bg-amber-100 px-1">VITE_EXFIN_API_URL</code> ve API
                  servisini ayağa kaldırın.
                </p>
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <Label className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Veritabanı tipi
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {DB_TYPES.map((t) => {
                const selected = formData.type === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => selectType(t.value, t.defaultPort)}
                    className={cn(
                      'relative overflow-hidden rounded-xl border px-3 py-3 text-left transition-all',
                      selected
                        ? 'border-[#1e3a8a] bg-white shadow-sm ring-1 ring-[#1e3a8a]/30'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white'
                    )}
                  >
                    <div
                      className={cn(
                        'pointer-events-none absolute inset-0 bg-gradient-to-br opacity-100',
                        t.accent
                      )}
                    />
                    <div className="relative">
                      <Database
                        className={cn(
                          'mb-2 h-4 w-4',
                          selected ? 'text-[#1e3a8a]' : 'text-slate-400'
                        )}
                      />
                      <div className="text-xs font-semibold text-slate-900">{t.label}</div>
                      <div className="mt-0.5 text-[10px] text-slate-500">{t.hint}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ds-name">Bağlantı adı</Label>
              <Input
                id="ds-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Örn. LOGO Ankara — üretim"
                required
                className="h-10"
              />
            </div>

            <div className="grid grid-cols-5 gap-3">
              <div className="col-span-3 space-y-2">
                <Label htmlFor="ds-host">Host</Label>
                <div className="relative">
                  <Server className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="ds-host"
                    value={formData.host}
                    onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                    placeholder="10.0.0.12 veya db.firma.local"
                    required
                    className="h-10 pl-9"
                  />
                </div>
              </div>
              <div className="col-span-2 space-y-2">
                <Label htmlFor="ds-port">Port</Label>
                <Input
                  id="ds-port"
                  type="number"
                  value={formData.port}
                  onChange={(e) =>
                    setFormData({ ...formData, port: parseInt(e.target.value || '0', 10) })
                  }
                  required
                  className="h-10"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ds-database">Veritabanı</Label>
              <Input
                id="ds-database"
                value={formData.database}
                onChange={(e) => setFormData({ ...formData, database: e.target.value })}
                placeholder="LOGO_001_2026"
                required
                className="h-10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="ds-user">Kullanıcı</Label>
                <Input
                  id="ds-user"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  required
                  className="h-10"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ds-pass">
                  Şifre{initialData ? ' (boş bırakılırsa değişmez)' : ''}
                </Label>
                <Input
                  id="ds-pass"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required={!initialData}
                  className="h-10"
                  autoComplete="new-password"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleTestConnection()}
              disabled={loading || testing}
              className="gap-2"
            >
              {testing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : testOk === true ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <PlugZap className="h-4 w-4" />
              )}
              Test et
            </Button>

            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                İptal
              </Button>
              <Button type="submit" disabled={loading || testing} className="min-w-[7.5rem]">
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Kaydediliyor
                  </>
                ) : (
                  'Kaydet'
                )}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
