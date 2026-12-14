import { useEffect, useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { KeyRound, Eye, EyeOff, Save, TestTube2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import {
  AI_PROVIDER_INFO,
  AIProviderId,
  AIProviderConfig,
  loadProviderSettings,
  saveProviderSetting,
  convertNLToSQL,
} from '@/lib/ai-router';
import { authClient } from '@/lib/auth-client';
import { logoGateway } from '@/lib/logo-gateway';

function keySourceBadge(cfg: AIProviderConfig) {
  if (cfg.key_source === 'stored' || cfg.has_stored_key) {
    return <Badge variant="default">Kayıtlı API key</Badge>;
  }
  if (cfg.key_source === 'env' || cfg.has_env_key) {
    return (
      <Badge variant="secondary">
        Env: {cfg.provider === 'openai' ? 'OPENAI_API_KEY' : 'OPENROUTER_API_KEY'}
      </Badge>
    );
  }
  return <Badge variant="outline">Key yok</Badge>;
}

export function AIProviderSettings() {
  const user = authClient.getUser();
  const [configs, setConfigs] = useState<AIProviderConfig[]>([
    { provider: 'openai', model: 'gpt-4o', enabled: true, is_default: true, key_source: 'none' },
    { provider: 'openrouter', model: 'openai/gpt-4o', enabled: false, key_source: 'none' },
  ]);
  const [apiKeys, setApiKeys] = useState<Record<AIProviderId, string>>({
    openai: '',
    openrouter: '',
  });
  const [showKeys, setShowKeys] = useState<Record<AIProviderId, boolean>>({
    openai: false,
    openrouter: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    loadProviderSettings(user.id).then(setConfigs);
  }, [user?.id]);

  const updateConfig = (provider: AIProviderId, patch: Partial<AIProviderConfig>) => {
    setConfigs((prev) =>
      prev.map((c) => {
        if (c.provider !== provider) {
          if (patch.is_default) return { ...c, is_default: false };
          return c;
        }
        return { ...c, ...patch };
      })
    );
  };

  const handleSave = async () => {
    if (!user?.id) {
      toast.error('Oturum gerekli');
      return;
    }
    setSaving(true);
    try {
      for (const cfg of configs) {
        const typed = apiKeys[cfg.provider]?.trim();
        await saveProviderSetting(user.id, {
          ...cfg,
          api_key_encrypted: typed || undefined,
        });
      }
      toast.success('AI ayarları kaydedildi');
      const refreshed = await loadProviderSettings(user.id);
      setConfigs(refreshed);
      setApiKeys({ openai: '', openrouter: '' });
    } catch (e: any) {
      toast.error(e.message || 'Kayıt başarısız');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (provider: AIProviderId) => {
    const cfg = configs.find((c) => c.provider === provider);
    if (!cfg?.enabled) {
      toast.error('Önce sağlayıcıyı etkinleştirin');
      return;
    }
    if (cfg.key_source === 'none' && !apiKeys[provider]?.trim() && !cfg.has_stored_key && !cfg.has_env_key) {
      toast.error('Önce API key girin veya env OPENAI_API_KEY ayarlayın');
      return;
    }
    toast.message('Test: cari bakiyeleri SQL…');
    const result = await convertNLToSQL('Cari hesap bakiyelerini listele', {
      language: 'tr',
      module: 'cari',
    });
    if (result.success && result.sql) {
      toast.success(`${provider}: SQL üretildi (${result.provider || provider})`);
      console.log('[AI TEST]', result);
    } else {
      toast.error(result.error || 'Test başarısız');
    }
  };

  const handleSchemaRefresh = async () => {
    const res = await logoGateway.refreshSchema();
    if (res.ok) toast.success('LOGO şema hafızası yenileme tetiklendi');
    else toast.error(res.error || 'Yenileme başarısız (admin + LOGO URL gerekir)');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-xl font-semibold">AI — API Key</h2>
          <p className="text-sm text-slate-600">
            OpenAI / OpenRouter <strong>API key</strong> girin (OAuth / ChatGPT girişi değil). Key
            sunucuda saklanır; yoksa docker env{' '}
            <code className="rounded bg-slate-100 px-1 text-[11px]">OPENAI_API_KEY</code> kullanılır.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleSchemaRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Şema hafızasını yenile
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            Kaydet
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {(Object.keys(AI_PROVIDER_INFO) as AIProviderId[]).map((provider) => {
          const info = AI_PROVIDER_INFO[provider];
          const cfg = configs.find((c) => c.provider === provider)!;
          const envName = provider === 'openai' ? 'OPENAI_API_KEY' : 'OPENROUTER_API_KEY';
          const hasAnyKey = Boolean(
            cfg.has_stored_key || cfg.has_env_key || apiKeys[provider]?.trim()
          );
          return (
            <Card key={provider} className={cfg.enabled ? 'border-blue-300' : ''}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <KeyRound className="h-5 w-5 text-blue-600" />
                    {info.name}
                  </CardTitle>
                  <div className="flex items-center gap-1.5">
                    {cfg.is_default && <Badge>Varsayılan</Badge>}
                    {keySourceBadge(cfg)}
                  </div>
                </div>
                <CardDescription>{info.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) => updateConfig(provider, { enabled: e.target.checked })}
                    id={`en-${provider}`}
                  />
                  <Label htmlFor={`en-${provider}`}>Etkin</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => updateConfig(provider, { is_default: true, enabled: true })}
                  >
                    Varsayılan yap
                  </Button>
                </div>

                <div className="space-y-2">
                  <Label>Model</Label>
                  <Select
                    value={cfg.model}
                    onValueChange={(v) => updateConfig(provider, { model: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {info.models.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor={`key-${provider}`}>
                    {provider === 'openai' ? 'OPENAI_API_KEY' : 'OPENROUTER_API_KEY'}
                  </Label>
                  <div className="relative">
                    <Input
                      id={`key-${provider}`}
                      type={showKeys[provider] ? 'text' : 'password'}
                      autoComplete="off"
                      value={apiKeys[provider]}
                      onChange={(e) => setApiKeys((k) => ({ ...k, [provider]: e.target.value }))}
                      placeholder={
                        cfg.has_stored_key
                          ? '••••••••  (yeni key yazarak değiştir)'
                          : provider === 'openai'
                            ? 'sk-…'
                            : 'sk-or-…'
                      }
                      className="pr-10 font-mono text-sm"
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                      onClick={() => setShowKeys((s) => ({ ...s, [provider]: !s[provider] }))}
                      aria-label={showKeys[provider] ? 'Key gizle' : 'Key göster'}
                    >
                      {showKeys[provider] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Boş bırakıp Kaydet = mevcut key korunur. Fallback:{' '}
                    <code className="rounded bg-slate-100 px-1">{envName}</code>
                    {hasAnyKey ? ' · hazır' : ' · henüz yok'}
                  </p>
                </div>

                <Button variant="outline" size="sm" onClick={() => handleTest(provider)}>
                  <TestTube2 className="h-4 w-4 mr-2" />
                  Test NL→SQL
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
