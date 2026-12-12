import { Button } from '@/app/components/ui/button';
import { Card } from '@/app/components/ui/card';
import { CheckCircle2, ExternalLink, Copy } from 'lucide-react';
import { InstallerConfig } from './InstallerWizard';

interface CompletedStepProps {
  config: InstallerConfig;
  setConfig: (config: InstallerConfig) => void;
  onNext: () => void;
  onComplete?: () => void;
}

export function CompletedStep({ config, onComplete }: CompletedStepProps) {
  const supersetUrl = `http://localhost:${config.supersetPort}`;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(supersetUrl);
  };

  const handleOpenSuperset = () => {
    // Dashboard'a geç
    if (onComplete) {
      onComplete();
    }
  };

  return (
    <div className="space-y-6 py-4">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center w-20 h-20 bg-success/10 rounded-full">
          <CheckCircle2 className="w-10 h-10 text-success" />
        </div>
        <div>
          <h2 className="text-success mb-2">Kurulum Tamamlandı!</h2>
          <p className="text-muted-foreground">
            EXFIN Insight başarıyla kuruldu ve çalışmaya hazır.
          </p>
        </div>
      </div>

      <Card className="p-6 bg-gradient-to-br from-primary/5 to-accent/5 border-primary/20">
        <div className="space-y-4">
          <div>
            <h4 className="mb-2">Superset Erişim Bilgileri</h4>
            <div className="space-y-2">
              <div className="flex items-center gap-2 p-3 bg-white rounded-lg border">
                <span className="text-sm flex-1 font-mono">{supersetUrl}</span>
                <Button size="sm" variant="ghost" onClick={handleCopyUrl}>
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
              <div className="grid sm:grid-cols-2 gap-2 text-sm">
                <div className="p-2 bg-white rounded border">
                  <span className="text-muted-foreground">Kullanıcı:</span>{' '}
                  <span>{config.adminEmail}</span>
                </div>
                <div className="p-2 bg-white rounded border">
                  <span className="text-muted-foreground">Şifre:</span>{' '}
                  <span>••••••••</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="space-y-3">
        <h4>Sonraki Adımlar</h4>
        <div className="space-y-2 text-sm">
          <div className="flex items-start gap-2">
            <span className="text-primary mt-0.5">1.</span>
            <span>Superset arayüzüne giriş yapın</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-primary mt-0.5">2.</span>
            <span>ERP veri kaynaklarınızı ekleyin (Topbar'dan "ERP / Data Sources")</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-primary mt-0.5">3.</span>
            <span>İlk dashboard'unuzu oluşturun</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="text-primary mt-0.5">4.</span>
            <span>AI Chat özelliğini kullanarak analizlerinizi derinleştirin</span>
          </div>
        </div>
      </div>

      <div className="flex justify-center pt-4">
        <Button onClick={handleOpenSuperset} size="lg" className="bg-primary hover:bg-primary/90">
          Superset'e Git
          <ExternalLink className="w-4 h-4 ml-2" />
        </Button>
      </div>

      <div className="bg-slate-50 border rounded-lg p-4 text-center">
        <p className="text-sm text-muted-foreground">
          Destek için:{' '}
          <a href="mailto:support@exfin.com" className="text-primary hover:underline">
            support@exfin.com
          </a>
        </p>
      </div>
    </div>
  );
}