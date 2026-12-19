/**
 * EXFIN Insight API Service (OPTIONAL gateway / buffer in front of LOGO)
 *
 * Prefer: @/lib/logo-gateway (cache + rate limit + PostgREST memory)
 * This client remains for optional EXFIN FastAPI when VITE_EXFIN_API_URL is set.
 */

import {
  formatPoolQueryUserError,
  getQuerySqlOverride,
  isPoolQueryNotFoundError,
} from '@/lib/query-sql-overrides';
import { shouldUseInsightSameOrigin } from '@/lib/bi-host';

function isLoopbackApiUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '::1';
  } catch {
    return false;
  }
}

/** Page is served remotely (tunnel / LAN) — loopback API targets are unreachable in the browser. */
function pageIsRemote(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h !== 'localhost' && h !== '127.0.0.1' && h !== '::1';
}

/** Yalnızca loopback / özel LAN → same-origin proxy. Public Hub URL’yi koru. */
function rewriteBiSameOrigin(url: string): string {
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
}

function resolveExfinApiBase(): string {
  if (typeof window !== 'undefined') {
    const fromClient = (localStorage.getItem('exfin_client_api_url') || '').replace(/\/$/, '');
    // Remote HTTPS (e.g. insight.lanly.app) must not call the visitor's localhost
    if (fromClient && !(pageIsRemote() && isLoopbackApiUrl(fromClient))) {
      return rewriteBiSameOrigin(fromClient);
    }
  }
  const fromEnv = (import.meta.env.VITE_EXFIN_API_URL || '').replace(/\/$/, '');
  if (fromEnv && !(pageIsRemote() && isLoopbackApiUrl(fromEnv))) {
    return rewriteBiSameOrigin(fromEnv);
  }
  // Same-origin: Vite / tunnel proxies /api → EXFIN API (CORS-safe)
  if (typeof window !== 'undefined') return '';
  return 'http://127.0.0.1:8000';
}

/** Runtime’da istemci /setup ile değişebilir — her istekte çöz. */
function exfinApiBase(): string {
  return resolveExfinApiBase();
}
function exfinApiV1(): string {
  return `${exfinApiBase()}/api/v1`;
}

const AUTH_BYPASS_MODE = String(import.meta.env.VITE_AUTH_BYPASS || 'false') === 'true';
const TEMP_AUTH_TOKEN = 'bypass';

// ============================================
// TYPES
// ============================================

export interface Company {
  id: number;
  logo_nr: number;
  code: string;
  name: string;
  is_active: boolean;
  is_default: boolean;
}

export interface Period {
  id: number;
  company_id: number;
  logo_period_nr: number;
  code: string;
  name: string;
  start_date?: string;
  end_date?: string;
  is_active: boolean;
  is_default: boolean;
}

export interface DefaultCompanyPeriod {
  company_id: number;
  logo_nr: number;
  company_code: string;
  company_name: string;
  period_id: number;
  logo_period_nr: number;
  period_code: string;
  period_name: string;
}

export interface QueryResult {
  status: string;
  data: any[];
  row_count: number;
  total_count?: number | null;
  truncated?: boolean;
  has_more?: boolean;
  complete?: boolean;
  offset?: number;
  limit?: number | null;
}

export type PoolQueryProgress = {
  loaded: number;
  total: number | null;
  page: number;
  complete: boolean;
};

export interface DBConnection {
  id?: number;
  name: string;
  type: string;
  host: string;
  port: number;
  database?: string;
  username?: string;
  password?: string;
}

/** Multi-dataset firma bağlantısı (`firm_connections` / `logo_connections`). */
export interface FirmConnectionPublic {
  id: string;
  tenant_code: string;
  name: string;
  firm_no?: string;
  period?: string;
  mssql_host?: string;
  mssql_port?: number;
  mssql_database?: string;
  mssql_user?: string;
  mssql_password?: string;
  mssql_driver?: string;
  mssql_encrypt?: boolean;
  mssql_trust_server_certificate?: boolean;
  mssql_options?: Record<string, unknown>;
  logo_rest_base_url?: string;
  logo_username?: string;
  api_base_url?: string;
  is_active?: boolean;
  is_default?: boolean;
  last_test_at?: string | null;
  last_test_status?: string | null;
  source?: string;
}

/** `GET /connections/discover-databases` satırı (şifre yok). */
export interface DiscoveredDatabase {
  database: string;
  database_id?: number;
  create_date?: string;
  state?: string;
  logo_likely?: boolean;
  has_capifirm?: boolean;
  has_lg_tables?: boolean;
  firm_count?: number;
  firms?: { logo_nr?: number | null; name?: string; title?: string }[];
  already_registered?: boolean;
  suggested_tenant_code?: string;
  probe_error?: string | null;
}

export type FirmConnectionUpsert = {
  tenant_code: string;
  name?: string;
  firm_no?: string;
  period?: string;
  mssql_host: string;
  mssql_port?: number;
  mssql_database: string;
  mssql_user?: string;
  mssql_password?: string;
  is_active?: boolean;
  is_default?: boolean;
  api_base_url?: string;
  mssql_options?: Record<string, unknown>;
};

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

// ============================================
// HTTP CLIENT
// ============================================

class ExfinApiClient {
  private authToken: string | null = null;
  private backendAvailable: boolean | null = null; // null = not checked yet
  private healthCheckInProgress: boolean = false;

