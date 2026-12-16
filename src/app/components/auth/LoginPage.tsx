import React, { useMemo, useState } from 'react';
import { useI18n } from '@/i18n';
import { Lock, Eye, EyeOff, LogIn, Loader2, User, Server, Building2, ArrowLeft } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { Checkbox } from '@/app/components/ui/checkbox';
import { toast } from 'sonner';
import {
  authClient,
  resolveHubApiBase,
  type LogoFirmChoice,
} from '@/lib/auth-client';

interface LoginPageProps {
  onLoginSuccess: (accessToken: string, user: any, tenant?: any) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const { t } = useI18n();
  const remembered = useMemo(() => authClient.getRememberedUsername() || '', []);
  const defaultApiHint = useMemo(() => {
    const base = resolveHubApiBase();
    return base || (typeof window !== 'undefined' ? window.location.origin : '');
  }, []);

  const [username, setUsername] = useState(remembered);
  const [password, setPassword] = useState('');
  const [apiBase, setApiBase] = useState('');
  const [rememberMe, setRememberMe] = useState(Boolean(remembered));
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<'credentials' | 'firms'>('credentials');
  const [firms, setFirms] = useState<LogoFirmChoice[]>([]);
  const [selectedFirm, setSelectedFirm] = useState<string>('');
  const [pendingUser, setPendingUser] = useState('');
  const [pendingPass, setPendingPass] = useState('');
  const [displayName, setDisplayName] = useState('');

  const finishLogin = async (firm: LogoFirmChoice, user: string, pass: string) => {
    const result = await authClient.logoLogin(firm, user, pass, apiBase.trim() || undefined, rememberMe);
    if (!result.success || !result.access_token || !result.user) {
      throw new Error(result.error || t('auth.loginFailed'));
    }
    toast.success(
      t('auth.loginSuccessWithFirm', {
        name: result.tenant?.name || result.user.firm_code || t('settings.company'),
      }),
    );
    onLoginSuccess(result.access_token, result.user, result.tenant);
  };

  const handleIdentify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const user = username.trim();
      const pass = password;
      if (!user || !pass) {
        throw new Error(t('auth.logoCredentialsRequired'));
      }
      const result = await authClient.logoIdentify(user, pass, apiBase.trim() || undefined);
      if (!result.success || !result.firms?.length) {
        throw new Error(result.error || t('auth.loginFailed'));
      }
      setPendingUser(user);
      setPendingPass(pass);
      setDisplayName(result.displayName || user);
      setFirms(result.firms);
      if (result.firms.length === 1) {
        await finishLogin(result.firms[0], user, pass);
        return;
      }
      const def = result.firms.find((f) => f.is_default) || result.firms[0];
      setSelectedFirm(def.firm_code);
      setStep('firms');
    } catch (err: any) {
      setError(err.message || t('auth.loginFailed'));
      toast.error(err.message || t('auth.loginFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectFirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const firm = firms.find((f) => f.firm_code === selectedFirm);
      if (!firm) throw new Error(t('auth.selectFirmRequired'));
      await finishLogin(firm, pendingUser, pendingPass);
    } catch (err: any) {
      setError(err.message || t('auth.loginFailed'));
      toast.error(err.message || t('auth.loginFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-blue-600 rounded-lg flex items-center justify-center text-white text-xl font-bold">
              EX
            </div>
          </div>
          <CardTitle className="text-2xl">EXFIN Insight</CardTitle>
          <CardDescription>
            {step === 'credentials' ? t('auth.logoLoginDesc') : t('auth.selectFirmDesc')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {step === 'credentials' ? (
            <form onSubmit={handleIdentify} className="space-y-4">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className="space-y-2">
                <Label htmlFor="logo_user">{t('auth.logoUsername')}</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    id="logo_user"
                    type="text"
                    className="pl-10"
                    autoComplete="username"
                    placeholder={t('auth.logoUsernamePlaceholder')}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t('auth.password')}</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="pl-10 pr-10"
                    autoComplete="current-password"
                    placeholder={t('auth.passwordPlaceholder')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="api_base">{t('auth.apiBaseOptional')}</Label>
                <div className="relative">
                  <Server className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <Input
                    id="api_base"
                    type="url"
                    className="pl-10"
                    autoComplete="off"
                    placeholder={defaultApiHint || 'http://sunucu:8000'}
                    value={apiBase}
                    onChange={(e) => setApiBase(e.target.value)}
                  />
                </div>
                <p className="text-xs text-slate-500">{t('auth.apiBaseHint')}</p>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="remember_me"
                  checked={rememberMe}
                  onCheckedChange={(v) => setRememberMe(v === true)}
                />
                <Label htmlFor="remember_me" className="font-normal cursor-pointer">
                  {t('auth.rememberMe')}
                </Label>
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <LogIn className="h-4 w-4 mr-2" />
                )}
                {isLoading ? t('auth.loggingIn') : t('auth.continue')}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleSelectFirm} className="space-y-4">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <p className="text-sm text-slate-600 text-center">
                {displayName} — {firms.length} {t('auth.firmsAvailable')}
              </p>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {firms.map((f) => {
                  const id = `firm_${f.firm_code}`;
                  const selected = selectedFirm === f.firm_code;
                  return (
                    <button
                      key={`${f.firm_code}|${f.api_base_url || ''}`}
                      type="button"
                      id={id}
                      onClick={() => setSelectedFirm(f.firm_code)}
                      className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <Building2 className="h-4 w-4 mt-0.5 text-slate-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{f.name}</div>
                          <div className="text-xs text-slate-500 truncate">
                            {f.firm_code}
                            {f.api_base_url ? ` · ${f.api_base_url}` : ''}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  disabled={isLoading}
                  onClick={() => {
                    setStep('credentials');
                    setError('');
                    setPendingPass('');
                    setFirms([]);
                  }}
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  {t('auth.back')}
                </Button>
                <Button type="submit" className="flex-1" disabled={isLoading || !selectedFirm}>
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <LogIn className="h-4 w-4 mr-2" />
                  )}
                  {isLoading ? t('auth.loggingIn') : t('auth.connect')}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
