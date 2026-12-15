/**
 * Hazır panel overview — Sheets grid (corp flat) + sheet favorileri.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bookmark,
  BookOpen,
  FileSpreadsheet,
  LayoutGrid,
  Plus,
  Search,
  Star,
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
  { bar: string; tint: string; text: string }
> = {
  debt: { bar: 'bg-rose-700', tint: 'bg-rose-50', text: 'text-rose-900' },
  finance: { bar: 'bg-slate-700', tint: 'bg-slate-100', text: 'text-slate-800' },
  inventory: { bar: 'bg-teal-700', tint: 'bg-teal-50', text: 'text-teal-900' },
  cash: { bar: 'bg-emerald-700', tint: 'bg-emerald-50', text: 'text-emerald-900' },
  sales: { bar: 'bg-blue-800', tint: 'bg-blue-50', text: 'text-blue-900' },
  collection: { bar: 'bg-amber-700', tint: 'bg-amber-50', text: 'text-amber-900' },
  default: { bar: 'bg-slate-600', tint: 'bg-slate-100', text: 'text-slate-800' },
};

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
        'h-7 w-7 inline-flex items-center justify-center rounded-sm transition-colors z-10',
        active
          ? 'text-amber-500 hover:bg-amber-50'
          : 'text-slate-300 hover:text-amber-500 hover:bg-white/80',
      )}
    >
      <Star className={cn('w-3.5 h-3.5', active && 'fill-amber-400 text-amber-400')} />
    </button>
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

  const accent = ACCENT[app.accent || 'default'];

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

      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {tab === 'sheets' ? (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-3">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {sheets.map((sheet) => {
                const fav = favKeys.has(sheetFavoriteKey(app.id, sheet.id));
                const loc = sheetLabel(sheet);
                return (
                  <div
                    key={sheet.id}
                    className={cn(
                      'corp-surface text-left overflow-hidden transition-colors relative',
                      sheet.queryId
                        ? 'hover:border-slate-400'
                        : 'opacity-55',
                    )}
                  >
                    <div className="absolute top-2 right-2 z-10">
                      <SheetStarButton active={fav} onClick={() => toggleSheetFav(sheet)} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSheet(sheet)}
                      disabled={!sheet.queryId}
                      className={cn(
                        'w-full text-left',
                        sheet.queryId ? 'cursor-pointer' : 'cursor-not-allowed',
                      )}
                    >
                      <div className={cn('h-1 w-full', accent.bar)} />
                      <div className="h-[100px] bg-slate-50 border-b border-slate-100 relative p-3">
                        <div className="absolute inset-3 border border-slate-200 bg-white">
                          <div className="h-2 border-b border-slate-100 bg-slate-50" />
                          <div className="p-2 space-y-1.5">
                            <div className="h-1.5 w-2/3 bg-slate-100" />
                            <div className="h-1.5 w-full bg-slate-100" />
                            <div className="h-1.5 w-4/5 bg-slate-100" />
                            <div className="flex gap-1 pt-1">
                              <div className={cn('h-6 flex-1 opacity-80', accent.tint)} />
                              <div className="h-6 w-8 bg-slate-100" />
                            </div>
                          </div>
                        </div>
                        <FileSpreadsheet className="absolute bottom-4 right-4 w-4 h-4 text-slate-300" />
                      </div>
                      <div className="px-3 py-2.5 pr-8">
                        <div className="text-[13px] font-semibold text-slate-900 whitespace-normal break-words leading-snug flex items-start gap-1.5">
                          {fav ? (
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0 mt-0.5" />
                          ) : null}
                          <span>{loc.name}</span>
                        </div>
                        {loc.subtitle ? (
                          <div className="text-[11px] text-slate-500 mt-0.5 whitespace-normal break-words">
                            {loc.subtitle}
                          </div>
                        ) : null}
                        {!sheet.queryId ? (
                          <div className="text-[11px] text-amber-700 mt-1">
                            {t('dashboard.gallery.noLinkedQuery')}
                          </div>
                        ) : (
                          <div className="text-[10px] uppercase tracking-wide text-slate-400 mt-1.5">
                            {sheet.queryId}
                          </div>
                        )}
                      </div>
                    </button>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={onCreateSheet}
                disabled={!onCreateSheet}
                className="corp-surface border-dashed border-slate-300 bg-slate-50/70 min-h-[168px] flex flex-col items-center justify-center gap-2 text-slate-500 hover:border-slate-400 hover:bg-white hover:text-slate-800 transition-colors disabled:opacity-50"
              >
                <span className="w-10 h-10 flex items-center justify-center border border-dashed border-slate-300 bg-white">
                  <Plus className="w-5 h-5" />
                </span>
                <span className="text-[13px] font-semibold">{t('dashboard.gallery.newSheet')}</span>
              </button>
            </div>
          </>
        ) : null}

        {tab === 'bookmarks' ? (
          bookmarkedSheets.length ? (
            <div className="space-y-3">
              <div className="text-[13px] font-semibold text-slate-800">
                {t('dashboard.gallery.favoriteSheets')}
                <span className="ml-1.5 text-slate-400 font-normal tabular-nums">
                  ({bookmarkedSheets.length})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {bookmarkedSheets.map((sheet) => {
                  const loc = sheetLabel(sheet);
                  return (
                  <button
                    key={sheet.id}
                    type="button"
                    onClick={() => onOpenSheet(sheet)}
                    disabled={!sheet.queryId}
                    className="corp-surface text-left px-3 py-2.5 flex items-start gap-2 hover:border-slate-400 transition-colors disabled:opacity-50"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-slate-900 truncate">
                        {loc.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {loc.subtitle || sheet.queryId || 'Sheet'}
                      </div>
                    </div>
                  </button>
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
