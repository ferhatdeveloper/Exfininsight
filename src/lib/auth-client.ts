/**
 * Auth against EXFIN Hub API (logo-identify / logo-login) + optional auth gateway.
 */

import { shouldUseInsightSameOrigin } from '@/lib/bi-host';

const AUTH_URL_RAW = (import.meta.env.VITE_AUTH_URL || 'http://localhost:3001').replace(/\/$/, '');
const AUTH_BYPASS = String(import.meta.env.VITE_AUTH_BYPASS || 'false') === 'true';
const BYPASS_FIRM_CODE = import.meta.env.VITE_BYPASS_FIRM_CODE || 'DEMO';
const BYPASS_TENANT_ID =
  import.meta.env.VITE_BYPASS_TENANT_ID || '10000000-0000-0000-0000-000000000001';

/** Remote BI sayfasında loopback AUTH_URL tarayıcıdan erişilemez → same-origin /__auth */
function resolveAuthBase(): string {
  const raw = AUTH_URL_RAW;
  if (typeof window === 'undefined') return raw;
  if (pageIsRemote() && isLoopbackApiUrl(raw)) {
    return `${window.location.origin}/__auth`;
  }
  return raw;
}

function isLoopbackApiUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1';
  } catch {
    return false;
  }
}

function pageIsRemote(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h !== 'localhost' && h !== '127.0.0.1' && h !== '::1';
}

/**
 * Hub API base — env / localStorage / override.
 * Public HTTPS Hub URL olduğu gibi kalır. Insight BI host’unda same-origin `/api`
 * + cookie (`exfin_hub_host` / `exfin_upstream`) kullanılır; cookie yokken
 * varsayılan tenant yoktur (proxy 401). Hub, Server Code → merkez tenant_registry
 * → exfin_api_url ile çözülür.
 */
export function resolveHubApiBase(override?: string): string {
  const rewritePrivateOnly = (url: string): string => {
    if (!url || typeof window === 'undefined') return url;
    try {
      const u = new URL(url);
      const host = u.hostname;
      const page = window.location.hostname;
      if (shouldUseInsightSameOrigin(page)) {
        if (host === page) return url.replace(/\/$/, '');
        document.cookie = `exfin_upstream=${encodeURIComponent(url.replace(/\/$/, ''))}; Path=/; Max-Age=604800; SameSite=Lax`;
        document.cookie = `exfin_hub_host=${encodeURIComponent(host)}; Path=/; Max-Age=604800; SameSite=Lax`;
        return '';
      }
      return url.replace(/\/$/, '');
    } catch {
      return url;
    }
  };

  const fromOverride = (override || '').replace(/\/$/, '');
  if (fromOverride && !(pageIsRemote() && isLoopbackApiUrl(fromOverride))) {
    return rewritePrivateOnly(fromOverride);
  }
  if (typeof window !== 'undefined') {
    const fromClient = (localStorage.getItem('exfin_client_api_url') || '').replace(/\/$/, '');
    if (fromClient && !(pageIsRemote() && isLoopbackApiUrl(fromClient))) {
      return rewritePrivateOnly(fromClient);
    }
  }
  const fromEnv = (import.meta.env.VITE_EXFIN_API_URL || '').replace(/\/$/, '');
  if (fromEnv && !(pageIsRemote() && isLoopbackApiUrl(fromEnv))) {
    return rewritePrivateOnly(fromEnv);
  }
  if (typeof window !== 'undefined') return '';
  return 'http://127.0.0.1:8000';
}

export interface ReportPermissions {
  allowed_categories: string[];
  allowed_report_ids: string[];
  all_reports?: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  role: string;
  firm_no?: string;
  tenant_id?: string;
  firm_code?: string | null;
  tenant_name?: string | null;
  is_active?: boolean;
  logo_usercode?: string | null;
  source?: string;
  report_role_id?: string | null;
  report_role_code?: string | null;
  report_role_name?: string | null;
  report_permissions?: ReportPermissions;
}

