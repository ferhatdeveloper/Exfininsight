import { useEffect, useState } from 'react';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import {
  Activity,
  ExternalLink,
  KeyRound,
  LineChart,
  Server,
  Shield,
  Workflow,
} from 'lucide-react';

type ServiceStatus = 'online' | 'offline' | 'checking' | 'unknown';

interface PlatformService {
  id: string;
  name: string;
  description: string;
  url: string;
  envKey: string;
  healthPath?: string;
  icon: typeof Server;
  editableInApp: boolean;
}

const SERVICES: PlatformService[] = [
  {
    id: 'auth',
    name: 'Auth Gateway',
    description: 'JWT giriş, tenant ve LOGO proxy',
    url: (import.meta.env.VITE_AUTH_URL || 'http://localhost:3001').replace(/\/$/, ''),
    envKey: 'VITE_AUTH_URL',
    healthPath: '/health',
    icon: Shield,
    editableInApp: false,
  },
  {
    id: 'postgrest',
    name: 'PostgREST',
    description: 'Meta veri, AI ayarları, logo_connections',
    url: (import.meta.env.VITE_POSTGREST_URL || 'http://localhost:3000').replace(/\/$/, ''),
    envKey: 'VITE_POSTGREST_URL',
    healthPath: '/',
    icon: Server,
    editableInApp: false,
  },
  {
    id: 'exfin-api',
    name: 'EXFIN API',
    description: 'MSSQL havuz, bağlantı test / kayıt',
    url: (import.meta.env.VITE_EXFIN_API_URL || 'http://localhost:8000').replace(/\/$/, ''),
    envKey: 'VITE_EXFIN_API_URL',
    healthPath: '/health',
    icon: Workflow,
    editableInApp: false,
  },
  {
    id: 'grafana',
    name: 'Grafana',
    description: 'Dashboard embed; Ayarlar’da URL özelleştirilebilir',
    url: (import.meta.env.VITE_GRAFANA_URL || 'http://localhost:3002').replace(/\/$/, ''),
    envKey: 'VITE_GRAFANA_URL',
    healthPath: '/api/health',
    icon: LineChart,
    editableInApp: true,
  },
  {
    id: 'logo-rest',
    name: 'LOGO REST',
    description: 'ERP canlı veri (opsiyonel doğrudan URL)',
    url: (import.meta.env.VITE_LOGO_REST_URL || '').replace(/\/$/, ''),
    envKey: 'VITE_LOGO_REST_URL',
    icon: KeyRound,
    editableInApp: false,
  },
];

async function probe(url: string, path?: string): Promise<ServiceStatus> {
  if (!url) return 'unknown';
  const target = path ? `${url}${path.startsWith('/') ? path : `/${path}`}` : url;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(target, { signal: ctrl.signal, mode: 'cors' });
    clearTimeout(t);
    // Any HTTP response means the host is reachable (CORS may still block body)
    return res.ok || res.status === 401 || res.status === 403 ? 'online' : 'offline';
  } catch {
    // Opaque / network — try no-cors ping as last resort for same-machine services
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2500);
      await fetch(url, { signal: ctrl.signal, mode: 'no-cors' });
      clearTimeout(t);
      return 'online';
    } catch {
      return 'offline';
    }
  }
}

function StatusDot({ status }: { status: ServiceStatus }) {
  const map = {
    online: 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]',
    offline: 'bg-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,0.15)]',
    checking: 'bg-amber-400 animate-pulse',
    unknown: 'bg-slate-300',
  } as const;
  return <span className={`inline-block h-2 w-2 rounded-full ${map[status]}`} aria-hidden />;
}

function statusLabel(status: ServiceStatus) {
  switch (status) {
    case 'online':
      return 'Çevrimiçi';
    case 'offline':
      return 'Ulaşılamıyor';
    case 'checking':
      return 'Kontrol…';
    default:
      return 'Tanımsız';
  }
}

interface PlatformServicesPanelProps {
  compact?: boolean;
  onOpenGrafanaSettings?: () => void;
}

export function PlatformServicesPanel({
  compact = false,
  onOpenGrafanaSettings,
}: PlatformServicesPanelProps) {
  const [statuses, setStatuses] = useState<Record<string, ServiceStatus>>(() =>
    Object.fromEntries(SERVICES.map((s) => [s.id, 'checking' as ServiceStatus]))
  );

  const refresh = async () => {
    setStatuses(Object.fromEntries(SERVICES.map((s) => [s.id, 'checking' as ServiceStatus])));
    const results = await Promise.all(
      SERVICES.map(async (s) => [s.id, await probe(s.url, s.healthPath)] as const)
    );
    setStatuses(Object.fromEntries(results));
  };

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <section
      className={
        compact
          ? 'space-y-3'
          : 'rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur-sm'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
            <Activity className="h-3.5 w-3.5" />
            Platform servisleri
          </div>
          <h2 className={compact ? 'mt-1 text-base font-semibold text-slate-900' : 'mt-1 text-lg font-semibold tracking-tight text-slate-900'}>
            Altyapı API uçları
          </h2>
          {!compact && (
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Auth, PostgREST ve EXFIN API adresleri <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">.env</code> ile
              tanımlanır. MSSQL / ERP veri kaynaklarını aşağıdan ekleyin.
            </p>
          )}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void refresh()} className="gap-1.5">
          <Activity className="h-3.5 w-3.5" />
          Yenile
        </Button>
      </div>

      <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-3'}`}>
        {SERVICES.map((service) => {
          const Icon = service.icon;
          const status = statuses[service.id] || 'unknown';
          const configured = Boolean(service.url);

          return (
            <article
              key={service.id}
              className="group relative overflow-hidden rounded-xl border border-slate-200/90 bg-gradient-to-br from-slate-50/80 to-white p-4 transition-colors hover:border-slate-300"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1e3a8a]/[0.08] text-[#1e3a8a]">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{service.name}</h3>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                        <StatusDot status={configured ? status : 'unknown'} />
                        {configured ? statusLabel(status) : 'Env yok'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{service.description}</p>
                  </div>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <div className="truncate rounded-md bg-slate-100/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-600">
                  {configured ? service.url : `— ${service.envKey}`}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-slate-200 bg-white text-[10px] font-normal text-slate-500">
                    {service.envKey}
                  </Badge>
                  {service.editableInApp && onOpenGrafanaSettings && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-[#1e3a8a]"
                      onClick={onOpenGrafanaSettings}
                    >
                      Uygulama içi ayar
                    </Button>
                  )}
                  {configured && (
                    <a
                      href={service.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-[#1e3a8a]"
                    >
                      Aç <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
