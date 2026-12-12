import { useState } from 'react';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Button } from '@/app/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { DataSource } from './DataSourceModal';

interface DataSourceFormProps {
  source: DataSource | null;
  onSave: (source: DataSource) => void;
  onCancel: () => void;
}

export function DataSourceForm({ source, onSave, onCancel }: DataSourceFormProps) {
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [formData, setFormData] = useState<Partial<DataSource>>(
    source || {
      name: '',
      type: 'mssql',
      erpType: 'LOGO',
      location: '',
      isActive: true,
      companyNo: '',
      periodNo: '',
      host: '',
      port: '',
      database: '',
    }
  );

  const handleTestConnection = () => {
    setTestStatus('testing');
    setTimeout(() => {
      setTestStatus('success');
    }, 1500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData as DataSource);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="name">Kaynak Adı *</Label>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder="Örn: LOGO Ankara"
            required
            className="bg-white"
          />
        </div>

        <div>
          <Label htmlFor="type">Kaynak Türü *</Label>
          <Select
            value={formData.type}
            onValueChange={(value: 'mssql' | 'postgresql' | 'api') =>
              setFormData({ ...formData, type: value })
            }
          >
            <SelectTrigger id="type" className="bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mssql">MSSQL Server</SelectItem>
              <SelectItem value="postgresql">PostgreSQL</SelectItem>
              <SelectItem value="api">REST API</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="erpType">ERP Türü *</Label>
          <Select
            value={formData.erpType}
            onValueChange={(value: 'LOGO' | 'NEBIM' | 'CUSTOM') =>
              setFormData({ ...formData, erpType: value })
            }
          >
            <SelectTrigger id="erpType" className="bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="LOGO">LOGO</SelectItem>
              <SelectItem value="NEBIM">NEBIM</SelectItem>
              <SelectItem value="CUSTOM">Custom / Diğer</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label htmlFor="location">Lokasyon Adı *</Label>
          <Input
            id="location"
            value={formData.location}
            onChange={(e) => setFormData({ ...formData, location: e.target.value })}
            placeholder="Örn: Ankara Merkez"
            required
            className="bg-white"
          />
        </div>
      </div>

      {/* ERP-specific fields */}
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="companyNo">Firma No</Label>
          <Input
            id="companyNo"
            value={formData.companyNo}
            onChange={(e) => setFormData({ ...formData, companyNo: e.target.value })}
            placeholder="001"
            className="bg-white"
          />
        </div>

        <div>
          <Label htmlFor="periodNo">Dönem No</Label>
          <Input
            id="periodNo"
            value={formData.periodNo}
            onChange={(e) => setFormData({ ...formData, periodNo: e.target.value })}
            placeholder="01"
            className="bg-white"
          />
        </div>
      </div>

      {/* Connection details for DB types */}
      {formData.type !== 'api' ? (
        <>
          <div className="border-t pt-4">
            <h4 className="mb-4">Veritabanı Bağlantı Bilgileri</h4>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="host">Host *</Label>
                <Input
                  id="host"
                  value={formData.host}
                  onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                  placeholder="10.0.1.50"
                  required
                  className="bg-white"
                />
              </div>

              <div>
                <Label htmlFor="port">Port *</Label>
                <Input
                  id="port"
                  value={formData.port}
                  onChange={(e) => setFormData({ ...formData, port: e.target.value })}
                  placeholder={formData.type === 'mssql' ? '1433' : '5432'}
                  required
                  className="bg-white"
                />
              </div>

              <div>
                <Label htmlFor="database">Database *</Label>
                <Input
                  id="database"
                  value={formData.database}
                  onChange={(e) => setFormData({ ...formData, database: e.target.value })}
                  placeholder="ERP_DB"
                  required
                  className="bg-white"
                />
              </div>

              <div>
                <Label htmlFor="username">Kullanıcı Adı *</Label>
                <Input
                  id="username"
                  placeholder="db_user"
                  required
                  className="bg-white"
                />
              </div>

              <div className="md:col-span-2">
                <Label htmlFor="password">Şifre *</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  required
                  className="bg-white"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={handleTestConnection}
              variant="outline"
              disabled={testStatus === 'testing'}
            >
              {testStatus === 'testing' && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {testStatus === 'idle' && 'Bağlantıyı Test Et'}
              {testStatus === 'testing' && 'Test Ediliyor...'}
              {testStatus === 'success' && (
                <>
                  <CheckCircle2 className="w-4 h-4 mr-2 text-success" />
                  Bağlantı Başarılı
                </>
              )}
              {testStatus === 'error' && (
                <>
                  <XCircle className="w-4 h-4 mr-2 text-destructive" />
                  Bağlantı Hatası
                </>
              )}
            </Button>

            {testStatus === 'success' && (
              <Alert className="flex-1 border-success/50 bg-success/5 py-2">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <AlertDescription className="text-success text-sm">
                  Bağlantı başarılı! Kaynak kaydedilebilir.
                </AlertDescription>
              </Alert>
            )}
          </div>
        </>
      ) : (
        <div className="border-t pt-4">
          <h4 className="mb-4">API Bağlantı Bilgileri</h4>
          <div className="space-y-4">
            <div>
              <Label htmlFor="apiUrl">Base URL *</Label>
              <Input
                id="apiUrl"
                placeholder="https://api.example.com/v1"
                required
                className="bg-white"
              />
            </div>

            <div>
              <Label htmlFor="authType">Auth Type *</Label>
              <Select defaultValue="apikey">
                <SelectTrigger id="authType" className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="apikey">API Key</SelectItem>
                  <SelectItem value="oauth">OAuth 2.0</SelectItem>
                  <SelectItem value="basic">Basic Auth</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="apiToken">API Token / Key *</Label>
              <Input
                id="apiToken"
                type="password"
                placeholder="••••••••••••••••"
                required
                className="bg-white"
              />
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button type="button" variant="outline" onClick={onCancel}>
          İptal
        </Button>
        <Button type="submit" className="bg-primary hover:bg-primary/90">
          {source ? 'Güncelle' : 'Kaydet'}
        </Button>
      </div>
    </form>
  );
}
