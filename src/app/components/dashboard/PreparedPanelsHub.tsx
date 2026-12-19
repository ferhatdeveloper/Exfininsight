/**
 * Hazır paneller hub — denser premium vitrin:
 * flat navy/accent thumbnail kartlar, subtle hover lift, temiz yıldız.
 * Sol kategori rail DashboardGallery’de (masaüstü) — bozulmaz.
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
  Star,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/app/components/ui/alert-dialog';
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
import { removePanelFavoriteWithUndo } from '@/lib/remove-with-undo';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { useTenantCountry } from '@/hooks/useTenantCountry';

type Props = {
  dashboards: Dashboard[];
  searchQuery?: string;
  /** Gallery sol rail’den gelen bölüm filtresi */
  section?: 'work' | 'favorites' | 'prepared';
  onOpenApp: (app: MindHubApp) => void;
  onOpenDashboard: (dashboard: Dashboard) => void;
  onOpenSheet?: (app: MindHubApp, sheet: MindHubSheet) => void;
  onCreateNew: () => void;
  onToggleDashboardFavorite?: (dashboardId: string) => void;
};

const ACCENT: Record<
  NonNullable<MindHubApp['accent']>,
  { bar: string; tint: string; icon: string; thumb: string; accentHex: string; Icon: typeof BarChart3 }
> = {
  debt: {
    bar: 'bg-rose-700',
    tint: 'bg-rose-50',
    icon: 'text-rose-800',
    thumb: 'bg-[#7f1d1d]',
    accentHex: '#be123c',
    Icon: HandCoins,
  },
  finance: {
    bar: 'bg-slate-700',
    tint: 'bg-slate-100',
    icon: 'text-slate-800',
    thumb: 'bg-[#1e293b]',
    accentHex: '#475569',
    Icon: Landmark,
  },
  inventory: {
    bar: 'bg-teal-700',
    tint: 'bg-teal-50',
    icon: 'text-teal-800',
    thumb: 'bg-[#115e59]',
    accentHex: '#0f766e',
    Icon: Package,
  },
  cash: {
    bar: 'bg-emerald-700',
    tint: 'bg-emerald-50',
    icon: 'text-emerald-800',
    thumb: 'bg-[#064e3b]',
    accentHex: '#047857',
    Icon: Wallet,
  },
  sales: {
    bar: 'bg-blue-800',
    tint: 'bg-blue-50',
    icon: 'text-blue-900',
    thumb: 'bg-[#1e3a8a]',
    accentHex: '#1d4ed8',
    Icon: TrendingUp,
  },
  collection: {
    bar: 'bg-amber-700',
    tint: 'bg-amber-50',
    icon: 'text-amber-900',
    thumb: 'bg-[#78350f]',
    accentHex: '#b45309',
    Icon: HandCoins,
  },
  default: {
    bar: 'bg-slate-600',
    tint: 'bg-slate-100',
    icon: 'text-slate-700',
    thumb: 'bg-[#1e3a8a]',
    accentHex: '#1e40af',
    Icon: AppWindow,
  },
};

const CARD_LIFT =
  'transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-[0_6px_16px_rgba(15,23,42,0.08)]';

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
  onThumb,
}: {
  active: boolean;
  onClick: () => void;
  className?: string;
  /** Thumbnail üstünde — beyaz chip */
  onThumb?: boolean;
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
        'inline-flex items-center justify-center rounded-sm transition-colors',
        onThumb
          ? cn(
              'h-6 w-6 shadow-sm',
              active
                ? 'bg-white text-amber-500'
                : 'bg-white/90 text-slate-400 hover:text-amber-500 opacity-90 group-hover:opacity-100',
            )
          : cn(
              'h-6 w-6',
              active
                ? 'text-amber-500 hover:bg-amber-50'
                : 'text-slate-300 hover:text-amber-500 hover:bg-slate-50',
            ),
        className,
      )}
    >
      <Star className={cn('w-3 h-3', active && 'fill-amber-400 text-amber-400')} />
    </button>
  );
}

