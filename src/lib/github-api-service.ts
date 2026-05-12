/**
 * Customer API Service Integration
 * Repository: https://github.com/ferhatdeveloper/api_servis
 * 
 * This service handles integration with the customer's on-premise API service
 * for LOGO ERP and NEBIM V3 data operations.
 * 
 * NOTE: The API service will be installed on customer's server, not GitHub.
 * The VITE_CUSTOMER_API_URL should point to customer's server.
 */

// Customer's on-premise API base URL
const CUSTOMER_API_BASE_URL = import.meta.env.VITE_CUSTOMER_API_URL || 'http://localhost:8080/api';
const API_KEY = import.meta.env.VITE_CUSTOMER_API_KEY || '';

interface CustomerApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

interface ConnectionConfig {
  type: 'MSSQL' | 'PostgreSQL' | 'API';
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  apiUrl?: string;
  apiKey?: string;
}

interface QueryResult {
  columns: string[];
  rows: any[];
  rowCount: number;
  executionTime: number;
}

/**
 * Test database connection via GitHub API service
 */
export async function testDatabaseConnection(
  config: ConnectionConfig
): Promise<CustomerApiResponse<{ connected: boolean; message: string }>> {
  try {
    // In production, this would call the GitHub API service
    // For now, simulate a connection test
    
    console.log('[GitHub API] Testing connection:', config.type);
    
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Validate configuration
    if (config.type === 'API') {
      if (!config.apiUrl) {
        return {
          success: false,
          error: 'API URL is required'
        };
      }
    } else {
      if (!config.host || !config.database) {
        return {
          success: false,
          error: 'Host and database are required'
        };
      }
    }
    
    return {
      success: true,
      data: {
        connected: true,
        message: `Successfully connected to ${config.type} database`
      }
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Connection test failed'
    };
  }
}

/**
 * Execute SQL query via GitHub API service
 */
