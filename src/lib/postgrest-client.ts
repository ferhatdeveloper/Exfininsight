/**
 * PostgREST client for EXFIN meta tables — always tenant-scoped.
 */

import { authClient } from '@/lib/auth-client';

const POSTGREST_URL_RAW = (import.meta.env.VITE_POSTGREST_URL || 'http://localhost:3000').replace(/\/$/, '');

function resolvePostgrestUrl(): string {
  if (typeof window === 'undefined') return POSTGREST_URL_RAW;
  try {
    const u = new URL(POSTGREST_URL_RAW);
    const loopback = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    const remote = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
    if (remote && loopback) return `${window.location.origin}/__postgrest`;
  } catch {
    /* ignore */
  }
  return POSTGREST_URL_RAW;
}

const POSTGREST_URL = typeof window === 'undefined' ? POSTGREST_URL_RAW : resolvePostgrestUrl();

export type PostgrestError = { message: string; details?: string; code?: string };

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('exfin_access_token');
}

function getTenantId(): string | null {
  return authClient.getTenantId();
}

/** Append tenant_id=eq.<id> unless already present or superadmin bypass needed. */
function withTenantQuery(query = ''): string {
  const tid = getTenantId();
  if (!tid) return query;
  if (/(^|&)tenant_id=/.test(query)) return query;
  return query ? `tenant_id=eq.${tid}&${query}` : `tenant_id=eq.${tid}`;
}

function withTenantRow<T extends Record<string, unknown>>(row: T): T & { tenant_id: string } {
  const tid = getTenantId();
  if (!tid) {
    throw new Error('tenant_id missing — login with firm code required');
  }
  return { ...row, tenant_id: (row.tenant_id as string) || tid };
}

async function request<T>(
  path: string,
  options: RequestInit & { prefer?: string } = {}
): Promise<{ data: T | null; error: PostgrestError | null; count?: number }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(options.headers as Record<string, string>),
  };
  const token = getToken();
  if (token && token !== 'bypass_token') {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.prefer) headers.Prefer = options.prefer;

  try {
    const res = await fetch(`${POSTGREST_URL}${path}`, { ...options, headers });
    const contentRange = res.headers.get('content-range');
    const count = contentRange ? Number(contentRange.split('/')[1]) : undefined;
    if (res.status === 204) return { data: null, error: null, count };
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        data: null,
        error: {
          message: body?.message || `PostgREST ${res.status}`,
          details: body?.details,
          code: body?.code,
        },
      };
    }
    return { data: body as T, error: null, count };
  } catch (e: any) {
    return { data: null, error: { message: e.message || 'Network error' } };
  }
}

