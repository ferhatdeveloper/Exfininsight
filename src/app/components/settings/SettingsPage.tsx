import { Link } from 'react-router';
import { useI18n } from '@/i18n';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Button } from '@/app/components/ui/button';
import { AIProviderSettings } from './AIProviderSettings';
import { AlertManager } from '@/app/components/alerts/AlertManager';
import { GrafanaSettingsSection } from '@/app/components/grafana/GrafanaEmbedWidget';
import { PlatformServicesPanel } from '@/app/components/data-sources/PlatformServicesPanel';
import { Brain, Bell, Database, User, Shield, Palette, LineChart, Wand2 } from 'lucide-react';

export function SettingsPage() {
  const { t } = useI18n();

  return (
    <div className="h-full bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold">{t('settings.title')}</h1>
            <p className="text-muted-foreground mt-1">
              {t('settings.pageSubtitle')}
            </p>
          </div>
          <Button asChild variant="outline" className="gap-2">
            <Link to="/connections">
              <Wand2 className="h-4 w-4" />
              {t('settings.connectServerApi')}
            </Link>
          </Button>
        </div>

        <Tabs defaultValue="ai" className="space-y-6">
          <TabsList className="grid grid-cols-3 md:grid-cols-7 w-full h-auto gap-1">
            <TabsTrigger value="ai" className="gap-2">
              <Brain className="w-4 h-4" />
              AI
            </TabsTrigger>
            <TabsTrigger value="grafana" className="gap-2">
              <LineChart className="w-4 h-4" />
              Grafana
            </TabsTrigger>
            <TabsTrigger value="alerts" className="gap-2">
              <Bell className="w-4 h-4" />
              {t('settings.alerts')}
            </TabsTrigger>
            <TabsTrigger value="datasources" className="gap-2">
              <Database className="w-4 h-4" />
              {t('nav.dataSources')}
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-2">
              <User className="w-4 h-4" />
              {t('settings.users')}
            </TabsTrigger>
            <TabsTrigger value="security" className="gap-2">
              <Shield className="w-4 h-4" />
              {t('settings.security')}
            </TabsTrigger>
            <TabsTrigger value="appearance" className="gap-2">
              <Palette className="w-4 h-4" />
              {t('settings.appearance')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="ai">
            <AIProviderSettings />
          </TabsContent>

          <TabsContent value="grafana">
            <GrafanaSettingsSection />
          </TabsContent>

          <TabsContent value="alerts">
            <AlertManager />
          </TabsContent>

          <TabsContent value="datasources" className="space-y-4">
            <PlatformServicesPanel compact />
            <div className="rounded-xl border bg-white p-5 text-sm text-slate-600 space-y-3">
              <p>
                <strong className="text-slate-800">İki parça kurulum:</strong> (1) Veri sunucusunda{' '}
                <code className="rounded bg-slate-100 px-1 text-[11px]">EXFIN.InsightAPI-Setup.exe</code>{' '}
                (NSIS + WinForms) — MSSQL + Object DLL + Service. (2) Bu BI istemcisinde{' '}
                <Link to="/connections" className="font-medium text-[#1e3a8a] underline-offset-2 hover:underline">
                  /connections
                </Link>{' '}
                ile uzak API URL’si ve kullanıcı yetkileri.
              </p>
              <p className="text-xs text-slate-500">
                Sunucu: <code>LOGO_OBJECT_DLL_PATH</code>, <code>MSSQL_*</code> · İstemci:{' '}
                <code>VITE_EXFIN_API_URL</code> / localStorage
              </p>
            </div>
          </TabsContent>

          <TabsContent value="users">
            <div className="text-center py-12 text-muted-foreground space-y-3">
              <User className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>LOGO sync, aktif/pasif ve rapor yetkileri birleşik bağlantı ekranında.</p>
              <Button asChild variant="outline">
                <Link to="/connections">Bağlantılar ve kullanıcılar</Link>
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="security">
            <div className="rounded-lg border bg-white p-6 text-sm text-slate-600">
              JWT secret PostgREST ve auth gateway ile paylaşılır. Production’da
              <code> JWT_SECRET </code> değiştirin. <code>VITE_AUTH_BYPASS=true</code> yalnızca
              geliştirme içindir.
            </div>
          </TabsContent>

          <TabsContent value="appearance">
            <div className="text-center py-12 text-muted-foreground">
              <Palette className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>Tema / dil tercihi <code>user_preferences</code> (PostgREST).</p>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
