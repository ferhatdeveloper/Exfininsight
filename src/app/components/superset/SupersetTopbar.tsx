import { useEffect, useState } from 'react';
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
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/app/components/ui/sheet';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/app/components/ui/popover';
import {
  Code2,
  Sparkles,
  User,
  Settings,
  LogOut,
  Globe,
  Bell,
  HelpCircle,
  BarChart3,
  Menu,
  Database,
  Server,
  Activity,
  LayoutDashboard,
  FileText,
  type LucideIcon,
} from 'lucide-react';
import { NotificationCenter } from '@/app/components/notifications/NotificationCenter';
import { CompanySelector } from '@/app/components/view-builder/CompanySelector';
import { DatasetSwitcher } from '@/app/components/auth/DatasetSwitcher';
import { useI18n, languageMetadata, type Language } from '@/i18n';
import { exfinApi } from '@/lib/exfin-api';
import {
  DASHBOARD_MENU_ITEMS,
  dashboardMenuLabel,
  parseDashboardMenu,
  type DashboardMenuKey,
} from '@/lib/dashboard-menu';

const MENU_ICONS: Record<DashboardMenuKey, LucideIcon> = {
  'live-ops': Activity,
  'my-dashboards': LayoutDashboard,
  reports: FileText,
};

interface SupersetTopbarProps {
  onSQLLabClick?: () => void;
  onAIChatClick?: () => void;
  /** Aktif dashboard menü sekmesi (Canlı Panel / Dashboard'larım / ERP Raporları) */
  onDashboardMenuClick?: (menu: DashboardMenuKey) => void;
  onLogout?: () => void;
  onSettingsClick?: () => void;
  /** Gerçek API kurulum sihirbazı (/setup → ApiSetupWizard) */
  onApiSetupClick?: () => void;
  /** Veritabanı bağlantı yönetimi */
  onConnectionsClick?: () => void;
  currentPath?: string;
  currentSearch?: string;
  user?: { name?: string; email?: string };
}

function resolveBreadcrumb(
  path: string | undefined,
  search: string | undefined,
  dashboardLabel: string,
  t: (key: string) => string
): { root: string; page: string } {
  const pathname = path || '/';
  if (pathname.startsWith('/dashboards') || pathname.startsWith('/dashboard')) {
    const menu = parseDashboardMenu(search || '');
    return { root: dashboardLabel, page: dashboardMenuLabel(menu, t) };
  }
  if (pathname.startsWith('/sqllab')) {
    return { root: dashboardLabel, page: t('nav.sqlLab') };
  }
  if (pathname.startsWith('/aichat')) {
    return { root: dashboardLabel, page: t('nav.aiChat') };
  }
  if (pathname.startsWith('/settings')) {
    return { root: dashboardLabel, page: t('nav.settings') };
  }
  if (pathname.startsWith('/connections')) {
    return { root: dashboardLabel, page: t('nav.connections') };
  }
  if (pathname.startsWith('/chart')) {
    return { root: dashboardLabel, page: t('nav.chart') };
  }
  return { root: dashboardLabel, page: dashboardMenuLabel(parseDashboardMenu(search || ''), t) };
}