export const postgrest = {
  url: POSTGREST_URL,
  getTenantId,
  withTenantQuery,
  withTenantRow,

  get<T = any>(table: string, query = '', opts?: { skipTenant?: boolean }) {
    const q = opts?.skipTenant ? query : withTenantQuery(query);
    return request<T[]>(`/${table}${q ? `?${q}` : ''}`, {
      method: 'GET',
      prefer: 'count=exact',
    });
  },

  getOne<T = any>(table: string, query: string, opts?: { skipTenant?: boolean }) {
    const q = opts?.skipTenant ? query : withTenantQuery(query);
    return request<T[]>(`/${table}?${q}`, { method: 'GET' }).then((r) => ({
      data: r.data?.[0] ?? null,
      error: r.error,
    }));
  },

  insert<T = any>(
    table: string,
    row: Record<string, unknown> | Record<string, unknown>[],
    opts?: { skipTenant?: boolean }
  ) {
    let body: Record<string, unknown> | Record<string, unknown>[];
    try {
      body = opts?.skipTenant
        ? row
        : Array.isArray(row)
          ? row.map((r) => withTenantRow(r))
          : withTenantRow(row);
    } catch (e: any) {
      return Promise.resolve({
        data: null as T | null,
        error: { message: e.message || 'tenant_id required' },
      });
    }
    return request<T[]>(`/${table}`, {
      method: 'POST',
      body: JSON.stringify(body),
      prefer: 'return=representation',
    });
  },

  update<T = any>(
    table: string,
    query: string,
    patch: Record<string, unknown>,
    opts?: { skipTenant?: boolean }
  ) {
    const q = opts?.skipTenant ? query : withTenantQuery(query);
    const { tenant_id: _ignore, ...safePatch } = patch;
    return request<T[]>(`/${table}?${q}`, {
      method: 'PATCH',
      body: JSON.stringify(safePatch),
      prefer: 'return=representation',
    });
  },

  remove(table: string, query: string, opts?: { skipTenant?: boolean }) {
    const q = opts?.skipTenant ? query : withTenantQuery(query);
    return request(`/${table}?${q}`, { method: 'DELETE', prefer: 'return=minimal' });
  },

  // Convenience domain helpers — always tenant-scoped
  async listDashboards(_userId?: string) {
    return this.get('dashboards', 'order=updated_at.desc');
  },

  async saveDashboard(dashboard: Record<string, unknown>) {
    const row = withTenantRow(dashboard);
    if (row.id) {
      return this.update('dashboards', `id=eq.${row.id}`, {
        ...row,
        updated_at: new Date().toISOString(),
      });
    }
    const { id: _id, ...insertRow } = row;
    return this.insert('dashboards', insertRow);
  },

  async listDatasets(_userId?: string) {
    return this.get('datasets', 'order=updated_at.desc');
  },

  async saveDataset(dataset: Record<string, unknown>) {
    const row = withTenantRow(dataset);
    if (row.id) {
      return this.update('datasets', `id=eq.${row.id}`, {
        ...row,
        updated_at: new Date().toISOString(),
      });
    }
    const { id: _id, ...insertRow } = row;
    return this.insert('datasets', insertRow);
  },

  async listSavedQueries(_userId?: string) {
    return this.get('saved_queries', 'order=updated_at.desc');
  },

  async saveSavedQuery(queryRow: Record<string, unknown>) {
    const row = withTenantRow(queryRow);
    if (row.id) {
      return this.update('saved_queries', `id=eq.${row.id}`, {
        ...row,
        updated_at: new Date().toISOString(),
      });
    }
    const { id: _id, ...insertRow } = row;
    return this.insert('saved_queries', insertRow);
  },

  async listLogoConnections() {
    return this.get('logo_connections', 'order=updated_at.desc');
  },

  async listLogoTables(module?: string) {
    // Global LOGO memory — not tenant-scoped
    const q = module
      ? `module=eq.${encodeURIComponent(module)}&order=sort_order.asc`
      : 'order=sort_order.asc';
    return this.get('logo_tables', q, { skipTenant: true });
  },

  async listLogoQueryCatalog() {
    return this.get('logo_query_catalog', 'order=category.asc,code.asc', { skipTenant: true });
  },

  async listAiSettings(userId: string) {
    return this.get('ai_provider_settings', `user_id=eq.${userId}`);
  },

  async upsertAiSetting(row: Record<string, unknown>) {
    let body: Record<string, unknown>;
    try {
      body = withTenantRow(row);
    } catch (e: any) {
      return { data: null, error: { message: e.message || 'tenant_id required' } };
    }
    return request('ai_provider_settings', {
      method: 'POST',
      body: JSON.stringify(body),
      prefer: 'resolution=merge-duplicates,return=representation',
      headers: { 'Content-Type': 'application/json' },
    });
  },

  async listGrafanaEmbeds(_userId?: string) {
    return this.get('grafana_embeds', 'order=created_at.desc');
  },

  async listTenantUsers() {
    return this.get('users', 'order=created_at.asc');
  },

  async getTenant() {
    const tid = getTenantId();
    if (!tid) return { data: null, error: { message: 'No tenant in session' } };
    return this.getOne('tenants', `id=eq.${tid}`, { skipTenant: true });
  },
};

export default postgrest;
