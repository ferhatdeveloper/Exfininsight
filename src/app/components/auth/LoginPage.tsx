import React, { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/i18n';
import {
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  User,
  Server,
  Building2,
  ArrowLeft,
  BarChart2,
} from 'lucide-react';
import { toast } from 'sonner';
import { authClient, firmChoiceKey, type LogoFirmChoice } from '@/lib/auth-client';
import {
  clearStoredServer,
  getStoredServerCode,
  getStoredServerDisplayName,
  probeAndBindHub,
  resolveServerFromMerkez,
} from '@/lib/merkez-tenant';

interface LoginPageProps {
  onLoginSuccess: (accessToken: string, user: any, tenant?: any) => void;
}

type LoginStep = 'server' | 'credentials' | 'firms';

const FONT_UI = "'Plus Jakarta Sans', system-ui, sans-serif";
const FONT_DISPLAY = "'Syne', 'Plus Jakarta Sans', sans-serif";

const NAVY = '#0b1f3a';
const NAVY_MID = '#1e3a8a';
const BORDER = '#e2e8f0';
const SURFACE = '#ffffff';
const PAGE_BG = '#f8fafc';

/**
 * Vitrin kimlikleri — metinler aktif dilde catalog (reportName / reportDescription /
 * reportCategoryName) ile üretilir; buradaki stringler yalnızca TR fallback.
 */
const SHOWCASE_REPORTS = [
  {
    id: 'logo-058',
    category: 'Cari Hesap',
    name: 'Stoklu Cari Ekstre',
    blurb: 'Cari hareket ve bağlı stok satırları',
  },
  {
    id: 'logo-007',
    category: 'Stok Yönetimi',
    name: 'Ambar Bazlı Stok Miktarları',
    blurb: 'Ambar bazında anlık stok görünümü',
  },
  {
    id: 'logo-015',
    category: 'Satış',
    name: 'Aylık Satış Trendi',
    blurb: 'Dönemsel satış trend analizi',
  },
  {
    id: 'logo-108',
    category: 'Yönetici',
    name: 'Dönem Kârlılık KPI',
    blurb: 'Net ciro, brüt kâr ve kâr oranı',
  },
  {
    id: 'logo-077',
    category: 'Yönetici',
    name: 'Yönetici Açık Alacak Özeti',
    blurb: 'En yüksek açık alacaklar tek bakışta',
  },
  {
    id: 'logo-082',
    category: 'Muhasebe',
    name: 'Muhasebe Hesap Bakiyeleri',
    blurb: 'Hesap planı dönem borç / alacak',
  },
  {
    id: 'logo-072',
    category: 'Yönetici',
    name: 'Yönetici Dönem KPI Özeti',
    blurb: 'Ciro, kâr ve alacak — tek satır özet',
  },
  {
    id: 'logo-060',
    category: 'Finans',
    name: 'Tahsilat Listesi',
    blurb: 'Cari · plasiyer · lokasyon tahsilatları',
  },
] as const;

/** Sakin, product-grade tempo — abartılı bounce yok */
const SHOWCASE_STEP_MS = 3400;
const SHOWCASE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const { t, language, catalog } = useI18n();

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
  const [showcaseIdx, setShowcaseIdx] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  const showcaseReports = useMemo(
    () =>
      SHOWCASE_REPORTS.map((r) => ({
        id: r.id,
        category: catalog.reportCategoryName(language, r.category, r.category),
        name: catalog.reportName(language, r.id, r.name),
        blurb: catalog.reportDescription(language, r.id, r.blurb),
      })),
    [language, catalog],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => {
      setShowcaseIdx((i) => (i + 1) % showcaseReports.length);
    }, SHOWCASE_STEP_MS);
    return () => window.clearInterval(id);
  }, [reduceMotion, showcaseReports.length]);

  const activeReport = showcaseReports[showcaseIdx] ?? showcaseReports[0];

  const goChangeServer = () => {
    authClient.clearSession();
    clearStoredServer();
    setHubBase('');
    setServerCode('');
    setServerDisplay('');
    setUsername('');
    setPassword('');
    setError('');
    setFirms([]);
    setPendingUser('');
    setPendingPass('');
    setSelectedFirm('');
    setStep('server');
  };

  const handleResolveServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const code = serverCode.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
      if (!code) throw new Error(t('auth.serverCodeRequired'));
      // Eski MARJAN JWT / connection / cookie kalmasın
      authClient.clearSession();
      clearStoredServer();
      const resolved = await resolveServerFromMerkez(code);
      const probe = await probeAndBindHub(resolved);
      if (!probe.ok) {
        clearStoredServer();
        throw new Error(probe.error || t('auth.serverResolveFailed'));
      }
      setServerCode(resolved.code);
      setServerDisplay(resolved.displayName);
      setHubBase(probe.browserHubBase);
      setUsername('');
      setPassword('');
      setFirms([]);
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
      const storedCode = getStoredServerCode();
      if (!storedCode) {
        setStep('server');
        throw new Error(t('auth.serverCodeRequired'));
      }
      // Kayıtlı Server Code ile Hub hâlâ eşleşiyor mu? (eski oturum / yanlış proxy)
      const resolved = await resolveServerFromMerkez(storedCode);
      const probe = await probeAndBindHub(resolved);
      if (!probe.ok) {
        authClient.clearSession();
        clearStoredServer();
        setStep('server');
        throw new Error(probe.error || t('auth.serverResolveFailed'));
      }
      setHubBase(probe.browserHubBase);
      // UI boş açılır; boş gönderimde hub varsayılan auth (kurulumda .env ile aynı)
      const DEFAULT_LOGO_USER = 'ADMIN';
      const DEFAULT_LOGO_PASS = '142536';
      const user = username.trim() || DEFAULT_LOGO_USER;
      const pass = password || DEFAULT_LOGO_PASS;
      if (!user || !pass) throw new Error(t('auth.logoCredentialsRequired'));
      const result = await authClient.logoIdentify(
        user,
        pass,
        probe.browserHubBase || undefined,
      );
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
      setSelectedFirm(firmChoiceKey(def));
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
      const firm = firms.find((f) => firmChoiceKey(f) === selectedFirm);
      if (!firm) throw new Error(t('auth.selectFirmRequired'));
      await finishLogin(firm, pendingUser, pendingPass);
    } catch (err: any) {
      setError(err.message || t('auth.loginFailed'));
      toast.error(err.message || t('auth.loginFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  const formTitle =
    step === 'server'
      ? t('auth.serverCode')
      : step === 'credentials'
        ? t('auth.login')
        : t('auth.selectFirmDesc');

  const formSubtitle =
    step === 'server'
      ? t('auth.serverCodeDesc')
      : step === 'credentials'
        ? t('auth.logoLoginDesc')
        : `${displayName} — ${firms.length} ${t('auth.firmsAvailable')}`;

  return (
    <div
      className="login-flat relative flex min-h-[100dvh] flex-col lg:flex-row"
      style={{ fontFamily: FONT_UI }}
    >
      {/* ── Left: brand + structure flow ── */}
      <aside
        className="relative flex shrink-0 flex-col justify-between px-6 pb-6 pt-4 sm:px-10 sm:pb-7 sm:pt-5 lg:w-[52%] lg:min-h-[100dvh] lg:px-14 lg:pb-10 lg:pt-6 xl:px-16"
        style={{ background: NAVY, color: '#fff' }}
      >
        <div className="relative z-10">
          <div className="mb-3 inline-flex items-center gap-3 lg:mb-4">
            <div
              className="flex h-10 w-10 items-center justify-center border text-[13px] font-bold tracking-tight text-white sm:h-11 sm:w-11 sm:text-[14px]"
              style={{
                fontFamily: FONT_DISPLAY,
                background: NAVY_MID,
                borderColor: 'rgba(255,255,255,0.2)',
              }}
            >
              EX
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.28em] text-slate-400 sm:text-[11px]">
              {t('auth.brandEyebrow')}
            </span>
          </div>

          <h1
            className="text-[clamp(2.1rem,4.8vw,3.6rem)] leading-[0.95] tracking-[-0.03em] text-white"
            style={{ fontFamily: FONT_DISPLAY, fontWeight: 800 }}
          >
            EXFIN
            <span className="mt-0.5 block text-slate-300">Insight</span>
          </h1>

          <p className="mt-3 max-w-[24rem] text-[13px] leading-relaxed text-slate-400 sm:mt-3.5 sm:text-[14px]">
            {t('auth.brandValue')}
          </p>

          {/* Desktop / tablet: sequential report showcase */}
          <div className="login-showcase mt-5 hidden sm:block lg:mt-7" aria-hidden>
            <div className="mb-3.5 flex items-end justify-between gap-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-500">
                {t('auth.reportsShowcaseTitle')}
              </p>
              <span className="tabular-nums text-[10px] font-medium tracking-wide text-slate-500">
                {String(showcaseIdx + 1).padStart(2, '0')}
                <span className="text-slate-600"> / {String(showcaseReports.length).padStart(2, '0')}</span>
              </span>
            </div>

            <div className="login-showcase-track mb-4 h-[2px] overflow-hidden bg-white/10">
              <div
                key={reduceMotion ? 'static' : `bar-${showcaseIdx}`}
                className={reduceMotion ? 'h-full w-full bg-white/35' : 'login-showcase-progress h-full bg-white/55'}
              />
            </div>

            <ul className="relative space-y-1">
              {showcaseReports.map((item, i) => {
                const active = i === showcaseIdx;
                return (
                  <li
                    key={item.id}
                    className={`login-showcase-item relative flex items-start gap-3 border-l-2 px-3 py-2.5 ${
                      active ? 'login-showcase-item--active' : 'login-showcase-item--idle'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border ${
                        active
                          ? 'border-white/30 bg-[#1e3a8a] text-white'
                          : 'border-white/10 bg-[#0f2744] text-slate-500'
                      }`}
                      style={{ transition: `background 480ms ${SHOWCASE_EASE}, border-color 480ms ${SHOWCASE_EASE}, color 480ms ${SHOWCASE_EASE}` }}
                    >
                      <BarChart2 className="h-3.5 w-3.5" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`block text-[10px] font-semibold uppercase tracking-[0.16em] ${
                          active ? 'text-slate-300' : 'text-slate-600'
                        }`}
                        style={{ transition: `color 480ms ${SHOWCASE_EASE}` }}
                      >
                        {item.category}
                      </span>
                      <span
                        className={`mt-0.5 block truncate text-[13px] font-semibold tracking-tight sm:text-[14px] ${
                          active ? 'text-white' : 'text-slate-500'
                        }`}
                        style={{
                          fontFamily: FONT_DISPLAY,
                          transition: `color 480ms ${SHOWCASE_EASE}`,
                        }}
                      >
                        {item.name}
                      </span>
                      <span
                        className={`login-showcase-blurb block overflow-hidden text-[11px] leading-snug text-slate-400 ${
                          active ? 'login-showcase-blurb--open' : ''
                        }`}
                      >
                        {item.blurb}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-4 flex items-center gap-1.5">
              {showcaseReports.map((item, i) => (
                <span
                  key={item.id}
                  className={`h-1 rounded-full transition-all duration-500 ${
                    i === showcaseIdx ? 'w-4 bg-white/70' : 'w-1 bg-white/20'
                  }`}
                  style={{ transitionTimingFunction: SHOWCASE_EASE }}
                />
              ))}
            </div>
          </div>

          {/* Mobile: featured report + dots */}
          <div className="login-showcase-mobile mt-5 sm:hidden" aria-hidden>
            <div className="mb-3 flex items-end justify-between gap-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-500">
                {t('auth.reportsShowcaseTitle')}
              </p>
              <span className="tabular-nums text-[10px] font-medium text-slate-500">
                {String(showcaseIdx + 1).padStart(2, '0')} / {String(showcaseReports.length).padStart(2, '0')}
              </span>
            </div>

            <div className="login-showcase-track mb-3 h-[2px] overflow-hidden bg-white/10">
              <div
                key={reduceMotion ? 'm-static' : `mbar-${showcaseIdx}`}
                className={reduceMotion ? 'h-full w-full bg-white/35' : 'login-showcase-progress h-full bg-white/55'}
              />
            </div>

            <div className="relative min-h-[5.25rem] overflow-hidden border border-white/12 bg-[#0f2744] px-3.5 py-3">
              <div
                key={`${activeReport.id}-${language}`}
                className={reduceMotion ? '' : 'login-showcase-fade'}
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
                  {activeReport.category}
                </p>
                <p
                  className="mt-1 text-[14px] font-semibold tracking-tight text-white"
                  style={{ fontFamily: FONT_DISPLAY }}
                >
                  {activeReport.name}
                </p>
                <p className="mt-1 text-[12px] leading-snug text-slate-400">{activeReport.blurb}</p>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-1.5">
              {showcaseReports.map((item, i) => (
                <span
                  key={item.id}
                  className={`h-1 rounded-full transition-all duration-500 ${
                    i === showcaseIdx ? 'w-4 bg-white/70' : 'w-1 bg-white/20'
                  }`}
                  style={{ transitionTimingFunction: SHOWCASE_EASE }}
                />
              ))}
            </div>
          </div>
        </div>

        <p className="relative z-10 mt-6 hidden text-[11px] font-medium tracking-wide text-slate-500 lg:block">
          {t('auth.brandFooter')}
        </p>
      </aside>

      {/* ── Right: login form ── */}
      <main
        className="relative flex flex-1 flex-col justify-center px-5 py-8 sm:px-10 sm:py-12 lg:w-[48%] lg:px-12 lg:py-14 xl:px-16"
        style={{ background: PAGE_BG }}
      >
        <div className="relative z-10 mx-auto w-full max-w-[400px]">
          <div className="mb-6 lg:mb-7">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              {step === 'server' ? '01' : step === 'credentials' ? '02' : '03'}
            </p>
            <h2
              className="mt-1.5 text-[1.4rem] font-bold tracking-tight text-slate-900 sm:text-[1.55rem]"
              style={{ fontFamily: FONT_DISPLAY }}
            >
              {formTitle}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-500 sm:text-[14px]">
              {formSubtitle}
            </p>
          </div>

          <div
            className="relative border bg-white p-5 sm:p-7"
            style={{ borderColor: BORDER, background: SURFACE }}
          >
            {step === 'server' && (
              <form key="server" className="space-y-5" onSubmit={handleResolveServer}>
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
              <form key="credentials" className="space-y-5" onSubmit={handleIdentify}>
                <div
                  className="flex items-center justify-between gap-3 border px-3.5 py-2.5"
                  style={{ borderColor: BORDER, background: PAGE_BG }}
                >
                  <p className="min-w-0 text-[12px] text-slate-500">
                    <span className="font-semibold text-slate-700">{t('auth.serverLabel')}</span>
                    {serverDisplay || serverCode ? (
                      <span className="ml-1.5 font-mono text-[11px] font-medium" style={{ color: NAVY_MID }}>
                        {serverDisplay || serverCode}
                      </span>
                    ) : null}
                  </p>
                  <button
                    type="button"
                    onClick={goChangeServer}
                    className="shrink-0 text-[11px] font-bold uppercase tracking-[0.12em] transition hover:opacity-80 active:scale-95"
                    style={{ color: NAVY_MID }}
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
                  required={false}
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
                  required={false}
                  trailing={
                    <button
                      type="button"
                      className="p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 active:scale-95"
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
                    className="login-check h-[18px] w-[18px] rounded border-slate-300"
                    style={{ accentColor: NAVY_MID }}
                  />
                  <span className="text-[13px] font-medium text-slate-600">{t('auth.rememberMe')}</span>
                </label>

                <PrimaryButton loading={isLoading} loadingLabel={t('auth.loggingIn')}>
                  {t('auth.login')}
                </PrimaryButton>
              </form>
            )}

            {step === 'firms' && (
              <form key="firms" className="space-y-5" onSubmit={handleSelectFirm}>
                {error && <ErrorBanner message={error} />}

                <div className="max-h-56 space-y-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable] [scrollbar-width:thin]">
                  {firms.map((f) => {
                    const key = firmChoiceKey(f);
                    const selected = selectedFirm === key;
                    const meta = [
                      f.firm_code,
                      f.database ? `DB ${f.database}` : null,
                      f.api_base_url ? f.api_base_url.replace(/^https?:\/\//, '') : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedFirm(key)}
                        className="group w-full border px-3.5 py-3 text-left transition active:scale-[0.99]"
                        style={{
                          borderColor: selected ? NAVY_MID : BORDER,
                          background: selected ? 'rgba(30,58,138,0.06)' : SURFACE,
                        }}
                      >
                        <div className="flex items-start gap-2.5">
                          <Building2
                            className="mt-0.5 h-4 w-4 shrink-0"
                            style={{ color: selected ? NAVY_MID : '#94a3b8' }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[14px] font-semibold text-slate-900">
                              {f.name}
                              {f.is_default ? (
                                <span className="ml-1.5 text-[11px] font-medium" style={{ color: NAVY_MID }}>
                                  varsayılan
                                </span>
                              ) : null}
                            </div>
                            <div className="truncate text-[12px] text-slate-500">{meta}</div>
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
                    className="flex h-11 flex-1 items-center justify-center gap-2 border bg-white text-[14px] font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-60"
                    style={{ borderColor: BORDER }}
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
      </main>

      <style>{`
        .login-field:focus-within {
          border-color: ${NAVY_MID};
        }
        .login-check {
          accent-color: ${NAVY_MID};
        }
        .login-showcase-item {
          transition:
            opacity 520ms ${SHOWCASE_EASE},
            transform 520ms ${SHOWCASE_EASE},
            background 520ms ${SHOWCASE_EASE},
            border-color 520ms ${SHOWCASE_EASE};
        }
        .login-showcase-item--active {
          opacity: 1;
          transform: translateX(3px);
          border-left-color: rgba(255,255,255,0.55);
          background: rgba(30,58,138,0.28);
        }
        .login-showcase-item--idle {
          opacity: 0.55;
          transform: translateX(0);
          border-left-color: transparent;
          background: transparent;
        }
        .login-showcase-blurb {
          max-height: 0;
          opacity: 0;
          margin-top: 0;
          transition:
            max-height 480ms ${SHOWCASE_EASE},
            opacity 420ms ${SHOWCASE_EASE},
            margin-top 480ms ${SHOWCASE_EASE};
        }
        .login-showcase-blurb--open {
          max-height: 3.6em;
          opacity: 1;
          margin-top: 0.2rem;
        }
        @keyframes login-showcase-fill {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        .login-showcase-progress {
          transform-origin: left center;
          animation: login-showcase-fill ${SHOWCASE_STEP_MS}ms linear forwards;
        }
        @keyframes login-showcase-crossfade {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .login-showcase-fade {
          animation: login-showcase-crossfade 480ms ${SHOWCASE_EASE} both;
        }
        @media (prefers-reduced-motion: reduce) {
          .login-showcase-item,
          .login-showcase-progress,
          .login-showcase-fade,
          .login-showcase-blurb {
            animation: none !important;
            transition: none !important;
            transform: none !important;
          }
          .login-showcase-item--idle {
            opacity: 0.72 !important;
          }
          .login-showcase-blurb--open {
            max-height: 3.6em;
            opacity: 1;
            margin-top: 0.2rem;
          }
        }
        @media (max-width: 1023px) {
          .login-flat > aside {
            min-height: auto;
          }
        }
      `}</style>
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700"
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
  required = true,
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
  /** false = boş gönderimde hub varsayılanı (ADMIN / 142536) kullanılabilir */
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-[12px] font-semibold tracking-wide text-slate-500">
        {label}
      </label>
      <div
        className={`login-field flex items-center gap-2 border bg-white px-3.5 transition duration-150 ${
          trailing ? 'pr-2' : ''
        }`}
        style={{ borderColor: BORDER }}
      >
        <span className="shrink-0 text-slate-400">{icon}</span>
        <input
          id={id}
          type={type}
          className="h-11 min-w-0 flex-1 bg-transparent text-[15px] font-medium text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400"
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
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
      className={`inline-flex h-11 w-full items-center justify-center gap-2 text-[15px] font-bold tracking-wide text-white transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      style={{ background: NAVY_MID }}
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
