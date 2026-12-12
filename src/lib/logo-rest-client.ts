/**
 * Direct LOGO REST client (used when EXFIN gateway is disabled).
 */

const LOGO_REST_URL = (import.meta.env.VITE_LOGO_REST_URL || '').replace(/\/$/, '');

export interface LogoRestResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<LogoRestResult<T>> {
  if (!LOGO_REST_URL) {
    return { success: false, error: 'VITE_LOGO_REST_URL not set' };
  }
  try {
    const res = await fetch(`${LOGO_REST_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: AbortSignal.timeout(30000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { success: false, error: data.message || data.detail || `HTTP ${res.status}` };
    }
    return { success: true, data: data as T };
  } catch (e: any) {
    return { success: false, error: e.message };
  }
}

export const logoRestClient = {
  configured: Boolean(LOGO_REST_URL),
  baseUrl: LOGO_REST_URL,

  listQueries() {
    return request('/queries');
  },

  execute(sql: string) {
    return request('/execute', {
      method: 'POST',
      body: JSON.stringify({ sql }),
    });
  },

  metadataTables() {
    return request('/metadata/tables');
  },
};

export default logoRestClient;
