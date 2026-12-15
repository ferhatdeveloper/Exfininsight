import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Dashboard } from '@/types/dashboard';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  Activity,
  AppWindow,
  ArrowUpDown,
  FileBarChart2,
  Filter,
  LayoutDashboard,
  Plus,
  Search,
} from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import { ErpReportsGallerySection } from './ErpReportsGallerySection';
import { PreparedPanelsHub } from './PreparedPanelsHub';
import type { ErpDashboardGroup } from '@/lib/erp-dashboard-groups';
import type { DashboardPin } from '@/lib/dashboard-pins';
import {
  MIND_HUB_APPS,
  livePresetForApp,
  visibleMindHubApps,
  type MindHubApp,
  type MindHubSheet,
} from '@/lib/mind-hub-apps';
import { LOGO_REPORTS, type LOGOReport } from '@/data/logo-reports';
import { useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

interface DashboardGalleryProps {
  dashboards: Dashboard[];
  onSelectDashboard: (dashboard: Dashboard) => void;
  onCreateNew: () => void;
  onDeleteDashboard: (dashboardId: string) => void;
  onToggleFavorite: (dashboardId: string) => void;
  onDuplicateDashboard: (dashboardId: string) => void;
  onRefresh?: () => void;
  onOpenOperational?: () => void;
  onOpenErpGroup?: (group: ErpDashboardGroup) => void;
  onOpenErpPin?: (pin: DashboardPin) => void;
  onOpenErpReport?: (report: LOGOReport) => void;
  onBrowseErpReports?: () => void;
  onOpenPreparedApp?: (app: MindHubApp) => void;
  onOpenPreparedSheet?: (app: MindHubApp, sheet: MindHubSheet) => void;
  onOpenLivePreset?: (presetId: string) => void;
  /** Favoriler / son açılanlar gibi kısıtlı listelerde ERP bölümünü gizle */
  showErpReports?: boolean;
}

type SuggestKind = 'dashboard' | 'panel' | 'sheet' | 'report' | 'live';

type SuggestItem = {
  key: string;
  kind: SuggestKind;
  title: string;
  subtitle?: string;
  score: number;
  open: () => void;
};

const SUGGEST_LIMIT = 10;

function norm(s: string): string {
  return s.trim().toLocaleLowerCase('tr');
}

function matchScore(haystack: string, needle: string): number {
  const h = norm(haystack);
  const n = needle;
  if (!n || !h) return 0;
  if (h === n) return 100;
  if (h.startsWith(n)) return 85;
  if (h.split(/[\s/·\-_|]+/).some((w) => w.startsWith(n))) return 70;
  if (h.includes(n)) return 50;
  return 0;
}

function kindLabel(kind: SuggestKind): string {
  if (kind === 'dashboard') return 'Kayıtlı panel';
  if (kind === 'panel') return 'Hazır panel';
  if (kind === 'sheet') return 'Mind sheet';
  if (kind === 'live') return 'Canlı panel';
  return 'ERP rapor';
}

function KindIcon({ kind }: { kind: SuggestKind }) {
  if (kind === 'dashboard') return <LayoutDashboard className="w-3.5 h-3.5 shrink-0 text-slate-500" />;
  if (kind === 'panel') return <AppWindow className="w-3.5 h-3.5 shrink-0 text-slate-500" />;
  if (kind === 'live') return <Activity className="w-3.5 h-3.5 shrink-0 text-slate-500" />;
  return <FileBarChart2 className="w-3.5 h-3.5 shrink-0 text-slate-500" />;
}

export function DashboardGallery({
  dashboards,
  onSelectDashboard,
  onCreateNew,
  onDeleteDashboard: _onDeleteDashboard,
  onToggleFavorite,
  onDuplicateDashboard: _onDuplicateDashboard,
  onOpenOperational,
  onOpenErpGroup,
  onOpenErpPin,
  onOpenErpReport,
  onBrowseErpReports,
  onOpenPreparedApp,
  onOpenPreparedSheet,
  onOpenLivePreset,
  showErpReports = true,
}: DashboardGalleryProps) {
  const { language, catalog } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'favorite'>('recent');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const filteredDashboards = dashboards
    .filter((d) => {
      const matchesSearch =
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = filterCategory === 'all' || d.category === filterCategory;
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === 'favorite') {
        return (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      const bTime =
        b.updatedAt instanceof Date
          ? b.updatedAt.getTime()
          : new Date(b.updatedAt as unknown as string).getTime();
      const aTime =
        a.updatedAt instanceof Date
          ? a.updatedAt.getTime()
          : new Date(a.updatedAt as unknown as string).getTime();
      return bTime - aTime;
    });

  const favoriteCount = dashboards.filter((d) => d.isFavorite).length;

  const suggestions = useMemo(() => {
    const q = norm(searchQuery);
    if (q.length < 1) return [] as SuggestItem[];

    const items: SuggestItem[] = [];

    for (const d of dashboards) {
      const title = catalog.templateName(language, d.id, d.name) || d.name;
      const desc = catalog.templateDescription(language, d.id, d.description) || d.description;
      const score = Math.max(matchScore(title, q), matchScore(desc || '', q), matchScore(d.name, q));
      if (score <= 0) continue;
      items.push({
        key: `dash:${d.id}`,
        kind: 'dashboard',
        title,
        subtitle: desc || undefined,
        score: score + 8,
        open: () => onSelectDashboard(d),
      });
    }

    for (const app of visibleMindHubApps(MIND_HUB_APPS)) {
      const title = catalog.mindAppName(language, app.id, app.name);
      const desc = catalog.mindAppDescription(language, app.id, app.description || '');
      const score = Math.max(matchScore(title, q), matchScore(desc || '', q), matchScore(app.name, q));
      if (score > 0 && onOpenPreparedApp) {
        items.push({
          key: `app:${app.id}`,
          kind: 'panel',
          title,
          subtitle: desc || undefined,
          score: score + 6,
          open: () => onOpenPreparedApp(app),
        });
      }

      const presetId = livePresetForApp(app.id);
      if (presetId && onOpenLivePreset) {
        const liveTitle = catalog.panelName(language, presetId, title);
        const liveScore = Math.max(matchScore(liveTitle, q), matchScore(`${title} canlı`, q));
        if (liveScore > 0) {
          items.push({
            key: `live:${presetId}`,
            kind: 'live',
            title: liveTitle,
            subtitle: 'Canlı panel',
            score: liveScore + 4,
            open: () => onOpenLivePreset(presetId),
          });
        }
      }

      if (onOpenPreparedSheet) {
        for (const sheet of app.sheets) {
          const sheetTitle = catalog.mindSheetName(language, sheet.id, sheet.name);
          const sheetSub = sheet.subtitle
            ? catalog.mindSheetSubtitle(language, sheet.id, sheet.subtitle)
            : undefined;
          const sheetScore = Math.max(
            matchScore(sheetTitle, q),
            matchScore(sheetSub || '', q),
            matchScore(sheet.name, q),
            matchScore(sheet.queryId || '', q),
          );
          if (sheetScore <= 0) continue;
          items.push({
            key: `sheet:${app.id}:${sheet.id}`,
            kind: 'sheet',
            title: sheetTitle,
            subtitle: sheetSub || title,
            score: sheetScore + 5,
            open: () => onOpenPreparedSheet(app, sheet),
          });
        }
      }
    }

    if (onOpenErpReport || onOpenErpPin) {
      for (const report of LOGO_REPORTS) {
        const title = catalog.reportName(language, report.id, report.name);
        const desc = catalog.reportDescription(language, report.id, report.description);
        const score = Math.max(
          matchScore(title, q),
          matchScore(desc || '', q),
          matchScore(report.name, q),
          matchScore(report.code || '', q),
          matchScore(report.id, q),
        );
        if (score <= 0) continue;
        items.push({
          key: `report:${report.id}`,
          kind: 'report',
          title,
          subtitle: report.category || desc || undefined,
          score,
          open: () => {
            if (onOpenErpReport) onOpenErpReport(report);
            else if (onOpenErpPin) {
              onOpenErpPin({
                queryId: report.id,
                name: title,
                category: report.category,
                description: desc || report.description,
                kind: 'table',
                addedAt: new Date().toISOString(),
              });
            }
          },
        });
      }
    }

    items.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'tr'));
    const seen = new Set<string>();
    const unique: SuggestItem[] = [];
    for (const item of items) {
      if (seen.has(item.key)) continue;
      seen.add(item.key);
      unique.push(item);
      if (unique.length >= SUGGEST_LIMIT) break;
    }
    return unique;
  }, [
    searchQuery,
    dashboards,
    catalog,
    language,
    onSelectDashboard,
    onOpenPreparedApp,
    onOpenPreparedSheet,
    onOpenLivePreset,
    onOpenErpReport,
    onOpenErpPin,
  ]);

  useEffect(() => {
    setActiveIdx(0);
  }, [searchQuery, suggestions.length]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!searchWrapRef.current?.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const pickSuggestion = useCallback(
    (item: SuggestItem) => {
      setSuggestOpen(false);
      setSearchQuery('');
      item.open();
    },
    [],
  );

  const onSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setSuggestOpen(false);
      return;
    }
    if (!suggestOpen || suggestions.length === 0) {
      if (e.key === 'Enter' && suggestions.length > 0) {
        e.preventDefault();
        pickSuggestion(suggestions[0]);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const item = suggestions[activeIdx] ?? suggestions[0];
      if (item) pickSuggestion(item);
    }
  };

  const showSuggest = suggestOpen && norm(searchQuery).length >= 1;

  return (
    <div className="flex flex-col h-full corp-page">
      <div className="corp-header px-3 sm:px-4 py-2 sm:py-2.5 space-y-2">
        {/* Satır 1: yalnızca başlık + meta */}
        <div className="min-w-0">
          <h1 className="text-[15px] sm:text-base font-semibold text-slate-900 tracking-tight truncate leading-tight">
            Dashboard&apos;larım
          </h1>
          <p className="text-[11px] text-slate-500 tabular-nums leading-tight mt-0.5">
            {dashboards.length} panel
            {favoriteCount > 0 ? ` · ${favoriteCount} favori` : ''}
          </p>
        </div>

        {/* Satır 2: [Ara flex-1] [filtreler] [Canlı panel] [+ Yeni] */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2 min-w-0">
          <div className="relative w-full lg:flex-1 min-w-0" ref={searchWrapRef}>
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none z-10" />
            <Input
              placeholder="Ara…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSuggestOpen(true);
              }}
              onFocus={() => setSuggestOpen(true)}
              onKeyDown={onSearchKeyDown}
              role="combobox"
              aria-expanded={showSuggest}
              aria-autocomplete="list"
              aria-controls="dashboard-search-suggest"
              className="h-9 sm:h-8 pl-8 text-sm rounded-sm border-slate-200 w-full"
            />
            {showSuggest ? (
              <div
                id="dashboard-search-suggest"
                role="listbox"
                className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 max-h-[min(60vh,320px)] overflow-auto rounded-sm border border-slate-200 bg-white shadow-md"
              >
                {suggestions.length === 0 ? (
                  <div className="px-3 py-2.5 text-[12px] text-slate-500">Sonuç yok</div>
                ) : (
                  suggestions.map((item, idx) => (
                    <button
                      key={item.key}
                      type="button"
                      role="option"
                      aria-selected={idx === activeIdx}
                      className={cn(
                        'w-full flex items-start gap-2 px-2.5 py-2 text-left transition-colors border-b border-slate-100 last:border-b-0',
                        idx === activeIdx ? 'bg-slate-100' : 'hover:bg-slate-50',
                      )}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => pickSuggestion(item)}
                    >
                      <span className="mt-0.5">
                        <KindIcon kind={item.kind} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-medium text-slate-900 leading-snug truncate">
                          {item.title}
                        </span>
                        <span className="block text-[11px] text-slate-500 truncate mt-0.5">
                          {kindLabel(item.kind)}
                          {item.subtitle ? ` · ${item.subtitle}` : ''}
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 lg:shrink-0 w-full lg:w-auto">
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger
                className="h-8 flex-1 lg:flex-none lg:w-[11.5rem] min-w-0 text-sm rounded-sm border-slate-200 gap-1.5 [&>span]:truncate"
                aria-label="Kategori filtresi"
              >
                <Filter className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                <SelectValue placeholder="Kategori" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm kategoriler</SelectItem>
                <SelectItem value="sales">Satış</SelectItem>
                <SelectItem value="inventory">Stok</SelectItem>
                <SelectItem value="finance">Finans</SelectItem>
                <SelectItem value="customer">Müşteri</SelectItem>
                <SelectItem value="custom">Özel</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
              <SelectTrigger
                className="h-8 flex-1 lg:flex-none lg:w-[10.5rem] min-w-0 text-sm rounded-sm border-slate-200 gap-1.5 [&>span]:truncate"
                aria-label="Sıralama"
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                <SelectValue placeholder="Sırala" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Son güncelleme</SelectItem>
                <SelectItem value="name">İsim</SelectItem>
                <SelectItem value="favorite">Favoriler</SelectItem>
              </SelectContent>
            </Select>

            {onOpenOperational ? (
              <Button
                onClick={onOpenOperational}
                variant="outline"
                size="sm"
                className="h-8 w-8 p-0 xl:w-auto xl:px-2.5 xl:gap-1.5 rounded-sm border-slate-300 text-slate-700 shrink-0"
                aria-label="Canlı panel"
                title="Canlı panel"
              >
                <Activity className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Canlı panel</span>
              </Button>
            ) : null}
            <Button
              onClick={onCreateNew}
              size="sm"
              className="h-8 w-8 p-0 sm:w-auto sm:px-2.5 sm:gap-1.5 rounded-sm shrink-0"
              aria-label="Yeni panel"
              title="Yeni panel"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Yeni</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-4">
        {onOpenPreparedApp ? (
          <PreparedPanelsHub
            dashboards={filteredDashboards}
            searchQuery={searchQuery}
            onOpenApp={onOpenPreparedApp}
            onOpenDashboard={onSelectDashboard}
            onOpenSheet={onOpenPreparedSheet}
            onCreateNew={onCreateNew}
            onToggleDashboardFavorite={onToggleFavorite}
          />
        ) : null}

        {showErpReports && onOpenErpGroup ? (
          <ErpReportsGallerySection
            onOpenGroup={onOpenErpGroup}
            onOpenPin={onOpenErpPin}
            onBrowseAllReports={onBrowseErpReports}
          />
        ) : null}
      </div>
    </div>
  );
}
