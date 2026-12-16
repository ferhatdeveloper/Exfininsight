import React, { useMemo, useState } from 'react';
import { useI18n } from '@/i18n';
import { Lock, Eye, EyeOff, ArrowRight, Loader2, User, Server, Building2, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { authClient, type LogoFirmChoice } from '@/lib/auth-client';
import {
  clearStoredServer,
  getStoredServerCode,
  getStoredServerDisplayName,
  browserFacingHubApiBase,
  persistResolvedServer,
  resolveServerFromMerkez,
} from '@/lib/merkez-tenant';

interface LoginPageProps {
  onLoginSuccess: (accessToken: string, user: any, tenant?: any) => void;
}

type LoginStep = 'server' | 'credentials' | 'firms';

const FONT_UI = "'Plus Jakarta Sans', system-ui, sans-serif";
const FONT_DISPLAY = "'Syne', 'Plus Jakarta Sans', sans-serif";

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const { t } = useI18n();

  const rememberedUser = useMemo(() => authClient.getRememberedUsername() || '', []);
  const initialServer = useMemo(() => getStoredServerCode() || '', []);
  const initialServerName = useMemo(() => getStoredServerDisplayName() || '', []);

  const [step, setStep] = useState<LoginStep>(() => (initialServer ? 'credentials' : 'server'));
  const [serverCode, setServerCode] = useState(() => (initialServer ? initialServer : ''));
  const [serverDisplay, setServerDisplay] = useState(initialServerName || initialServer);
  const [hubBase, setHubBase] = useState(() => {
    if (typeof window === 'undefined') return '';
    return (localStorage.getItem('exfin_client_api_url') || '').replace(/\/$/, '');
  });

  // Prefill yok — alanlar boş; Beni hatırla yalnızca checkbox varsayılanı
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(Boolean(rememberedUser));
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const [firms, setFirms] = useState<LogoFirmChoice[]>([]);
  const [selectedFirm, setSelectedFirm] = useState('');
  const [pendingUser, setPendingUser] = useState('');
  const [pendingPass, setPendingPass] = useState('');
  const [displayName, setDisplayName] = useState('');

  const stepLabel =
    step === 'server' ? '01' : step === 'credentials' ? '02' : '03';
  const brandBlurb =
    step === 'server'
      ? t('auth.serverCodeDesc')
      : step === 'credentials'
        ? t('auth.logoLoginDesc')
        : t('auth.selectFirmDesc');

  const goChangeServer = () => {
    clearStoredServer();
    setHubBase('');
    setServerCode('');
    setServerDisplay('');
    setUsername('');
    setPassword('');
    setError('');
    setFirms([]);
    setStep('server');
  };

  const handleResolveServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const code = serverCode.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      if (!code) throw new Error(t('auth.serverCodeRequired'));
      const resolved = await resolveServerFromMerkez(code);
      persistResolvedServer(resolved);
      setServerCode(resolved.code);
      setServerDisplay(resolved.displayName);
      setHubBase(browserFacingHubApiBase(resolved.hubApiBase));
      setUsername('');
      setPassword('');
      setStep('credentials');
      toast.success(t('auth.serverResolved'));
    } catch (err: any) {
      setError(err.message || t('auth.serverResolveFailed'));
      toast.error(err.message || t('auth.serverResolveFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  const finishLogin = async (firm: LogoFirmChoice, user: string, pass: string) => {
    const result = await authClient.logoLogin(
      firm,
      user,
      pass,
      hubBase || undefined,
      rememberMe,
    );
    if (!result.success || !result.access_token || !result.user) {
      throw new Error(result.error || t('auth.loginFailed'));
    }
    if (!rememberMe) authClient.setRememberMe(false);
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
      if (!getStoredServerCode()) {
        setStep('server');
        throw new Error(t('auth.serverCodeRequired'));
      }
      // UI boş açılır; boş gönderimde hub varsayılan auth (kurulumda .env ile aynı)
      const DEFAULT_LOGO_USER = 'ADMIN';
      const DEFAULT_LOGO_PASS = '142536';
      const user = username.trim() || DEFAULT_LOGO_USER;
      const pass = password || DEFAULT_LOGO_PASS;
      if (!user || !pass) throw new Error(t('auth.logoCredentialsRequired'));
      const result = await authClient.logoIdentify(user, pass, hubBase || undefined);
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
    <div className="login-2027 relative min-h-[100dvh] overflow-hidden" style={{ fontFamily: FONT_UI }}>
      {/* Atmosphere — deep navy + cyan light, not purple/cream */}
      <div className="pointer-events-none absolute inset-0 login-atmosphere" aria-hidden />
      <div className="pointer-events-none absolute inset-0 login-mesh" aria-hidden />
      <div className="pointer-events-none absolute inset-0 login-noise opacity-[0.35]" aria-hidden />
      <div className="login-beam login-beam-a pointer-events-none absolute -left-1/4 top-0 h-[70%] w-[55%] rounded-full" aria-hidden />
      <div className="login-beam login-beam-b pointer-events-none absolute -right-1/5 bottom-0 h-[55%] w-[45%] rounded-full" aria-hidden />

      <div className="relative z-10 mx-auto grid min-h-[100dvh] w-full max-w-[1180px] grid-cols-1 items-center gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:px-10 lg:py-12">
        {/* Brand — hero-level, one composition */}
        <header className="login-enter login-enter-1 text-center lg:text-left">
          <div className="mb-6 inline-flex items-center gap-3 lg:mb-8">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-[14px] text-[15px] font-bold tracking-tight text-white sm:h-14 sm:w-14 sm:text-lg"
              style={{
                fontFamily: FONT_DISPLAY,
                background: 'linear-gradient(145deg, #1e3a8a 0%, #0891b2 100%)',
                boxShadow: '0 12px 40px rgba(8,145,178,0.22)',
              }}
            >
              EX
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.28em] text-cyan-100/55">
              Enterprise BI
            </span>
          </div>

          <h1
            className="text-[clamp(2.6rem,6.5vw,4.75rem)] leading-[0.95] tracking-[-0.03em] text-white"
            style={{ fontFamily: FONT_DISPLAY, fontWeight: 800 }}
          >
            EXFIN
            <span className="block text-transparent" style={{
              backgroundImage: 'linear-gradient(105deg, #e2e8f0 10%, #67e8f9 55%, #38bdf8 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
            }}>
              Insight
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-[28rem] text-[15px] leading-relaxed text-slate-300/85 sm:text-base lg:mx-0 lg:mt-6">
            {brandBlurb}
          </p>

          <div className="mt-8 hidden items-center gap-3 lg:flex">
            <span className="text-[11px] font-semibold tabular-nums tracking-widest text-cyan-200/40">
              {stepLabel}
            </span>
            <span className="h-px w-10 bg-gradient-to-r from-cyan-400/40 to-transparent" />
            <span className="text-[11px] font-medium tracking-wide text-slate-400/80">
              {step === 'server'
                ? t('auth.serverCode')
                : step === 'credentials'
                  ? t('auth.logoUsername')
                  : t('auth.selectFirmDesc')}
            </span>
          </div>
        </header>

        {/* Form — luminous panel on navy (balanced, not dark-on-dark) */}
        <div className="login-enter login-enter-2 mx-auto w-full max-w-[420px] lg:mx-0 lg:justify-self-end">
          <div className="login-panel relative overflow-hidden rounded-[28px] border border-white/40 bg-[rgba(248,250,252,0.94)] p-7 shadow-[0_28px_80px_rgba(2,12,36,0.45)] backdrop-blur-md sm:p-9">
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full opacity-60"
              style={{ background: 'radial-gradient(circle, rgba(14,165,233,0.18), transparent 70%)' }}
              aria-hidden
            />

            {step === 'server' && (
              <form key="server" className="login-form relative space-y-6" onSubmit={handleResolveServer}>
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                    01
                  </p>
                  <h2
                    className="text-[1.35rem] font-bold tracking-tight text-slate-900 sm:text-[1.5rem]"
                    style={{ fontFamily: FONT_DISPLAY }}
                  >
                    {t('auth.serverCode')}
                  </h2>
                </div>

                {error && <ErrorBanner message={error} />}

                <Field
                  id="server_code"
                  label={t('auth.serverCode')}
                  icon={<Server className="h-[18px] w-[18px]" />}
                  autoComplete="organization"
                  autoFocus
                  placeholder={t('auth.serverCodePlaceholder')}
                  value={serverCode}
                  onChange={setServerCode}
                />

                <PrimaryButton loading={isLoading} loadingLabel={t('auth.resolvingServer')}>
                  {t('auth.continue')}
                </PrimaryButton>
              </form>
            )}

            {step === 'credentials' && (
              <form key="credentials" className="login-form relative space-y-5" onSubmit={handleIdentify}>
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-100/90 px-3.5 py-2.5">
                  <p className="min-w-0 text-[12px] text-slate-500">
                    <span className="font-semibold text-slate-700">{t('auth.serverLabel')}</span>
                    {serverCode ? (
                      <span className="ml-1.5 font-mono text-[11px] font-medium text-[#1e3a8a]/80">
                        ({serverCode})
                      </span>
                    ) : null}
                  </p>
                  <button
                    type="button"
                    onClick={goChangeServer}
                    className="shrink-0 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0e7490] transition hover:text-[#1e3a8a] active:scale-95"
                  >
                    {t('auth.changeServer')}
                  </button>
                </div>

                {error && <ErrorBanner message={error} />}

                <Field
                  id="logo_user"
                  label={t('auth.logoUsername')}
                  icon={<User className="h-[18px] w-[18px]" />}
                  autoComplete="username"
                  autoFocus
                  placeholder={t('auth.logoUsernamePlaceholder')}
                  value={username}
                  onChange={setUsername}
                />

                <Field
                  id="password"
                  label={t('auth.password')}
                  icon={<Lock className="h-[18px] w-[18px]" />}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder={t('auth.passwordPlaceholder')}
                  value={password}
                  onChange={setPassword}
                  trailing={
                    <button
                      type="button"
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-95"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />

                <label className="flex cursor-pointer items-center gap-2.5 select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="login-check h-[18px] w-[18px] rounded border-slate-300 text-[#1e3a8a] focus:ring-[#1e3a8a]/30"
                  />
                  <span className="text-[13px] font-medium text-slate-600">{t('auth.rememberMe')}</span>
                </label>

                <PrimaryButton loading={isLoading} loadingLabel={t('auth.loggingIn')}>
                  {t('auth.continue')}
                </PrimaryButton>
              </form>
            )}

            {step === 'firms' && (
              <form key="firms" className="login-form relative space-y-5" onSubmit={handleSelectFirm}>
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                    {t('auth.selectFirmDesc')}
                  </p>
                  <p className="text-sm text-slate-600">
                    {displayName} — {firms.length} {t('auth.firmsAvailable')}
                  </p>
                </div>

                {error && <ErrorBanner message={error} />}

                <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                  {firms.map((f) => {
                    const selected = selectedFirm === f.firm_code;
                    return (
                      <button
                        key={`${f.firm_code}|${f.api_base_url || ''}`}
                        type="button"
                        onClick={() => setSelectedFirm(f.firm_code)}
                        className={`group w-full rounded-2xl border px-3.5 py-3 text-left transition active:scale-[0.99] ${
                          selected
                            ? 'border-[#1e3a8a]/35 bg-[#1e3a8a]/[0.06] shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <Building2
                            className={`mt-0.5 h-4 w-4 shrink-0 ${selected ? 'text-[#1e3a8a]' : 'text-slate-400'}`}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[14px] font-semibold text-slate-900">{f.name}</div>
                            <div className="truncate text-[12px] text-slate-500">
                              {f.firm_code}
                              {f.api_base_url ? ` · ${f.api_base_url}` : ''}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => {
                      setStep('credentials');
                      setError('');
                      setPendingPass('');
                      setFirms([]);
                    }}
                    className="login-secondary flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-[14px] font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    {t('auth.back')}
                  </button>
                  <PrimaryButton
                    loading={isLoading}
                    loadingLabel={t('auth.loggingIn')}
                    disabled={!selectedFirm}
                    className="flex-1"
                  >
                    {t('auth.connect')}
                  </PrimaryButton>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      <style>{`
        .login-atmosphere {
          background:
            radial-gradient(ellipse 90% 70% at 12% 18%, rgba(34,211,238,0.16), transparent 52%),
            radial-gradient(ellipse 70% 55% at 88% 82%, rgba(30,58,138,0.55), transparent 48%),
            linear-gradient(152deg, #040914 0%, #0a162e 38%, #12306a 72%, #0b1528 100%);
        }
        .login-mesh {
          background-image:
            linear-gradient(rgba(148,163,184,0.07) 1px, transparent 1px),
            linear-gradient(90deg, rgba(148,163,184,0.07) 1px, transparent 1px);
          background-size: 56px 56px;
          mask-image: radial-gradient(ellipse 75% 65% at 45% 40%, #000 15%, transparent 72%);
        }
        .login-noise {
          background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E");
          background-size: 180px 180px;
          mix-blend-mode: soft-light;
        }
        .login-beam-a {
          background: radial-gradient(circle, rgba(6,182,212,0.22), transparent 68%);
          filter: blur(40px);
          animation: login-drift 14s ease-in-out infinite alternate;
        }
        .login-beam-b {
          background: radial-gradient(circle, rgba(30,58,138,0.45), transparent 68%);
          filter: blur(48px);
          animation: login-drift 16s ease-in-out 1.2s infinite alternate-reverse;
        }
        .login-enter {
          animation: login-rise 0.85s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .login-enter-1 { animation-delay: 0.04s; }
        .login-enter-2 { animation-delay: 0.16s; }
        .login-form {
          animation: login-form-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .login-panel {
          animation: login-panel-in 0.9s cubic-bezier(0.16, 1, 0.3, 1) 0.12s both;
        }
        .login-field:focus-within {
          border-color: rgba(30, 58, 138, 0.45);
          box-shadow: 0 0 0 4px rgba(30, 58, 138, 0.1);
          transform: translateY(-1px);
        }
        .login-cta:active:not(:disabled) {
          transform: scale(0.985);
        }
        .login-cta:hover:not(:disabled) {
          filter: brightness(1.06);
        }
        .login-check {
          accent-color: #1e3a8a;
        }
        @keyframes login-rise {
          from { opacity: 0; transform: translateY(22px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes login-panel-in {
          from { opacity: 0; transform: translateY(28px) scale(0.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes login-form-in {
          from { opacity: 0; transform: translateX(10px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes login-drift {
          from { transform: translate3d(0, 0, 0); }
          to { transform: translate3d(20px, -28px, 0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .login-enter, .login-panel, .login-form, .login-beam-a, .login-beam-b {
            animation: none !important;
          }
          .login-field:focus-within { transform: none; }
        }
      `}</style>
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700"
    >
      {message}
    </div>
  );
}

function Field({
  id,
  label,
  icon,
  value,
  onChange,
  placeholder,
  hint,
  type = 'text',
  autoComplete,
  autoFocus,
  trailing,
}: {
  id: string;
  label: string;
  icon: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  type?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-[12px] font-semibold tracking-wide text-slate-500">
        {label}
      </label>
      <div
        className={`login-field flex items-center gap-2 rounded-2xl border border-slate-200/90 bg-white px-3.5 transition duration-200 ${
          trailing ? 'pr-2' : ''
        }`}
      >
        <span className="shrink-0 text-slate-400">{icon}</span>
        <input
          id={id}
          type={type}
          className="h-12 min-w-0 flex-1 bg-transparent text-[15px] font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
        />
        {trailing}
      </div>
      {hint ? <p className="text-[12px] leading-relaxed text-slate-400">{hint}</p> : null}
    </div>
  );
}

function PrimaryButton({
  children,
  loading,
  loadingLabel,
  disabled,
  className = '',
}: {
  children: React.ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className={`login-cta inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[15px] font-bold tracking-wide text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      style={{
        background: 'linear-gradient(135deg, #1e3a8a 0%, #0e7490 100%)',
        boxShadow: '0 14px 36px rgba(30, 58, 138, 0.28)',
      }}
    >
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          {loadingLabel}
        </>
      ) : (
        <>
          {children}
          <ArrowRight className="h-4 w-4 opacity-90" />
        </>
      )}
    </button>
  );
}
