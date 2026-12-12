/**
 * Builds LOGO schema context for AI / SQL Lab from PostgREST memory (not live LOGO).
 */

import { postgrest } from './postgrest-client';

export interface SchemaContext {
  tables: any[];
  columns: any[];
  relations: any[];
  catalogSamples: any[];
  promptText: string;
}

const MODULE_KEYWORDS: Record<string, string[]> = {
  cari: ['cari', 'müşteri', 'tedarikçi', 'borç', 'alacak', 'yaşlandır', 'risk'],
  stok: ['stok', 'malzeme', 'ambar', 'envanter', 'devir', 'kritik'],
  fatura: ['fatura', 'satış', 'alış', 'invoice'],
  banka: ['banka', 'havale', 'eft'],
  kasa: ['kasa', 'nakit'],
  uretim: ['üretim', 'uretim', 'reçete', 'emir'],
  siparis: ['sipariş', 'siparis', 'order'],
};

export function detectModules(query: string): string[] {
  const q = query.toLowerCase();
  const hit: string[] = [];
  for (const [mod, words] of Object.entries(MODULE_KEYWORDS)) {
    if (words.some((w) => q.includes(w))) hit.push(mod);
  }
  return hit.length ? hit : ['cari', 'stok', 'fatura'];
}

export async function buildLogoSchemaContext(userQuery: string): Promise<SchemaContext> {
  const modules = detectModules(userQuery);
  const allTables: any[] = [];
  for (const m of modules) {
    const { data } = await postgrest.listLogoTables(m);
    if (data) allTables.push(...data);
  }
  if (!allTables.length) {
    const { data } = await postgrest.listLogoTables();
    if (data) allTables.push(...data.slice(0, 15));
  }

  const tableNames = allTables.map((t) => t.name);
  const columnsRes = tableNames.length
    ? await postgrest.get(
        'logo_columns',
        `table_name=in.(${tableNames.join(',')})`
      )
    : { data: [] as any[] };
  const relationsRes = await postgrest.get('logo_relations', 'limit=50');
  const catalogRes = await postgrest.get(
    'logo_query_catalog',
    `or=(name.ilike.*${encodeURIComponent(userQuery.split(/\s+/)[0] || 'cari')}*,category.ilike.*${encodeURIComponent(modules[0])}*)&limit=8`
  );

  const columns = columnsRes.data || [];
  const relations = relationsRes.data || [];
  const catalogSamples = catalogRes.data || [];

  const promptText = allTables
    .map((t) => {
      const cols = columns
        .filter((c: any) => c.table_name === t.name)
        .map((c: any) => `  ${c.column_name} ${c.data_type || ''} -- ${c.description_tr || ''}`)
        .join('\n');
      return `${t.name} [${t.module}] ${t.description_tr}\n  pattern: ${t.firm_period_pattern}\n${cols}`;
    })
    .join('\n\n');

  return {
    tables: allTables,
    columns,
    relations,
    catalogSamples,
    promptText,
  };
}

export function resolveFirmPeriodSql(sql: string, firmNo: string, period: string): string {
  return sql
    .replaceAll('{FirmNo}', firmNo.padStart(3, '0'))
    .replaceAll('{firm}', firmNo.padStart(3, '0'))
    .replaceAll('{Period}', period.padStart(2, '0'))
    .replaceAll('{period}', period.padStart(2, '0'));
}

export default { buildLogoSchemaContext, detectModules, resolveFirmPeriodSql };
