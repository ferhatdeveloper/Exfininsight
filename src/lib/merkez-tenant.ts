/**
 * RetailEX merkez_db.tenant_registry — server kodu → Hub/API çözümü.
 * Kaynak: https://api.retailex.app/merkez (PostgREST).
 */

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
 * Dev / insight.lanly.app (Vite tunnel) → same-origin `/__retailex-api` proxy.
 */
function rewriteMerkezUrlForBrowser(url: string): string {
  if (typeof window === 'undefined') return url;
  try {
    const u = new URL(url);
    if (u.hostname !== RETAILEX_API_HOST) return url;
    const host = window.location.hostname;
    const useProxy =
      Boolean(import.meta.env.DEV) ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.lanly.app') ||
      host.endsWith('.trycloudflare.com');
    if (!useProxy) return url;
    return `${window.location.origin}${VITE_API_PROXY_PREFIX}${u.pathname}${u.search}${u.hash}`;
  } catch {
    return url;
  }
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

  const filter = UUID_RE.test(q) ? `id=eq.${encodeURIComponent(q)}` : `code=eq.${encodeURIComponent(q)}`;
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
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Server Code bulunamadı. Kontrol edin.');
  }

  const row = rows[0]!;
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
    return;
  }
  document.cookie = `exfin_upstream=${encodeURIComponent(base)}; Path=/; Max-Age=604800; SameSite=Lax`;
}

/**
 * insight.lanly.app / localhost üzerinde doğrudan firma API (CORS) yerine
 * same-origin proxy kullan. Gerçek URL localStorage + cookie’de kalır.
 */
export function browserFacingHubApiBase(hubApiBase: string): string {
  const base = normalizeBaseUrl(hubApiBase);
  if (!base || typeof window === 'undefined') return base;
  const page = window.location.hostname;
  const isBiHost =
    page === 'insight.lanly.app' ||
    page === 'exfin.lanly.app' ||
    page === 'localhost' ||
    page === '127.0.0.1' ||
    Boolean(import.meta.env.DEV);
  if (!isBiHost) return base;
  try {
    if (new URL(base).hostname === page) return base;
  } catch {
    return base;
  }
  setExfinUpstreamCookie(base);
  return '';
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
  setExfinUpstreamCookie('');
}
