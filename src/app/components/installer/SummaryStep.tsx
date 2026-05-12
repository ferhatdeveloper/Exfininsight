import { Card } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { Check } from 'lucide-react';
import { InstallerConfig } from './InstallerWizard';

interface SummaryStepProps {
  config: InstallerConfig;
  setConfig: (config: InstallerConfig) => void;
  onNext: () => void;
}

export function SummaryStep({ config }: SummaryStepProps) {
  const installationTasks = [
    'Python sanal ortamı oluşturulacak',
    'Apache Superset kurulacak',
    'Veritabanı şeması oluşturulacak',
    'Admin kullanıcısı yaratılacak',
    config.redisEnabled ? 'Redis cache yapılandırılacak' : null,
    'Superset servisi başlatılacak',
  ].filter(Boolean);

  return (
    <div className="space-y-6 py-4">
      <div className="space-y-4">
        <div>
          <h3 className="mb-3">Veritabanı Yapılandırması</h3>
          <Card className="p-4 bg-slate-50">
            <div className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tür:</span>
                <span>
                  {config.dbType === 'postgresql' ? 'PostgreSQL' : 'SQLite'}
                </span>
              </div>
              {config.dbType === 'postgresql' && (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Host:</span>
                    <span>{config.dbHost}:{config.dbPort}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Database:</span>
                    <span>{config.dbName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Kullanıcı:</span>
                    <span>{config.dbUsername}</span>
                  </div>
                </>
              )}
            </div>
          </Card>
        </div>

        <div>
          <h3 className="mb-3">Admin Ayarları</h3>
          <Card className="p-4 bg-slate-50">
            <div className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">E-posta:</span>
                <span>{config.adminEmail}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Superset Port:</span>
                <span>{config.supersetPort}</span>
              </div>
            </div>
          </Card>
        </div>

        <div>
          <h3 className="mb-3">Cache Ayarları</h3>
          <Card className="p-4 bg-slate-50">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Redis Cache:</span>
              <Badge variant={config.redisEnabled ? 'default' : 'secondary'}>
                {config.redisEnabled ? 'Aktif' : 'Pasif'}
              </Badge>
            </div>
            {config.redisEnabled && (
              <div className="mt-3 pt-3 border-t text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Host:</span>
                  <span>{config.redisHost}:{config.redisPort}</span>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>

      <div className="pt-4 border-t">
        <h3 className="mb-4">Kurulum Adımları</h3>
        <div className="space-y-2">
          {installationTasks.map((task, index) => (
            <div key={index} className="flex items-start gap-3">
              <div className="w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Check className="w-3 h-3 text-primary" />
              </div>
              <span className="text-sm">{task}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <p className="text-sm text-blue-900">
          <strong>Not:</strong> Kurulum birkaç dakika sürebilir. Tarayıcınızı kapatmayın.
        </p>
      </div>
    </div>
  );
}
