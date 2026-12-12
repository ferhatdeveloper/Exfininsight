import { useEffect, useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Sparkles, Eye, EyeOff, Save, TestTube2, RefreshCw } from 'lucide-react';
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

export function AIProviderSettings() {
  const user = authClient.getUser();
  const [configs, setConfigs] = useState<AIProviderConfig[]>([
    { provider: 'openai', model: 'gpt-4o', enabled: true, is_default: true },
    { provider: 'openrouter', model: 'openai/gpt-4o', enabled: false },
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
        await saveProviderSetting(user.id, {
          ...cfg,
          api_key_encrypted: apiKeys[cfg.provider] || undefined,
        });
      }
      toast.success('AI ayarları kaydedildi (PostgREST)');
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
    toast.message('Test: cari bakiyeleri SQL…');
    const result = await convertNLToSQL('Cari hesap bakiyelerini listele', { language: 'tr', module: 'cari' });
    if (result.success && result.sql) {
      toast.success(`${provider}: SQL üretildi`);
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
          <h2 className="text-xl font-semibold">AI Sağlayıcıları</h2>
          <p className="text-sm text-slate-600">
            ChatGPT (OpenAI) ve OpenRouter. NL→SQL bağlamı PostgreSQL LOGO hafızasından gelir.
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
          return (
            <Card key={provider} className={cfg.enabled ? 'border-blue-300' : ''}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Sparkles className="h-5 w-5 text-blue-600" />
                    {info.name}
                  </CardTitle>
                  {cfg.is_default && <Badge>Varsayılan</Badge>}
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
                  <Label>API Key (sunucu tarafında saklanır)</Label>
                  <div className="relative">
                    <Input
                      type={showKeys[provider] ? 'text' : 'password'}
                      value={apiKeys[provider]}
                      onChange={(e) => setApiKeys((k) => ({ ...k, [provider]: e.target.value }))}
                      placeholder="sk-… veya OpenRouter key"
                      className="pr-10"
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                      onClick={() => setShowKeys((s) => ({ ...s, [provider]: !s[provider] }))}
                    >
                      {showKeys[provider] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Tercihen docker env: {provider === 'openai' ? 'OPENAI_API_KEY' : 'OPENROUTER_API_KEY'}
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
