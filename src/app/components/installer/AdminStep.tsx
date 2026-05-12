import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { Info } from 'lucide-react';
import { InstallerConfig } from './InstallerWizard';

interface AdminStepProps {
  config: InstallerConfig;
  setConfig: (config: InstallerConfig) => void;
  onNext: () => void;
}

export function AdminStep({ config, setConfig }: AdminStepProps) {
  return (
    <div className="space-y-6 py-4">
      <Alert>
        <Info className="h-4 w-4" />
        <AlertDescription>
          Bu bilgiler Superset'e ilk giriş için kullanılacaktır. Daha sonra değiştirilebilir.
        </AlertDescription>
      </Alert>

      <div className="space-y-4">
        <div>
          <Label htmlFor="adminEmail">Admin E-posta</Label>
          <Input
            id="adminEmail"
            type="email"
            value={config.adminEmail}
            onChange={(e) => setConfig({ ...config, adminEmail: e.target.value })}
            placeholder="admin@exfin.com"
            className="bg-white"
          />
          <p className="text-sm text-muted-foreground mt-1">
            Superset yönetici hesabı için e-posta adresi
          </p>
        </div>

        <div>
          <Label htmlFor="adminPassword">Admin Şifre</Label>
          <Input
            id="adminPassword"
            type="password"
            value={config.adminPassword}
            onChange={(e) => setConfig({ ...config, adminPassword: e.target.value })}
            placeholder="En az 8 karakter"
            className="bg-white"
          />
          <p className="text-sm text-muted-foreground mt-1">
            Güçlü bir şifre seçin (en az 8 karakter, büyük/küçük harf ve rakam içermeli)
          </p>
        </div>

        <div>
          <Label htmlFor="supersetPort">Superset Port</Label>
          <Input
            id="supersetPort"
            value={config.supersetPort}
            onChange={(e) => setConfig({ ...config, supersetPort: e.target.value })}
            placeholder="8088"
            className="bg-white"
          />
          <p className="text-sm text-muted-foreground mt-1">
            Superset web arayüzünün çalışacağı port (varsayılan: 8088)
          </p>
        </div>
      </div>
    </div>
  );
}
