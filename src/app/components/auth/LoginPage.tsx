import React, { useState } from 'react';
import { useI18n } from '@/i18n';
import { Mail, Lock, Eye, EyeOff, LogIn, Loader2 } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { toast } from 'sonner';
import { exfinApi } from '@/lib/exfin-api';

interface LoginPageProps {
  onLoginSuccess: (accessToken: string, user: any) => void;
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const { t, i18n } = useI18n();
  const [email, setEmail] = useState('demo@exfin.com');
  const [password, setPassword] = useState('demo123');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // BYPASS MODE: Skip authentication for now
      console.log('[LOGIN BYPASS] Skipping authentication, connecting to EXFIN API...');
      
      // Test EXFIN API connection
      const healthResponse = await exfinApi.healthCheck();
      
      if (!healthResponse.success) {
        throw new Error('EXFIN API is not reachable. Please check the server.');
      }

      console.log('[LOGIN BYPASS] EXFIN API is healthy:', healthResponse.data);
      
      // Try to get default company and period
      const defaultResponse = await exfinApi.getDefaultCompanyPeriod();
      
      if (defaultResponse.success && defaultResponse.data?.data) {
        console.log('[LOGIN BYPASS] Default company/period loaded:', defaultResponse.data.data);
      } else {
        console.warn('[LOGIN BYPASS] No default company/period found, but continuing...');
      }

      // Create bypass user
      const bypassUser = {
        id: 'bypass-user',
        email: email,
        user_metadata: {
          full_name: 'Demo User (Bypass Mode)',
        },
      };

      toast.success('Login bypassed - Connected to EXFIN API');
      onLoginSuccess('bypass-token', bypassUser);
    } catch (err: any) {
      console.error('Login error:', err);
      setError(err.message || 'Failed to connect to EXFIN API');
      toast.error(err.message || 'Failed to connect to EXFIN API');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 text-center">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-blue-600 rounded-lg flex items-center justify-center">
              <svg
                className="w-10 h-10 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">EXFIN Insight</CardTitle>
          <CardDescription>
            {t('auth.loginDescription')}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">{t('auth.email')}</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="demo@exfin.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10"
                  required
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t('auth.password')}</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10"
                  required
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                  disabled={isLoading}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t('auth.loggingIn')}
                </>
              ) : (
                <>
                  <LogIn className="mr-2 h-4 w-4" />
                  {t('auth.login')}
                </>
              )}
            </Button>
          </form>

          <div className="mt-6 space-y-4">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t"></div>
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">
                  {t('auth.demoCredentials')}
                </span>
              </div>
            </div>

            <div className="bg-muted p-4 rounded-lg space-y-2 text-sm">
              <p className="font-medium text-center">{t('auth.tryDemo')}</p>
              <div className="space-y-1 text-muted-foreground">
                <p>
                  <span className="font-medium">Email:</span> demo@exfin.com
                </p>
                <p>
                  <span className="font-medium">Password:</span> demo123
                </p>
              </div>
            </div>

            <div className="text-center text-sm text-muted-foreground">
              {t('auth.needHelp')}{' '}
              <a href="mailto:support@exfin.com" className="text-primary hover:underline">
                {t('auth.contactSupport')}
              </a>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}