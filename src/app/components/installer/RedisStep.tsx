import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Switch } from '@/app/components/ui/switch';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { Info } from 'lucide-react';
import { InstallerConfig } from './InstallerWizard';

interface RedisStepProps {
  config: InstallerConfig;
  setConfig: (config: InstallerConfig) => void;
  onNext: () => void;
}

export function RedisStep({ config, setConfig }: RedisStepProps) {
  return (
    <div className="space-y-6 py-4">
      <Alert>
        <Info className="h-4 w-4" />
        <AlertDescription>
          Redis önbellek performansı artırır ancak opsiyoneldir. Üretim ortamları için önerilir.
        </AlertDescription>
      </Alert>

      <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border">
        <div className="space-y-0.5">
          <Label>Redis Cache Kullan</Label>
          <p className="text-sm text-muted-foreground">
            Query sonuçlarını ve metadata'yı önbelleğe al
          </p>
        </div>
        <Switch
          checked={config.redisEnabled}
          onCheckedChange={(checked) => setConfig({ ...config, redisEnabled: checked })}
        />
      </div>

      {config.redisEnabled && (
        <div className="space-y-4 pt-4 border-t">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="redisHost">Redis Host</Label>
              <Input
                id="redisHost"
                value={config.redisHost}
                onChange={(e) => setConfig({ ...config, redisHost: e.target.value })}
                placeholder="localhost"
                className="bg-white"
              />
            </div>
            <div>
              <Label htmlFor="redisPort">Redis Port</Label>
              <Input
                id="redisPort"
                value={config.redisPort}
                onChange={(e) => setConfig({ ...config, redisPort: e.target.value })}
                placeholder="6379"
                className="bg-white"
              />
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-900">
              <strong>Not:</strong> Redis sunucusunun çalışır durumda olduğundan emin olun. 
              Kurulum sırasında bağlantı test edilecektir.
            </p>
          </div>
        </div>
      )}

      {!config.redisEnabled && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <p className="text-sm text-amber-900">
            Redis devre dışı. Büyük veri setleri için performans etkilenebilir.
          </p>
        </div>
      )}
    </div>
  );
}
