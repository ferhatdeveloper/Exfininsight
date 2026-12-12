/**
 * AI router — ChatGPT (OpenAI) + OpenRouter only.
 * Production path: auth gateway /ai/nl-to-sql (keys stay server-side).
 */

import { logoGateway } from './logo-gateway';
import { postgrest } from './postgrest-client';

export type AIProviderId = 'openai' | 'openrouter';

export interface AIProviderConfig {
  provider: AIProviderId;
  model: string;
  enabled: boolean;
  is_default?: boolean;
  base_url?: string;
}

export interface NLToSQLResult {
  success: boolean;
  sql?: string;
  explanation?: string;
  confidence?: number;
  provider?: string;
  model?: string;
  error?: string;
}

export const AI_PROVIDER_INFO: Record<
  AIProviderId,
  { name: string; models: string[]; defaultModel: string; description: string }
> = {
  openai: {
    name: 'ChatGPT (OpenAI)',
    models: ['gpt-4o', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4-turbo'],
    defaultModel: 'gpt-4o',
    description: 'OpenAI ChatGPT — NL→SQL',
  },
  openrouter: {
    name: 'OpenRouter',
    models: [
      'openai/gpt-4o',
      'openai/gpt-4.1-mini',
      'anthropic/claude-3.5-sonnet',
      'google/gemini-2.0-flash-001',
      'meta-llama/llama-3.3-70b-instruct',
    ],
    defaultModel: 'openai/gpt-4o',
    description: 'OpenRouter — çoklu model (ChatGPT, Claude, Gemini…)',
  },
};

export async function convertNLToSQL(
  query: string,
  options?: { language?: string; module?: string }
): Promise<NLToSQLResult> {
  const res = await logoGateway.nlToSql(query, options?.language || 'tr', options?.module);
  if (!res.ok) {
    return { success: false, error: res.error || 'AI gateway error' };
  }
  const data = res.data as any;
  return {
    success: Boolean(data?.success ?? data?.sql),
    sql: data?.sql,
    explanation: data?.explanation,
    confidence: data?.confidence,
    provider: data?.provider,
    model: data?.model,
    error: data?.error,
  };
}

export async function loadProviderSettings(userId: string): Promise<AIProviderConfig[]> {
  const { data, error } = await postgrest.listAiSettings(userId);
  if (error || !data?.length) {
    return [
      { provider: 'openai', model: 'gpt-4o', enabled: true, is_default: true },
      { provider: 'openrouter', model: 'openai/gpt-4o', enabled: false },
    ];
  }
  return data.map((r: any) => ({
    provider: r.provider,
    model: r.model,
    enabled: r.enabled,
    is_default: r.is_default,
    base_url: r.base_url,
  }));
}

export async function saveProviderSetting(
  userId: string,
  cfg: AIProviderConfig & { api_key_encrypted?: string }
) {
  return postgrest.upsertAiSetting({
    user_id: userId,
    provider: cfg.provider,
    model: cfg.model,
    enabled: cfg.enabled,
    is_default: cfg.is_default ?? false,
    base_url: cfg.base_url || null,
    api_key_encrypted: cfg.api_key_encrypted || null,
    updated_at: new Date().toISOString(),
  });
}

export default { convertNLToSQL, loadProviderSettings, saveProviderSetting, AI_PROVIDER_INFO };
