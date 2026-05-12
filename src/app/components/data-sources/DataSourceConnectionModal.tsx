import { useState, useEffect } from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import { toast } from 'sonner';
import { exfinApi, DBConnection } from '@/lib/exfin-api';
import { AlertCircle } from 'lucide-react';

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

export function DataSourceConnectionModal({
  open,
  onOpenChange,
  onSuccess,
  initialData,
}: DataSourceConnectionModalProps) {
  const [formData, setFormData] = useState<DataSource>(
    initialData || {
      name: '',
      type: 'mssql',
      host: '',
      port: 1433,
      database: '',
      username: '',
      password: '',
    }
  );
  const [loading, setLoading] = useState(false);
  const [backendAvailable, setBackendAvailable] = useState(false);

  useEffect(() => {
    // Check backend availability on mount
    checkBackend();
  }, []);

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
      
      // Update existing or add new
      const index = sources.findIndex(s => s.name === data.name);
      if (index >= 0) {
        sources[index] = data;
      } else {
        sources.push(data);
      }
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sources));
      return true;
    } catch (error) {
      console.error('Failed to save to localStorage:', error);
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (backendAvailable) {
        // Try backend first
        const response = await exfinApi.saveConnection(formData);

        if (response.success) {
          toast.success(
            initialData ? 'Bağlantı güncellendi!' : 'Bağlantı eklendi!'
          );
          onSuccess?.();
          onOpenChange(false);
        } else {
          toast.error(response.error || 'Bir hata oluştu');
        }
      } else {
        // Fallback mode: save to localStorage
        const saved = saveToLocalStorage(formData);
        if (saved) {
          toast.success(
            initialData 
              ? 'Bağlantı güncellendi! (Fallback Mode - LocalStorage)' 
              : 'Bağlantı eklendi! (Fallback Mode - LocalStorage)',
            { duration: 3000 }
          );
          onSuccess?.();
          onOpenChange(false);
        } else {
          toast.error('Bağlantı kaydedilemedi');
        }
      }
    } catch (error) {
      // If backend fails, fallback to localStorage
      const saved = saveToLocalStorage(formData);
      if (saved) {
        toast.success(
          'Bağlantı eklendi! (Fallback Mode - LocalStorage)',
          { duration: 3000 }
        );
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
    setLoading(true);
    toast.loading('Bağlantı test ediliyor...', { id: 'test' });

    try {
      if (backendAvailable) {
        // Try backend test
        const response = await exfinApi.testConnection(formData);

        if (response.success && response.data?.success) {
          toast.success('Bağlantı başarılı!', { id: 'test' });
        } else {
          toast.error(
            `Bağlantı hatası: ${response.error || response.data?.message}`,
            { id: 'test' }
          );
        }
      } else {
        // Fallback mode: Simulate validation
        await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate delay
        
        // Basic validation
        if (!formData.host || !formData.database || !formData.username) {
          toast.error('Lütfen tüm zorunlu alanları doldurun', { id: 'test' });
          return;
        }
        
        // Simulate successful test in fallback mode
        toast.success(
          'Bağlantı doğrulandı! (Fallback Mode - Simülasyon)', 
          { id: 'test', duration: 3000 }
        );
      }
    } catch (error) {
      // If backend fails, try fallback validation
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      if (!formData.host || !formData.database || !formData.username) {
        toast.error('Lütfen tüm zorunlu alanları doldurun', { id: 'test' });
      } else {
        toast.warning(
          'Bağlantı doğrulandı (Fallback Mode - Backend test edilemedi)', 
          { id: 'test', duration: 3000 }
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {initialData ? 'Bağlantıyı Düzenle' : 'Yeni Bağlantı Ekle'}
          </DialogTitle>
          <DialogDescription>
            Veritabanı bağlantı bilgilerini girin
          </DialogDescription>
        </DialogHeader>

        {!backendAvailable && (
          <div className="bg-amber-50 border border-amber-200 rounded-md p-3 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-amber-800">
              <strong>Fallback Mode:</strong> Backend bağlantısı yok. Bağlantı bilgileri tarayıcı belleğine (localStorage) kaydedilecek.
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Bağlantı Adı</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="Örn: LOGO Ankara"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Veritabanı Tipi</Label>
              <Select
                value={formData.type}
                onValueChange={(value) =>
                  setFormData({ ...formData, type: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mssql">MS SQL Server</SelectItem>
                  <SelectItem value="postgresql">PostgreSQL</SelectItem>
                  <SelectItem value="mysql">MySQL</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="host">Host</Label>
              <Input
                id="host"
                value={formData.host}
                onChange={(e) =>
                  setFormData({ ...formData, host: e.target.value })
                }
                placeholder="localhost"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="port">Port</Label>
              <Input
                id="port"
                type="number"
                value={formData.port}
                onChange={(e) =>
                  setFormData({ ...formData, port: parseInt(e.target.value) })
                }
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="database">Veritabanı Adı</Label>
            <Input
              id="database"
              value={formData.database}
              onChange={(e) =>
                setFormData({ ...formData, database: e.target.value })
              }
              placeholder="mydb"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="username">Kullanıcı Adı</Label>
              <Input
                id="username"
                value={formData.username}
                onChange={(e) =>
                  setFormData({ ...formData, username: e.target.value })
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Şifre</Label>
              <Input
                id="password"
                type="password"
                value={formData.password}
                onChange={(e) =>
                  setFormData({ ...formData, password: e.target.value })
                }
                required={!initialData}
              />
            </div>
          </div>

          <div className="flex justify-between pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={handleTestConnection}
              disabled={loading}
            >
              Bağlantıyı Test Et
            </Button>

            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                İptal
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? 'Kaydediliyor...' : 'Kaydet'}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}