/**
 * AI Natural Language to SQL Service
 * Converts natural language queries to SQL using OpenAI or Anthropic
 */

const OPENAI_API_KEY = import.meta.env.VITE_OPENAI_API_KEY || '';
const ANTHROPIC_API_KEY = import.meta.env.VITE_ANTHROPIC_API_KEY || '';
const AI_PROVIDER = import.meta.env.VITE_AI_PROVIDER || 'openai'; // 'openai' | 'anthropic'

interface NLToSQLRequest {
  query: string;
  schema?: TableSchema[];
  erpType: 'LOGO' | 'NEBIM';
  language?: 'tr' | 'en' | 'ar' | 'ckb';
}

interface TableSchema {
  name: string;
  columns: {
    name: string;
    type: string;
    description?: string;
  }[];
}

interface NLToSQLResponse {
  success: boolean;
  sql?: string;
  explanation?: string;
  confidence?: number;
  error?: string;
}

// LOGO ERP Common Tables Schema
const LOGO_SCHEMA: TableSchema[] = [
  {
    name: 'LG_CLCARD',
    columns: [
      { name: 'LOGICALREF', type: 'int', description: 'Unique ID' },
      { name: 'CODE', type: 'varchar(25)', description: 'Cari Kodu' },
      { name: 'DEFINITION_', type: 'varchar(201)', description: 'Cari Unvanı' },
      { name: 'SPECODE', type: 'varchar(11)', description: 'Özel Kod' },
      { name: 'ACTIVE', type: 'smallint', description: 'Aktif/Pasif (0/1)' },
    ]
  },
  {
    name: 'LG_CLFLINE',
    columns: [
      { name: 'LOGICALREF', type: 'int', description: 'Unique ID' },
      { name: 'CLIENTREF', type: 'int', description: 'Cari Ref (LG_CLCARD)' },
      { name: 'DATE_', type: 'datetime', description: 'İşlem Tarihi' },
      { name: 'DEBIT', type: 'float', description: 'Borç' },
      { name: 'CREDIT', type: 'float', description: 'Alacak' },
      { name: 'REPORTRATE', type: 'float', description: 'Kur' },
    ]
  },
  {
    name: 'LG_ITEMS',
    columns: [
      { name: 'LOGICALREF', type: 'int', description: 'Unique ID' },
      { name: 'CODE', type: 'varchar(25)', description: 'Stok Kodu' },
      { name: 'NAME', type: 'varchar(51)', description: 'Stok Adı' },
      { name: 'SPECODE', type: 'varchar(11)', description: 'Özel Kod' },
      { name: 'STGRPCODE', type: 'varchar(25)', description: 'Grup Kodu' },
    ]
  },
  {
    name: 'LG_STLINE',
    columns: [
      { name: 'LOGICALREF', type: 'int', description: 'Unique ID' },
      { name: 'STOCKREF', type: 'int', description: 'Stok Ref (LG_ITEMS)' },
      { name: 'CLIENTREF', type: 'int', description: 'Cari Ref (LG_CLCARD)' },
      { name: 'DATE_', type: 'datetime', description: 'İşlem Tarihi' },
      { name: 'AMOUNT', type: 'float', description: 'Miktar' },
      { name: 'PRICE', type: 'float', description: 'Birim Fiyat' },
      { name: 'TOTAL', type: 'float', description: 'Toplam' },
    ]
  },
  {
    name: 'LG_INVOICE',
    columns: [
      { name: 'LOGICALREF', type: 'int', description: 'Unique ID' },
      { name: 'FICHENO', type: 'varchar(17)', description: 'Fiş No' },
      { name: 'DATE_', type: 'datetime', description: 'Tarih' },
      { name: 'CLIENTREF', type: 'int', description: 'Cari Ref' },
      { name: 'NETTOTAL', type: 'float', description: 'Net Toplam' },
      { name: 'GROSSTOTAL', type: 'float', description: 'Genel Toplam' },
    ]
  }
];

// NEBIM V3 Common Tables Schema
const NEBIM_SCHEMA: TableSchema[] = [
  {
    name: 'cdrsalemaster',
    columns: [
      { name: 'Id', type: 'int', description: 'Sale ID' },
      { name: 'InvoiceNo', type: 'varchar(50)', description: 'Fiş No' },
      { name: 'Date', type: 'datetime', description: 'Satış Tarihi' },
      { name: 'StoreId', type: 'int', description: 'Mağaza ID' },
      { name: 'NetAmount', type: 'decimal', description: 'Net Tutar' },
      { name: 'GrossAmount', type: 'decimal', description: 'Brüt Tutar' },
    ]
  },
  {
    name: 'cdrsaledetail',
    columns: [
      { name: 'Id', type: 'int', description: 'Detail ID' },
      { name: 'SaleMasterId', type: 'int', description: 'Sale Master ID' },
      { name: 'ProductId', type: 'int', description: 'Ürün ID' },
      { name: 'Quantity', type: 'decimal', description: 'Miktar' },
      { name: 'UnitPrice', type: 'decimal', description: 'Birim Fiyat' },
      { name: 'Amount', type: 'decimal', description: 'Tutar' },
    ]
  },
  {
    name: 'cdrproduct',
    columns: [
      { name: 'Id', type: 'int', description: 'Product ID' },
      { name: 'Code', type: 'varchar(50)', description: 'Ürün Kodu' },
      { name: 'Name', type: 'nvarchar(200)', description: 'Ürün Adı' },
      { name: 'Barcode', type: 'varchar(50)', description: 'Barkod' },
      { name: 'CategoryId', type: 'int', description: 'Kategori ID' },
    ]
  }
];

