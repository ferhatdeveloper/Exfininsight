/**
 * Hazır paneller hub — corp flat kart grid + yatay Favoriler şeridi.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Landmark,
  LayoutGrid,
  List,
  Package,
  Plus,
  Search,
  Star,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import type { Dashboard } from '@/types/dashboard';
import {
  MIND_HUB_APPS,
  visibleMindHubApps,
  findMindSheet,
  livePresetForApp,
  type MindHubApp,
  type MindHubSheet,
} from '@/lib/mind-hub-apps';
import {
  PANEL_FAVORITES_EVENT,
  appFavoriteKey,
  dashFavoriteKey,
  ensureCoreFirmSheetFavorites,
  ensurePanelFavorites,
  listPanelFavorites,
  togglePanelFavorite,
  type PanelFavorite,
} from '@/lib/panel-favorites';
import { ensureCoreFirmPins } from '@/lib/dashboard-pins';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { useTenantCountry } from '@/hooks/useTenantCountry';

type Props = {
  dashboards: Dashboard[];
  searchQuery?: string;
  onOpenApp: (app: MindHubApp) => void;
  onOpenDashboard: (dashboard: Dashboard) => void;
  onOpenSheet?: (app: MindHubApp, sheet: MindHubSheet) => void;
  onCreateNew: () => void;
  onToggleDashboardFavorite?: (dashboardId: string) => void;
};

const ACCENT: Record<
  NonNullable<MindHubApp['accent']>,
  { bar: string; tint: string; icon: string; Icon: typeof BarChart3 }
> = {
  debt: {
    bar: 'bg-rose-700',
    tint: 'bg-rose-50',
    icon: 'text-rose-800',
    Icon: HandCoins,
  },
  finance: {
    bar: 'bg-slate-700',
    tint: 'bg-slate-100',
    icon: 'text-slate-800',
    Icon: Landmark,
  },
  inventory: {
    bar: 'bg-teal-700',
    tint: 'bg-teal-50',
    icon: 'text-teal-800',
    Icon: Package,
  },
  cash: {
    bar: 'bg-emerald-700',
    tint: 'bg-emerald-50',
    icon: 'text-emerald-800',
    Icon: Wallet,
  },
  sales: {
    bar: 'bg-blue-800',
    tint: 'bg-blue-50',
    icon: 'text-blue-900',
    Icon: TrendingUp,
  },
  collection: {
    bar: 'bg-amber-700',
    tint: 'bg-amber-50',
    icon: 'text-amber-900',
    Icon: HandCoins,
  },
  default: {
    bar: 'bg-slate-600',
    tint: 'bg-slate-100',
    icon: 'text-slate-700',
    Icon: AppWindow,
  },
};

function categoryAccent(cat: Dashboard['category']): NonNullable<MindHubApp['accent']> {
  if (cat === 'sales') return 'sales';
  if (cat === 'inventory') return 'inventory';
  if (cat === 'finance') return 'finance';
  if (cat === 'customer') return 'collection';
  return 'default';
}

function StarButton({
  active,
  onClick,
  className,
}: {
  active: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={active ? 'Favoriden çıkar' : 'Favorilere ekle'}
      aria-label={active ? 'Favoriden çıkar' : 'Favorilere ekle'}
      aria-pressed={active}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onClick();
      }}
      className={cn(
        'h-7 w-7 inline-flex items-center justify-center rounded-sm transition-colors',
        active
          ? 'text-amber-500 hover:bg-amber-50'
          : 'text-slate-300 hover:text-amber-500 hover:bg-slate-50',
        className,
      )}
    >
      <Star className={cn('w-3.5 h-3.5', active && 'fill-amber-400 text-amber-400')} />
    </button>
  );
}

function localizeDashboardLabel(
  catalog: ReturnType<typeof useI18n>['catalog'],
  language: string,
  dashboard: Dashboard,
): { name: string; description: string } {
  const raw = dashboard.id.replace(/^sample-/, '');
  if (raw.startsWith('preset-')) {
    return {
      name: catalog.panelName(language, raw, dashboard.name),
      description: catalog.panelDescription(language, raw, dashboard.description),
    };
  }
  if (raw.startsWith('template-')) {
    return {
      name: catalog.templateName(language, raw, dashboard.name),
      description: catalog.templateDescription(language, raw, dashboard.description),
    };
  }
  return { name: dashboard.name, description: dashboard.description };
}

export function PreparedPanelsHub({
  dashboards,
  searchQuery = '',
  onOpenApp,
  onOpenDashboard,
  onOpenSheet,
  onCreateNew,
  onToggleDashboardFavorite,
}: Props) {
  const { language, catalog, t } = useI18n();
  const { country } = useTenantCountry();
  const [localQ, setLocalQ] = useState('');
  const [grid, setGrid] = useState(true);
  const [favorites, setFavorites] = useState<PanelFavorite[]>(() => listPanelFavorites());
  const favRailRef = useRef<HTMLDivElement>(null);
  const q = (searchQuery || localQ).trim().toLowerCase();

  const appName = useCallback(
    (app: MindHubApp) => catalog.mindAppName(language, app.id, app.name),
    [catalog, language],
  );
  const appDesc = useCallback(
    (app: MindHubApp) => {
      const fromMind = catalog.mindAppDescription(language, app.id, app.description || '');
      if (fromMind) return fromMind;
      const presetId = livePresetForApp(app.id);
      if (presetId) {
        return catalog.panelDescription(language, presetId, app.description || '');
      }
      return app.description || '';
    },
    [catalog, language],
  );
  const sheetName = useCallback(
    (sheet: MindHubSheet) => catalog.mindSheetName(language, sheet.id, sheet.name),
    [catalog, language],
  );

  useEffect(() => {
    const sync = () => setFavorites(listPanelFavorites());
    window.addEventListener(PANEL_FAVORITES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PANEL_FAVORITES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Tipik firma çekirdek raporları → pin + sheet favori (bir kez)
  useEffect(() => {
    ensureCoreFirmPins();
    setFavorites(ensureCoreFirmSheetFavorites());
  }, []);

  // isFavorite kayıtlı panelleri favori şeridine al (eksik olanlar)
  useEffect(() => {
    const missing = dashboards
      .filter((d) => d.isFavorite)
      .map((d) => ({
        key: dashFavoriteKey(d.id),
        kind: 'dash' as const,
        id: d.id,
        name: d.name,
        description: d.description,
        accent: categoryAccent(d.category),
      }));
    if (!missing.length) return;
    setFavorites(ensurePanelFavorites(missing));
  }, [dashboards]);

  const favKeySet = useMemo(() => new Set(favorites.map((f) => f.key)), [favorites]);

  const prepared = useMemo(() => {
    const list = visibleMindHubApps(MIND_HUB_APPS).sort(
      (a, b) =>
        (a.priority ?? 99) - (b.priority ?? 99) ||
        appName(a).localeCompare(appName(b), language),
    );
    if (!q) return list;
    return list.filter((a) => {
      const name = appName(a).toLowerCase();
      const desc = appDesc(a).toLowerCase();
      return name.includes(q) || desc.includes(q) || a.name.toLowerCase().includes(q);
    });
  }, [q, appName, appDesc, language, country]);

  const saved = useMemo(() => {
    if (!q) return dashboards;
    return dashboards.filter((d) => {
      const loc = localizeDashboardLabel(catalog, language, d);
      return (
        loc.name.toLowerCase().includes(q) ||
        (loc.description || '').toLowerCase().includes(q) ||
        d.name.toLowerCase().includes(q)
      );
    });
  }, [dashboards, q, catalog, language]);

  const total = prepared.length + saved.length;

  const favoriteCards = useMemo(() => {
    const cards: Array<{
      key: string;
      title: string;
      subtitle?: string;
      accent: NonNullable<MindHubApp['accent']>;
      onOpen: () => void;
    }> = [];
    for (const f of favorites) {
      if (f.kind === 'app') {
        const app = MIND_HUB_APPS.find((a) => a.id === f.id);
        if (!app) continue;
        cards.push({
          key: f.key,
          title: appName(app),
          subtitle: `${app.sheets.length} sheet`,
          accent: app.accent || 'default',
          onOpen: () => onOpenApp(app),
        });
      } else if (f.kind === 'sheet') {
        const hit = f.parentId ? findMindSheet(f.parentId, f.id) : undefined;
        if (!hit) continue;
        cards.push({
          key: f.key,
          title: sheetName(hit.sheet),
          subtitle: appName(hit.app),
          accent: hit.app.accent || 'default',
          onOpen: () => {
            if (onOpenSheet) onOpenSheet(hit.app, hit.sheet);
            else onOpenApp(hit.app);
          },
        });
      } else {
        const dash = dashboards.find((d) => d.id === f.id);
        if (!dash) continue;
        cards.push({
          key: f.key,
          title: localizeDashboardLabel(catalog, language, dash).name,
          subtitle: 'Kayıtlı',
          accent: categoryAccent(dash.category),
          onOpen: () => onOpenDashboard(dash),
        });
      }
    }
    return cards;
  }, [
    favorites,
    dashboards,
    onOpenApp,
    onOpenDashboard,
    onOpenSheet,
    appName,
    sheetName,
    catalog,
    language,
  ]);

  const toggleAppFav = useCallback((app: MindHubApp) => {
    setFavorites(
      togglePanelFavorite({
        kind: 'app',
        id: app.id,
        name: app.name,
        description: app.description,
        accent: app.accent,
      }),
    );
  }, []);

  const toggleDashFav = useCallback(
    (dashboard: Dashboard) => {
      setFavorites(
        togglePanelFavorite({
          kind: 'dash',
          id: dashboard.id,
          name: dashboard.name,
          description: dashboard.description,
          accent: categoryAccent(dashboard.category),
        }),
      );
      onToggleDashboardFavorite?.(dashboard.id);
    },
    [onToggleDashboardFavorite],
  );

  const scrollFav = (dir: -1 | 1) => {
    const el = favRailRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.min(320, el.clientWidth * 0.7), behavior: 'smooth' });
  };

  return (
    <section className="mb-6 space-y-4">
      {/* Favoriler — yatay kaydırma */}
      {favoriteCards.length > 0 ? (
        <div className="corp-surface overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 mr-auto">
              Favoriler
            </h2>
            <span className="text-[11px] text-slate-400 tabular-nums">{favoriteCards.length}</span>
            <button
              type="button"
              className="h-7 w-7 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-sm"
              onClick={() => scrollFav(-1)}
              title="Sola kaydır"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="h-7 w-7 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-sm"
              onClick={() => scrollFav(1)}
              title="Sağa kaydır"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div
            ref={favRailRef}
            className="flex gap-2.5 overflow-x-auto px-3 py-3 scroll-smooth snap-x snap-mandatory [scrollbar-width:thin]"
          >
            {favoriteCards.map((card) => {
              const a = ACCENT[card.accent];
              const Icon = a.Icon;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={card.onOpen}
                  className="snap-start shrink-0 w-[200px] sm:w-[220px] text-left border border-slate-200 bg-white hover:border-slate-400 transition-colors overflow-hidden"
                >
                  <div className={cn('h-1 w-full', a.bar)} />
                  <div className="p-2.5 flex items-start gap-2.5">
                    <span
                      className={cn(
                        'w-8 h-8 shrink-0 flex items-center justify-center rounded-sm',
                        a.tint,
                        a.icon,
                      )}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-semibold text-slate-900 leading-snug whitespace-normal break-words line-clamp-2">
                        {card.title}
                      </div>
                      {card.subtitle ? (
                        <div className="text-[10px] text-slate-500 mt-0.5">{card.subtitle}</div>
                      ) : null}
                    </div>
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0 mt-0.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 mr-auto">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            Hazır paneller
          </h2>
          <p className="text-[12px] text-slate-500 mt-0.5 tabular-nums">
            {total} panel · yıldızla favorilere ekleyin
          </p>
        </div>
        {!searchQuery ? (
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
            <Input
              value={localQ}
              onChange={(e) => setLocalQ(e.target.value)}
              placeholder="Panel ara…"
              className="h-8 w-[180px] pl-8 text-xs rounded-sm border-slate-200 shadow-none bg-white"
            />
          </div>
        ) : null}
        <div className="inline-flex border border-slate-200 bg-white rounded-sm overflow-hidden">
          <button
            type="button"
            className={cn(
              'h-8 w-8 flex items-center justify-center transition-colors',
              grid ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50',
            )}
            onClick={() => setGrid(true)}
            title="Grid"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            className={cn(
              'h-8 w-8 flex items-center justify-center border-l border-slate-200 transition-colors',
              !grid ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50',
            )}
            onClick={() => setGrid(false)}
            title="Liste"
          >
            <List className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {grid ? (
        <div className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3">
          {prepared.map((app) => {
            const a = ACCENT[app.accent || 'default'];
            const Icon = a.Icon;
            const fav = favKeySet.has(appFavoriteKey(app.id));
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onOpenApp(app)}
                className="group corp-surface text-left overflow-hidden hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40 transition-colors"
              >
                <div className={cn('h-1 w-full sm:h-1.5', a.bar)} />
                <div className="p-2.5 sm:p-3.5">
                  <div className="flex items-center gap-2 sm:items-start sm:gap-3">
                    <div
                      className={cn(
                        'w-8 h-8 sm:w-10 sm:h-10 shrink-0 flex items-center justify-center rounded-sm',
                        a.tint,
                        a.icon,
                      )}
                    >
                      <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1">
                        <h3 className="text-[12px] sm:text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2 break-words group-hover:text-slate-700">
                          {appName(app)}
                        </h3>
                        <StarButton active={fav} onClick={() => toggleAppFav(app)} />
                      </div>
                      {appDesc(app) ? (
                        <p className="hidden sm:block text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                          {appDesc(app)}
                        </p>
                      ) : null}
                      <div className="mt-1.5 sm:mt-2.5 flex flex-wrap items-center gap-1 sm:gap-1.5">
                        <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-slate-100 text-slate-600">
                          {t('dashboard.gallery.sheetCount', { count: app.sheets.length })}
                        </span>
                        {app.priority === 1 ? (
                          <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-rose-50 text-rose-800">
                            {t('dashboard.gallery.priority')}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          {saved.map((dashboard) => {
            const a = ACCENT[categoryAccent(dashboard.category)];
            const Icon = a.Icon;
            const fav =
              favKeySet.has(dashFavoriteKey(dashboard.id)) || Boolean(dashboard.isFavorite);
            const loc = localizeDashboardLabel(catalog, language, dashboard);
            return (
              <button
                key={dashboard.id}
                type="button"
                onClick={() => onOpenDashboard(dashboard)}
                className="group corp-surface text-left overflow-hidden hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40 transition-colors"
              >
                <div className={cn('h-1 w-full sm:h-1.5', a.bar)} />
                <div className="p-2.5 sm:p-3.5">
                  <div className="flex items-center gap-2 sm:items-start sm:gap-3">
                    <div
                      className={cn(
                        'w-8 h-8 sm:w-10 sm:h-10 shrink-0 flex items-center justify-center rounded-sm',
                        a.tint,
                        a.icon,
                      )}
                    >
                      <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1">
                        <h3 className="text-[12px] sm:text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2 break-words group-hover:text-slate-700">
                          {loc.name}
                        </h3>
                        <StarButton active={fav} onClick={() => toggleDashFav(dashboard)} />
                      </div>
                      {loc.description ? (
                        <p className="hidden sm:block text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                          {loc.description}
                        </p>
                      ) : null}
                      <div className="mt-1.5 sm:mt-2.5 flex flex-wrap items-center gap-1 sm:gap-1.5">
                        <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-slate-100 text-slate-600">
                          {t('dashboard.gallery.widgetCount', {
                            count: dashboard.charts?.length || 0,
                          })}
                        </span>
                        <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-blue-50 text-blue-800">
                          {t('dashboard.gallery.saved')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onCreateNew}
            className="corp-surface border-dashed border-slate-300 bg-slate-50/60 hover:bg-white hover:border-slate-400 min-h-[88px] sm:min-h-[132px] flex flex-col items-center justify-center gap-1.5 sm:gap-2 p-2.5 text-slate-500 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40"
          >
            <span className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center border border-dashed border-slate-300 bg-white text-slate-500">
              <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            <span className="text-[12px] sm:text-[13px] font-semibold">{t('dashboard.gallery.newPanel')}</span>
            <span className="hidden sm:block text-[11px] text-slate-400">{t('dashboard.gallery.newPanelHint')}</span>
          </button>
        </div>
      ) : (
        <div className="corp-surface overflow-hidden divide-y divide-slate-100">
          {prepared.map((app) => {
            const a = ACCENT[app.accent || 'default'];
            const Icon = a.Icon;
            const fav = favKeySet.has(appFavoriteKey(app.id));
            return (
              <div
                key={app.id}
                className="flex items-center gap-2 px-2 hover:bg-slate-50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenApp(app)}
                  className="flex-1 flex items-center gap-3 px-1 py-2.5 text-left min-w-0"
                >
                  <span className={cn('w-8 h-8 flex items-center justify-center rounded-sm', a.tint, a.icon)}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-slate-900 truncate">
                      {appName(app)}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{appDesc(app)}</div>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {t('dashboard.gallery.sheetCount', { count: app.sheets.length })}
                  </span>
                </button>
                <StarButton active={fav} onClick={() => toggleAppFav(app)} />
              </div>
            );
          })}
          {saved.map((d) => {
            const a = ACCENT[categoryAccent(d.category)];
            const Icon = a.Icon;
            const fav = favKeySet.has(dashFavoriteKey(d.id)) || Boolean(d.isFavorite);
            const loc = localizeDashboardLabel(catalog, language, d);
            return (
              <div
                key={d.id}
                className="flex items-center gap-2 px-2 hover:bg-slate-50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenDashboard(d)}
                  className="flex-1 flex items-center gap-3 px-1 py-2.5 text-left min-w-0"
                >
                  <span className={cn('w-8 h-8 flex items-center justify-center rounded-sm', a.tint, a.icon)}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium text-slate-900 truncate">{loc.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{loc.description}</div>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">kayıtlı</span>
                </button>
                <StarButton active={fav} onClick={() => toggleDashFav(d)} />
              </div>
            );
          })}
          <Button
            variant="ghost"
            className="w-full justify-start gap-2 h-11 rounded-none text-slate-600"
            onClick={onCreateNew}
          >
            <Plus className="w-4 h-4" />
            Yeni panel
          </Button>
        </div>
      )}
    </section>
  );
}

export default PreparedPanelsHub;
