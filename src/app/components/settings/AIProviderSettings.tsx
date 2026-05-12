import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { 
  Brain, 
  Sparkles, 
  Server, 
  Check, 
  AlertCircle, 
  Eye, 
  EyeOff,
  Save,
  TestTube2
} from 'lucide-react';
import { toast } from 'sonner';

export type AIProvider = 'openai' | 'grok' | 'claude' | 'gemini' | 'local';

interface AIProviderConfig {
  provider: AIProvider;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  enabled: boolean;
}

const PROVIDER_INFO = {
  openai: {
    name: 'OpenAI',
    icon: Sparkles,
    color: 'text-green-600',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-200',
    models: ['gpt-4o', 'gpt-4-turbo', 'gpt-4', 'gpt-3.5-turbo'],
    defaultModel: 'gpt-4o',
    description: 'ChatGPT API - En güçlü NL→SQL dönüştürme'
  },
  grok: {
    name: 'Grok (X.AI)',
    icon: Brain,
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-200',
    models: ['grok-beta', 'grok-vision-beta'],
    defaultModel: 'grok-beta',
    description: 'X.AI Grok - Hızlı ve akıllı yanıtlar'
  },
  claude: {
    name: 'Claude (Anthropic)',
    icon: Brain,
    color: 'text-orange-600',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-200',
    models: ['claude-3-opus', 'claude-3-sonnet', 'claude-3-haiku'],
    defaultModel: 'claude-3-sonnet',
    description: 'Anthropic Claude - Güvenli ve detaylı analizler'
  },
  gemini: {
    name: 'Google Gemini',
    icon: Sparkles,
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
    models: ['gemini-pro', 'gemini-pro-vision'],
    defaultModel: 'gemini-pro',
    description: 'Google Gemini - Multimodal AI'
  },
  local: {
    name: 'Local LLM (Ollama)',
    icon: Server,
    color: 'text-slate-600',
    bgColor: 'bg-slate-50',
    borderColor: 'border-slate-200',
    models: ['llama3.1', 'mistral', 'codellama', 'phi3', 'qwen2'],
    defaultModel: 'llama3.1',
    description: 'Yerel LLM - İnternet gerektirmez, tam gizlilik'
  }
};

interface AIProviderSettingsProps {
  onSave?: (configs: AIProviderConfig[]) => void;
}

