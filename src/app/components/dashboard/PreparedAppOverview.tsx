/**
 * Hazır panel overview — Sheets grid (premium flat: navy thumb + hover lift)
 * dış hazır-panel kartlarıyla aynı dil; chrome sıkıştırması korunur.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AppWindow,
  ArrowLeft,
  Bookmark,
  BookOpen,
  FileSpreadsheet,
  HandCoins,
  Landmark,
  LayoutGrid,
  Package,
  Plus,
  Search,
  Star,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import type { MindHubApp, MindHubSheet } from '@/lib/mind-hub-apps';
import { livePresetForApp } from '@/lib/mind-hub-apps';
import {
  PANEL_FAVORITES_EVENT,
  isPanelFavorite,
  listPanelFavorites,
  sheetFavoriteKey,
  togglePanelFavorite,
} from '@/lib/panel-favorites';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';

type Props = {
  app: MindHubApp;
  onBack: () => void;
  onOpenSheet: (sheet: MindHubSheet) => void;
  onCreateSheet?: () => void;
  /** Canlı KPI paneli (OperationalDashboard soft refresh) */
  onOpenLivePreset?: (presetId: string) => void;
};

const ACCENT: Record<
  NonNullable<MindHubApp['accent']>,
  {
    bar: string;
    tint: string;
    text: string;
    thumb: string;
    accentHex: string;
    Icon: typeof FileSpreadsheet;
  }
> = {
  debt: {
    bar: 'bg-rose-700',
    tint: 'bg-rose-50',
    text: 'text-rose-900',
    thumb: 'bg-[#7f1d1d]',
    accentHex: '#be123c',
    Icon: HandCoins,
  },
  finance: {
    bar: 'bg-slate-700',
    tint: 'bg-slate-100',
    text: 'text-slate-800',
    thumb: 'bg-[#1e293b]',
    accentHex: '#475569',
    Icon: Landmark,
  },
  inventory: {
    bar: 'bg-teal-700',
    tint: 'bg-teal-50',
    text: 'text-teal-900',
    thumb: 'bg-[#115e59]',
    accentHex: '#0f766e',
    Icon: Package,
  },
  cash: {
    bar: 'bg-emerald-700',
    tint: 'bg-emerald-50',
    text: 'text-emerald-900',
    thumb: 'bg-[#064e3b]',
    accentHex: '#047857',
    Icon: Wallet,
  },
  sales: {
    bar: 'bg-blue-800',
    tint: 'bg-blue-50',
    text: 'text-blue-900',
    thumb: 'bg-[#1e3a8a]',
    accentHex: '#1d4ed8',
    Icon: TrendingUp,
  },
  collection: {
    bar: 'bg-amber-700',
    tint: 'bg-amber-50',
    text: 'text-amber-900',
    thumb: 'bg-[#78350f]',
    accentHex: '#b45309',
    Icon: HandCoins,
  },
  default: {
    bar: 'bg-slate-600',
    tint: 'bg-slate-100',
    text: 'text-slate-800',
    thumb: 'bg-[#1e3a8a]',
    accentHex: '#1e40af',
    Icon: AppWindow,
  },
};

const CARD_LIFT =
  'transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-[0_6px_16px_rgba(15,23,42,0.08)]';

function SheetStarButton({
  active,
  onClick,
}: {
  active: boolean;
  onClick: () => void;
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
        'h-6 w-6 inline-flex items-center justify-center rounded-sm shadow-sm transition-colors z-10',
        active
          ? 'bg-white text-amber-500'
          : 'bg-white/90 text-slate-400 hover:text-amber-500 opacity-90 group-hover:opacity-100',
      )}
    >
      <Star className={cn('w-3 h-3', active && 'fill-amber-400 text-amber-400')} />
    </button>
  );
}

