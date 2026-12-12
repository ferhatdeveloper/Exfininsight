/**
 * EXFIN API ilk kurulum istemcisi
 */

const API_BASE = (
  import.meta.env.VITE_EXFIN_API_URL || 'http://localhost:8000'
).replace(/\/$/, '');

const LOCAL_FLAG = 'exfin_setup_completed';
const LOCAL_DRAFT = 'exfin_setup_draft';

export interface SetupFormState {
  // Frontend gateway URLs (local + optional note)
  vite_exfin_api_url: string;
  vite_auth_url: string;
  vite_postgrest_url: string;
  vite_grafana_url: string;

  api_host: string;
  api_port: number;
  cors_origins: string;
  auth_required: boolean;
  jwt_secret: string;

  mssql_host: string;
  mssql_port: number;
  mssql_database: string;
  mssql_user: string;
  mssql_password: string;
  mssql_driver: string;
  mssql_encrypt: boolean;
  mssql_trust_server_certificate: boolean;

  logo_rest_base_url: string;
  logo_rest_username: string;
  logo_rest_password: string;
  logo_rest_api_key: string;

  logo_object_enabled: boolean;
  logo_object_progid: string;
  logo_object_dll_path: string;
  logo_object_exe_path: string;
  logo_object_mode: string;
  logo_object_http_url: string;
  logo_object_http_token: string;
  logo_object_firm_no: string;
  logo_object_period: string;
  logo_object_username: string;
  logo_object_password: string;

  default_firm_no: string;
  default_period: string;
  postgres_url: string;
  auth_ai_url: string;
}

export function defaultSetupForm(): SetupFormState {
  return {
    vite_exfin_api_url: import.meta.env.VITE_EXFIN_API_URL || 'http://localhost:8000',
    vite_auth_url: import.meta.env.VITE_AUTH_URL || 'http://localhost:3001',
    vite_postgrest_url: import.meta.env.VITE_POSTGREST_URL || 'http://localhost:3000',
    vite_grafana_url: import.meta.env.VITE_GRAFANA_URL || 'http://localhost:3002',

    api_host: '0.0.0.0',
    api_port: 8000,
    cors_origins:
      'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5180,http://127.0.0.1:5180',
    auth_required: false,
    jwt_secret: '',

    mssql_host: '',
    mssql_port: 1433,
    mssql_database: '',
    mssql_user: 'sa',
    mssql_password: '',
    mssql_driver: 'ODBC Driver 17 for SQL Server',
    mssql_encrypt: false,
    mssql_trust_server_certificate: true,

    logo_rest_base_url: '',
    logo_rest_username: '',
    logo_rest_password: '',
    logo_rest_api_key: '',

    logo_object_enabled: false,
    logo_object_progid: 'Logo.Object',
    logo_object_dll_path: '',
    logo_object_exe_path: '',
    logo_object_mode: 'auto',
    logo_object_http_url: '',
    logo_object_http_token: '',
    logo_object_firm_no: '001',
    logo_object_period: '01',
    logo_object_username: '',
    logo_object_password: '',

    default_firm_no: '001',
    default_period: '01',
    postgres_url: '',
    auth_ai_url: 'http://localhost:3001/ai/nl-to-sql',
  };
}

export function isLocalSetupCompleted(): boolean {
  return localStorage.getItem(LOCAL_FLAG) === 'true';
}

export function markLocalSetupCompleted(done = true) {
  if (done) localStorage.setItem(LOCAL_FLAG, 'true');
  else localStorage.removeItem(LOCAL_FLAG);
}

export function saveSetupDraft(form: SetupFormState) {
  localStorage.setItem(LOCAL_DRAFT, JSON.stringify(form));
}

export function loadSetupDraft(): SetupFormState | null {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFT);
    if (!raw) return null;
    return { ...defaultSetupForm(), ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

declare global {
  interface Window {
    electronAPI?: {
      showOpenDialog?: (options: Record<string, unknown>) => Promise<{
        canceled: boolean;
        filePaths: string[];
      }>;
      platform?: string;
    };
  }
}

export async function pickObjectDllPath(): Promise<string | null> {
  if (window.electronAPI?.showOpenDialog) {
    const res = await window.electronAPI.showOpenDialog({
      title: 'Logo Object DLL seçin',
      properties: ['openFile'],
      filters: [
        { name: 'Logo Object DLL', extensions: ['dll'] },
        { name: 'Tüm dosyalar', extensions: ['*'] },
      ],
    });
    if (!res.canceled && res.filePaths?.[0]) return res.filePaths[0];
    return null;
  }
  return null;
}

export async function pickObjectExePath(): Promise<string | null> {
  if (window.electronAPI?.showOpenDialog) {
    const res = await window.electronAPI.showOpenDialog({
      title: 'Logo Object EXE seçin',
      properties: ['openFile'],
      filters: [
        { name: 'Executable', extensions: ['exe'] },
        { name: 'Tüm dosyalar', extensions: ['*'] },
      ],
    });
    if (!res.canceled && res.filePaths?.[0]) return res.filePaths[0];
    return null;
  }
  return null;
}

async function apiFetch(path: string, init?: RequestInit) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = (data as any)?.detail || (data as any)?.error || res.statusText;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  return data;
}

