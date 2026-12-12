/**
 * Auth against EXFIN auth gateway (JWT for PostgREST) — firm-scoped SaaS login.
 */

const AUTH_URL = (import.meta.env.VITE_AUTH_URL || 'http://localhost:3001').replace(/\/$/, '');
const AUTH_BYPASS = String(import.meta.env.VITE_AUTH_BYPASS || 'false') === 'true';
const BYPASS_FIRM_CODE = import.meta.env.VITE_BYPASS_FIRM_CODE || 'DEMO';
const BYPASS_TENANT_ID =
  import.meta.env.VITE_BYPASS_TENANT_ID || '10000000-0000-0000-0000-000000000001';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  role: string;
  firm_no?: string;
  tenant_id?: string;
  firm_code?: string | null;
  tenant_name?: string | null;
}

export interface AuthTenant {
  id: string;
  code: string;
  name: string;
  logo_firm_no?: string;
  default_period?: string;
  plan?: string;
}

export interface LoginResult {
  success: boolean;
  access_token?: string;
  user?: AuthUser;
  tenant?: AuthTenant;
  error?: string;
}

const STORAGE_TOKEN = 'exfin_access_token';
const STORAGE_USER = 'exfin_user';
const STORAGE_TENANT = 'exfin_tenant';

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

export const authClient = {
  url: AUTH_URL,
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
    localStorage.setItem(STORAGE_USER, JSON.stringify(user));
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
    localStorage.removeItem(STORAGE_USER);
    localStorage.removeItem(STORAGE_TENANT);
  },

  async login(firmCode: string, email: string, password: string): Promise<LoginResult> {
    if (AUTH_BYPASS) {
      const user = bypassUser();
      const tenant = bypassTenant();
      this.setSession('bypass_token', user, tenant);
      return { success: true, access_token: 'bypass_token', user, tenant };
    }

    try {
      const res = await fetch(`${AUTH_URL}/auth/login`, {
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
      const res = await fetch(`${AUTH_URL}/auth/register-tenant`, {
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

  async createUser(input: {
    email: string;
    password: string;
    name?: string;
    role?: string;
    firm_no?: string;
  }): Promise<{ data: AuthUser | null; error?: string }> {
    const token = this.getToken();
    if (!token || token === 'bypass_token') {
      return { data: null, error: 'Auth required' };
    }
    try {
      const res = await fetch(`${AUTH_URL}/auth/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok) return { data: null, error: data.error || 'Create user failed' };
      return { data };
    } catch (e: any) {
      return { data: null, error: e.message || 'Network error' };
    }
  },

  async me(): Promise<AuthUser | null> {
    if (AUTH_BYPASS) return this.getUser() || bypassUser();
    const token = this.getToken();
    if (!token) return null;
    try {
      const res = await fetch(`${AUTH_URL}/auth/me`, {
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
