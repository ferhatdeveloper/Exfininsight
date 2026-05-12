/**
 * GitHub API Service Integration
 * Repository: https://github.com/ferhatdeveloper/api_servis
 * 
 * This service handles integration with your external API service
 * for LOGO ERP and NEBIM V3 data operations.
 */

import { projectId, publicAnonKey } from '/utils/supabase/info';

const API_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-16fff41c`;

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Get authentication token from current session
 */
async function getAuthToken(): Promise<string> {
  // This will be populated by Supabase auth
  const token = localStorage.getItem('supabase.auth.token');
  return token || publicAnonKey;
}

/**
 * Generic API request handler
 */
async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  try {
    const token = await getAuthToken();
    
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        ...options.headers,
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: data.error || `Request failed with status ${response.status}`,
      };
    }

    return {
      success: true,
      data,
    };
  } catch (error: any) {
    console.error('API request error:', error);
    return {
      success: false,
      error: error.message || 'Network error',
    };
  }
}

/**
 * Test database connection
 */
export async function testConnection(config: {
  type: 'MSSQL' | 'PostgreSQL' | 'API';
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  api_url?: string;
  api_key?: string;
}): Promise<ApiResponse> {
  return apiRequest('/test-connection', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

/**
 * Execute SQL query
 */
export async function executeQuery(
  query: string,
  connectionId?: string
): Promise<ApiResponse<{
  columns: string[];
  rows: any[];
  rowCount: number;
  executionTime: number;
}>> {
  return apiRequest('/execute-query', {
    method: 'POST',
    body: JSON.stringify({ query, connection_id: connectionId }),
  });
}

/**
 * Get LOGO ERP reports
 */
export async function getLogoReports(): Promise<ApiResponse<{
  categories: Array<{ id: string; name: string; count: number }>;
  total: number;
}>> {
  return apiRequest('/logo-reports', {
    method: 'GET',
  });
}

/**
 * Get NEBIM V3 reports
 */
export async function getNebimReports(): Promise<ApiResponse<{
  categories: Array<{ id: string; name: string; count: number }>;
  total: number;
}>> {
  return apiRequest('/nebim-reports', {
    method: 'GET',
  });
}

/**
 * Initialize demo user (one-time setup)
 */
export async function initializeDemoUser(): Promise<ApiResponse> {
  return apiRequest('/init-demo', {
    method: 'POST',
  });
}

// Export API service
export const ApiService = {
  testConnection,
  executeQuery,
  getLogoReports,
  getNebimReports,
  initializeDemoUser,
};
