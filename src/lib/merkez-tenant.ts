/**
 * RetailEX merkez_db.tenant_registry — server kodu → Hub/API çözümü.
 * Kaynak: https://api.retailex.app/merkez (PostgREST).
 */

import { shouldProxyRetailexMerkez, shouldUseInsightSameOrigin } from '@/lib/bi-host';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STORAGE_SERVER_CODE = 'exfin_server_code';
const STORAGE_SERVER_NAME = 'exfin_server_display_name';
const DEFAULT_MERKEZ = 'https://api.retailex.app/merkez';
const RETAILEX_API_HOST = 'api.retailex.app';
/** Vite / tunnel same-origin proxy → api.retailex.app (CORS) */
const VITE_API_PROXY_PREFIX = '/__retailex-api';

export type MerkezTenantRow = {
  id: string;
  code: string;
  display_name: string;
  rest_base_url?: string | null;
  logo_rest_api_url?: string | null;
  notes?: string | null;
  is_active?: boolean;
  eticaret_settings?: Record<string, unknown> | null;
  /** Opsiyonel — merkezde kolon varsa */
  exfin_api_url?: string | null;
  api_base_url?: string | null;
  insight_api_url?: string | null;
  /** Lisans — merkezden yönetilir */
  license_expiry?: string | null;
  max_users?: number | null;
  firm_locked?: boolean | null;
  default_logo_username?: string | null;
  logo_firm_nr?: number | null;
  logo_period_nr?: number | null;
  logo_db?: string | null;
};

export type ResolvedServer = {
  code: string;
  displayName: string;
  hubApiBase: string;
  row: MerkezTenantRow;
};

function normalizeBaseUrl(input: string): string {
  return (input || '').trim().replace(/\/+$/, '');
}

/** VITE_MERKEZ_REST_URL → localStorage → SaaS /merkez */
export function getMerkezRestBaseUrl(): string {
  const env = String(import.meta.env.VITE_MERKEZ_REST_URL || '').trim();
  if (env) return finalizeMerkezRestBaseUrl(env);

  if (typeof window !== 'undefined') {
    const stored = window.localStorage.getItem('merkez_postgrest_base_url');
    if (stored?.trim()) return finalizeMerkezRestBaseUrl(stored);
  }

  return DEFAULT_MERKEZ;
}