function SheetThumbPreview({
  accent,
  title,
}: {
  accent: NonNullable<MindHubApp['accent']>;
  title: string;
}) {
  const a = ACCENT[accent];
  const Icon = a.Icon;
  const initials = (title.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9]/g, '').slice(0, 2) || 'SH').toUpperCase();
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

export function PreparedAppOverview({
  app,
  onBack,
  onOpenSheet,
  onCreateSheet,
  onOpenLivePreset,
}: Props) {
  const { language, catalog, t } = useI18n();
  const [tab, setTab] = useState<'sheets' | 'bookmarks' | 'stories'>('sheets');
  const [q, setQ] = useState('');
  const [favTick, setFavTick] = useState(0);
  const livePresetId = livePresetForApp(app.id);
  const localizedAppName = catalog.mindAppName(language, app.id, app.name);
  const localizedAppDesc =
    catalog.mindAppDescription(language, app.id, app.description || '') ||
    (livePresetId
      ? catalog.panelDescription(language, livePresetId, app.description || '')
      : app.description || '');
  const sheetLabel = (sheet: MindHubSheet) => ({
    name: catalog.mindSheetName(language, sheet.id, sheet.name),
    subtitle: sheet.subtitle
      ? catalog.mindSheetSubtitle(language, sheet.id, sheet.subtitle)
      : undefined,
  });

  useEffect(() => {
    const sync = () => setFavTick((n) => n + 1);
    window.addEventListener(PANEL_FAVORITES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PANEL_FAVORITES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const favKeys = useMemo(() => {
    void favTick;
    return new Set(
      listPanelFavorites()
        .filter((f) => f.kind === 'sheet' && f.parentId === app.id)
        .map((f) => f.key),
    );
  }, [app.id, favTick]);

  const sheets = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const filtered = app.sheets.filter((s) => {
      if (!qq) return true;
      const loc = sheetLabel(s);
      return (
        loc.name.toLowerCase().includes(qq) ||
        (loc.subtitle || '').toLowerCase().includes(qq) ||
        s.name.toLowerCase().includes(qq)
      );
    });
    return [...filtered].sort((a, b) => {
      const af = favKeys.has(sheetFavoriteKey(app.id, a.id)) ? 1 : 0;
      const bf = favKeys.has(sheetFavoriteKey(app.id, b.id)) ? 1 : 0;
      if (bf !== af) return bf - af;
      return sheetLabel(a).name.localeCompare(sheetLabel(b).name, language);
    });
  }, [app.sheets, app.id, q, favKeys, language, catalog]);

  const bookmarkedSheets = useMemo(() => {
    void favTick;
    return app.sheets.filter((s) => isPanelFavorite(sheetFavoriteKey(app.id, s.id)));
  }, [app.sheets, app.id, favTick]);

  const toggleSheetFav = (sheet: MindHubSheet) => {
    togglePanelFavorite({
      kind: 'sheet',
      id: sheet.id,
      parentId: app.id,
      name: sheet.name,
      description: sheet.subtitle || sheet.queryId || app.name,
      accent: app.accent,
    });
    setFavTick((n) => n + 1);
  };

  const accentKey = app.accent || 'default';
  const accent = ACCENT[accentKey];

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] min-h-[480px] corp-page border border-slate-200">
      <header className="corp-header shrink-0">
        <div className={cn('h-1 w-full', accent.bar)} />
        <div className="px-2.5 sm:px-4 py-2.5 sm:py-3 space-y-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 sm:h-8 sm:w-8 shrink-0 rounded-sm border-slate-200 shadow-none"
              onClick={onBack}
              title={t('dashboard.gallery.backToPanels')}
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div
              className={cn(
                'hidden sm:flex w-12 h-12 shrink-0 items-center justify-center text-[10px] font-bold tracking-wider',
                accent.tint,
                accent.text,
              )}
              aria-hidden
            >
              {(localizedAppName.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9]/g, '').slice(0, 3) || 'APP').toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] sm:text-[11px] font-medium uppercase tracking-wide text-slate-400">
                {t('dashboard.gallery.preparedPanel')}
              </div>
              <h1 className="text-[15px] sm:text-xl font-semibold text-slate-900 tracking-tight leading-snug whitespace-normal break-words">
                {localizedAppName}
              </h1>
            </div>
            {livePresetId && onOpenLivePreset ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="shrink-0 h-9 sm:h-8 rounded-sm border-slate-200 shadow-none text-xs gap-1.5 px-2.5"
                onClick={() => onOpenLivePreset(livePresetId)}
                title={t('dashboard.gallery.liveSummary')}
              >
                <Activity className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('dashboard.gallery.liveSummary')}</span>
              </Button>
            ) : null}
          </div>

          <div className="sm:pl-14 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] text-slate-500 min-w-0">
            <span className="min-w-0 whitespace-normal break-words">
              {localizedAppDesc || t('dashboard.gallery.analysisPanel')}
            </span>
            <span className="text-slate-300 shrink-0" aria-hidden>
              ·
            </span>
            <span className="shrink-0 tabular-nums text-slate-600">
              {t('dashboard.gallery.pageCount', { count: app.sheets.length })}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-0 px-1.5 sm:px-3 border-t border-slate-100 overflow-x-auto">
          {(
            [
              ['sheets', 'dashboard.gallery.sheets', LayoutGrid],
              ['bookmarks', 'dashboard.gallery.bookmarks', Bookmark],
              ['stories', 'dashboard.gallery.stories', BookOpen],
            ] as const
          ).map(([id, labelKey, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'flex flex-1 sm:flex-none items-center justify-center gap-1.5 px-3 h-10 text-[13px] border-b-2 -mb-px transition-colors shrink-0',
                tab === id
                  ? 'border-slate-800 text-slate-900 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800',
              )}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {t(labelKey)}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-2 sm:px-3 py-2.5 sm:py-3">
        {tab === 'sheets' ? (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <div className="text-[13px] font-semibold text-slate-800 mr-auto">
                {t('dashboard.gallery.sheets')}
                <span className="ml-1.5 text-slate-400 font-normal tabular-nums">
                  ({sheets.length})
                </span>
              </div>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                <Input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={t('dashboard.gallery.searchSheet')}
                  className="h-8 w-[160px] pl-8 text-xs rounded-sm border-slate-200 shadow-none bg-white"
                />
              </div>
              {onCreateSheet ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1 text-xs rounded-sm shadow-none border-slate-200"
                  onClick={onCreateSheet}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t('dashboard.gallery.newSheet')}
                </Button>
              ) : null}
            </div>

            {/* Denser grid — hazır panel kartlarıyla aynı kolon yoğunluğu, sola yaslı */}
            <div className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2 sm:gap-2.5 justify-items-stretch w-full">
              {sheets.map((sheet) => {
                const fav = favKeys.has(sheetFavoriteKey(app.id, sheet.id));
                const loc = sheetLabel(sheet);
                const canOpen = Boolean(sheet.queryId);
                return (
                  <div
                    key={sheet.id}
                    className={cn(
                      'group corp-surface text-left overflow-hidden relative rounded-[2px] min-w-0',
                      canOpen ? CARD_LIFT : 'opacity-55',
                    )}
                  >
                    <div className="absolute top-1.5 right-1.5 z-10">
                      <SheetStarButton active={fav} onClick={() => toggleSheetFav(sheet)} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSheet(sheet)}
                      disabled={!canOpen}
                      className={cn(
                        'w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]/35 focus-visible:ring-offset-1',
                        canOpen ? 'cursor-pointer' : 'cursor-not-allowed',
                      )}
                    >
                      <SheetThumbPreview accent={accentKey} title={loc.name} />
                      <div className="px-2 py-1.5 bg-white border-t border-slate-100 min-h-[48px]">
                        <h3 className="text-[12px] font-semibold text-slate-900 leading-snug line-clamp-2 break-words tracking-tight">
                          {loc.name}
                        </h3>
                        <div className="mt-1 flex items-center gap-1.5 min-w-0">
                          {loc.subtitle ? (
                            <span className="text-[10px] text-slate-500 truncate">
                              {loc.subtitle}
                            </span>
                          ) : null}
                          {!canOpen ? (
                            <span className="text-[10px] text-amber-700 shrink-0">
                              {t('dashboard.gallery.noLinkedQuery')}
                            </span>
                          ) : sheet.queryId ? (
                            <span className="text-[9px] uppercase tracking-wide text-slate-400 tabular-nums shrink-0 ml-auto">
                              {sheet.queryId}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={onCreateSheet}
                disabled={!onCreateSheet}
                className={cn(
                  'corp-surface border-dashed border-slate-300 bg-slate-50/80 min-h-[124px] sm:min-h-[136px] flex flex-col items-center justify-center gap-1.5 p-2 text-slate-500 hover:text-slate-800 hover:bg-white rounded-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]/35 disabled:opacity-50 min-w-0',
                  onCreateSheet ? CARD_LIFT : '',
                )}
              >
                <span className="w-8 h-8 flex items-center justify-center rounded-sm border border-dashed border-slate-300 bg-white text-slate-500">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                <span className="text-[11px] font-semibold tracking-tight">
                  {t('dashboard.gallery.newSheet')}
                </span>
              </button>
            </div>
          </>
        ) : null}

        {tab === 'bookmarks' ? (
          bookmarkedSheets.length ? (
            <div className="space-y-2.5">
              <div className="text-[13px] font-semibold text-slate-800">
                {t('dashboard.gallery.favoriteSheets')}
                <span className="ml-1.5 text-slate-400 font-normal tabular-nums">
                  ({bookmarkedSheets.length})
                </span>
              </div>
              <div className="grid grid-cols-2 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-2 sm:gap-2.5 w-full">
                {bookmarkedSheets.map((sheet) => {
                  const loc = sheetLabel(sheet);
                  const canOpen = Boolean(sheet.queryId);
                  return (
                    <div
                      key={sheet.id}
                      className={cn(
                        'group corp-surface text-left overflow-hidden relative rounded-[2px] min-w-0',
                        canOpen ? CARD_LIFT : 'opacity-55',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenSheet(sheet)}
                        disabled={!canOpen}
                        className={cn(
                          'w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1e3a8a]/35 focus-visible:ring-offset-1',
                          canOpen ? 'cursor-pointer' : 'cursor-not-allowed',
                        )}
                      >
                        <SheetThumbPreview accent={accentKey} title={loc.name} />
                        <div className="px-2 py-1.5 bg-white border-t border-slate-100 min-h-[48px]">
                          <h3 className="text-[12px] font-semibold text-slate-900 leading-snug line-clamp-2 break-words tracking-tight flex items-start gap-1">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0 mt-0.5" />
                            <span>{loc.name}</span>
                          </h3>
                          <div className="mt-1 text-[10px] text-slate-500 truncate">
                            {loc.subtitle || sheet.queryId || 'Sheet'}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <EmptyPane
              title="Bookmarks"
              body="Sheet kartlarındaki yıldıza basarak favorilere ekleyin — burada listelenir."
            />
          )
        ) : null}

        {tab === 'stories' ? (
          <EmptyPane
            title="Stories"
            body="Sunum / hikâye görünümü — dashboard pin ile paylaşım."
          />
        ) : null}
      </div>
    </div>
  );
}

function EmptyPane({ title, body }: { title: string; body: string }) {
  return (
    <div className="corp-surface max-w-md mx-auto mt-10 px-6 py-12 text-center">
      <h2 className="text-base font-semibold text-slate-800">{title}</h2>
      <p className="text-sm text-slate-500 mt-2 leading-relaxed">{body}</p>
    </div>
  );
}

export default PreparedAppOverview;