export const setupClient = {
  baseUrl: API_BASE,

  async status() {
    return apiFetch('/api/v1/setup/status');
  },

  async apply(form: SetupFormState) {
    const body = {
      api_host: form.api_host,
      api_port: form.api_port,
      cors_origins: form.cors_origins,
      auth_required: form.auth_required,
      jwt_secret: form.jwt_secret,
      mssql_host: form.mssql_host,
      mssql_port: form.mssql_port,
      mssql_database: form.mssql_database,
      mssql_user: form.mssql_user,
      mssql_password: form.mssql_password,
      mssql_driver: form.mssql_driver,
      mssql_encrypt: form.mssql_encrypt,
      mssql_trust_server_certificate: form.mssql_trust_server_certificate,
      logo_rest_base_url: form.logo_rest_base_url,
      logo_rest_username: form.logo_rest_username,
      logo_rest_password: form.logo_rest_password,
      logo_rest_api_key: form.logo_rest_api_key,
      logo_object_enabled: form.logo_object_enabled,
      logo_object_progid: form.logo_object_progid,
      logo_object_dll_path: form.logo_object_dll_path,
      logo_object_exe_path: form.logo_object_exe_path,
      logo_object_mode: form.logo_object_mode,
      logo_object_http_url: form.logo_object_http_url,
      logo_object_http_token: form.logo_object_http_token,
      logo_object_firm_no: form.logo_object_firm_no,
      logo_object_period: form.logo_object_period,
      logo_object_username: form.logo_object_username,
      logo_object_password: form.logo_object_password,
      default_firm_no: form.default_firm_no,
      default_period: form.default_period,
      postgres_url: form.postgres_url,
      auth_ai_url: form.auth_ai_url,
      mark_completed: true,
    };
    return apiFetch('/api/v1/setup/apply', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async testMssql(form: SetupFormState) {
    return apiFetch('/api/v1/setup/test-mssql', {
      method: 'POST',
      body: JSON.stringify({
        host: form.mssql_host,
        port: form.mssql_port,
        database: form.mssql_database,
        username: form.mssql_user,
        password: form.mssql_password,
        driver: form.mssql_driver,
        encrypt: form.mssql_encrypt,
        trust_server_certificate: form.mssql_trust_server_certificate,
      }),
    });
  },

  async checkObjectPaths(dll_path: string, exe_path: string) {
    return apiFetch('/api/v1/setup/check-object-paths', {
      method: 'POST',
      body: JSON.stringify({ dll_path, exe_path }),
    });
  },

  buildEnvSnippet(form: SetupFormState): string {
    const lines = [
      `SETUP_COMPLETED=true`,
      `API_HOST=${form.api_host}`,
      `API_PORT=${form.api_port}`,
      `CORS_ORIGINS=${form.cors_origins}`,
      `MSSQL_HOST=${form.mssql_host}`,
      `MSSQL_PORT=${form.mssql_port}`,
      `MSSQL_DATABASE=${form.mssql_database}`,
      `MSSQL_USER=${form.mssql_user}`,
      `MSSQL_PASSWORD=${form.mssql_password}`,
      `MSSQL_DRIVER=${form.mssql_driver}`,
      `LOGO_OBJECT_ENABLED=${form.logo_object_enabled}`,
      `LOGO_OBJECT_PROGID=${form.logo_object_progid}`,
      `LOGO_OBJECT_DLL_PATH=${form.logo_object_dll_path}`,
      `LOGO_OBJECT_EXE_PATH=${form.logo_object_exe_path}`,
      `LOGO_OBJECT_MODE=${form.logo_object_mode}`,
      `LOGO_OBJECT_FIRM_NO=${form.logo_object_firm_no}`,
      `LOGO_OBJECT_PERIOD=${form.logo_object_period}`,
      `DEFAULT_FIRM_NO=${form.default_firm_no}`,
      `DEFAULT_PERIOD=${form.default_period}`,
      `# Frontend .env`,
      `VITE_EXFIN_API_URL=${form.vite_exfin_api_url}`,
      `VITE_AUTH_URL=${form.vite_auth_url}`,
      `VITE_POSTGREST_URL=${form.vite_postgrest_url}`,
      `VITE_GRAFANA_URL=${form.vite_grafana_url}`,
    ];
    return lines.join('\n');
  },
};
