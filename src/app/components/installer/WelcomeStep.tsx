import { Button } from '@/app/components/ui/button';
import { Sparkles, Database, BarChart3, Zap } from 'lucide-react';
import { InstallerConfig } from './InstallerWizard';

interface WelcomeStepProps {
  config: InstallerConfig;
  setConfig: (config: InstallerConfig) => void;
  onNext: () => void;
}

export function WelcomeStep({ onNext }: WelcomeStepProps) {
  return (
    <div className="space-y-8 py-6">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center w-20 h-20 bg-primary/10 rounded-2xl mb-4">
          <Sparkles className="w-10 h-10 text-primary" />
        </div>
        <h2 className="text-primary">EXFIN Insight'a Hoş Geldiniz</h2>
        <p className="text-muted-foreground max-w-2xl mx-auto">
          Kurumsal ERP AI BI Platformu - Apache Superset tabanlı güçlü iş zekası çözümü. 
          Bu sihirbaz size EXFIN Insight'ı kurma konusunda adım adım rehberlik edecektir.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
          <Database className="w-8 h-8 text-primary mb-3" />
          <h4 className="mb-2">Apache Superset</h4>
          <p className="text-sm text-muted-foreground">
            Merkezi BI platformu olarak Superset kurulumu
          </p>
        </div>
        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
          <BarChart3 className="w-8 h-8 text-accent mb-3" />
          <h4 className="mb-2">ERP Entegrasyonu</h4>
          <p className="text-sm text-muted-foreground">
            LOGO, NEBIM ve custom ERP sistemleri desteği
          </p>
        </div>
        <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
          <Zap className="w-8 h-8 text-accent mb-3" />
          <h4 className="mb-2">AI Destekli Analiz</h4>
          <p className="text-sm text-muted-foreground">
            Dashboard yorumlama ve akıllı içgörüler
          </p>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
        <h4 className="text-amber-900 mb-2">Ön Koşullar</h4>
        <ul className="text-sm text-amber-800 space-y-1">
          <li>• PostgreSQL veya SQLite veritabanı erişimi</li>
          <li>• Python 3.9+ yüklü olmalı</li>
          <li>• En az 4GB RAM önerilir</li>
          <li>• Port 8088 kullanılabilir olmalı</li>
        </ul>
      </div>

      <div className="flex justify-center pt-4">
        <Button onClick={onNext} size="lg" className="bg-primary hover:bg-primary/90">
          Kuruluma Başla
        </Button>
      </div>
    </div>
  );
}
