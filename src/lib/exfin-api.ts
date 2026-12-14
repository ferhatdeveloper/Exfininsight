/**
 * EXFIN Insight API Service (OPTIONAL gateway / buffer in front of LOGO)
 *
 * Prefer: @/lib/logo-gateway (cache + rate limit + PostgREST memory)
 * This client remains for optional EXFIN FastAPI when VITE_EXFIN_API_URL is set.
 */

import { getQuerySqlOverride } from '@/lib/query-sql-overrides';

function resolveExfinApiBase(): string {
  if (typeof window !== 'undefined') {
    const fromClient = localStorage.getItem('exfin_client_api_url');
    if (fromClient) return fromClient.replace(/\/$/, '');
  }
  return (
    (import.meta.env.VITE_EXFIN_API_URL || '').replace(/\/$/, '') ||
    'http://localhost:8000'
  );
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
}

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
    // Load token from localStorage if exists
    if (typeof window !== 'undefined') {
      this.authToken = localStorage.getItem('exfin_auth_token');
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
    return this.authToken || '';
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
   */
  async runPoolQuery(
    queryId: string,
    params?: { firm_no?: string; period?: string; date_from?: string; date_to?: string }
  ): Promise<
    ApiResponse<{
      status: string;
      query_id: string;
      name?: string;
      data: any[];
      row_count: number;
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
      });
      if (exec.success && exec.data) {
        const rows = Array.isArray(exec.data.data) ? exec.data.data : [];
        return {
          success: true,
          data: {
            status: exec.data.status || 'ok',
            query_id: queryId,
            data: rows,
            row_count: exec.data.row_count ?? rows.length,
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
    }).toString();
    return this.request(`/queries/${encodeURIComponent(queryId)}/run?${qs}`, {
      method: 'GET',
      signal: AbortSignal.timeout(60000),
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
  // DATABASE CONNECTIONS
  // ============================================

  /**
   * Get all database connections
   */
  async getConnections(): Promise<ApiResponse<{ success: boolean; connections: DBConnection[] }>> {
    return this.get('/database/connections');
  }

  /**
   * Save database connection
   */
  async saveConnection(connection: Omit<DBConnection, 'id'>): Promise<ApiResponse<any>> {
    // API expects specific field names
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
    return this.delete(`/database/connections/${name}`);
  }

  /**
   * Test database connection
   */
  async testConnection(connection: Omit<DBConnection, 'id'>): Promise<ApiResponse<any>> {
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