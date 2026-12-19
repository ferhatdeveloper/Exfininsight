/**
 * LOGO gateway: prefers auth-service (cache + rate limit + optional EXFIN API),
 * falls back to direct LOGO REST. Never hammers LOGO for schema — uses PostgREST memory.
 */

import { authClient } from './auth-client';
import { logoRestClient } from './logo-rest-client';
import { postgrest } from './postgrest-client';

const AUTH_URL_RAW = (import.meta.env.VITE_AUTH_URL || 'http://localhost:3001').replace(/\/$/, '');
const EXFIN_API_URL = (import.meta.env.VITE_EXFIN_API_URL || '').replace(/\/$/, '');

function resolveGatewayAuthUrl(): string {
  if (typeof window === 'undefined') return AUTH_URL_RAW;
  try {
    const u = new URL(AUTH_URL_RAW);
    const loopback = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    const remote = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
    if (remote && loopback) return `${window.location.origin}/__auth`;
  } catch {
    /* ignore */
  }
  return AUTH_URL_RAW;
}

async function gatewayFetch<T>(path: string, options: RequestInit = {}): Promise<{ ok: boolean; data?: T; error?: string }> {
  const token = authClient.getToken();
  try {
    const res = await fetch(`${resolveGatewayAuthUrl()}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token && token !== 'bypass_token' ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(60000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: true, data: data as T };
  } catch (e: any) {
    return { ok: false, error: e.message };
  }
}

export const logoGateway = {
  usesExfinApi: Boolean(EXFIN_API_URL),

  /** Prefer Postgres logo_query_catalog (memory) — no LOGO hit */
  async listQueries() {
    const fromGateway = await gatewayFetch<{ source: string; data: any[] }>('/logo/queries');
    if (fromGateway.ok && fromGateway.data) return { success: true, ...fromGateway.data };

    const pg = await postgrest.listLogoQueryCatalog();
    if (!pg.error && pg.data) {
      return { success: true, source: 'postgrest_memory', data: pg.data };
    }

    if (logoRestClient.configured) {
      const direct = await logoRestClient.listQueries();
      return { success: direct.success, source: 'logo_rest', data: direct.data, error: direct.error };
    }

    return { success: false, error: fromGateway.error || pg.error?.message || 'No query catalog available' };
  },

  async getSchema(module?: string) {
    const q = module ? `?module=${encodeURIComponent(module)}` : '';
    const fromGateway = await gatewayFetch(`/logo/schema${q}`);
    if (fromGateway.ok) return { success: true, data: fromGateway.data };

    const tables = await postgrest.listLogoTables(module);
    if (!tables.error) {
      return { success: true, data: { tables: tables.data, columns: [], relations: [] } };
    }
    return { success: false, error: fromGateway.error || tables.error?.message };
  },

  async refreshSchema() {
    return gatewayFetch('/logo/schema/refresh', { method: 'POST', body: '{}' });
  },

  /**
   * Execute SQL via gateway (cache + throttle). forceRefresh hits LOGO.
   */
  async executeSql(sql: string, opts?: { forceRefresh?: boolean; cacheKey?: string }) {
    const fromGateway = await gatewayFetch<{ source: string; data: any[]; row_count: number }>(
      '/logo/execute',
      {
        method: 'POST',
        body: JSON.stringify({
          sql,
          force_refresh: opts?.forceRefresh === true,
          cache_key: opts?.cacheKey,
        }),
      }
    );
    if (fromGateway.ok && fromGateway.data) {
      return { success: true, ...fromGateway.data };
    }

    if (logoRestClient.configured) {
      const direct = await logoRestClient.execute(sql);
      return {
        success: direct.success,
        source: 'logo_rest',
        data: (direct.data as any)?.data || direct.data,
        error: direct.error,
      };
    }

    return { success: false, error: fromGateway.error || 'Execute unavailable' };
  },

  async nlToSql(query: string, language = 'tr', module?: string) {
    return gatewayFetch('/ai/nl-to-sql', {
      method: 'POST',
      body: JSON.stringify({ query, language, module }),
    });
  },

  /** Key durumu (değer yok) — env fallback bilgisi */
  async aiStatus() {
    return gatewayFetch('/ai/status');
  },
};

export default logoGateway;
