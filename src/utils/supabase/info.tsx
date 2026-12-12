/** @deprecated Supabase removed — kept for legacy imports */

export const projectId = '';
export const publicAnonKey = '';

const API_BASE = (
  import.meta.env.VITE_EXFIN_API_URL ||
  import.meta.env.VITE_AUTH_URL ||
  'http://localhost:3001'
).replace(/\/$/, '');

/** Legacy helper: absolute API URL for fetch calls. */
export function getApiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${p}`;
}

/** Legacy helper: Authorization header from stored JWT. */
export function getAuthHeader(): HeadersInit {
  const token =
    typeof window !== 'undefined'
      ? localStorage.getItem('exfin_access_token')
      : null;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

console.warn('[EXFIN] src/utils/supabase/info is deprecated');
