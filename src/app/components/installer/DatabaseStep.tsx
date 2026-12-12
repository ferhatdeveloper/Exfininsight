import { useState } from 'react';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Button } from '@/app/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { InstallerConfig } from './InstallerWizard';

interface DatabaseStepProps {
  config: InstallerConfig;
  setConfig: (config: InstallerConfig) => void;
  onNext: () => void;
}

export function DatabaseStep({ config, setConfig }: DatabaseStepProps) {
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');

  const handleTestConnection = () => {
    setTestStatus('testing');
    // Simulate connection test
    setTimeout(() => {
      setTestStatus('success');
    }, 1500);
  };

  return (
    <div className="space-y-6 py-4">
      <div className="space-y-4">
        <div>
          <Label htmlFor="dbType">Veritabanı Türü</Label>
          <Select
            value={config.dbType}
            onValueChange={(value: 'postgresql' | 'sqlite') =>
              setConfig({ ...config, dbType: value })
            }
          >
            <SelectTrigger id="dbType" className="bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="postgresql">PostgreSQL (Önerilen)</SelectItem>
              <SelectItem value="sqlite">SQLite (Geliştirme)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {config.dbType === 'postgresql' && (
          <>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="dbHost">Host</Label>
                <Input
                  id="dbHost"
                  value={config.dbHost}
                  onChange={(e) => setConfig({ ...config, dbHost: e.target.value })}
                  placeholder="localhost"
                  className="bg-white"
                />
              </div>
              <div>
                <Label htmlFor="dbPort">Port</Label>
                <Input
                  id="dbPort"
                  value={config.dbPort}
                  onChange={(e) => setConfig({ ...config, dbPort: e.target.value })}
                  placeholder="5432"
                  className="bg-white"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="dbName">Database</Label>
              <Input
                id="dbName"
                value={config.dbName}
                onChange={(e) => setConfig({ ...config, dbName: e.target.value })}
                placeholder="superset"
                className="bg-white"
              />
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="dbUsername">Kullanıcı Adı</Label>
                <Input
                  id="dbUsername"
                  value={config.dbUsername}
                  onChange={(e) => setConfig({ ...config, dbUsername: e.target.value })}
                  placeholder="superset"
                  className="bg-white"
                />
              </div>
              <div>
                <Label htmlFor="dbPassword">Şifre</Label>
                <Input
                  id="dbPassword"
                  type="password"
                  value={config.dbPassword}
                  onChange={(e) => setConfig({ ...config, dbPassword: e.target.value })}
                  placeholder="••••••••"
                  className="bg-white"
                />
              </div>
            </div>
          </>
        )}

        {config.dbType === 'sqlite' && (
          <Alert>
            <AlertDescription>
              SQLite geliştirme ortamları için uygundur. Production için PostgreSQL önerilir.
            </AlertDescription>
          </Alert>
        )}
      </div>

      {config.dbType === 'postgresql' && (
        <div className="pt-4 border-t">
          <Button
            onClick={handleTestConnection}
            variant="outline"
            disabled={testStatus === 'testing'}
            className="w-full sm:w-auto"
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
            <Alert className="mt-4 border-success/50 bg-success/5">
              <CheckCircle2 className="h-4 w-4 text-success" />
              <AlertDescription className="text-success">
                Veritabanı bağlantısı başarıyla test edildi.
              </AlertDescription>
            </Alert>
          )}

          {testStatus === 'error' && (
            <Alert className="mt-4 border-destructive/50 bg-destructive/5">
              <XCircle className="h-4 w-4 text-destructive" />
              <AlertDescription className="text-destructive">
                Veritabanına bağlanılamadı. Lütfen ayarları kontrol edin.
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}
    </div>
  );
}