export interface ManagedUser {
  id: string;
  email: string;
  name?: string | null;
  role: string;
  firm_no?: string;
  tenant_id?: string;
  is_active: boolean;
  logo_usercode?: string | null;
  source?: string;
  report_role_id?: string | null;
  report_role_code?: string | null;
  report_role_name?: string | null;
  created_at?: string;
}

export interface ReportRole {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  all_reports: boolean;
  is_system: boolean;
  allowed_categories: string[];
  allowed_report_ids: string[];
}

export interface AuthTenant {
  id: string;
  code: string;
  name: string;
  logo_firm_no?: string;
  default_period?: string;
  plan?: string;
  connection_id?: string | null;
  /** Merkez Server Code (nikhal / marjan) — Hub izolasyonu */
  server_code?: string | null;
}

export interface LoginResult {
  success: boolean;
  access_token?: string;
  user?: AuthUser;
  tenant?: AuthTenant;
  error?: string;
}

export interface LogoFirmChoice {
  firm_code: string;
  name: string;
  api_base_url?: string;
  firm_no?: string;
  period?: string;
  connection_id?: string | null;
  is_default?: boolean;
  source?: string;
  /** MSSQL database name (dataset) */
  database?: string;
  mssql_host?: string;
  integration_type?: string;
}

const STORAGE_AVAILABLE_FIRMS = 'exfin_available_firms';

export function firmChoiceKey(f: Pick<LogoFirmChoice, 'firm_code' | 'api_base_url'>): string {
  return `${(f.firm_code || '').toLowerCase()}|${(f.api_base_url || '').trim().replace(/\/$/, '').toLowerCase()}`;
}

export interface LogoIdentifyResult {
  success: boolean;
  username?: string;
  displayName?: string;
  firms?: LogoFirmChoice[];
  error?: string;
}

const STORAGE_TOKEN = 'exfin_access_token';
/** Kept in sync with exfin-api.ts for Hub JWT on report requests. */
const STORAGE_TOKEN_API = 'exfin_auth_token';
const STORAGE_USER = 'exfin_user';
const STORAGE_TENANT = 'exfin_tenant';
const STORAGE_REMEMBER_USER = 'exfin_remember_username';
const STORAGE_REMEMBER_FLAG = 'exfin_remember_me';
const STORAGE_AUTH_SOURCE = 'exfin_auth_source';

function syncApiToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem(STORAGE_TOKEN_API, token);
  } else {
    localStorage.removeItem(STORAGE_TOKEN_API);
  }
}

function hubErrorMessage(data: any, fallback: string): string {
  if (!data) return fallback;
  if (typeof data.detail === 'string') {
    // Yanlış upstream (ör. FMK Quant :8000) FastAPI "Not Found" döner — Hub URL kontrolü iste
    if (/^not found$/i.test(data.detail.trim())) {
      return 'Hub API bulunamadı (yanlış URL veya ExfinApi kapalı). Server Code / Hub URL kontrol edin.';
    }
    return data.detail;
  }
  if (Array.isArray(data.detail) && data.detail[0]?.msg) return String(data.detail[0].msg);
  if (typeof data.error === 'string') return data.error;
  return fallback;
}

function bypassUser(): AuthUser {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'admin@exfin.com',
    name: 'Admin User',
    role: 'platform_superadmin',
    firm_no: '001',
    tenant_id: BYPASS_TENANT_ID,
    firm_code: BYPASS_FIRM_CODE,
    tenant_name: 'Demo Firma',
    is_active: true,
    report_permissions: { allowed_categories: [], allowed_report_ids: [], all_reports: true },
  };
}

function bypassTenant(): AuthTenant {
  return {
    id: BYPASS_TENANT_ID,
    code: BYPASS_FIRM_CODE,
    name: 'Demo Firma',
    logo_firm_no: '001',
    default_period: '01',
    plan: 'standard',
  };
}

function isLogoHubSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const u = JSON.parse(localStorage.getItem(STORAGE_USER) || 'null');
    if (u?.source === 'logo_hub') return true;
    return localStorage.getItem(STORAGE_AUTH_SOURCE) === 'logo_hub';
  } catch {
    return localStorage.getItem(STORAGE_AUTH_SOURCE) === 'logo_hub';
  }
}

export const authClient = {
  get url() {
    return resolveAuthBase();
  },
  bypassEnabled: AUTH_BYPASS,

  getToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(STORAGE_TOKEN);
  },

  getUser(): AuthUser | null {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_USER);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  getTenant(): AuthTenant | null {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_TENANT);
    if (!raw) {
      const user = this.getUser();
      if (user?.tenant_id && user?.firm_code) {
        return {
          id: user.tenant_id,
          code: user.firm_code,
          name: user.tenant_name || user.firm_code,
          logo_firm_no: user.firm_no,
        };
      }
      return null;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  },

  getTenantId(): string | null {
    return this.getTenant()?.id || this.getUser()?.tenant_id || null;
  },

  setSession(token: string, user: AuthUser, tenant?: AuthTenant | null) {
    localStorage.setItem(STORAGE_TOKEN, token);
    syncApiToken(token);
    localStorage.setItem(STORAGE_USER, JSON.stringify(user));
    if (user.source) {
      localStorage.setItem(STORAGE_AUTH_SOURCE, user.source);
    }
    if (tenant) {
      localStorage.setItem(STORAGE_TENANT, JSON.stringify(tenant));
    } else if (user.tenant_id && user.firm_code) {
      localStorage.setItem(
        STORAGE_TENANT,
        JSON.stringify({
          id: user.tenant_id,
          code: user.firm_code,
          name: user.tenant_name || user.firm_code,
          logo_firm_no: user.firm_no,
        })
      );
    }
  },

  clearSession() {
    localStorage.removeItem(STORAGE_TOKEN);
    syncApiToken(null);
    localStorage.removeItem(STORAGE_USER);
    localStorage.removeItem(STORAGE_TENANT);
    localStorage.removeItem(STORAGE_AUTH_SOURCE);
    localStorage.removeItem('exfin_connection_id');
    localStorage.removeItem('exfin_firm_no');
    localStorage.removeItem('exfin_period');
    try {
      sessionStorage.removeItem(STORAGE_AVAILABLE_FIRMS);
    } catch {
      /* ignore */
    }
  },

  /** Login identify sonrası erişilebilir dataset / şube listesi (oturum içi). */
  getAvailableFirms(): LogoFirmChoice[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem(STORAGE_AVAILABLE_FIRMS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  setAvailableFirms(firms: LogoFirmChoice[]) {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(STORAGE_AVAILABLE_FIRMS, JSON.stringify(firms));
    } catch {
      /* ignore */
    }
  },

  getRememberedUsername(): string | null {
    if (typeof window === 'undefined') return null;
    if (localStorage.getItem(STORAGE_REMEMBER_FLAG) !== '1') return null;
    return localStorage.getItem(STORAGE_REMEMBER_USER);
  },

  /** Beni hatırla: kullanıcı adı (+ server kodu ayrı merkez storage’da kalır). Şifre saklanmaz. */
  setRememberMe(enabled: boolean, username?: string) {
    if (typeof window === 'undefined') return;
    if (enabled && username) {
      localStorage.setItem(STORAGE_REMEMBER_FLAG, '1');
      localStorage.setItem(STORAGE_REMEMBER_USER, username.trim());
    } else {
      localStorage.removeItem(STORAGE_REMEMBER_FLAG);
      localStorage.removeItem(STORAGE_REMEMBER_USER);
    }
  },

  /** Adım 1 — Hub: kullanıcı + şifre → firma/şube listesi (JWT yok). */
  async logoIdentify(
    username: string,
    password: string,
    apiBaseOverride?: string,
  ): Promise<LogoIdentifyResult> {
    const base = resolveHubApiBase(apiBaseOverride);
    try {
      const res = await fetch(`${base}/api/v1/auth/logo-identify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, error: hubErrorMessage(data, 'Giriş başarısız') };
      }
      const firms: LogoFirmChoice[] = Array.isArray(data.firms) ? data.firms : [];
      if (firms.length === 0) {
        return { success: false, error: 'Erişilebilir firma yok' };
      }
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(STORAGE_AVAILABLE_FIRMS, JSON.stringify(firms));
        } catch {
          /* ignore */
        }
      }
      return {
        success: true,
        username: data.user?.username || username,
        displayName: data.user?.name || username,
        firms,
      };
    } catch (e: any) {
      return { success: false, error: e.message || 'Ağ hatası' };
    }
  },

  /** Adım 2 — Hub: seçilen firma + Logo user/pass → JWT. */
  async logoLogin(
    firm: LogoFirmChoice,
    username: string,
    password: string,
    hubBaseOverride?: string,
    rememberMe = false,
  ): Promise<LoginResult> {
    const hubPortFallback = resolveHubApiBase(hubBaseOverride);
    let targetBase = (firm.api_base_url || '').trim().replace(/\/$/, '');
    if (!targetBase) targetBase = hubPortFallback;

    try {
      const res = await fetch(`${targetBase}/api/v1/auth/logo-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firm_code: firm.firm_code,
          username: username.trim(),
          password,
          firm_no: firm.firm_no || undefined,
          period: firm.period || undefined,
          connection_id: firm.connection_id || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) {
        return { success: false, error: hubErrorMessage(data, 'Bağlantı başarısız') };
      }

      // Boş api_base_url ile Hub URL’yi silme — önceki Server Code bağını koru
      const apiUrl = (data.tenant?.api_base_url || targetBase || '').replace(/\/$/, '');
      if (apiUrl && typeof window !== 'undefined' && /^https?:\/\//i.test(apiUrl)) {
        localStorage.setItem('exfin_client_api_url', apiUrl);
      }

      const serverCode =
        (typeof window !== 'undefined'
          ? (localStorage.getItem('exfin_server_code') || '').trim()
          : '') || null;
      const connectionId =
        data.tenant?.connection_id || firm.connection_id || null;
      if (connectionId && typeof window !== 'undefined') {
        localStorage.setItem('exfin_connection_id', String(connectionId));
      }
      if (data.user?.firm_no || firm.firm_no) {
        localStorage.setItem(
          'exfin_firm_no',
          String(data.user?.firm_no || firm.firm_no || ''),
        );
      }
      if (data.tenant?.default_period || firm.period) {
        localStorage.setItem(
          'exfin_period',
          String(data.tenant?.default_period || firm.period || ''),
        );
      }

      const hubRole = data.user?.role || 'exfin_user';
      const isAdminHub =
        hubRole === 'exfin_admin' ||
        data.user?.app_role === 'tenant_admin' ||
        String(username || '').trim().toUpperCase() === 'ADMIN';
      const pgTenantId =
        data.tenant?.tenant_id ||
        data.user?.tenant_id ||
        undefined;
      const resolvedFirmCode = String(
        data.user?.firm_code || data.tenant?.code || firm.firm_code || '',
      ).trim();
      // Yanlış Hub sızıntısı: Server Code=nikhal iken JWT firm_code=marjan (veya tersi)
      const fc = resolvedFirmCode.toLowerCase();
      const sc = (serverCode || '').toLowerCase();
      if (sc && fc && sc !== fc && (fc === 'marjan' || fc === 'nikhal')) {
        this.clearSession();
        return {
          success: false,
          error: `Oturum firması (${resolvedFirmCode}) seçilen Server Code (${serverCode}) ile uyuşmuyor. Çıkış yapıp doğru Hub ile yeniden giriş yapın.`,
        };
      }
      const user: AuthUser = {
        id: data.user?.username || username,
        email: `${(data.user?.username || username).toLowerCase()}@logo.local`,
        name: data.user?.name || data.user?.username || username,
        role: isAdminHub ? 'exfin_admin' : hubRole,
        firm_no: data.user?.firm_no || firm.firm_no || data.tenant?.logo_firm_no,
        firm_code: resolvedFirmCode || firm.firm_code,
        tenant_name: data.tenant?.name || firm.name,
        // PG tenants.id — connection_id değil (kullanıcı listesi boş kalmasın)
        tenant_id: pgTenantId,
        is_active: true,
        logo_usercode: data.user?.username || username,
        source: 'logo_hub',
        report_permissions: {
          allowed_categories: [],
          allowed_report_ids: [],
          all_reports: isAdminHub,
        },
      };
      const tenant: AuthTenant = {
        id: pgTenantId || user.firm_code || firm.firm_code,
        code: data.tenant?.code || firm.firm_code,
        name: data.tenant?.name || firm.name,
        logo_firm_no: data.tenant?.logo_firm_no || firm.firm_no,
        default_period: data.tenant?.default_period || firm.period,
        connection_id: connectionId,
        server_code: serverCode,
      };

      this.setSession(data.access_token, user, tenant);
      this.setRememberMe(rememberMe, username);

      return {
        success: true,
        access_token: data.access_token,
        user,
        tenant,
      };
    } catch (e: any) {
      return { success: false, error: e.message || 'Ağ hatası' };
    }
  },

  async login(firmCode: string, email: string, password: string): Promise<LoginResult> {
    if (AUTH_BYPASS) {
      const user = bypassUser();
      const tenant = bypassTenant();
      this.setSession('bypass_token', user, tenant);
      return { success: true, access_token: 'bypass_token', user, tenant };
    }

    try {
      const res = await fetch(`${resolveAuthBase()}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firm_code: firmCode, email, password }),
      });
      const data = await res.json();
      if (!res.ok) return { success: false, error: data.error || 'Login failed' };
      this.setSession(data.access_token, data.user, data.tenant);
      return {
        success: true,
        access_token: data.access_token,
        user: data.user,
        tenant: data.tenant,
      };
    } catch (e: any) {
      return { success: false, error: e.message || 'Network error' };
    }
  },

  async registerTenant(input: {
    firm_code: string;
    firm_name: string;
    email: string;
    password: string;
    name?: string;
    logo_firm_no?: string;
    default_period?: string;
  }): Promise<LoginResult> {
    try {
      const res = await fetch(`${resolveAuthBase()}/auth/register-tenant`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { success: false, error: data.error || 'Registration failed' };
      this.setSession(data.access_token, data.user, data.tenant);
      return {
        success: true,
        access_token: data.access_token,
        user: data.user,
        tenant: data.tenant,
      };
    } catch (e: any) {
      return { success: false, error: e.message || 'Network error' };
    }
  },

  async authFetch(path: string, init: RequestInit = {}) {
    const token = this.getToken();
    if (!token || token === 'bypass_token') {
      throw new Error('Auth required');
    }
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string>),
      Authorization: `Bearer ${token}`,
    };
    if (init.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const tenant = this.getTenant();
    if (tenant?.code) {
      headers['X-Tenant-Code'] = tenant.code;
      headers['X-Firm-Code'] = tenant.code;
    }
    return fetch(`${resolveAuthBase()}${path}`, { ...init, headers });
  },

  async listUsers(): Promise<{ users: ManagedUser[]; error?: string }> {
    // Hub oturumu: BI kullanıcıları Hub /api/v1/bi/users (AUTH_URL şart değil)
    if (isLogoHubSession()) {
      try {
        const { exfinApi } = await import('@/lib/exfin-api');
        const res = await exfinApi.listBiUsers();
        if (!res.success) {
          return { users: [], error: String(res.error || 'List failed') };
        }
        const users = (res.data as any)?.users || [];
        return { users: Array.isArray(users) ? users : [] };
      } catch (e: any) {
        return { users: [], error: e.message || 'Network error' };
      }
    }
    try {
      const res = await this.authFetch('/auth/users');
      const data = await res.json();
      if (!res.ok) return { users: [], error: data.error || 'List failed' };
      return { users: data.users || [] };
    } catch (e: any) {
      return { users: [], error: e.message || 'Network error' };
    }
  },

  async createUser(input: {
    email: string;
    password?: string;
    name?: string;
    role?: string;
    firm_no?: string;
    logo_usercode?: string;
    is_active?: boolean;
    source?: string;
  }): Promise<{ data: ManagedUser | null; error?: string }> {
    try {
      const res = await this.authFetch('/auth/users', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { data: null, error: data.error || 'Create user failed' };
      return { data };
    } catch (e: any) {
      return { data: null, error: e.message || 'Network error' };
    }
  },

  async patchUser(
    id: string,
    patch: {
      is_active?: boolean;
      name?: string;
      role?: string;
      reset_password?: boolean;
      report_role_id?: string | null;
    },
  ): Promise<{ data: ManagedUser | null; error?: string }> {
    if (isLogoHubSession()) {
      try {
        const { exfinApi } = await import('@/lib/exfin-api');
        const res = await exfinApi.patchBiUser(id, {
          is_active: patch.is_active,
          name: patch.name,
          reset_password: patch.reset_password,
          report_role_id: patch.report_role_id,
        });
        if (!res.success) return { data: null, error: String(res.error || 'Update failed') };
        return { data: (res.data as ManagedUser) || null };
      } catch (e: any) {
        return { data: null, error: e.message || 'Network error' };
      }
    }
    try {
      const res = await this.authFetch(`/auth/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) return { data: null, error: data.error || 'Update failed' };
      return { data };
    } catch (e: any) {
      return { data: null, error: e.message || 'Network error' };
    }
  },

  async syncLogoUsers(opts?: {
    users?: { usercode: string; name?: string; email?: string }[];
    reset_passwords?: boolean;
  }): Promise<{
    success?: boolean;
    created?: number;
    updated?: number;
    skipped?: number;
    error?: string;
    note?: string;
  }> {
    if (isLogoHubSession()) {
      try {
        const { exfinApi } = await import('@/lib/exfin-api');
        const res = await exfinApi.syncBiLogoUsers(opts);
        if (!res.success) {
          return { error: String(res.error || 'Sync failed') };
        }
        return (res.data as any) || { success: true };
      } catch (e: any) {
        return { error: e.message || 'Network error' };
      }
    }
    try {
      const res = await this.authFetch('/auth/users/sync-logo', {
        method: 'POST',
        body: JSON.stringify(opts || {}),
      });
      const data = await res.json();
      if (!res.ok) return { error: data.error || data.detail || 'Sync failed' };
      return data;
    } catch (e: any) {
      return { error: e.message || 'Network error' };
    }
  },

  async getReportPermissions(userId: string): Promise<{
    allowed_categories: string[];
    allowed_report_ids: string[];
    error?: string;
  }> {
    try {
      const res = await this.authFetch(`/auth/users/${userId}/report-permissions`);
      const data = await res.json();
      if (!res.ok) {
        return { allowed_categories: [], allowed_report_ids: [], error: data.error };
      }
      return {
        allowed_categories: data.allowed_categories || [],
        allowed_report_ids: data.allowed_report_ids || [],
      };
    } catch (e: any) {
      return { allowed_categories: [], allowed_report_ids: [], error: e.message };
    }
  },

  async setReportPermissions(
    userId: string,
    input: { allowed_categories: string[]; allowed_report_ids: string[] },
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.authFetch(`/auth/users/${userId}/report-permissions`, {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Save failed' };
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e.message || 'Network error' };
    }
  },

  async listReportRoles(): Promise<{ roles: ReportRole[]; error?: string }> {
    try {
      const res = await this.authFetch('/auth/report-roles');
      const data = await res.json();
      if (!res.ok) return { roles: [], error: data.error || 'List roles failed' };
      return { roles: data.roles || [] };
    } catch (e: any) {
      return { roles: [], error: e.message || 'Network error' };
    }
  },

  async createReportRole(input: {
    code: string;
    name: string;
    description?: string;
    all_reports?: boolean;
    allowed_categories?: string[];
    allowed_report_ids?: string[];
  }): Promise<{ data: ReportRole | null; error?: string }> {
    try {
      const res = await this.authFetch('/auth/report-roles', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { data: null, error: data.error || 'Create role failed' };
      return { data };
    } catch (e: any) {
      return { data: null, error: e.message || 'Network error' };
    }
  },

  async updateReportRole(
    id: string,
    input: {
      name?: string;
      description?: string;
      all_reports?: boolean;
      allowed_categories?: string[];
      allowed_report_ids?: string[];
    },
  ): Promise<{ data: ReportRole | null; error?: string }> {
    try {
      const res = await this.authFetch(`/auth/report-roles/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { data: null, error: data.error || 'Update role failed' };
      return { data };
    } catch (e: any) {
      return { data: null, error: e.message || 'Network error' };
    }
  },

  async deleteReportRole(id: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.authFetch(`/auth/report-roles/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error || 'Delete failed' };
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e.message || 'Network error' };
    }
  },

  async me(): Promise<AuthUser | null> {
    if (AUTH_BYPASS) return this.getUser() || bypassUser();
    const token = this.getToken();
    if (!token) return null;
    // Bypass kapatıldıktan sonra localStorage’da kalan sahte oturumu at
    if (token === 'bypass_token') {
      this.clearSession();
      return null;
    }

    const existing = this.getUser();
    const source =
      existing?.source ||
      (typeof window !== 'undefined' ? localStorage.getItem(STORAGE_AUTH_SOURCE) : null);

    // Hub JWT (logo-login) — doğrula /api/v1/auth/me
    if (source === 'logo_hub') {
      try {
        const base = resolveHubApiBase();
        const res = await fetch(`${base}/api/v1/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          this.clearSession();
          return null;
        }
        const identity = await res.json();
        const role =
          identity.role ||
          existing?.role ||
          (String(identity.sub || '').toUpperCase() === 'ADMIN' ? 'exfin_admin' : 'exfin_user');
        const user: AuthUser = {
          ...existing,
          id: identity.sub || existing?.id || 'logo-user',
          email: existing?.email || `${(identity.sub || 'user').toLowerCase()}@logo.local`,
          name: identity.name || existing?.name || identity.sub,
          role,
          firm_no: identity.firm_no || existing?.firm_no,
          firm_code: identity.firm_code || existing?.firm_code,
          tenant_id: identity.tenant_id || existing?.tenant_id,
          logo_usercode: identity.sub || existing?.logo_usercode,
          source: 'logo_hub',
          is_active: true,
          report_permissions:
            existing?.report_permissions || {
              allowed_categories: [],
              allowed_report_ids: [],
              all_reports: role === 'exfin_admin',
            },
        };
        localStorage.setItem(STORAGE_USER, JSON.stringify(user));
        syncApiToken(token);
        return user;
      } catch {
        return existing;
      }
    }

    try {
      const res = await fetch(`${resolveAuthBase()}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        this.clearSession();
        return null;
      }
      const user = await res.json();
      if (!user) {
        this.clearSession();
        return null;
      }
      localStorage.setItem(STORAGE_USER, JSON.stringify(user));
      if (user.tenant_id && user.firm_code) {
        localStorage.setItem(
          STORAGE_TENANT,
          JSON.stringify({
            id: user.tenant_id,
            code: user.firm_code,
            name: user.tenant_name || user.firm_code,
            logo_firm_no: user.firm_no,
          })
        );
      }
      return user;
    } catch {
      return this.getUser();
    }
  },

  logout() {
    this.clearSession();
  },
};

export default authClient;