/**
 * Convert natural language to SQL using AI
 */
export async function convertNLToSQL(request: NLToSQLRequest): Promise<NLToSQLResponse> {
  try {
    // Select schema based on ERP type
    const schema = request.schema || (request.erpType === 'LOGO' ? LOGO_SCHEMA : NEBIM_SCHEMA);
    
    // Check if AI is configured
    const hasOpenAI = OPENAI_API_KEY && OPENAI_API_KEY.length > 0;
    const hasAnthropic = ANTHROPIC_API_KEY && ANTHROPIC_API_KEY.length > 0;
    
    if (!hasOpenAI && !hasAnthropic) {
      // Fallback to pattern matching for common queries
      return generateSQLFromPatterns(request, schema);
    }

    // Use configured AI provider
    if (AI_PROVIDER === 'anthropic' && hasAnthropic) {
      return await convertWithAnthropic(request, schema);
    } else if (hasOpenAI) {
      return await convertWithOpenAI(request, schema);
    } else {
      return generateSQLFromPatterns(request, schema);
    }
  } catch (error: any) {
    console.error('[AI NL-to-SQL] Error:', error);
    return {
      success: false,
      error: error.message || 'Failed to convert query'
    };
  }
}

/**
 * Convert using OpenAI API
 */
async function convertWithOpenAI(
  request: NLToSQLRequest,
  schema: TableSchema[]
): Promise<NLToSQLResponse> {
  try {
    const systemPrompt = generateSystemPrompt(request.erpType, schema, request.language || 'tr');
    
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-4-turbo-preview',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: request.query }
        ],
        temperature: 0.1,
        max_tokens: 1000
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.choices[0]?.message?.content || '';
    
    // Parse response (expecting JSON format)
    const result = parseAIResponse(content);
    
    return {
      success: true,
      sql: result.sql,
      explanation: result.explanation,
      confidence: 0.9
    };
  } catch (error: any) {
    console.error('[OpenAI] Error:', error);
    throw error;
  }
}

/**
 * Convert using Anthropic Claude API
 */
