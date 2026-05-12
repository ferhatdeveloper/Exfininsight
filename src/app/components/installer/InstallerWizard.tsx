import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Progress } from '@/app/components/ui/progress';
import { WelcomeStep } from './WelcomeStep';
import { DatabaseStep } from './DatabaseStep';
import { AdminStep } from './AdminStep';
import { RedisStep } from './RedisStep';
import { SummaryStep } from './SummaryStep';
import { CompletedStep } from './CompletedStep';
import { ChevronRight, ChevronLeft, Check } from 'lucide-react';

export type InstallerConfig = {
  dbType: 'postgresql' | 'sqlite';
  dbHost: string;
  dbPort: string;
  dbName: string;
  dbUsername: string;
  dbPassword: string;
  adminEmail: string;
  adminPassword: string;
  supersetPort: string;
  redisEnabled: boolean;
  redisHost: string;
  redisPort: string;
};

interface InstallerWizardProps {
  onComplete: () => void;
}

export function InstallerWizard({ onComplete }: InstallerWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [config, setConfig] = useState<InstallerConfig>({
    dbType: 'postgresql',
    dbHost: 'localhost',
    dbPort: '5432',
    dbName: 'superset',
    dbUsername: 'superset',
    dbPassword: '',
    adminEmail: '',
    adminPassword: '',
    supersetPort: '8088',
    redisEnabled: true,
    redisHost: 'localhost',
    redisPort: '6379',
  });

  const totalSteps = 6;
  const progress = (currentStep / (totalSteps - 1)) * 100;

  const steps = [
    { title: 'Hoş Geldiniz', description: 'EXFIN Insight kurulumuna başlayın', component: WelcomeStep },
    { title: 'Veritabanı', description: 'Metadata veritabanı yapılandırması', component: DatabaseStep },
    { title: 'Yönetici', description: 'Admin hesabı oluşturun', component: AdminStep },
    { title: 'Redis Cache', description: 'Önbellek ayarları (opsiyonel)', component: RedisStep },
    { title: 'Özet', description: 'Kurulum bilgilerini kontrol edin', component: SummaryStep },
    { title: 'Tamamlandı', description: 'Kurulum başarıyla tamamlandı', component: CompletedStep },
  ];

  const CurrentStepComponent = steps[currentStep].component;

  const handleNext = () => {
    if (currentStep < totalSteps - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-6">
      <div className="w-full max-w-5xl">
        {/* Header */}
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary rounded-2xl mb-4 shadow-lg shadow-primary/20">
            <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-4xl font-bold text-white mb-2">EXFIN Insight</h1>
          <p className="text-slate-400 text-lg">Apache Superset Enterprise BI Platform</p>
        </div>

        {/* Step Indicators */}
        {currentStep < totalSteps - 1 && (
          <div className="mb-8">
            <div className="flex items-center justify-between">
              {steps.slice(0, -1).map((step, index) => (
                <div key={index} className="flex items-center flex-1">
                  <div className="flex flex-col items-center">
                    <div 
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold transition-all ${
                        index < currentStep
                          ? 'bg-primary text-white shadow-lg shadow-primary/30'
                          : index === currentStep
                          ? 'bg-primary text-white shadow-lg shadow-primary/50 ring-4 ring-primary/20'
                          : 'bg-slate-700 text-slate-400'
                      }`}
                    >
                      {index < currentStep ? <Check className="w-5 h-5" /> : index + 1}
                    </div>
                    <span className={`mt-2 text-xs font-medium ${
                      index <= currentStep ? 'text-white' : 'text-slate-500'
                    }`}>
                      {step.title}
                    </span>
                  </div>
                  {index < steps.length - 2 && (
                    <div 
                      className={`flex-1 h-0.5 mx-2 transition-all ${
                        index < currentStep ? 'bg-primary' : 'bg-slate-700'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Progress Bar */}
        {currentStep > 0 && currentStep < totalSteps - 1 && (
          <div className="mb-6">
            <div className="flex justify-between mb-2 text-sm">
              <span className="text-slate-400">Adım {currentStep} / {totalSteps - 2}</span>
              <span className="text-slate-400">{Math.round(progress)}% Tamamlandı</span>
            </div>
            <Progress value={progress} className="h-2 bg-slate-700" />
          </div>
        )}

        {/* Main Card */}
        <Card className="shadow-2xl border-slate-700 bg-white/95 backdrop-blur">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-2xl">{steps[currentStep].title}</CardTitle>
            <CardDescription className="text-base">
              {steps[currentStep].description}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-6">
            <CurrentStepComponent config={config} setConfig={setConfig} onNext={handleNext} onComplete={onComplete} />
          </CardContent>
        </Card>

        {/* Navigation Buttons */}
        {currentStep > 0 && currentStep < totalSteps - 1 && (
          <div className="flex justify-between mt-6">
            <Button 
              variant="outline" 
              onClick={handleBack}
              className="bg-white/10 border-slate-600 text-white hover:bg-white/20"
            >
              <ChevronLeft className="w-4 h-4 mr-2" />
              Geri
            </Button>
            <Button 
              onClick={handleNext} 
              className="bg-primary hover:bg-primary/90 shadow-lg shadow-primary/30"
            >
              {currentStep === totalSteps - 2 ? 'Kurulumu Başlat' : 'İleri'}
              <ChevronRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}