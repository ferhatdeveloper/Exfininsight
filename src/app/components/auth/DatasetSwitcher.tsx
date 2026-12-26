/**
 * Oturum açıkken dataset / şube değiştir (aynı Hub veya api_base_url farklı Hub).
 * Identify listesi sessionStorage'da; şifre yeniden istenir.
 */

import { useMemo, useState } from 'react';
import { Building2, ChevronDown, Database, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import {
  authClient,
  firmChoiceKey,
  type LogoFirmChoice,
} from '@/lib/auth-client';
import { cn } from '@/lib/utils';

export function DatasetSwitcher({ className }: { className?: string }) {
  const user = authClient.getUser();
  const tenant = authClient.getTenant();
  const firms = authClient.getAvailableFirms();

  const [target, setTarget] = useState<LogoFirmChoice | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const currentKey = useMemo(() => {
    const code = (user?.firm_code || tenant?.code || '').toLowerCase();
    return `${code}|`;
  }, [user?.firm_code, tenant?.code]);

  const label = tenant?.name || user?.tenant_name || user?.firm_code || 'Dataset';

  if (!user || firms.length < 2) {
    if (!user) return null;
    return (
      <div
        className={cn(
          'hidden max-w-[160px] items-center gap-1.5 truncate rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] text-slate-700 sm:flex',
          className,
        )}
        title={label}
      >
        <Database className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="truncate font-medium">{label}</span>
      </div>
    );
  }

  const openSwitch = (f: LogoFirmChoice) => {
    const key = firmChoiceKey(f);
    const same =
      key.startsWith(currentKey) ||
      f.firm_code.toLowerCase() === (user.firm_code || '').toLowerCase();
    if (same && !f.api_base_url) {
      toast.message('Zaten bu dataset seçili');
      return;
    }
    setTarget(f);
    setPassword('');
    setError('');
  };

  const confirmSwitch = async () => {
    if (!target) return;
    const DEFAULT_USER = 'ADMIN';
    const DEFAULT_PASS = '142536';
    const username = (user.logo_usercode || user.id || DEFAULT_USER).trim() || DEFAULT_USER;
    const pass = password || DEFAULT_PASS;
    setLoading(true);
    setError('');
    try {
      const result = await authClient.logoLogin(target, username, pass, undefined, false);
      if (!result.success) throw new Error(result.error || 'Geçiş başarısız');
      authClient.setAvailableFirms(firms);
      toast.success(`${target.name} bağlandı`);
      setTarget(null);
      window.location.reload();
    } catch (e: any) {
      setError(e?.message || 'Geçiş başarısız');
      toast.error(e?.message || 'Geçiş başarısız');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'hidden h-8 max-w-[200px] gap-1.5 border-slate-200 bg-white px-2.5 text-[12px] font-medium text-slate-700 sm:inline-flex',
              className,
            )}
          >
            <Database className="h-3.5 w-3.5 shrink-0 text-[#1e3a8a]" />
            <span className="truncate">{label}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="flex w-72 max-h-[min(70vh,28rem)] flex-col overflow-hidden p-0"
        >
          <DropdownMenuLabel className="shrink-0 px-3 py-2 text-[11px] font-medium text-slate-500">
            Dataset / şube
          </DropdownMenuLabel>
          <DropdownMenuSeparator className="shrink-0" />
          <div className="max-h-[min(calc(70vh-4rem),24rem)] overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-gutter:stable] [scrollbar-width:thin]">
          {firms.map((f) => {
            const key = firmChoiceKey(f);
            const active =
              f.firm_code.toLowerCase() === (user.firm_code || '').toLowerCase();
            const meta = [f.firm_code, f.database ? `DB ${f.database}` : null]
              .filter(Boolean)
              .join(' · ');
            return (
              <DropdownMenuItem
                key={key}
                onClick={() => openSwitch(f)}
                className="flex cursor-pointer flex-col items-start gap-0.5 py-2"
              >
                <span className="flex items-center gap-1.5 text-[13px] font-medium">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  {f.name}
                  {active ? (
                    <span className="text-[10px] font-normal text-[#1e3a8a]">aktif</span>
                  ) : null}
                </span>
                <span className="pl-5 text-[11px] text-slate-500">{meta}</span>
              </DropdownMenuItem>
            );
          })}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Dataset değiştir</DialogTitle>
          </DialogHeader>
          <p className="text-[13px] text-slate-600">
            <strong>{target?.name}</strong>
            {target?.database ? ` (${target.database})` : ''} için şifrenizi doğrulayın.
            Boş bırakırsanız kurulum varsayılan auth kullanılır.
          </p>
          <div className="space-y-2">
            <Label htmlFor="ds-pass">Şifre</Label>
            <Input
              id="ds-pass"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              onKeyDown={(e) => {
                if (e.key === 'Enter') void confirmSwitch();
              }}
            />
            {error ? <p className="text-[12px] text-red-600">{error}</p> : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setTarget(null)} disabled={loading}>
              İptal
            </Button>
            <Button type="button" onClick={() => void confirmSwitch()} disabled={loading}>
              {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Bağlan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
