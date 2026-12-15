import React, { useState } from 'react';
import { useI18n } from '@/i18n';
import { Mail, Lock, Eye, EyeOff, LogIn, Loader2, Building2 } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { toast } from 'sonner';
import { authClient } from '@/lib/auth-client';

interface LoginPageProps {
  onLoginSuccess: (accessToken: string, user: any, tenant?: any) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const { t } = useI18n();
  const [firmCode, setFirmCode] = useState('DEMO');
  const [email, setEmail] = useState('admin@exfin.com');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const result = await authClient.login(firmCode, email, password);
      if (!result.success || !result.access_token || !result.user) {
        throw new Error(result.error || t('auth.loginFailed'));
      }
      toast.success(
        t('auth.loginSuccessWithFirm', {
          name: result.tenant?.name || result.user.firm_code || t('settings.company'),
        })
      );
      onLoginSuccess(result.access_token, result.user, result.tenant);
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
          <CardDescription>{t('auth.saasLoginDesc')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <Label htmlFor="firm_code">{t('auth.firmCode')}</Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="firm_code"
                  type="text"
                  className="pl-10 uppercase"
                  autoComplete="organization"
                  placeholder="DEMO"
                  value={firmCode}
                  onChange={(e) => setFirmCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  id="email"
                  type="email"
                  className="pl-10"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <LogIn className="h-4 w-4 mr-2" />
              )}
              {isLoading ? t('auth.loggingIn') : t('auth.login')}
            </Button>
            <p className="text-xs text-slate-500 text-center space-y-1">
              <span className="block">DEMO / admin@exfin.com / admin123</span>
              <span className="block">ACME / admin@acme.com / admin123</span>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
