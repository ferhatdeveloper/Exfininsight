/**
 * View Builder — ERP (Logo) havuz sorgusu + firma tablo çözümleme.
 */

export type ErpPoolQuery = {
  id: string;
  code?: string;
  name: string;
  category?: string;
  table_name?: string;
  description_tr?: string;
  sql_template?: string;
  parameters?: string[];
};

/** SELECT listesinden kolon adları (AS / düz). */
export function parseSelectColumnNames(sql: string): string[] {
  const m = sql.match(/^\s*SELECT\s+(?:TOP\s+\d+\s+)?([\s\S]*?)\s+FROM\s+/i);
  if (!m) return [];
  const list = m[1].trim();
  if (!list || list === '*') return [];
  return list
    .split(',')
    .map((part) => {
      const p = part.trim();
      const asMatch = p.match(/\s+AS\s+\[?([^\s\]]+)\]?$/i) || p.match(/\s+AS\s+(\w+)$/i);
      if (asMatch) return asMatch[1];
      const bare = p.replace(/^.*\./, '').replace(/[\[\]]/g, '').trim();
      return bare || '';
    })
    .filter((c) => c && c !== '*');
}

/** SQL şablonundaki LG_{FirmNo}_… / LG_{FirmNo}_{Period}_… tabloları. */
export function extractLogoTablesFromSql(sql: string): string[] {
  const found = new Set<string>();
  const re =
    /LG_(?:\{FirmNo\}|\d{3})_(?:\{Period\}|\d{2}_)?[A-Z0-9_]+/gi;
  for (const m of sql.matchAll(re)) {
    found.add(m[0].toUpperCase());
  }
  // Düz LG_CLCARD gibi kısa adlar
  const short = sql.matchAll(/\b(LG_[A-Z][A-Z0-9_]*)\b/gi);
  for (const m of short) {
    const name = m[1].toUpperCase();
    if (!/^LG_\d{3}/.test(name)) found.add(name);
  }
  return Array.from(found);
}

export function applyFirmTokens(sql: string, firmNo: string, period: string): string {
  const f = firmNo.padStart(3, '0');
  const p = period.padStart(2, '0');
  return sql
    .replace(/\{FirmNo\}/gi, f)
    .replace(/\{Period\}/gi, p);
}

/**
 * Havuz table_name + sql_template → fiziksel tablo adı (LG_002_CLCARD).
 */
export function resolveErpPhysicalTable(
  input: {
    table_name?: string | null;
    sql_template?: string | null;
  },
  firmNo: string,
  period: string,
): string | null {
  const f = firmNo.padStart(3, '0');
  const p = period.padStart(2, '0');
  const sql = String(input.sql_template || '');

  const fromSql = extractLogoTablesFromSql(sql);
  if (fromSql.length > 0) {
    const rendered = applyFirmTokens(fromSql[0], f, p);
    // LG_{FirmNo}_{Period}_X → LG_002_01_X ; LG_{FirmNo}_X → LG_002_X
    return rendered
      .replace(/\{FirmNo\}/gi, f)
      .replace(/\{Period\}/gi, p);
  }

  const raw = String(input.table_name || '').trim().toUpperCase();
  if (!raw) return null;

  // Zaten firma önekli
  if (/^LG_\d{3}_/.test(raw)) return raw;

  // LG_CLCARD → dönemli mi?
  const base = raw.replace(/^LG_/, '');
  const needsPeriod =
    /\{Period\}/i.test(sql) ||
    /CLFLINE|INVOICE|STLINE|ORFICHE|ORFLINE|BNFLINE|CSROLL/i.test(base);

  return needsPeriod ? `LG_${f}_${p}_${base}` : `LG_${f}_${base}`;
}

/** Firma için anlamlı Logo tablolarını süz (LG_00X_*). */
export function filterFirmLogoTables(
  tables: Array<{ name: string; type?: string }>,
  firmNo: string,
  period: string,
  search = '',
): Array<{ name: string; type?: string }> {
  const f = firmNo.padStart(3, '0');
  const p = period.padStart(2, '0');
  const q = search.trim().toLowerCase();
  const firmPrefix = `LG_${f}_`;
  const periodPrefix = `LG_${f}_${p}_`;

  return tables
    .filter((t) => {
      const n = t.name.toUpperCase();
      if (!n.startsWith(firmPrefix)) return false;
      // Dönem tabloları + dönem bağımsız kartlar
      const isPeriod = n.startsWith(periodPrefix);
      const isCard = /^LG_\d{3}_[A-Z]/.test(n) && !/^LG_\d{3}_\d{2}_/.test(n);
      if (!isPeriod && !isCard) return false;
      if (!q) return true;
      return n.toLowerCase().includes(q);
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export function shortAliasFromTable(physicalName: string): string {
  return physicalName
    .toLowerCase()
    .replace(/^lg_\d{3}_(\d{2}_)?/, '')
    .slice(0, 16) || 't';
}