export function SupersetTopbar({
  onSQLLabClick,
  onAIChatClick,
  onDashboardMenuClick,
  onLogout,
  onSettingsClick,
  onApiSetupClick,
  onConnectionsClick,
  currentPath,
  currentSearch,
  user,
}: SupersetTopbarProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const { language, setLanguage, t } = useI18n();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ok = await exfinApi.recheckHealth();
        if (!cancelled) setApiConnected(ok);
        // Health yavaş/timeout olsa bile aynı-origin proxy sorgusu çalışıyorsa bağlı say
        if (!cancelled && !ok) {
          try {
            const probe = await fetch('/api/v1/queries?limit=1', {
              signal: AbortSignal.timeout(8000),
            });
            if (probe.ok) setApiConnected(true);
          } catch {
            /* keep false */
          }
        }
      } catch {
        if (!cancelled) setApiConnected(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const closeMobileAnd = (fn?: () => void) => {
    setMobileNavOpen(false);
    fn?.();
  };

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      localStorage.removeItem('exfin_access_token');
      localStorage.removeItem('exfin_user');
      window.location.reload();
    }
  };

  const activeDashboardMenu =
    currentPath?.startsWith('/dashboard') ? parseDashboardMenu(currentSearch || '') : null;

  const navItems: {
    label: string;
    icon: LucideIcon;
    active: boolean;
    accent?: boolean;
    onClick: () => void;
  }[] = [
    ...DASHBOARD_MENU_ITEMS.map((item) => ({
      label: t(item.labelKey),
      icon: MENU_ICONS[item.value],
      active: activeDashboardMenu === item.value,
      onClick: () => onDashboardMenuClick?.(item.value),
    })),
    {
      label: t('nav.sqlLab'),
      icon: Code2,
      active: Boolean(currentPath?.startsWith('/sqllab')),
      onClick: () => onSQLLabClick?.(),
    },
    {
      label: t('nav.aiChat'),
      icon: Sparkles,
      active: currentPath === '/aichat',
      accent: true,
      onClick: () => onAIChatClick?.(),
    },
  ];

  const breadcrumb = resolveBreadcrumb(currentPath, currentSearch, t('nav.dashboard'), t);

  return (
    <>
      <div className="bg-white border-b border-slate-200 shadow-sm">
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 md:px-5 h-11 sm:h-12">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            {/* Mobil hamburger — touch hedefi korunur */}
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden h-10 w-10 touch-manipulation shrink-0"
                  aria-label={t('common.menu')}
                >
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[min(20rem,85vw)] p-0">
                <SheetHeader className="px-4 py-4 border-b text-left">
                  <SheetTitle className="text-primary">EXFIN Insight</SheetTitle>
                </SheetHeader>
                <nav className="flex flex-col p-2 gap-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Button
                        key={item.label}
                        variant="ghost"
                        className={`justify-start gap-3 h-11 touch-manipulation ${
                          item.active ? 'bg-slate-100 text-primary' : ''
                        } ${item.accent ? 'text-accent' : ''}`}
                        onClick={() => closeMobileAnd(item.onClick)}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </Button>
                    );
                  })}
                </nav>
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded bg-gradient-to-br from-primary to-accent flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0 hidden xs:block sm:block">
                <h1 className="text-sm sm:text-base font-bold text-primary truncate leading-none">
                  EXFIN Insight
                </h1>
                <p className="text-[10px] text-muted-foreground hidden xl:block leading-tight mt-0.5">
                  {t('shell.tagline')}
                </p>
              </div>
            </div>

            {/* Masaüstü nav */}
            <nav className="hidden lg:flex items-center gap-0.5 ml-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Button
                    key={item.label}
                    variant="ghost"
                    size="sm"
                    className={`h-8 gap-1.5 px-2 ${item.active ? 'bg-slate-100 text-primary' : ''} ${
                      item.accent ? 'text-accent hover:text-accent' : ''
                    } ${item.accent && item.active ? 'bg-accent/10' : ''}`}
                    onClick={item.onClick}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden xl:inline text-xs">{item.label}</span>
                  </Button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 shrink">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="hidden sm:inline-flex h-8 w-8">
                  <Globe className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t('settings.language')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {(Object.keys(languageMetadata) as Language[]).map((lang) => (
                  <DropdownMenuItem
                    key={lang}
                    onClick={() => setLanguage(lang)}
                    className={language === lang ? 'bg-accent/10' : ''}
                  >
                    <span className="mr-2">{languageMetadata[lang].flag}</span>
                    {languageMetadata[lang].nativeName}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" className="hidden md:inline-flex h-8 w-8">
                  <Bell className="w-4 h-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[min(24rem,92vw)] p-4" align="end">
                <NotificationCenter />
              </PopoverContent>
            </Popover>

            <Button variant="ghost" size="icon" className="hidden md:inline-flex h-8 w-8">
              <HelpCircle className="w-4 h-4" />
            </Button>

            <div className="hidden sm:block h-6 w-px bg-slate-200 mx-0.5" />

            {/* Tek kaynak: şirket + dönem */}
            <DatasetSwitcher />
            <CompanySelector />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-1.5 px-1 sm:px-2 h-10 sm:h-8 touch-manipulation">
                  <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <div className="text-left hidden xl:block leading-tight">
                    <div className="text-xs font-medium">{user?.name || 'Admin User'}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {user?.email || 'admin@exfin.com'}
                    </div>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-sm border-slate-200">
                <DropdownMenuLabel>{t('common.myAccount')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <User className="w-4 h-4 mr-2" />
                  {t('nav.profile')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onSettingsClick}>
                  <Settings className="w-4 h-4 mr-2" />
                  {t('nav.settings')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => onApiSetupClick?.()}
                  className="cursor-pointer"
                >
                  <Server className="w-4 h-4 mr-2" />
                  {t('nav.apiSettings')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => onConnectionsClick?.()}
                  className="cursor-pointer"
                >
                  <Database className="w-4 h-4 mr-2" />
                  {t('nav.connections')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive" onClick={handleLogout}>
                  <LogOut className="w-4 h-4 mr-2" />
                  {t('nav.logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="px-3 sm:px-5 py-0.5 bg-slate-50 border-t border-slate-100 min-h-6">
          <div className="flex items-center justify-between gap-2 min-w-0 h-6">
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground min-w-0 truncate">
              <span className="shrink-0">{breadcrumb.root}</span>
              <span className="shrink-0">/</span>
              <span className="text-foreground font-medium truncate">{breadcrumb.page}</span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground shrink-0">
              {apiConnected === null ? (
                <div className="flex items-center gap-1" title={t('shell.apiChecking')}>
                  <div className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-pulse" />
                  <span className="hidden md:inline">{t('shell.apiChecking')}</span>
                </div>
              ) : apiConnected ? (
                <div className="flex items-center gap-1" title={t('shell.apiConnected')}>
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span className="hidden sm:inline">{t('shell.apiConnected')}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onApiSetupClick?.()}
                  className="flex items-center gap-1 text-amber-700 max-w-[50vw] truncate hover:underline"
                  title={t('shell.apiDisconnected')}
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                  <span className="truncate hidden sm:inline">{t('shell.apiDisconnected')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
