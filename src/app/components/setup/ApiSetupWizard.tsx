import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Badge } from '@/app/components/ui/badge';
import { toast } from 'sonner';
import {
  isLocalSetupCompleted,
  markLocalSetupCompleted,
  saveSetupDraft,
  loadSetupDraft,
  defaultSetupForm,
} from '@/lib/setup-client';
import { exfinApi } from '@/lib/exfin-api';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Server,
  HardDrive,
  Monitor,
} from 'lucide-react';
import { cn } from '@/app/components/ui/utils';

const CLIENT_API_KEY = 'exfin_client_api_url';

function getStoredApiUrl(): string {
  return (
    localStorage.getItem(CLIENT_API_KEY) ||
    import.meta.env.VITE_EXFIN_API_URL ||
    'http://localhost:8000'
  ).replace(/\/$/, '');
}

/**
 * İstemci tarafı — uzak veri sunucusundaki API'ye bağlan.
 * MSSQL / Object DLL kurulumu ExfinApiSetup.exe ile SUNUCUDA yapılır.
 */
export function ApiSetupWizard({ force = false }: { force?: boolean }) {
  const navigate = useNavigate();
  const [apiUrl, setApiUrl] = useState(getStoredApiUrl);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<{
    ok: boolean;
    detail?: string;
    mssql?: boolean;
    object?: boolean;
  } | null>(null);

  useEffect(() => {
    const draft = loadSetupDraft();
    if (draft?.vite_exfin_api_url) setApiUrl(draft.vite_exfin_api_url.replace(/\/$/, ''));
  }, []);

  const probe = async () => {
    setChecking(true);
    setHealth(null);
    const base = apiUrl.replace(/\/$/, '');
    try {
      const res = await fetch(`${base}/api/v1/health`, {
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any)?.detail || res.statusText);
      setHealth({
        ok: true,
        detail: `v${(data as any).version || '?'} · ${(data as any).primary_path || 'mssql'}`,
        mssql: !!(data as any).mssql_configured,
        object: !!(data as any).logo_object_enabled,
      });
      toast.success('Veri sunucusu API erişilebilir');
    } catch (e: any) {
      setHealth({
        ok: false,
        detail: e?.message || 'Bağlantı yok — sunucuda ExfinApiSetup.exe ile API kurulu mu?',
      });
      toast.error('API’ye ulaşılamadı');
    } finally {
      setChecking(false);
    }
  };

  const saveAndContinue = () => {
    const base = apiUrl.replace(/\/$/, '');
    localStorage.setItem(CLIENT_API_KEY, base);
    const draft = loadSetupDraft() || defaultSetupForm();
    draft.vite_exfin_api_url = base;
    saveSetupDraft(draft);
    markLocalSetupCompleted(true);
    void exfinApi.recheckHealth();
    toast.success('İstemci API adresi kaydedildi');
    navigate('/dashboards');
  };

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#e8eef9_0%,_#f8fafc_45%,_#f1f5f9_100%)]">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1e3a8a]/70">
          EXFIN Insight · İstemci
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Veri sunucusu API bağlantısı
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          MSSQL ve Object DLL kurulumu bu ekranda değil. Bunlar{' '}
          <strong className="font-medium text-slate-700">veri çekilen Windows sunucuda</strong>{' '}
          ayrı <code className="rounded bg-slate-100 px-1 text-[11px]">ExfinApiSetup.exe</code> ile
          yapılır. Burada yalnızca o API’nin adresini bağlarsınız.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <article className="rounded-xl border border-slate-200 bg-white/90 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <HardDrive className="h-4 w-4 text-[#1e3a8a]" />
              Veri sunucusu
            </div>
            <ul className="mt-2 space-y-1 text-xs text-slate-500">
              <li>· EXFIN.InsightAPI-Setup.exe (NSIS)</li>
              <li>· WinForms: MSSQL + Object DLL</li>
              <li>· Windows Service (port 8000)</li>
            </ul>
          </article>
          <article className="rounded-xl border border-[#1e3a8a]/25 bg-[#1e3a8a]/[0.04] p-4 ring-1 ring-[#1e3a8a]/10">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Monitor className="h-4 w-4 text-[#1e3a8a]" />
              Bu bilgisayar (BI)
            </div>
            <ul className="mt-2 space-y-1 text-xs text-slate-500">
              <li>· API URL gir</li>
              <li>· Health kontrol</li>
              <li>· Rapor / dashboard kullan</li>
            </ul>
          </article>
        </div>

        <section className="mt-6 space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm">
          <div className="space-y-1.5">
            <Label htmlFor="api-url">EXFIN API adresi (veri sunucusu)</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Server className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  id="api-url"
                  className="h-10 pl-9 font-mono text-sm"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="http://192.168.1.50:8000"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={checking}
                onClick={() => void probe()}
                className="shrink-0 gap-1.5"
              >
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Test
              </Button>
            </div>
            <p className="text-[11px] text-slate-400">
              Proje <code>.env</code>: <code>VITE_EXFIN_API_URL=…</code> — kalıcı build için dosyayı da
              güncelleyin.
            </p>
          </div>

          {health && (
            <div
              className={cn(
                'flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 text-sm',
                health.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              )}
            >
              {health.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <Server className="h-4 w-4 shrink-0" />
              )}
              <span>{health.detail}</span>
              {health.ok && (
                <>
                  <Badge variant="outline" className="bg-white text-[10px]">
                    MSSQL {health.mssql ? 'hazır' : 'boş'}
                  </Badge>
                  <Badge variant="outline" className="bg-white text-[10px]">
                    Object {health.object ? 'açık' : 'kapalı'}
                  </Badge>
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <Button type="button" onClick={saveAndContinue} className="gap-2">
              Kaydet ve devam
              <ArrowRight className="h-4 w-4" />
            </Button>
            {(force || isLocalSetupCompleted()) && (
              <Button type="button" variant="ghost" onClick={() => navigate('/dashboards')}>
                Atla
              </Button>
            )}
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-slate-400">
          Sunucu paketi:{' '}
          <code className="rounded bg-slate-100 px-1">services/exfin-api/installer/build.ps1</code>
          {' → '}
          <code className="rounded bg-slate-100 px-1">EXFIN.InsightAPI-Setup-*.exe</code>
          {' · '}
          <a
            className="inline-flex items-center gap-0.5 text-[#1e3a8a] hover:underline"
            href="/dashboards"
            onClick={(e) => {
              e.preventDefault();
              navigate('/dashboards');
            }}
          >
            Dashboard <ExternalLink className="h-3 w-3" />
          </a>
        </p>
      </div>
    </div>
  );
}