export function AIProviderSettings({ onSave }: AIProviderSettingsProps) {
  const [configs, setConfigs] = useState<AIProviderConfig[]>([
    { provider: 'openai', apiKey: '', model: 'gpt-4o', enabled: true },
    { provider: 'grok', apiKey: '', model: 'grok-beta', enabled: false },
    { provider: 'claude', apiKey: '', model: 'claude-3-sonnet', enabled: false },
    { provider: 'gemini', apiKey: '', model: 'gemini-pro', enabled: false },
    { provider: 'local', apiKey: '', baseUrl: 'http://localhost:11434', model: 'llama3.1', enabled: false }
  ]);

  const [showApiKeys, setShowApiKeys] = useState<Record<AIProvider, boolean>>({
    openai: false,
    grok: false,
    claude: false,
    gemini: false,
    local: false
  });

  const [testingProvider, setTestingProvider] = useState<AIProvider | null>(null);

  const updateConfig = (provider: AIProvider, updates: Partial<AIProviderConfig>) => {
    setConfigs(prev => prev.map(c => 
      c.provider === provider ? { ...c, ...updates } : c
    ));
  };

  const handleTest = async (provider: AIProvider) => {
    setTestingProvider(provider);
    
    // Simulate API test
    setTimeout(() => {
      setTestingProvider(null);
      toast.success('Bağlantı başarılı!', {
        description: `${PROVIDER_INFO[provider].name} ile iletişim kuruldu`
      });
    }, 1500);
  };

  const handleSave = () => {
    onSave?.(configs);
    toast.success('Ayarlar kaydedildi', {
      description: 'AI provider ayarlarınız güncellendi'
    });
  };

  const getConfig = (provider: AIProvider) => 
    configs.find(c => c.provider === provider)!;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold">AI Provider Ayarları</h2>
        <p className="text-muted-foreground mt-1">
          NL→SQL dönüştürme için kullanılacak AI provider'ları yapılandırın
        </p>
      </div>

      <Tabs defaultValue="openai" className="space-y-4">
        <TabsList className="grid grid-cols-5 w-full">
          {(Object.keys(PROVIDER_INFO) as AIProvider[]).map(provider => {
            const info = PROVIDER_INFO[provider];
            const config = getConfig(provider);
            const Icon = info.icon;
            
            return (
              <TabsTrigger 
                key={provider} 
                value={provider}
                className="gap-2"
              >
                <Icon className={`w-4 h-4 ${info.color}`} />
                {info.name}
                {config.enabled && <Badge variant="default" className="ml-1 h-4 px-1 text-[10px]">Aktif</Badge>}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {(Object.keys(PROVIDER_INFO) as AIProvider[]).map(provider => {
          const info = PROVIDER_INFO[provider];
          const config = getConfig(provider);
          const Icon = info.icon;

          return (
            <TabsContent key={provider} value={provider}>
              <Card className={`border-2 ${info.borderColor}`}>
                <CardHeader className={info.bgColor}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className={`w-12 h-12 ${info.bgColor} border-2 ${info.borderColor} rounded-lg flex items-center justify-center`}>
                        <Icon className={`w-6 h-6 ${info.color}`} />
                      </div>
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          {info.name}
                          {config.enabled && (
                            <Badge variant="default" className="gap-1">
                              <Check className="w-3 h-3" />
                              Aktif
                            </Badge>
                          )}
                        </CardTitle>
                        <CardDescription>{info.description}</CardDescription>
                      </div>
                    </div>
                    <Button
                      variant={config.enabled ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => updateConfig(provider, { enabled: !config.enabled })}
                    >
                      {config.enabled ? 'Devre Dışı Bırak' : 'Etkinleştir'}
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="pt-6 space-y-4">
                  {/* API Key */}
                  {provider !== 'local' && (
                    <div className="space-y-2">
                      <Label htmlFor={`${provider}-key`}>API Key</Label>
                      <div className="flex gap-2">
                        <div className="flex-1 relative">
                          <Input
                            id={`${provider}-key`}
                            type={showApiKeys[provider] ? 'text' : 'password'}
                            value={config.apiKey}
                            onChange={(e) => updateConfig(provider, { apiKey: e.target.value })}
                            placeholder={`${info.name} API key girin...`}
                            className="pr-10"
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            className="absolute right-0 top-0 h-full"
                            onClick={() => setShowApiKeys(prev => ({ ...prev, [provider]: !prev[provider] }))}
                          >
                            {showApiKeys[provider] ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </Button>
                        </div>
                        <Button
                          variant="outline"
                          onClick={() => handleTest(provider)}
                          disabled={!config.apiKey || testingProvider === provider}
                        >
                          {testingProvider === provider ? (
                            <>
                              <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin mr-2" />
                              Test...
                            </>
                          ) : (
                            <>
                              <TestTube2 className="w-4 h-4 mr-2" />
                              Test
                            </>
                          )}
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        API key'inizi{' '}
                        <a 
                          href={
                            provider === 'openai' ? 'https://platform.openai.com/api-keys' :
                            provider === 'grok' ? 'https://console.x.ai' :
                            provider === 'claude' ? 'https://console.anthropic.com' :
                            'https://aistudio.google.com/app/apikey'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline"
                        >
                          buradan
                        </a>
                        {' '}alabilirsiniz
                      </p>
                    </div>
                  )}

                  {/* Base URL (Local only) */}
                  {provider === 'local' && (
                    <div className="space-y-2">
                      <Label htmlFor="local-url">Ollama URL</Label>
                      <Input
                        id="local-url"
                        value={config.baseUrl}
                        onChange={(e) => updateConfig(provider, { baseUrl: e.target.value })}
                        placeholder="http://localhost:11434"
                      />
                      <p className="text-xs text-muted-foreground">
                        Ollama'yı yüklemek için:{' '}
                        <a 
                          href="https://ollama.com/download"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline"
                        >
                          ollama.com/download
                        </a>
                      </p>
                    </div>
                  )}

                  {/* Model Selection */}
                  <div className="space-y-2">
                    <Label htmlFor={`${provider}-model`}>Model</Label>
                    <Select 
                      value={config.model} 
                      onValueChange={(value) => updateConfig(provider, { model: value })}
                    >
                      <SelectTrigger id={`${provider}-model`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {info.models.map(model => (
                          <SelectItem key={model} value={model}>
                            {model}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Status */}
                  <div className={`p-3 rounded-lg border ${config.enabled ? 'bg-green-50 border-green-200' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-center gap-2">
                      {config.enabled ? (
                        <>
                          <Check className="w-4 h-4 text-green-600" />
                          <span className="text-sm font-medium text-green-700">
                            Bu provider aktif ve kullanıma hazır
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 text-slate-500" />
                          <span className="text-sm text-muted-foreground">
                            Bu provider devre dışı
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          );
        })}
      </Tabs>

      {/* Save Button */}
      <div className="flex justify-end gap-2 pt-4 border-t">
        <Button onClick={handleSave} className="gap-2">
          <Save className="w-4 h-4" />
          Ayarları Kaydet
        </Button>
      </div>

      {/* Info Box */}
      <Card className="bg-blue-50 border-blue-200">
        <CardContent className="p-4">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-blue-900">
              <p className="font-medium mb-1">💡 Öneri</p>
              <p>
                En iyi sonuçlar için OpenAI (gpt-4o) kullanmanızı öneriyoruz. 
                Yerel çalışma için Ollama ile llama3.1 modeli de oldukça başarılı.
                Gizlilik önemli ise Local LLM seçeneğini kullanın.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