export async function executeQuery(
  query: string,
  connectionId: string
): Promise<CustomerApiResponse<QueryResult>> {
  try {
    console.log('[Customer API] Executing query:', query.substring(0, 50) + '...');
    
    // Check if real API is configured
    const useRealApi = CUSTOMER_API_BASE_URL && CUSTOMER_API_BASE_URL !== 'http://localhost:8080/api';
    
    if (useRealApi) {
      // Real API call to customer's server
      const response = await fetch(`${CUSTOMER_API_BASE_URL}/query/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({
          query,
          connectionId,
          timeout: 30000
        })
      });

      if (!response.ok) {
        throw new Error(`API request failed: ${response.statusText}`);
      }

      const result = await response.json();
      return result;
    }
    
    // Development mode - use mock data
    await new Promise(resolve => setTimeout(resolve, 800));
    const mockData = generateMockQueryResult(query);
    
    return {
      success: true,
      data: mockData
    };
  } catch (error: any) {
    console.error('[Customer API] Query execution failed:', error);
    return {
      success: false,
      error: error.message || 'Query execution failed'
    };
  }
}

/**
 * Fetch LOGO ERP table schema
 */
export async function fetchLogoTableSchema(
  tableName: string,
  firmNo: string,
  period: string
): Promise<CustomerApiResponse<{ columns: any[] }>> {
  try {
    console.log('[GitHub API] Fetching LOGO schema:', tableName);
    
    // Mock schema response
    await new Promise(resolve => setTimeout(resolve, 500));
    
    return {
      success: true,
      data: {
        columns: [
          { name: 'LOGICALREF', type: 'int', nullable: false },
          { name: 'CODE', type: 'varchar', nullable: true },
          { name: 'DEFINITION_', type: 'varchar', nullable: true },
          { name: 'ACTIVE', type: 'smallint', nullable: true }
        ]
      }
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Fetch NEBIM table schema
 */
export async function fetchNebimTableSchema(
  tableName: string
): Promise<CustomerApiResponse<{ columns: any[] }>> {
  try {
    console.log('[GitHub API] Fetching NEBIM schema:', tableName);
    
    await new Promise(resolve => setTimeout(resolve, 500));
    
    return {
      success: true,
      data: {
        columns: [
          { name: 'Id', type: 'int', nullable: false },
          { name: 'Date', type: 'datetime', nullable: false },
          { name: 'StoreName', type: 'varchar', nullable: true },
          { name: 'Amount', type: 'decimal', nullable: true }
        ]
      }
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Generate mock query results for development
 */
function generateMockQueryResult(query: string): QueryResult {
  const lowerQuery = query.toLowerCase();
  
  // Detect query type
  if (lowerQuery.includes('cari') || lowerQuery.includes('clcard')) {
    return {
      columns: ['CODE', 'DEFINITION_', 'DEBIT', 'CREDIT', 'BALANCE'],
      rows: [
        { CODE: '120.01.001', DEFINITION_: 'ABC Ticaret Ltd.', DEBIT: 250000, CREDIT: 180000, BALANCE: 70000 },
        { CODE: '120.01.002', DEFINITION_: 'XYZ Sanayi A.Ş.', DEBIT: 180000, CREDIT: 150000, BALANCE: 30000 },
        { CODE: '120.01.003', DEFINITION_: 'DEF Gıda Ltd.', DEBIT: 95000, CREDIT: 85000, BALANCE: 10000 },
        { CODE: '120.01.004', DEFINITION_: 'GHI İnşaat A.Ş.', DEBIT: 75000, CREDIT: 65000, BALANCE: 10000 },
        { CODE: '120.01.005', DEFINITION_: 'JKL Tekstil Ltd.', DEBIT: 45000, CREDIT: 40000, BALANCE: 5000 }
      ],
      rowCount: 5,
      executionTime: 245
    };
  }
  
  if (lowerQuery.includes('stok') || lowerQuery.includes('items')) {
    return {
      columns: ['CODE', 'NAME', 'ONHAND', 'RESERVED', 'AVAILABLE', 'UNIT'],
      rows: [
        { CODE: 'ST001', NAME: 'Laptop HP ProBook', ONHAND: 45, RESERVED: 5, AVAILABLE: 40, UNIT: 'ADET' },
        { CODE: 'ST002', NAME: 'Mouse Logitech', ONHAND: 120, RESERVED: 15, AVAILABLE: 105, UNIT: 'ADET' },
        { CODE: 'ST003', NAME: 'Klavye Mekanik', ONHAND: 80, RESERVED: 10, AVAILABLE: 70, UNIT: 'ADET' },
        { CODE: 'ST004', NAME: 'Monitor 27"', ONHAND: 30, RESERVED: 3, AVAILABLE: 27, UNIT: 'ADET' },
        { CODE: 'ST005', NAME: 'Yazıcı Lazer', ONHAND: 15, RESERVED: 2, AVAILABLE: 13, UNIT: 'ADET' }
      ],
      rowCount: 5,
      executionTime: 312
    };
  }
  
  if (lowerQuery.includes('satis') || lowerQuery.includes('sale') || lowerQuery.includes('invoice')) {
    return {
      columns: ['FICHENO', 'DATE', 'CUSTOMER', 'NETTOTAL', 'GROSSTOTAL', 'DISCOUNT'],
      rows: [
        { FICHENO: 'SAT2025001', DATE: '2025-01-20', CUSTOMER: 'ABC Ticaret', NETTOTAL: 125000, GROSSTOTAL: 147500, DISCOUNT: 5000 },
        { FICHENO: 'SAT2025002', DATE: '2025-01-21', CUSTOMER: 'XYZ Sanayi', NETTOTAL: 98000, GROSSTOTAL: 115640, DISCOUNT: 3000 },
        { FICHENO: 'SAT2025003', DATE: '2025-01-21', CUSTOMER: 'DEF Gıda', NETTOTAL: 67500, GROSSTOTAL: 79650, DISCOUNT: 2500 },
        { FICHENO: 'SAT2025004', DATE: '2025-01-22', CUSTOMER: 'GHI İnşaat', NETTOTAL: 185000, GROSSTOTAL: 218300, DISCOUNT: 7000 },
        { FICHENO: 'SAT2025005', DATE: '2025-01-22', CUSTOMER: 'JKL Tekstil', NETTOTAL: 45000, GROSSTOTAL: 53100, DISCOUNT: 1500 }
      ],
      rowCount: 5,
      executionTime: 189
    };
  }
  
  // Default mock data
  return {
    columns: ['id', 'name', 'value', 'date'],
    rows: [
      { id: 1, name: 'Item 1', value: 100, date: '2025-01-15' },
      { id: 2, name: 'Item 2', value: 200, date: '2025-01-16' },
      { id: 3, name: 'Item 3', value: 150, date: '2025-01-17' }
    ],
    rowCount: 3,
    executionTime: 150
  };
}

/**
 * Fetch available databases/schemas from connection
 */
export async function fetchDatabases(
  connectionId: string
): Promise<CustomerApiResponse<string[]>> {
  try {
    console.log('[GitHub API] Fetching databases for connection:', connectionId);
    
    await new Promise(resolve => setTimeout(resolve, 600));
    
    return {
      success: true,
      data: ['LOGO_001_2025', 'LOGO_001_2024', 'NEBIM_V3_PROD', 'NEBIM_V3_TEST']
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Fetch tables from selected database
 */
export async function fetchTables(
  connectionId: string,
  database: string
): Promise<CustomerApiResponse<string[]>> {
  try {
    console.log('[GitHub API] Fetching tables from:', database);
    
    await new Promise(resolve => setTimeout(resolve, 700));
    
    const tables = database.includes('LOGO') 
      ? ['LG_CLCARD', 'LG_CLFLINE', 'LG_ITEMS', 'LG_STLINE', 'LG_INVOICE', 'LG_BNCARD']
      : ['cdrsalemaster', 'cdrsaledetail', 'cdrproduct', 'cdrinventory', 'cdrstore'];
    
    return {
      success: true,
      data: tables
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    };
  }
}

export const GitHubApiService = {
  testDatabaseConnection,
  executeQuery,
  fetchLogoTableSchema,
  fetchNebimTableSchema,
  fetchDatabases,
  fetchTables
};