  constructor() {
    // Load token from localStorage if exists (Hub login uses both keys)
    if (typeof window !== 'undefined') {
      this.authToken =
        localStorage.getItem('exfin_auth_token') ||
        localStorage.getItem('exfin_access_token');
    }

    // Check backend availability on init (non-blocking)
    this.checkBackendHealth();
  }

  private get baseUrl(): string {
    return exfinApiV1();
  }

  /**
   * Force a fresh health check (e.g. after /setup URL change).
   */
  async recheckHealth(): Promise<boolean> {
    // Wait out any in-flight probe so we don't return a stale false
    while (this.healthCheckInProgress) {
      await new Promise((r) => setTimeout(r, 40));
    }
    this.backendAvailable = null;
    return this.checkBackendHealth();
  }

  /**
   * Current known backend status (null = not checked yet).
   */
  getBackendAvailable(): boolean | null {
    return this.backendAvailable;
  }

  /**
   * Check if backend is available (silent check)
   */
  private async checkBackendHealth(): Promise<boolean> {
    // Another probe running — wait for it instead of returning false early
    if (this.healthCheckInProgress) {
      while (this.healthCheckInProgress) {
        await new Promise((r) => setTimeout(r, 40));
      }
      if (this.backendAvailable !== null) {
        return this.backendAvailable;
      }
    }
    
    if (this.backendAvailable !== null) {
      return this.backendAvailable;
    }
    
    this.healthCheckInProgress = true;
    
    try {
      console.log('');
      console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #3b82f6;');
      console.log('%c🔍 EXFIN API CONNECTION CHECK', 'background: #3b82f6; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
      console.log(`%c📡 Backend URL: ${exfinApiBase()}`, 'color: #64748b; font-weight: bold;');
      console.log(`%c🎯 Testing: ${exfinApiBase()}/api/v1/health`, 'color: #64748b;');
      console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #3b82f6;');
      console.log('');
      
      // Proxy/uzak API yavaş olabilir — 10s false-negative Fallback Mode üretmesin
      const response = await fetch(`${exfinApiBase()}/api/v1/health`, {
        method: 'GET',
        mode: 'cors',
        signal: AbortSignal.timeout(30000),
      });
      
      this.backendAvailable = response.ok;
      
      if (this.backendAvailable) {
        const data = await response.json();
        console.log('%c✅ BACKEND CONNECTED!', 'background: #10b981; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 14px;');
        console.log('%c📡 Server:', 'color: #10b981; font-weight: bold;', exfinApiBase());
        console.log('%c📊 Response:', 'color: #10b981; font-weight: bold;', data);
        console.log('%c🔄 Fallback mode: DISABLED', 'color: #10b981; font-weight: bold;');
        console.log('');
      } else {
        console.log('%c❌ BACKEND ERROR', 'background: #ef4444; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold;');
        console.warn(`%c⚠️ Backend responded with error: HTTP ${response.status}`, 'color: #ef4444; font-weight: bold;');
        console.warn('%c🔄 Using fallback mode (localStorage)', 'color: #f59e0b;');
        console.log('');
      }
    } catch (error: any) {
      this.backendAvailable = false;
      
      // Detailed error logging
      console.log('');
      console.log('%c❌ BACKEND CONNECTION FAILED', 'background: #ef4444; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 14px;');
      console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #ef4444;');
      console.error('%c📍 Backend URL:', 'color: #ef4444; font-weight: bold;', exfinApiBase());
      console.error('%c🔴 Error Type:', 'color: #ef4444; font-weight: bold;', error.name);
      console.error('%c💬 Error Message:', 'color: #ef4444; font-weight: bold;', error.message);
      console.error('%c📚 Error Stack:', 'color: #ef4444;', error.stack || 'No stack trace');
      console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #ef4444;');
      console.log('');
      
      // Diagnose error type
      if (error.name === 'TypeError' && (error.message.includes('fetch') || error.message.includes('Failed to fetch'))) {
        console.log('%c🔒 DIAGNOSIS: CORS ERROR', 'background: #fbbf24; color: #78350f; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #fbbf24;');
        console.log('%c⚠️ Problem:', 'color: #f59e0b; font-weight: bold;', 'Backend CORS headers are missing or incorrect');
        console.log('%c📌 What is CORS?', 'color: #f59e0b; font-weight: bold;', 'Cross-Origin Resource Sharing - browser security feature');
        console.log('');
        console.log('%c🔧 SOLUTION: Add CORS Middleware to Backend', 'background: #10b981; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #10b981;');
        console.log('');
        console.log('%c📝 Step 1: Open main.py', 'color: #10b981; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #e2e8f0;');
        console.log('%cAdd this import at the top:', 'color: #64748b;');
        console.log('%cfrom fastapi.middleware.cors import CORSMiddleware', 'background: #1e293b; color: #10b981; padding: 8px; font-family: monospace; display: block;');
        console.log('');
        console.log('%c📝 Step 2: Add CORS Middleware', 'color: #10b981; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #e2e8f0;');
        console.log('%cAdd this right after app = FastAPI():', 'color: #64748b;');
        console.log('%c\napp.add_middleware(\n    CORSMiddleware,\n    allow_origins=["*"],\n    allow_credentials=True,\n    allow_methods=["*"],\n    allow_headers=["*"],\n)', 'background: #1e293b; color: #10b981; padding: 8px; font-family: monospace; display: block;');
        console.log('');
        console.log('%c📝 Step 3: Restart Backend', 'color: #10b981; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #e2e8f0;');
        console.log('%cPress Ctrl+C and run:', 'color: #64748b;');
        console.log('%cuvicorn main:app --host 0.0.0.0 --port 8000 --reload', 'background: #1e293b; color: #10b981; padding: 8px; font-family: monospace; display: block;');
        console.log('');
        console.log('%c📝 Step 4: Refresh This Page', 'color: #10b981; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #e2e8f0;');
        console.log('%cPress F5 or reload the page', 'color: #64748b;');
        console.log('');
      } else if (error.name === 'AbortError') {
        console.log('%c⏱️ DIAGNOSIS: TIMEOUT', 'background: #f59e0b; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #f59e0b;');
        console.error('%c⚠️ Problem:', 'color: #f59e0b; font-weight: bold;', 'Backend not responding within 10 seconds');
        console.log('');
        console.log('%c🔧 SOLUTION:', 'color: #10b981; font-weight: bold;');
        console.log('');
        console.log('%c  ❓ Where is your backend running?', 'color: #3b82f6; font-weight: bold;');
        console.log('');
        console.log('%c  Option 1: Backend on YOUR computer (localhost)', 'color: #64748b; font-weight: bold;');
        console.log('%c     → Backend URL should be: http://localhost:8000', 'color: #64748b;');
        console.log(`%c     → Currently using: ${exfinApiBase()}`, 'color: #ef4444; font-weight: bold;');
        console.log('%c     → Edit /src/lib/exfin-api.ts line 17', 'color: #10b981;');
        console.log('%c       Change to: VITE_EXFIN_API_URL=http://localhost:8000 (or /setup)', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('');
        console.log('%c  Option 2: Backend on REMOTE server (91.205.41.130)', 'color: #64748b; font-weight: bold;');
        console.log('%c     → Backend URL should be: http://91.205.41.130:8000', 'color: #64748b;');
        console.log(`%c     → Currently using: ${exfinApiBase()}`, 'color: #ef4444; font-weight: bold;');
        console.log('%c     → Edit /src/lib/exfin-api.ts line 17', 'color: #10b981;');
        console.log('%c       Change to: VITE_EXFIN_API_URL=http://<sunucu-ip>:8000 (or /setup)', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('');
        console.log('%c  ✅ After changing, save file and refresh page', 'color: #10b981; font-weight: bold;');
        console.log('');
        console.log('%c  💡 Test which one works:', 'color: #3b82f6; font-weight: bold;');
        console.log('%c     curl http://localhost:8000/api/v1/health', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('%c     curl http://91.205.41.130:8000/api/v1/health', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('');
      } else if (error.name === 'TimeoutError') {
        console.log('%c⏱️ DIAGNOSIS: TIMEOUT ERROR', 'background: #f59e0b; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #f59e0b;');
        console.error('%c⚠️ Problem:', 'color: #f59e0b; font-weight: bold;', 'Backend not responding within 10 seconds');
        console.log('');
        console.log('%c🔧 SOLUTION:', 'color: #10b981; font-weight: bold;');
        console.log('');
        console.log('%c  ❓ Where is your backend running?', 'color: #3b82f6; font-weight: bold;');
        console.log('');
        console.log('%c  Option 1: Backend on YOUR computer (localhost)', 'color: #64748b; font-weight: bold;');
        console.log('%c     → Backend URL should be: http://localhost:8000', 'color: #64748b;');
        console.log(`%c     → Currently using: ${exfinApiBase()}`, 'color: #ef4444; font-weight: bold;');
        console.log('%c     → Edit /src/lib/exfin-api.ts line 17', 'color: #10b981;');
        console.log('%c       Change to: VITE_EXFIN_API_URL=http://localhost:8000 (or /setup)', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('');
        console.log('%c  Option 2: Backend on REMOTE server (91.205.41.130)', 'color: #64748b; font-weight: bold;');
        console.log('%c     → Backend URL should be: http://91.205.41.130:8000', 'color: #64748b;');
        console.log(`%c     → Currently using: ${exfinApiBase()}`, 'color: #ef4444; font-weight: bold;');
        console.log('%c     → Edit /src/lib/exfin-api.ts line 17', 'color: #10b981;');
        console.log('%c       Change to: VITE_EXFIN_API_URL=http://<sunucu-ip>:8000 (or /setup)', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('');
        console.log('%c  ✅ After changing, save file and refresh page', 'color: #10b981; font-weight: bold;');
        console.log('');
        console.log('%c  💡 Test which one works:', 'color: #3b82f6; font-weight: bold;');
        console.log('%c     curl http://localhost:8000/api/v1/health', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('%c     curl http://91.205.41.130:8000/api/v1/health', 'background: #1e293b; color: #10b981; padding: 4px; font-family: monospace;');
        console.log('');
      } else {
        console.log('%c🌐 DIAGNOSIS: NETWORK ERROR', 'background: #6366f1; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
        console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #6366f1;');
        console.error('%c⚠️ Problem:', 'color: #6366f1; font-weight: bold;', 'Backend unreachable');
        console.log('');
        console.log('%c🔧 SOLUTION:', 'color: #10b981; font-weight: bold;');
        console.log('%c  • Check firewall settings', 'color: #64748b;');
        console.log('%c  • Check network connection', 'color: #64748b;');
        console.log('%c  • Verify backend is running on port 8000', 'color: #64748b;');
        console.log('');
      }
      
      console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #f59e0b;');
      console.log('%c💡 FALLBACK MODE ACTIVE', 'background: #f59e0b; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
      console.log('%c✅ Frontend still works!', 'color: #10b981;', 'Using localStorage for data');
      console.log('%c🔄 Will auto-connect when backend is ready', 'color: #3b82f6;');
      console.log('%c━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━', 'color: #f59e0b;');
      console.log('');
    } finally {
      this.healthCheckInProgress = false;
    }
    
    return this.backendAvailable;
  }

  /**
   * Set authentication token
   */
  setAuthToken(token: string) {
    this.authToken = token;
    if (typeof window !== 'undefined') {
      localStorage.setItem('exfin_auth_token', token);
    }
  }

  /**
   * Clear authentication token
   */
  clearAuthToken() {
    this.authToken = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('exfin_auth_token');
    }
  }

  /**
   * Get current auth token
   */
  private getAuthToken(): string {
    if (AUTH_BYPASS_MODE) {
      return TEMP_AUTH_TOKEN;
    }
    if (this.authToken) return this.authToken;
    if (typeof window !== 'undefined') {
      return (
        localStorage.getItem('exfin_auth_token') ||
        localStorage.getItem('exfin_access_token') ||
        ''
      );
    }
    return '';
  }

  /**
   * Generic HTTP request
   */
  private async request<T = any>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    const url = endpoint.startsWith('http') ? endpoint : `${this.baseUrl}${endpoint}`;
    
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    // Add auth token if available (skip in bypass mode for now)
    const token = this.getAuthToken();
    if (token && !AUTH_BYPASS_MODE) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // Tenant / firma — multi-dataset Hub resolve (logo/users, bi/users, connections)
    if (typeof window !== 'undefined') {
      try {
        const tenantRaw = localStorage.getItem('exfin_tenant');
        const tenant = tenantRaw ? JSON.parse(tenantRaw) : null;
        const code = String(tenant?.code || '').trim();
        if (code) {
          headers['X-Tenant-Code'] = code;
          headers['X-Firm-Code'] = code;
        }
        const firmNo = String(tenant?.logo_firm_no || localStorage.getItem('exfin_firm_no') || '').trim();
        if (firmNo) headers['X-Firm-No'] = firmNo;
        const period = String(
          tenant?.default_period || localStorage.getItem('exfin_period') || '',
        ).trim();
        if (period) headers['X-Period'] = period;
        const connectionId = String(
          tenant?.connection_id || localStorage.getItem('exfin_connection_id') || '',
        ).trim();
        if (connectionId) headers['X-Connection-Id'] = connectionId;
      } catch {
        /* ignore */
      }
    }

    // Stale "unavailable" after /setup URL change — recheck once before fail-fast
    if (this.backendAvailable === false) {
      const ok = await this.recheckHealth();
      if (!ok) {
        return {
          success: false,
          error: 'Backend unavailable',
        };
      }
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        mode: 'cors',
        signal: options.signal ?? AbortSignal.timeout(30000),
      });

      const contentType = response.headers.get('content-type');
      let data: any;

      if (contentType?.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        data = { message: text };
      }

      if (!response.ok) {
        return {
          success: false,
          error: data.detail || data.message || `HTTP ${response.status}`,
        };
      }

      // Mark backend as available on first success
      if (this.backendAvailable === null) {
        this.backendAvailable = true;
        console.log('[EXFIN API] ✅ Backend connected');
      }

      return {
        success: true,
        data,
      };
    } catch (error: any) {
      // Mark backend as unavailable on first failure
      if (this.backendAvailable === null) {
        this.backendAvailable = false;
        console.warn('[EXFIN API] ⚠️ Backend unavailable - using fallback mode');
      }
      
      return {
        success: false,
        error: 'Backend unavailable',
      };
    }
  }

  /**
   * GET request
   */
  async get<T = any>(endpoint: string, params?: Record<string, any>): Promise<ApiResponse<T>> {
    let url = endpoint;
    if (params) {
      const queryString = new URLSearchParams(params).toString();
      url = `${endpoint}?${queryString}`;
    }
    return this.request<T>(url, { method: 'GET' });
  }

  /**
   * POST request
   */
  async post<T = any>(endpoint: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * PATCH request
   */
  async patch<T = any>(endpoint: string, body?: any): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * DELETE request
   */
  async delete<T = any>(endpoint: string): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { method: 'DELETE' });
  }

  // ============================================
  // AUTHENTICATION
  // ============================================

  /**
   * Login (bypassed for now)
   */
  async login(username: string, password: string): Promise<ApiResponse<any>> {
    if (AUTH_BYPASS_MODE) {
      console.log('[AUTH BYPASS] Skipping login');
      return {
        success: true,
        data: { bypass: true },
        message: 'Auth bypassed for development',
      };
    }

    const formData = new FormData();
    formData.append('username', username);
    formData.append('password', password);

    return this.request('/auth/login', {
      method: 'POST',
      body: formData,
      headers: {}, // Remove Content-Type to let browser set it with boundary
    });
  }

  /**
   * Logout
   */
  logout() {
    this.clearAuthToken();
  }

  // ============================================
  // COMPANIES & PERIODS
  // ============================================

  /**
   * Get all companies
   */
  async getCompanies(): Promise<ApiResponse<Company[]>> {
    return this.get<Company[]>('/companies/companies');
  }

  /**
   * Get periods for a company
   */
  async getPeriods(companyId: number): Promise<ApiResponse<Period[]>> {
    return this.get<Period[]>(`/companies/companies/${companyId}/periods`);
  }

  /**
   * Get default company and period
   */
  async getDefaultCompanyPeriod(): Promise<ApiResponse<{ success: boolean; data: DefaultCompanyPeriod }>> {
    return this.get('/companies/default');
  }

  /**
   * Set default company
   */
  async setDefaultCompany(companyId: number): Promise<ApiResponse<any>> {
    return this.post(`/companies/companies/${companyId}/set-default`);
  }

  /**
   * Set default period
   */
  async setDefaultPeriod(periodId: number): Promise<ApiResponse<any>> {
    return this.post(`/companies/periods/${periodId}/set-default`);
  }

  /**
   * Sync companies from Logo ERP
   */
  async syncCompaniesFromLogo(): Promise<ApiResponse<any>> {
    return this.post('/companies/sync/from-logo');
  }

  // ============================================
  // DATABASE QUERIES
  // ============================================

  /**
   * List MSSQL query pool (GET /api/v1/queries)
   */
  async listQueries(): Promise<
    ApiResponse<{
      count: number;
      data: Array<{
        id: string;
        code?: string;
        name: string;
        category?: string;
        table_name?: string;
        description_tr?: string;
        sql_template?: string;
        parameters?: string[];
      }>;
    }>
  > {
    return this.get('/queries');
  }

  /**
   * Tek havuz sorgusu (GET /api/v1/queries/{id})
   */
  async getPoolQuery(queryId: string): Promise<
    ApiResponse<{
      id: string;
      code?: string;
      name: string;
      category?: string;
      table_name?: string;
      description_tr?: string;
      sql_template?: string;
      parameters?: string[];
    }>
  > {
    return this.get(`/queries/${encodeURIComponent(queryId)}`);
  }

  /**
   * INFORMATION_SCHEMA tablolar (GET /api/v1/schema/tables)
   */
  async listSchemaTables(schema = 'dbo'): Promise<
    ApiResponse<{
      success?: boolean;
      schema?: string;
      source?: string;
      tables: Array<{ schema?: string; name: string; type?: string }>;
    }>
  > {
    return this.get('/schema/tables', { schema });
  }

  /**
   * INFORMATION_SCHEMA kolonlar (GET /api/v1/schema/columns)
   */
  async listSchemaColumns(
    table: string,
    schema = 'dbo'
  ): Promise<
    ApiResponse<{
      success?: boolean;
      table?: string;
      source?: string;
      columns: Array<{
        name: string;
        type?: string;
        max_length?: number | null;
        is_nullable?: string;
        position?: number;
      }>;
    }>
  > {
    return this.get('/schema/columns', { table, schema });
  }

  /**
   * Ham MSSQL çalıştır (POST /api/v1/database/execute)
   *
   * cache_key her zaman SQL (+ firma/dönem) içerir — bazı API sürümleri
   * yalnızca firm/period ile cache’lerse View Builder yanlış sonuç döner.
   */
  async executeSql(
    sql: string,
    params?: {
      firm_no?: string;
      period?: string;
      force_refresh?: boolean;
      cache_key?: string;
    }
  ): Promise<
    ApiResponse<{
      status: string;
      data: any[];
      row_count: number;
      firm_no?: string;
      period?: string;
      source?: string;
    }>
  > {
    const firm = params?.firm_no;
    const period = params?.period;
    const cacheKey =
      params?.cache_key ||
      (() => {
        const raw = `${firm || ''}|${period || ''}|${sql}`;
        let h = 2166136261;
        for (let i = 0; i < raw.length; i++) {
          h ^= raw.charCodeAt(i);
          h = Math.imul(h, 16777619);
        }
        return `exec:${firm || 'x'}:${period || 'x'}:${(h >>> 0).toString(36)}`;
      })();
    return this.request('/database/execute', {
      method: 'POST',
      body: JSON.stringify({
        sql,
        firm_no: firm,
        period,
        force_refresh: params?.force_refresh === true,
        cache_key: cacheKey,
      }),
      signal: AbortSignal.timeout(60000),
    });
  }

  /**
   * Run a pool query by id (GET /api/v1/queries/{id}/run).
   * Bilinen kırık şablonlar için istemci SQL override → POST /database/execute.
   * offset/limit verilirse tek sayfa; verilmezse tek istekte TOP kaldırılmış tam çekim (API tavanı).
   */
  async runPoolQuery(
    queryId: string,
    params?: {
      firm_no?: string;
      period?: string;
      date_from?: string;
      date_to?: string;
      offset?: number;
      limit?: number;
      force_refresh?: boolean;
    }
  ): Promise<
    ApiResponse<{
      status: string;
      query_id: string;
      name?: string;
      data: any[];
      row_count: number;
      total_count?: number | null;
      truncated?: boolean;
      has_more?: boolean;
      complete?: boolean;
      offset?: number;
      limit?: number | null;
      sql_rendered?: string;
      firm_no?: string;
      period?: string;
    }>
  > {
    const firm =
      params?.firm_no ||
      (typeof window !== 'undefined'
        ? localStorage.getItem('exfin_firm_no')
        : null) ||
      '001';
    const period =
      params?.period ||
      (typeof window !== 'undefined'
        ? localStorage.getItem('exfin_period')
        : null) ||
      '01';

    // Önce istemci SQL yaması (uzak havuz güncellenene kadar — DEBIT/CREDIT vb.)
    const overrideSql = getQuerySqlOverride(queryId, {
      firm_no: firm,
      period,
      date_from: params?.date_from,
      date_to: params?.date_to,
    });
    if (overrideSql) {
      const exec = await this.executeSql(overrideSql, {
        firm_no: firm,
        period,
        force_refresh: params?.force_refresh,
      });
      if (exec.success && exec.data) {
        const rows = Array.isArray(exec.data.data) ? exec.data.data : [];
        const total =
          (exec.data as QueryResult).total_count ?? exec.data.row_count ?? rows.length;
        return {
          success: true,
          data: {
            status: exec.data.status || 'ok',
            query_id: queryId,
            data: rows,
            row_count: exec.data.row_count ?? rows.length,
            total_count: total,
            truncated: Boolean((exec.data as QueryResult).truncated),
            has_more: Boolean((exec.data as QueryResult).has_more),
            complete: (exec.data as QueryResult).complete !== false,
            sql_rendered: overrideSql,
            firm_no: firm,
            period,
          },
        };
      }
      // İstemci yaması varken havuza düşme — uzak havuzda id yoksa “not found” hatayı maskeler
      return {
        success: false,
        error: exec.error || 'Kasa / havuz SQL çalıştırılamadı',
      };
    }

    const qs = new URLSearchParams({
      firm_no: firm,
      period,
      ...(params?.date_from ? { date_from: params.date_from } : {}),
      ...(params?.date_to ? { date_to: params.date_to } : {}),
      ...(params?.force_refresh ? { force_refresh: 'true' } : {}),
      ...(params?.offset != null ? { offset: String(params.offset) } : {}),
      ...(params?.limit != null ? { limit: String(params.limit) } : {}),
    }).toString();
    const res = await this.request(`/queries/${encodeURIComponent(queryId)}/run?${qs}`, {
      method: 'GET',
      signal: AbortSignal.timeout(120000),
    });
    if (!res.success && res.error && isPoolQueryNotFoundError(res.error)) {
      return {
        success: false,
        error: formatPoolQueryUserError(res.error, queryId),
      };
    }
    return res;
  }

  /**
   * Chunked pool fetch — sayfa sayfa birleştirir; progress callback ile UI güncellenir.
   * pageSize verilmezse tek istek (API TOP lift + total_count).
   */
  async runPoolQueryAll(
    queryId: string,
    params?: {
      firm_no?: string;
      period?: string;
      date_from?: string;
      date_to?: string;
      force_refresh?: boolean;
      pageSize?: number;
      maxPages?: number;
      onProgress?: (p: PoolQueryProgress) => void;
    }
  ): Promise<
    ApiResponse<{
      status: string;
      query_id: string;
      data: any[];
      row_count: number;
      total_count: number;
      truncated: boolean;
      complete: boolean;
      sql_rendered?: string;
      firm_no?: string;
      period?: string;
    }>
  > {
    const firmForOverride =
      params?.firm_no ||
      (typeof window !== 'undefined' ? localStorage.getItem('exfin_firm_no') : null) ||
      '001';
    const periodForOverride =
      params?.period ||
      (typeof window !== 'undefined' ? localStorage.getItem('exfin_period') : null) ||
      '01';
    // İstemci SQL override sayfalama desteklemez — tek çekim (API TOP lift)
    const hasOverride = Boolean(
      getQuerySqlOverride(queryId, {
        firm_no: firmForOverride,
        period: periodForOverride,
        date_from: params?.date_from,
        date_to: params?.date_to,
      }),
    );
    const pageSize = hasOverride ? 0 : params?.pageSize ?? 0;
    const maxPages = params?.maxPages ?? 50;

    if (!pageSize || pageSize <= 0) {
      const one = await this.runPoolQuery(queryId, params);
      if (!one.success || !one.data) return one as any;
      const rows = Array.isArray(one.data.data) ? one.data.data : [];
      const total = one.data.total_count ?? one.data.row_count ?? rows.length;
      params?.onProgress?.({
        loaded: rows.length,
        total,
        page: 1,
        complete: one.data.complete !== false && !one.data.has_more,
      });
      return {
        success: true,
        data: {
          status: one.data.status || 'ok',
          query_id: queryId,
          data: rows,
          row_count: rows.length,
          total_count: total,
          truncated: Boolean(one.data.truncated),
          complete: one.data.complete !== false && !one.data.has_more,
          sql_rendered: one.data.sql_rendered,
          firm_no: one.data.firm_no,
          period: one.data.period,
        },
      };
    }

    const all: any[] = [];
    let total: number | null = null;
    let truncated = false;
    let sqlRendered: string | undefined;
    let firm = params?.firm_no;
    let period = params?.period;
    let page = 0;

    while (page < maxPages) {
      const offset = page * pageSize;
      const res = await this.runPoolQuery(queryId, {
        ...params,
        offset,
        limit: pageSize,
      });
      if (!res.success || !res.data) {
        if (all.length) break;
        return res as any;
      }
      const chunk = Array.isArray(res.data.data) ? res.data.data : [];
      all.push(...chunk);
      if (res.data.total_count != null) total = res.data.total_count;
      if (res.data.truncated) truncated = true;
      sqlRendered = res.data.sql_rendered || sqlRendered;
      firm = res.data.firm_no || firm;
      period = res.data.period || period;
      page += 1;
      const knownTotal = total ?? (res.data.has_more ? null : all.length);
      params?.onProgress?.({
        loaded: all.length,
        total: knownTotal,
        page,
        complete: !res.data.has_more,
      });
      if (!res.data.has_more || chunk.length === 0) break;
    }

    const complete = !truncated && (total == null || all.length >= total);
    return {
      success: true,
      data: {
        status: 'ok',
        query_id: queryId,
        data: all,
        row_count: all.length,
        total_count: total ?? all.length,
        truncated: truncated || (total != null && all.length < total),
        complete,
        sql_rendered: sqlRendered,
        firm_no: firm,
        period,
      },
    };
  }

  /**
   * Grid’den bağımsız SQL özet (COUNT + SUM) — tüm veri.
   */
  async querySummary(
    queryId: string,
    params?: {
      firm_no?: string;
      period?: string;
      date_from?: string;
      date_to?: string;
      sum_columns?: string[];
      force_refresh?: boolean;
    }
  ): Promise<ApiResponse<{ summary: Record<string, unknown>; row_total?: number; source?: string }>> {
    return this.request(`/queries/${encodeURIComponent(queryId)}/summary`, {
      method: 'POST',
      body: JSON.stringify({
        firm_no: params?.firm_no,
        period: params?.period,
        date_from: params?.date_from,
        date_to: params?.date_to,
        sum_columns: params?.sum_columns || [],
        force_refresh: params?.force_refresh === true,
      }),
      signal: AbortSignal.timeout(120000),
    });
  }

  /**
   * Üretilen SQL’i ortak query pool’a kaydet (pool_nl_saved.yaml).
   */
  async saveQueryToPool(body: {
    sql_template: string;
    name: string;
    code?: string;
    id?: string;
    category?: string;
    description_tr?: string;
  }): Promise<ApiResponse<{ path?: string; query?: Record<string, unknown>; replaced?: boolean }>> {
    return this.request('/queries/pool/save', {
      method: 'POST',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  }

  /**
   * NL→SQL (API AI). Object DLL SQL üretmez; save_to_pool ile havuza yazılabilir.
   */
  async nlToSql(body: {
    query: string;
    language?: string;
    module?: string;
    firm_no?: string;
    save_to_pool?: boolean;
    pool_name?: string;
  }): Promise<ApiResponse<any>> {
    return this.request('/ai/nl-to-sql', {
      method: 'POST',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90000),
    });
  }

  /**
   * Execute SQL query
   */
  async executeQuery(databaseType: string, query: string): Promise<ApiResponse<QueryResult>> {
    return this.get<QueryResult>('/database/query/' + databaseType, { query });
  }

  /**
   * Execute PostgreSQL query (shorthand)
   */
  async executePostgresQuery(query: string): Promise<ApiResponse<QueryResult>> {
    return this.executeQuery('PostgreSQLDatabase', query);
  }

  /**
   * Execute MSSQL query (shorthand)
   */
  async executeMssqlQuery(query: string): Promise<ApiResponse<QueryResult>> {
    return this.executeQuery('MSSQLDatabase', query);
  }

  // ============================================
  // FIRM CONNECTIONS (multi-dataset / firm_connections)
  // ============================================

  async listFirmConnections(includeInactive = true): Promise<
    ApiResponse<{ success: boolean; connections: FirmConnectionPublic[]; count?: number }>
  > {
    const q = includeInactive ? '?include_inactive=true' : '';
    return this.get(`/connections${q}`);
  }

  async createFirmConnection(
    body: FirmConnectionUpsert,
  ): Promise<ApiResponse<{ success: boolean; connection: FirmConnectionPublic }>> {
    return this.post('/connections', body);
  }

  async updateFirmConnection(
    id: string,
    body: Partial<FirmConnectionUpsert>,
  ): Promise<ApiResponse<{ success: boolean; connection: FirmConnectionPublic }>> {
    return this.patch(`/connections/${encodeURIComponent(id)}`, body);
  }

  async deleteFirmConnection(id: string): Promise<ApiResponse<{ success: boolean }>> {
    return this.delete(`/connections/${encodeURIComponent(id)}`);
  }

  async testFirmConnection(payload: {
    connection_id?: string;
    tenant_code?: string;
    mssql_host?: string;
    mssql_port?: number;
    mssql_database?: string;
    mssql_user?: string;
    mssql_password?: string;
  }): Promise<ApiResponse<{ success: boolean; error?: string }>> {
    return this.post('/connections/test', payload);
  }

  /** SQL Server’daki erişilebilir user DB’leri (şifre dönülmez). */
  async discoverFirmDatabases(params?: {
    connection_id?: string;
    tenant_code?: string;
    probe_logo?: boolean;
  }): Promise<
    ApiResponse<{
      success: boolean;
      source_connection_id?: string;
      source_host?: string;
      source_database?: string;
      count?: number;
      databases: DiscoveredDatabase[];
    }>
  > {
    const q = new URLSearchParams();
    if (params?.connection_id) q.set('connection_id', params.connection_id);
    if (params?.tenant_code) q.set('tenant_code', params.tenant_code);
    if (params?.probe_logo === false) q.set('probe_logo', 'false');
    const qs = q.toString();
    return this.get(`/connections/discover-databases${qs ? `?${qs}` : ''}`);
  }

  /** Keşfedilen DB’leri kaynak profil kimlik bilgisiyle firm_connections’a ekle. */
  async createFirmConnectionsFromDiscovery(body: {
    source_connection_id: string;
    databases: string[];
    is_active?: boolean;
    is_default?: boolean;
  }): Promise<
    ApiResponse<{
      success: boolean;
      created_count: number;
      skipped_count: number;
      connections: FirmConnectionPublic[];
      skipped: { database: string; reason: string }[];
    }>
  > {
    return this.post('/connections/from-discovery', body);
  }

  /**
   * Cloudflare Tunnel durumu (salt okunur).
   * Tunnel WinForms Setup’ta açılır; web POST ile başlatılmaz.
   */
  async getCloudflareTunnel(): Promise<
    ApiResponse<{
      success: boolean;
      enabled?: boolean;
      running?: boolean;
      mode?: string;
      public_url?: string;
      local_url?: string;
      error?: string;
      cloudflared?: string;
      named_hint?: string | null;
    }>
  > {
    return this.get('/setup/cloudflare-tunnel');
  }

  // ============================================
  // DATABASE CONNECTIONS (legacy in-memory)
  // ============================================

  /**
   * Get all database connections — prefers firm_connections, falls back to legacy.
   */
  async getConnections(): Promise<
    ApiResponse<{ success: boolean; connections: DBConnection[] }>
  > {
    const firm = await this.listFirmConnections(true);
    const rows = (firm.data as any)?.connections || (firm as any)?.connections;
    if (firm.success && Array.isArray(rows) && rows.length > 0) {
      const mapped: DBConnection[] = rows.map((c: FirmConnectionPublic) => ({
        id: undefined,
        name: c.name || c.tenant_code,
        type: 'MSSQL',
        host: c.mssql_host || '',
        port: c.mssql_port || 1433,
        database: c.mssql_database || '',
        username: c.mssql_user || '',
        password: '',
      }));
      return { success: true, data: { success: true, connections: mapped } };
    }
    return this.get('/database/connections');
  }

  /**
   * Save database connection
   */
  async saveConnection(connection: Omit<DBConnection, 'id'>): Promise<ApiResponse<any>> {
    const tenantCode = connection.name.trim().toUpperCase().replace(/\s+/g, '_') || 'DEFAULT';
    const firm = await this.createFirmConnection({
      tenant_code: tenantCode,
      name: connection.name.trim(),
      mssql_host: connection.host.trim(),
      mssql_port: Number(connection.port) || 1433,
      mssql_database: (connection.database || '').trim(),
      mssql_user: connection.username || '',
      mssql_password: connection.password || '',
      is_active: true,
      is_default: false,
    });
    if (firm.success) return firm;

    const apiConnection = {
      Name: connection.name,
      Type: connection.type,
      Server: connection.host,
      Port: connection.port,
      Database: connection.database || '',
      Username: connection.username || '',
      Password: connection.password || '',
    };
    return this.post('/database/connections', apiConnection);
  }

  /**
   * Delete database connection
   */
  async deleteConnection(name: string): Promise<ApiResponse<any>> {
    const firm = await this.listFirmConnections(true);
    const rows: FirmConnectionPublic[] =
      (firm.data as any)?.connections || (firm as any)?.connections || [];
    const match = rows.find(
      (c) =>
        (c.name || '').toLowerCase() === name.toLowerCase() ||
        (c.tenant_code || '').toLowerCase() === name.toLowerCase(),
    );
    if (match?.id) return this.deleteFirmConnection(match.id);
    return this.delete(`/database/connections/${encodeURIComponent(name)}`);
  }

  /**
   * Test database connection
   */
  async testConnection(connection: Omit<DBConnection, 'id'>): Promise<ApiResponse<any>> {
    const firmTest = await this.testFirmConnection({
      mssql_host: connection.host,
      mssql_port: Number(connection.port) || 1433,
      mssql_database: connection.database || '',
      mssql_user: connection.username || '',
      mssql_password: connection.password || '',
    });
    if (firmTest.success || (firmTest.data as any)?.success === false) {
      return firmTest;
    }
    const apiConnection = {
      Name: connection.name,
      Type: connection.type,
      Server: connection.host,
      Port: connection.port,
      Database: connection.database || '',
      Username: connection.username || '',
      Password: connection.password || '',
    };
    return this.post('/database/connections/test', apiConnection);
  }

  /** LOGO ERP users from MSSQL (for BI sync) */
  async listLogoUsers(): Promise<
    ApiResponse<{ success: boolean; users: { usercode: string; name: string; email: string }[]; count: number }>
  > {
    return this.get('/logo/users');
  }

  /** BI users (Postgres) via Hub — logo_hub oturumu için auth gateway gerekmez */
  async listBiUsers(): Promise<
    ApiResponse<{ users: any[]; tenant_id?: string }>
  > {
    return this.get('/bi/users');
  }

  async syncBiLogoUsers(opts?: {
    users?: { usercode: string; name?: string; email?: string }[];
    reset_passwords?: boolean;
  }): Promise<
    ApiResponse<{
      success?: boolean;
      created?: number;
      updated?: number;
      skipped?: number;
      note?: string;
      error?: string;
    }>
  > {
    return this.post('/bi/users/sync-logo', opts || {});
  }

  async patchBiUser(
    id: string,
    patch: {
      is_active?: boolean;
      name?: string;
      reset_password?: boolean;
      report_role_id?: string | null;
    },
  ): Promise<ApiResponse<any>> {
    return this.patch(`/bi/users/${id}`, patch);
  }

  // ============================================
  // HEALTH CHECK
  // ============================================

  /**
   * Health check
   */
  async healthCheck(): Promise<ApiResponse<any>> {
    return this.get('/health');
  }
}

// ============================================
// SINGLETON INSTANCE
// ============================================

export const exfinApi = new ExfinApiClient();

// ============================================
// CONVENIENCE EXPORTS
// ============================================

export default exfinApi;