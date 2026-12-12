/**
 * NL→SQL — delegates to AI router (ChatGPT / OpenRouter) + LOGO schema memory.
 * Legacy hardcoded 4-table schema removed as source of truth.
 */

import { convertNLToSQL as routeConvert, NLToSQLResult } from './ai-router';
import { buildLogoSchemaContext, resolveFirmPeriodSql } from './logo-schema-context';

export type { NLToSQLResult };

export async function convertNLToSQL(params: {
  query: string;
  erpType?: 'LOGO' | 'NEBIM';
  language?: 'tr' | 'en' | 'ar' | 'ckb';
  module?: string;
}): Promise<NLToSQLResult> {
  const context = await buildLogoSchemaContext(params.query);
  console.log('[NL→SQL] memory tables:', context.tables.map((t) => t.name));
  return routeConvert(params.query, {
    language: params.language || 'tr',
    module: params.module || context.tables[0]?.module,
  });
}

export { resolveFirmPeriodSql, buildLogoSchemaContext };

export default { convertNLToSQL, resolveFirmPeriodSql, buildLogoSchemaContext };
