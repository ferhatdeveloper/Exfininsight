/**
 * Grafana embed URL yardımcıları — RetailEX desenine uyum.
 * Anonim Editor + kiosk; kullanıcı Grafana login görmez (EXFIN oturumu yeter).
 * Multi-tenant: tek Grafana org (orgId=1); kiracı kapsamı var-firm / var-period.
 */

const ENV_BASE =
  typeof import.meta !== 'undefined'
    ? String((import.meta as ImportMeta & { env?: { VITE_GRAFANA_URL?: string } }).env?.VITE_GRAFANA_URL || '').trim()
    : '';

export function getGrafanaBaseUrl(): string {
  if (ENV_BASE) return ENV_BASE.replace(/\/$/, '');
  if (typeof window !== 'undefined' && window.location?.origin) {
    // Üretim aynı-origin proxy (RetailEX /__grafana) — yoksa doğrudan host
    return `${window.location.origin}/__grafana`;
  }
  return 'http://localhost:3002';
}

function varQs(vars?: { firm?: string; period?: string; tenant?: string }): string {
  const parts: string[] = [];
  if (vars?.firm) parts.push(`var-firm=${encodeURIComponent(vars.firm)}`);
  if (vars?.period) parts.push(`var-period=${encodeURIComponent(vars.period)}`);
  if (vars?.tenant) parts.push(`var-tenant=${encodeURIComponent(vars.tenant)}`);
  return parts.length ? `&${parts.join('&')}` : '';
}

export function buildGrafanaDashboardEmbedUrl(opts: {
  baseUrl?: string;
  uid: string;
  theme?: 'light' | 'dark';
  panelId?: number | string | null;
  firm?: string;
  period?: string;
  tenant?: string;
  refresh?: string;
}): string {
  const base = (opts.baseUrl || getGrafanaBaseUrl()).replace(/\/$/, '');
  const uid = encodeURIComponent(opts.uid || 'exfin-ops');
  const theme = opts.theme || 'light';
  const refresh = opts.refresh ?? '2m';
  const vars = varQs({ firm: opts.firm, period: opts.period, tenant: opts.tenant });
  const qs = `orgId=1&theme=${theme}&kiosk&refresh=${encodeURIComponent(refresh)}${vars}`;
  if (opts.panelId != null && String(opts.panelId).trim() !== '') {
    return `${base}/d-solo/${uid}/${uid}?${qs}&panelId=${encodeURIComponent(String(opts.panelId))}`;
  }
  return `${base}/d/${uid}/${uid}?${qs}`;
}