function ThumbPreview({
  accent,
  title,
}: {
  accent: NonNullable<MindHubApp['accent']>;
  title: string;
}) {
  const a = ACCENT[accent];
  const Icon = a.Icon;
  const initials = (title.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9]/g, '').slice(0, 2) || 'EX').toUpperCase();
  return (
    <div className={cn('relative h-[76px] sm:h-[88px] w-full overflow-hidden', a.thumb)}>
      {/* Flat navy/accent plane — diagonal band + grid (glass/purple yok) */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `linear-gradient(135deg, ${a.accentHex} 0%, transparent 48%)`,
          opacity: 0.55,
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(255,255,255,.4) 1px, transparent 1px), linear-gradient(rgba(255,255,255,.28) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
      />
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-white/25" />
      {/* Mini chart stub */}
      <div className="absolute left-2.5 bottom-8 flex items-end gap-[3px] h-7 opacity-45">
        {[2, 4, 3, 5.5, 2.5, 4.5, 3.5].map((h, i) => (
          <span
            key={i}
            className="w-[3px] rounded-[1px] bg-white/90"
            style={{ height: `${h * 4}px` }}
          />
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-2 pb-1.5 pt-4 bg-gradient-to-t from-black/35 to-transparent">
        <span className="inline-flex items-center h-5 px-1.5 rounded-[2px] bg-white/15 text-[10px] font-bold tracking-[0.12em] text-white tabular-nums">
          {initials}
        </span>
        <Icon className="w-4 h-4 text-white/75 shrink-0 mb-0.5" strokeWidth={1.75} />
      </div>
    </div>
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
  section = 'work',
  onOpenApp,
  onOpenDashboard,
  onOpenSheet,
  onCreateNew,
  onToggleDashboardFavorite,
}: Props) {
  const { language, catalog, t } = useI18n();
  const { country } = useTenantCountry();
  const [grid, setGrid] = useState(true);
  const [favorites, setFavorites] = useState<PanelFavorite[]>(() => listPanelFavorites());
  const [pendingRemoveFav, setPendingRemoveFav] = useState<PanelFavorite | null>(null);
  const favRailRef = useRef<HTMLDivElement>(null);
  const q = searchQuery.trim().toLowerCase();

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

  useEffect(() => {
    ensureCoreFirmPins();
    setFavorites(ensureCoreFirmSheetFavorites());
  }, []);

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
    el.scrollBy({ left: dir * Math.min(280, el.clientWidth * 0.7), behavior: 'smooth' });
  };

  const showFavorites = section !== 'prepared';
  const showPrepared = section !== 'favorites';

  return (
    <section className="min-w-0 space-y-3">
        {/* Favoriler — sıkı yatay şerit */}
        {showFavorites && favoriteCards.length > 0 ? (
          <div className="corp-surface overflow-hidden">
            <div className="flex items-center gap-1.5 px-2 py-1 border-b border-slate-100">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 mr-auto">
                Favoriler
              </h2>
              <span className="text-[10px] text-slate-400 tabular-nums">{favoriteCards.length}</span>
              <button
                type="button"
                className="h-6 w-6 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-sm"
                onClick={() => scrollFav(-1)}
                title="Sola kaydır"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                className="h-6 w-6 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-sm"
                onClick={() => scrollFav(1)}
                title="Sağa kaydır"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              ref={favRailRef}
              className="flex gap-1.5 overflow-x-auto px-2 py-2 scroll-smooth snap-x snap-mandatory [scrollbar-width:thin]"
            >
              {favoriteCards.map((card) => {
                const a = ACCENT[card.accent];
                const Icon = a.Icon;
                return (
                  <div
                    key={card.key}
                    className={cn(
                      'group relative snap-start shrink-0 w-[152px] sm:w-[168px] border border-slate-200 bg-white overflow-hidden rounded-[2px]',
                      CARD_LIFT,
                    )}
                  >
                    <button
                      type="button"
                      className="absolute top-1 right-1 z-10 h-5 w-5 inline-flex items-center justify-center rounded-sm bg-white/90 text-slate-400 opacity-90 group-hover:opacity-100 hover:text-slate-700 hover:bg-white"
                      title={t('dashboard.gallery.removeFavorite')}
                      aria-label={t('dashboard.gallery.removeFavorite')}
                      onClick={(e) => {
                        e.stopPropagation();
                        const fav = favorites.find((f) => f.key === card.key) || null;
                        setPendingRemoveFav(fav);
                      }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                    <button type="button" onClick={card.onOpen} className="w-full text-left">
                      <div className={cn('relative h-9 w-full overflow-hidden', a.thumb)}>
                        <div
                          className="absolute inset-0 opacity-50"
                          style={{
                            backgroundImage: `linear-gradient(135deg, ${a.accentHex} 0%, transparent 55%)`,
                          }}
                        />
                        <div className="absolute inset-0 flex items-center justify-between px-2">
                          <Icon className="w-3.5 h-3.5 text-white/80" strokeWidth={1.75} />
                          <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400 shrink-0" />
                        </div>
                      </div>
                      <div className="px-2 py-1.5">
                        <div className="text-[11px] font-semibold text-slate-900 leading-snug whitespace-normal break-words line-clamp-2 tracking-tight">
                          {card.title}
                        </div>
                        {card.subtitle ? (
                          <div className="text-[9px] text-slate-500 mt-0.5 truncate tabular-nums">
                            {card.subtitle}
                          </div>
                        ) : null}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {showPrepared ? (
          <>
            <div className="flex flex-wrap items-end gap-1.5">
              <div className="min-w-0 mr-auto">
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Hazır paneller
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {total} panel · yıldızla favorilere ekleyin
                </p>
              </div>
              <div className="inline-flex border border-slate-200 bg-white rounded-sm overflow-hidden">
                <button
                  type="button"
                  className={cn(
                    'h-7 w-7 flex items-center justify-center transition-colors',
                    grid ? 'bg-[#1e3a8a] text-white' : 'text-slate-500 hover:bg-slate-50',
                  )}
                  onClick={() => setGrid(true)}
                  title="Grid"
                >
                  <LayoutGrid className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  className={cn(
                    'h-7 w-7 flex items-center justify-center border-l border-slate-200 transition-colors',
                    !grid ? 'bg-[#1e3a8a] text-white' : 'text-slate-500 hover:bg-slate-50',
                  )}
                  onClick={() => setGrid(false)}
                  title="Liste"
                >
                  <List className="w-3 h-3" />
                </button>
              </div>
            </div>

            {grid ? (
              <div className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2 sm:gap-2.5">
                {prepared.map((app) => {
                  const fav = favKeySet.has(appFavoriteKey(app.id));
                  const name = appName(app);
                  return (
                    <div
                      key={app.id}
                      className={cn(
                        'group corp-surface text-left overflow-hidden relative rounded-[2px]',
                        CARD_LIFT,
                      )}
                    >
                      <div className="absolute top-1.5 right-1.5 z-10">
                        <StarButton onThumb active={fav} onClick={() => toggleAppFav(app)} />
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenApp(app)}
                        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]/35 focus-visible:ring-offset-1"
                      >
                        <ThumbPreview accent={app.accent || 'default'} title={name} />
                        <div className="px-2 py-1.5 bg-white border-t border-slate-100 min-h-[48px]">
                          <h3 className="text-[12px] font-semibold text-slate-900 leading-snug line-clamp-2 break-words tracking-tight">
                            {name}
                          </h3>
                          <div className="mt-1 flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] text-slate-500 tabular-nums truncate">
                              {t('dashboard.gallery.sheetCount', { count: app.sheets.length })}
                            </span>
                            {app.priority === 1 ? (
                              <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-rose-700">
                                {t('dashboard.gallery.priority')}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}

                {saved.map((dashboard) => {
                  const fav =
                    favKeySet.has(dashFavoriteKey(dashboard.id)) || Boolean(dashboard.isFavorite);
                  const loc = localizeDashboardLabel(catalog, language, dashboard);
                  return (
                    <div
                      key={dashboard.id}
                      className={cn(
                        'group corp-surface text-left overflow-hidden relative rounded-[2px]',
                        CARD_LIFT,
                      )}
                    >
                      <div className="absolute top-1.5 right-1.5 z-10">
                        <StarButton onThumb active={fav} onClick={() => toggleDashFav(dashboard)} />
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenDashboard(dashboard)}
                        className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]/35 focus-visible:ring-offset-1"
                      >
                        <ThumbPreview
                          accent={categoryAccent(dashboard.category)}
                          title={loc.name}
                        />
                        <div className="px-2 py-1.5 bg-white border-t border-slate-100 min-h-[48px]">
                          <h3 className="text-[12px] font-semibold text-slate-900 leading-snug line-clamp-2 break-words tracking-tight">
                            {loc.name}
                          </h3>
                          <div className="mt-1 flex items-center gap-1.5 min-w-0">
                            <span className="text-[10px] text-slate-500 tabular-nums truncate">
                              {t('dashboard.gallery.widgetCount', {
                                count: dashboard.charts?.length || 0,
                              })}
                            </span>
                            <span className="shrink-0 text-[9px] font-semibold uppercase tracking-wide text-[#1e3a8a]">
                              {t('dashboard.gallery.saved')}
                            </span>
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={onCreateNew}
                  className={cn(
                    'corp-surface border-dashed border-slate-300 bg-slate-50/80 min-h-[124px] sm:min-h-[136px] flex flex-col items-center justify-center gap-1.5 p-2 text-slate-500 hover:text-slate-800 hover:bg-white rounded-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]/35',
                    CARD_LIFT,
                  )}
                >
                  <span className="w-8 h-8 flex items-center justify-center rounded-sm border border-dashed border-slate-300 bg-white text-slate-500">
                    <Plus className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold tracking-tight">
                    {t('dashboard.gallery.newPanel')}
                  </span>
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
                      className="flex items-center gap-1.5 px-1.5 hover:bg-slate-50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenApp(app)}
                        className="flex-1 flex items-center gap-2 px-1 py-1.5 text-left min-w-0"
                      >
                        <span
                          className={cn(
                            'w-7 h-7 flex items-center justify-center rounded-sm',
                            a.tint,
                            a.icon,
                          )}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-medium text-slate-900 truncate">
                            {appName(app)}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">{appDesc(app)}</div>
                        </div>
                        <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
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
                      className="flex items-center gap-1.5 px-1.5 hover:bg-slate-50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenDashboard(d)}
                        className="flex-1 flex items-center gap-2 px-1 py-1.5 text-left min-w-0"
                      >
                        <span
                          className={cn(
                            'w-7 h-7 flex items-center justify-center rounded-sm',
                            a.tint,
                            a.icon,
                          )}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-medium text-slate-900 truncate">
                            {loc.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">{loc.description}</div>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">kayıtlı</span>
                      </button>
                      <StarButton active={fav} onClick={() => toggleDashFav(d)} />
                    </div>
                  );
                })}
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2 h-9 rounded-none text-slate-600 text-xs"
                  onClick={onCreateNew}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Yeni panel
                </Button>
              </div>
            )}
          </>
        ) : null}

      <AlertDialog
        open={pendingRemoveFav != null}
        onOpenChange={(open) => {
          if (!open) setPendingRemoveFav(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('dashboard.gallery.removeConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('dashboard.gallery.removeConfirmDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!pendingRemoveFav) return;
                const fav = pendingRemoveFav;
                removePanelFavoriteWithUndo(
                  fav,
                  {
                    removed: t('dashboard.gallery.removed'),
                    undo: t('common.undo'),
                  },
                  () => {
                    setFavorites(listPanelFavorites());
                    if (fav.kind === 'dash') onToggleDashboardFavorite?.(fav.id);
                  },
                );
                setPendingRemoveFav(null);
              }}
            >
              {t('dashboard.gallery.confirmRemove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

export default PreparedPanelsHub;