function finalizeMerkezRestBaseUrl(input: string): string {
  let s = (input || '').trim().replace(/^['"]+|['"]+$/g, '');
  const m = s.match(/^VITE_MERKEZ_REST_URL\s*=\s*(.+)$/i);
  if (m) s = m[1].trim().replace(/^['"]+|['"]+$/g, '');
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    const pathOnly = u.pathname.replace(/\/+$/, '') || '/';
    if (u.hostname === 'api.retailex.app' && pathOnly === '/') {
      u.pathname = '/merkez';
    }
    return normalizeBaseUrl(u.toString());
  } catch {
    return normalizeBaseUrl(s);
  }
}

/**
 * Merkez satırından EXFIN Hub API tabanı.
 * Öncelik: exfin/insight/api_base kolonları → eticaret_settings → logo_rest host:8000 → same-origin.
 */
export function resolveHubApiFromTenantRow(row: MerkezTenantRow): string {
  const explicit = [
    row.exfin_api_url,
    row.insight_api_url,
    row.api_base_url,
  ]
    .map((v) => normalizeBaseUrl(String(v || '')))
    .find(Boolean);
  if (explicit) return stripApiSuffix(explicit);

  const settings = row.eticaret_settings;
  if (settings && typeof settings === 'object') {
    for (const key of ['exfin_api_url', 'insight_api_url', 'api_base_url']) {
      const v = normalizeBaseUrl(String((settings as Record<string, unknown>)[key] || ''));
      if (v) return stripApiSuffix(v);
    }
  }

  const logoRest = normalizeBaseUrl(String(row.logo_rest_api_url || ''));
  if (logoRest) {
    try {
      const u = new URL(logoRest);
      const proto = u.protocol === 'https:' ? 'https:' : 'http:';
      return `${proto}//${u.hostname}:8000`;
    } catch {
      /* ignore */
    }
  }

  // SaaS / tunnel: boş = same-origin (/api proxy)
  return '';
}

function stripApiSuffix(url: string): string {
  return url.replace(/\/api\/v1\/?$/i, '').replace(/\/api\/?$/i, '');
}

/**
 * api.retailex.app CORS yalnızca retailex.app origin’ine açık.
 * Dev / insight.lanly.app / insight.retailex.app → same-origin `/__retailex-api` proxy.
 */
function rewriteMerkezUrlForBrowser(url: string): string {
  if (typeof window === 'undefined') return url;
  try {
    const u = new URL(url);
    if (u.hostname !== RETAILEX_API_HOST) return url;
    if (!shouldProxyRetailexMerkez(window.location.hostname)) return url;
    return `${window.location.origin}${VITE_API_PROXY_PREFIX}${u.pathname}${u.search}${u.hash}`;
  } catch {
    return url;
  }
}

/** PostgREST ilike tam eşleşme: `_` `%` `*` jokerlerini kaçır. */
function escapePostgrestIlikeExact(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/[%_*]/g, (ch) => `\\${ch}`);
}

function pickTenantRegistryRow(rows: MerkezTenantRow[], q: string): MerkezTenantRow | null {
  if (!rows.length) return null;
  const exact = rows.find((row) => String(row.code || '').trim() === q);
  if (exact) return exact;
  const wanted = q.toLowerCase();
  return rows.find((row) => String(row.code || '').trim().toLowerCase() === wanted) || null;
}

async function queryTenantRegistry(filter: string): Promise<MerkezTenantRow[]> {
  const base = getMerkezRestBaseUrl();
  const url = rewriteMerkezUrlForBrowser(`${base}/tenant_registry?${filter}&select=*`);

  let res: Response;
  try {
    res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new Error(`Merkeze erişilemedi (${msg}). Adres: ${base}`);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Merkez sorgusu başarısız (${res.status}): ${text || res.statusText}`);
  }

  const rows = (await res.json()) as MerkezTenantRow[];
  return Array.isArray(rows) ? rows : [];
}

export async function fetchTenantRegistryRow(serverCode: string): Promise<MerkezTenantRow> {
  const q = String(serverCode || '').trim();
  if (!q) throw new Error('Server Code boş olamaz.');

  const base = getMerkezRestBaseUrl();
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && /^http:\/\//i.test(base)) {
    throw new Error(
      `HTTPS sayfada HTTP merkez adresi kullanılamaz: ${base}. VITE_MERKEZ_REST_URL olarak HTTPS merkez girin.`,
    );
  }

  let row: MerkezTenantRow | null = null;
  if (UUID_RE.test(q)) {
    const rows = await queryTenantRegistry(`id=eq.${encodeURIComponent(q)}`);
    row = rows[0] || null;
  } else {
    // Giriş kodu küçük harfe çevrilir; merkez kaydı BESTCOM gibi büyük harf olabilir.
    const exactRows = await queryTenantRegistry(`code=eq.${encodeURIComponent(q)}`);
    row = pickTenantRegistryRow(exactRows, q);
    if (!row) {
      const pattern = escapePostgrestIlikeExact(q);
      const ciRows = await queryTenantRegistry(`code=ilike.${encodeURIComponent(pattern)}`);
      row = pickTenantRegistryRow(ciRows, q);
    }
  }

  if (!row) {
    throw new Error('Server Code bulunamadı. Kontrol edin.');
  }
  if (row.is_active === false) {
    throw new Error('Bu Server Code pasif.');
  }

  return row;
}

/** Server kodu → merkez satırı + Hub API tabanı. */
export async function resolveServerFromMerkez(serverCode: string): Promise<ResolvedServer> {
  const row = await fetchTenantRegistryRow(serverCode);
  const code = String(row.code || serverCode).trim();
  const displayName = String(row.display_name || code).trim();
  const hubApiBase = resolveHubApiFromTenantRow(row);
  return { code, displayName, hubApiBase, row };
}

export function getStoredServerCode(): string | null {
  if (typeof window === 'undefined') return null;
  const code = (localStorage.getItem(STORAGE_SERVER_CODE) || '').trim();
  return code || null;
}

export function getStoredServerDisplayName(): string | null {
  if (typeof window === 'undefined') return null;
  return (localStorage.getItem(STORAGE_SERVER_NAME) || '').trim() || null;
}

/** BI (insight/exfin.lanly.app) → same-origin /api proxy; upstream cookie Vite router için. */
export function setExfinUpstreamCookie(hubApiBase: string): void {
  if (typeof document === 'undefined') return;
  const base = normalizeBaseUrl(hubApiBase);
  if (!base) {
    document.cookie = 'exfin_upstream=; Path=/; Max-Age=0; SameSite=Lax';
    document.cookie = 'exfin_hub_host=; Path=/; Max-Age=0; SameSite=Lax';
    return;
  }
  document.cookie = `exfin_upstream=${encodeURIComponent(base)}; Path=/; Max-Age=604800; SameSite=Lax`;
  try {
    const host = new URL(base).hostname;
    if (host) {
      document.cookie = `exfin_hub_host=${encodeURIComponent(host)}; Path=/; Max-Age=604800; SameSite=Lax`;
    }
  } catch {
    /* ignore */
  }
}

/**
 * BI host (lanly tunnel / insight.retailex.app): same-origin + cookie.
 * Hub CORS çoğu kurulumda BI origin’ine ACAO vermez; cookie nginx/Vite seçer.
 */
export function browserFacingHubApiBase(hubApiBase: string): string {
  const base = normalizeBaseUrl(hubApiBase);
  if (!base || typeof window === 'undefined') return base;
  const page = window.location.hostname;
  if (shouldUseInsightSameOrigin(page)) {
    try {
      if (new URL(base).hostname === page) return base;
    } catch {
      return base;
    }
    setExfinUpstreamCookie(base);
    return '';
  }
  try {
    const host = new URL(base).hostname;
    const isPrivate =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);
    if (!isPrivate) {
      setExfinUpstreamCookie(base);
      return base;
    }
  } catch {
    return base;
  }
  return base;
}

export function persistResolvedServer(resolved: ResolvedServer): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_SERVER_CODE, resolved.code);
  localStorage.setItem(STORAGE_SERVER_NAME, resolved.displayName);
  if (resolved.hubApiBase) {
    localStorage.setItem('exfin_client_api_url', resolved.hubApiBase);
    setExfinUpstreamCookie(resolved.hubApiBase);
  } else {
    // Same-origin: açık URL yazma (proxy)
    localStorage.removeItem('exfin_client_api_url');
    setExfinUpstreamCookie('');
  }
}

export function clearStoredServer(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_SERVER_CODE);
  localStorage.removeItem(STORAGE_SERVER_NAME);
  // Hub override’ı server ile birlikte temizle (env/same-origin kalır)
  localStorage.removeItem('exfin_client_api_url');
  localStorage.removeItem('exfin_connection_id');
  localStorage.removeItem('exfin_firm_no');
  localStorage.removeItem('exfin_period');
  setExfinUpstreamCookie('');
}

export type HubProbeResult = {
  ok: boolean;
  /** Tarayıcıda kullanılacak Hub tabanı (absolute veya '' = same-origin) */
  browserHubBase: string;
  service?: string;
  tenantCode?: string;
  error?: string;
};

async function fetchJson(url: string, timeoutMs = 12000): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

function isExfinApiPayload(data: any): boolean {
  const svc = String(data?.service || data?.info?.title || '').toLowerCase();
  if (svc.includes('exfin')) return true;
  // setup/status: current.tenant_code + mssql_configured
  if (data && typeof data === 'object' && ('mssql_configured' in data || data?.current?.tenant_code)) {
    return true;
  }
  return false;
}

/**
 * Server Code çözüldükten sonra Hub’ın gerçekten ExfinApi olduğunu ve
 * tenant_code’un Server Code ile örtüştüğünü doğrula.
 *
 * insight same-origin proxy cookie yoksa 401 döner; varsayılan Hub yoktur.
 * tenant_code Server Code ile örtüşmezse sessizce yanlış veri dönmesin diye reddeder.
 */
export async function probeAndBindHub(resolved: ResolvedServer): Promise<HubProbeResult> {
  const expect = String(resolved.code || '')
    .trim()
    .toLowerCase();
  const absolute = normalizeBaseUrl(resolved.hubApiBase);

  if (!absolute) {
    return {
      ok: false,
      browserHubBase: '',
      error:
        'Bu Server Code için merkezde Hub URL (exfin_api_url) yok. Setup / tenant_registry kaydını kontrol edin.',
    };
  }

  persistResolvedServer(resolved);

  // 1) Doğrudan Hub (CORS uygunsa) — gerçek hedef
  let directTenant = '';
  let directService = '';
  let directOk = false;
  try {
    const health = await fetchJson(`${absolute}/health`);
    const status = await fetchJson(`${absolute}/api/v1/setup/status`);
    if (health.ok && isExfinApiPayload(health.data)) {
      directService = String(health.data?.service || 'exfin-api');
      directOk = true;
    }
    if (status.ok && status.data) {
      directTenant = String(status.data?.current?.tenant_code || '').trim().toLowerCase();
      if (!directOk && isExfinApiPayload(status.data)) {
        directOk = true;
        directService = 'exfin-api';
      }
    }
    if (health.ok && health.data && !isExfinApiPayload(health.data)) {
      const title = String(health.data?.service || health.data?.title || 'bilinmeyen');
      return {
        ok: false,
        browserHubBase: '',
        service: title,
        error: `${absolute} Exfin Hub değil (${title}). Tunnel / Dokploy hedefini ExfinApi’ye bağlayın.`,
      };
    }
  } catch {
    /* CORS veya ağ — same-origin’e düş */
  }

  if (directOk) {
    if (directTenant && expect && directTenant !== expect) {
      return {
        ok: false,
        browserHubBase: '',
        service: directService,
        tenantCode: directTenant,
        error: `Hub tenant_code=${directTenant}, seçilen Server Code=${expect}. Merkez exfin_api_url yanlış Hub’a işaret ediyor olabilir.`,
      };
    }
    // Absolute URL kullan (same-origin rewrite yanlış Hub’a sızmasın)
    localStorage.setItem('exfin_client_api_url', absolute);
    setExfinUpstreamCookie(absolute);
    return {
      ok: true,
      browserHubBase: absolute,
      service: directService || 'exfin-api',
      tenantCode: directTenant || expect,
    };
  }

  // 2) Same-origin /api (cookie ile) — yalnızca tenant_code Server Code ile eşleşirse
  setExfinUpstreamCookie(absolute);
  try {
    const pageOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const status = await fetchJson(`${pageOrigin}/api/v1/setup/status`);
    const viaTenant = String(status.data?.current?.tenant_code || '')
      .trim()
      .toLowerCase();
    if (!status.ok || !isExfinApiPayload(status.data)) {
      return {
        ok: false,
        browserHubBase: '',
        error: `${absolute} erişilemedi ve same-origin proxy Exfin Hub döndürmedi. Hub URL / tunnel kontrol edin.`,
      };
    }
    if (viaTenant && expect && viaTenant !== expect) {
      return {
        ok: false,
        browserHubBase: '',
        service: 'exfin-api',
        tenantCode: viaTenant,
        error:
          `Server Code=${expect} seçildi ama BI proxy hâlâ ${viaTenant} Hub’ına gidiyor ` +
          `(cookie yönlendirmesi yok / varsayılan upstream). ` +
          `${absolute} adresinde ExfinApi çalışmalı ve insight proxy bu Host’a yönlenmeli.`,
      };
    }
    // Proxy doğru tenant’ı gösteriyor — same-origin kullan
    return {
      ok: true,
      browserHubBase: browserFacingHubApiBase(absolute),
      service: 'exfin-api',
      tenantCode: viaTenant || expect,
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      browserHubBase: '',
      error: `Hub doğrulanamadı (${msg}). ${absolute}`,
    };
  }
}
