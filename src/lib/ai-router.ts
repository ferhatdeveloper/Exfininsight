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
  /** Sunucuda kayıtlı key var (değer gösterilmez) */
  has_stored_key?: boolean;
  /** Docker/env OPENAI_API_KEY / OPENROUTER_API_KEY */
  has_env_key?: boolean;
  key_source?: 'stored' | 'env' | 'none';
}

export interface AIStatusResponse {
  success: boolean;
  providers: AIProviderConfig[];
  env_fallback?: boolean;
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
    name: 'OpenAI',
    models: ['gpt-4o', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o-mini', 'gpt-4-turbo'],
    defaultModel: 'gpt-4o',
    description: 'OpenAI API key (sk-…) — OAuth değil; NL→SQL',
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
    description: 'OpenRouter API key — çoklu model',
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

export async function loadAiStatus(): Promise<AIStatusResponse | null> {
  const res = await logoGateway.aiStatus();
  if (!res.ok || !res.data) return null;
  return res.data as AIStatusResponse;
}

export async function loadProviderSettings(userId: string): Promise<AIProviderConfig[]> {
  const status = await loadAiStatus();
  if (status?.providers?.length) {
    return status.providers.map((r) => ({
      provider: r.provider as AIProviderId,
      model: r.model || AI_PROVIDER_INFO[r.provider as AIProviderId]?.defaultModel || 'gpt-4o',
      enabled: r.enabled ?? true,
      is_default: r.is_default,
      has_stored_key: r.has_stored_key,
      has_env_key: r.has_env_key,
      key_source: r.key_source || 'none',
    }));
  }

  const { data, error } = await postgrest.listAiSettings(userId);
  if (error || !data?.length) {
    return [
      { provider: 'openai', model: 'gpt-4o', enabled: true, is_default: true, key_source: 'none' },
      { provider: 'openrouter', model: 'openai/gpt-4o', enabled: false, key_source: 'none' },
    ];
  }
  return data.map((r: any) => ({
    provider: r.provider,
    model: r.model,
    enabled: r.enabled,
    is_default: r.is_default,
    base_url: r.base_url,
    has_stored_key: Boolean(r.api_key_encrypted),
    key_source: r.api_key_encrypted ? ('stored' as const) : ('none' as const),
  }));
}

export async function saveProviderSetting(
  userId: string,
  cfg: AIProviderConfig & { api_key_encrypted?: string }
) {
  const row: Record<string, unknown> = {
    user_id: userId,
    provider: cfg.provider,
    model: cfg.model,
    enabled: cfg.enabled,
    is_default: cfg.is_default ?? false,
    base_url: cfg.base_url || null,
    updated_at: new Date().toISOString(),
  };
  // Boş input mevcut key’i silmesin — yalnızca yeni key girildiyse yaz
  if (cfg.api_key_encrypted && cfg.api_key_encrypted.trim()) {
    row.api_key_encrypted = cfg.api_key_encrypted.trim();
  }
  return postgrest.upsertAiSetting(row);
}

export default {
  convertNLToSQL,
  loadProviderSettings,
  loadAiStatus,
  saveProviderSetting,
  AI_PROVIDER_INFO,
};
