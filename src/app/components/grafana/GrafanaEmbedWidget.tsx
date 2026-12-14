import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Button } from '@/app/components/ui/button';
import { ExternalLink, Save } from 'lucide-react';
import { toast } from 'sonner';
import { postgrest } from '@/lib/postgrest-client';
import { authClient } from '@/lib/auth-client';
import { buildGrafanaDashboardEmbedUrl, getGrafanaBaseUrl } from '@/lib/grafanaEmbed';

const DEFAULT_GRAFANA = getGrafanaBaseUrl();

interface GrafanaEmbedWidgetProps {
  title?: string;
  defaultUid?: string;
  panelId?: number;
  height?: number;
}

export function GrafanaEmbedWidget({
  title = 'Grafana Panel',
  defaultUid = 'exfin-ops',
  panelId,
  height = 420,
}: GrafanaEmbedWidgetProps) {
  const user = authClient.getUser();
  const tenant = authClient.getTenant();
  const [baseUrl, setBaseUrl] = useState(DEFAULT_GRAFANA);
  const [dashboardUid, setDashboardUid] = useState(defaultUid);
  const [panel, setPanel] = useState(panelId ? String(panelId) : '');

  useEffect(() => {
    if (!user?.id) return;
    postgrest.listGrafanaEmbeds(user.id).then(({ data }) => {
      const first = data?.[0];
      if (first) {
        setBaseUrl(first.grafana_base_url || DEFAULT_GRAFANA);
        setDashboardUid(first.dashboard_uid || defaultUid);
        if (first.panel_id) setPanel(String(first.panel_id));
      }
    });
  }, [user?.id, defaultUid]);

  // Anonim Editor + kiosk — Grafana login formu yok (GF_AUTH_ANONYMOUS_* + DISABLE_LOGIN_FORM).
  // Multi-tenant: tek orgId=1; kiracı kapsamı var-firm / var-period (RetailEX ile aynı).
  const embedSrc = useMemo(
    () =>
      buildGrafanaDashboardEmbedUrl({
        baseUrl,
        uid: dashboardUid || 'exfin-ops',
        panelId: panel || null,
        firm: tenant?.code || user?.firm_code || undefined,
        period: tenant?.default_period || undefined,
        tenant: tenant?.id || user?.tenant_id || undefined,
      }),
    [baseUrl, dashboardUid, panel, tenant, user?.firm_code, user?.tenant_id]
  );

  const saveEmbed = async () => {
    if (!user?.id) {
      toast.error('Oturum gerekli');
      return;
    }
    await postgrest.insert('grafana_embeds', {
      user_id: user.id,
      name: title,
      grafana_base_url: baseUrl,
      dashboard_uid: dashboardUid,
      panel_id: panel ? Number(panel) : null,
      embed_url: embedSrc,
    });
    toast.success('Grafana embed kaydedildi');
  };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>
              Ops / ERP panelleri (kiosk, anonim Editor). Grafana login gerekmez; yalnızca EXFIN
              oturumu. Ağır raporlar LOGO yükünü azaltmak için burada.
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild={true}>
              <a href={embedSrc} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4 mr-1" />
                Aç
              </a>
            </Button>
            <Button size="sm" onClick={saveEmbed}>
              <Save className="h-4 w-4 mr-1" />
              Kaydet
            </Button>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-1">
            <Label>Grafana URL</Label>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Dashboard UID</Label>
            <Input value={dashboardUid} onChange={(e) => setDashboardUid(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Panel ID (opsiyonel)</Label>
            <Input value={panel} onChange={(e) => setPanel(e.target.value)} placeholder="1" />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <iframe
          title={title}
          src={embedSrc}
          className="w-full rounded-md border bg-white"
          style={{ height }}
          referrerPolicy="no-referrer"
          allow="fullscreen"
        />
      </CardContent>
    </Card>
  );
}

export function GrafanaSettingsSection() {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-slate-700 space-y-1">
        <p className="font-medium text-emerald-900">Ana rapor deneyimi = Insight dashboard</p>
        <p>
          Satış / stok / cari raporları ve hazır operasyonel dashboard Insight içinde çalışır
          (API query pool, auth/tenant uyumlu). Grafana zorunlu değildir.
        </p>
        <p>
          Grafana yalnızca opsiyoneldir: Prometheus <code>/metrics</code>, altyapı sağlığı ve
          embed paneller. Stack kurmadan da ürün kullanılır.
        </p>
      </div>
      <div className="rounded-lg border bg-white p-4 text-sm text-slate-600 space-y-1">
        <p>
          Grafana <strong>anonim Editor</strong> + iframe embed ile çalışır — ayrı Grafana
          kullanıcı/şifre yok. URL’ler <code>/d-solo/…&amp;kiosk</code> veya{' '}
          <code>/d/…&amp;kiosk</code> biçimindedir. Kiracı tercihleri{' '}
          <code>grafana_embeds</code> (tenant_id) ile saklanır; panoda{' '}
          <code>var-firm</code> / <code>var-period</code> geçer.
        </p>
        <p className="text-amber-800">
          Üretimde Grafana’yı internete açık bırakmayın (VPN / EXFIN reverse proxy). Detay:{' '}
          <code>grafana/README.md</code>.
        </p>
      </div>
      <GrafanaEmbedWidget title="EXFIN Ops (Prometheus)" defaultUid="exfin-ops" panelId={1} />
      <GrafanaEmbedWidget title="ERP / destek paneli" defaultUid="exfin-ops" height={360} />
    </div>
  );
}