async function convertWithAnthropic(
  request: NLToSQLRequest,
  schema: TableSchema[]
): Promise<NLToSQLResponse> {
  try {
    const systemPrompt = generateSystemPrompt(request.erpType, schema, request.language || 'tr');
    
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-3-opus-20240229',
        max_tokens: 1000,
        system: systemPrompt,
        messages: [
          { role: 'user', content: request.query }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Anthropic API error: ${response.statusText}`);
    }

    const data = await response.json();
    const content = data.content[0]?.text || '';
    
    const result = parseAIResponse(content);
    
    return {
      success: true,
      sql: result.sql,
      explanation: result.explanation,
      confidence: 0.9
    };
  } catch (error: any) {
    console.error('[Anthropic] Error:', error);
    throw error;
  }
}

/**
 * Generate system prompt for AI
 */
function generateSystemPrompt(erpType: string, schema: TableSchema[], language: string): string {
  const schemaText = schema.map(table => {
    const columns = table.columns.map(col => 
      `  - ${col.name} (${col.type})${col.description ? ': ' + col.description : ''}`
    ).join('\n');
    return `${table.name}:\n${columns}`;
  }).join('\n\n');

  const languageInstructions = language === 'tr' 
    ? 'Açıklamayı Türkçe yap.' 
    : language === 'ar'
    ? 'اكتب الشرح بالعربية'
    : 'Provide explanation in English.';

  return `You are an expert SQL generator for ${erpType} ERP systems.
Convert natural language queries to SQL based on this schema:

${schemaText}

Rules:
1. Return JSON format: {"sql": "SELECT ...", "explanation": "..."}
2. Use ONLY the tables and columns from the schema above
3. For ${erpType}, use appropriate table prefixes (LG_ for LOGO, cdr for NEBIM)
4. Always use proper JOINs when needed
5. Use date filters with CONVERT or CAST when appropriate
6. ${languageInstructions}
7. Keep SQL optimized and readable
8. Use aliases for better readability

Example natural language: "Son 30 günün satışlarını göster"
Example response for LOGO:
{
  "sql": "SELECT DATE_, NETTOTAL FROM LG_INVOICE WHERE DATE_ >= DATEADD(day, -30, GETDATE()) ORDER BY DATE_ DESC",
  "explanation": "Bu sorgu son 30 günün faturalarını tarih ve net toplamı ile listeler."
}`;
}

/**
 * Parse AI response
 */
function parseAIResponse(content: string): { sql: string; explanation: string } {
  try {
    // Try to extract JSON from markdown code blocks
    const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/) || content.match(/```\n([\s\S]*?)\n```/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1]);
      return {
        sql: parsed.sql || '',
        explanation: parsed.explanation || ''
      };
    }

    // Try direct JSON parse
    const parsed = JSON.parse(content);
    return {
      sql: parsed.sql || '',
      explanation: parsed.explanation || ''
    };
  } catch {
    // If JSON parsing fails, try to extract SQL
    const sqlMatch = content.match(/SELECT[\s\S]*?(?:;|$)/i);
    return {
      sql: sqlMatch ? sqlMatch[0].trim() : content,
      explanation: 'SQL query generated'
    };
  }
}

/**
 * Fallback pattern matching for common queries (when AI is not available)
 */
function generateSQLFromPatterns(
  request: NLToSQLRequest,
  schema: TableSchema[]
): NLToSQLResponse {
  const query = request.query.toLowerCase();
  const isLogo = request.erpType === 'LOGO';

  // Common patterns
  if (query.includes('cari') || query.includes('müşteri') || query.includes('customer')) {
    return {
      success: true,
      sql: isLogo 
        ? 'SELECT CODE, DEFINITION_, SPECODE FROM LG_CLCARD WHERE ACTIVE = 1 ORDER BY CODE'
        : 'SELECT Code, Name FROM cdrproduct ORDER BY Code',
      explanation: 'Aktif cari/müşteri listesi',
      confidence: 0.7
    };
  }

  if (query.includes('satış') || query.includes('sale') || query.includes('fatura')) {
    if (query.includes('son') || query.includes('last') || query.includes('recent')) {
      return {
        success: true,
        sql: isLogo
          ? `SELECT TOP 100 FICHENO, DATE_, NETTOTAL, GROSSTOTAL 
             FROM LG_INVOICE 
             WHERE DATE_ >= DATEADD(day, -30, GETDATE()) 
             ORDER BY DATE_ DESC`
          : `SELECT TOP 100 InvoiceNo, Date, NetAmount, GrossAmount 
             FROM cdrsalemaster 
             WHERE Date >= DATEADD(day, -30, GETDATE()) 
             ORDER BY Date DESC`,
        explanation: 'Son 30 günün satış faturaları',
        confidence: 0.8
      };
    }
    return {
      success: true,
      sql: isLogo
        ? 'SELECT FICHENO, DATE_, NETTOTAL FROM LG_INVOICE ORDER BY DATE_ DESC'
        : 'SELECT InvoiceNo, Date, NetAmount FROM cdrsalemaster ORDER BY Date DESC',
      explanation: 'Satış faturalar listesi',
      confidence: 0.7
    };
  }

  if (query.includes('stok') || query.includes('ürün') || query.includes('product')) {
    return {
      success: true,
      sql: isLogo
        ? 'SELECT CODE, NAME, STGRPCODE FROM LG_ITEMS ORDER BY CODE'
        : 'SELECT Code, Name, CategoryId FROM cdrproduct ORDER BY Code',
      explanation: 'Stok/ürün listesi',
      confidence: 0.7
    };
  }

  if (query.includes('bakiye') || query.includes('balance')) {
    return {
      success: true,
      sql: isLogo
        ? `SELECT c.CODE, c.DEFINITION_, 
           SUM(f.DEBIT) as DEBIT, 
           SUM(f.CREDIT) as CREDIT, 
           SUM(f.DEBIT - f.CREDIT) as BALANCE
           FROM LG_CLCARD c
           LEFT JOIN LG_CLFLINE f ON c.LOGICALREF = f.CLIENTREF
           WHERE c.ACTIVE = 1
           GROUP BY c.CODE, c.DEFINITION_
           HAVING SUM(f.DEBIT - f.CREDIT) != 0
           ORDER BY BALANCE DESC`
        : 'SELECT Code, Name FROM cdrproduct ORDER BY Code',
      explanation: 'Cari bakiye raporu',
      confidence: 0.8
    };
  }

  // Default fallback
  return {
    success: false,
    error: 'Could not understand the query. Please try to be more specific or configure AI API keys.',
    confidence: 0
  };
}

export const AINLToSQLService = {
  convertNLToSQL,
  LOGO_SCHEMA,
  NEBIM_SCHEMA
};
