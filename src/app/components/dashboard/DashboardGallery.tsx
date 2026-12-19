import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Dashboard } from '@/types/dashboard';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  Activity,
  AppWindow,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  Briefcase,
  ClipboardList,
  Factory,
  FileBarChart2,
  LayoutDashboard,
  LayoutGrid,
  Package,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Star,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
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
import {
  buildErpDashboardGroups,
  erpGroupsForGallery,
  mergeLogoReports,
  type ErpDashboardGroup,
} from '@/lib/erp-dashboard-groups';
import type { DashboardPin } from '@/lib/dashboard-pins';
import {
  MIND_HUB_APPS,
  livePresetForApp,
  visibleMindHubApps,
  type MindHubApp,
  type MindHubSheet,
} from '@/lib/mind-hub-apps';
import {
  ACCOUNTING_REPORT_GROUP,
  ANALIZ_REPORT_GROUP,
  CUSTOM_REPORT_GROUP,
  EXECUTIVE_REPORT_GROUP,
  LOGO_CATEGORIES,
  LOGO_REPORTS,
  type LOGOReport,
} from '@/data/logo-reports';
import { exfinApi } from '@/lib/exfin-api';
import { filterReportsByPermissions, getCachedReportPermissions } from '@/lib/report-permissions';
import { useTenantCountry } from '@/hooks/useTenantCountry';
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

/** Personal + ERP kategori seçimi */
type NavId =
  | 'work'
  | 'favorites'
  | 'prepared'
  | `erp:${string}`;

const SUGGEST_LIMIT = 10;
const EXFIN_NAVY = '#1e3a8a';

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  TrendingUp,
  Users,
  Package,
  ShoppingCart,
  ShoppingBag,
  Wallet,
  BookOpen,
  Factory,
  ClipboardList,
  BarChart3,
  BadgePlus: Plus,
};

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

function resolveErpGroup(
  groups: ErpDashboardGroup[],
  catName: string,
  catId: string,
): ErpDashboardGroup | undefined {
  const byKey = groups.find((g) => g.key === catName || g.key === catId || g.name === catName);
  if (byKey) return byKey;
  if (catId === 'yonetici' || catName === 'Yönetici') {
    return groups.find((g) => g.isExecutive || g.key === EXECUTIVE_REPORT_GROUP.id);
  }
  if (catId === 'muhasebe' || catName === 'Muhasebe') {
    return groups.find((g) => g.isAccounting || g.key === ACCOUNTING_REPORT_GROUP.id);
  }
  return undefined;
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
  const { country } = useTenantCountry();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'favorite'>('recent');
  const [nav, setNav] = useState<NavId>('work');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [poolReports, setPoolReports] = useState<LOGOReport[]>([]);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await exfinApi.listQueries();
        if (cancelled) return;
        if (res.success && res.data?.data) {
          setPoolReports(
            res.data.data.map((q) => ({
              id: q.id,
              code: q.code || q.id,
              name: q.name,
              category: q.category || 'Havuz',
              table: q.table_name || '',
              description: q.description_tr || q.name,
              sqlTemplate: q.sql_template || '',
              parameters: q.parameters || [],
            })),
          );
        }
      } catch {
        if (!cancelled) setPoolReports([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const erpGroups = useMemo(() => {
    const perms = getCachedReportPermissions();
    const allowed = filterReportsByPermissions(poolReports, perms);
    const merged = mergeLogoReports(allowed);
    return erpGroupsForGallery(buildErpDashboardGroups(merged));
  }, [poolReports, country]);

  const filteredDashboards = dashboards
    .filter((d) => {
      const matchesSearch =
        !searchQuery ||
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSearch;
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

  const pickSuggestion = useCallback((item: SuggestItem) => {
    setSuggestOpen(false);
    setSearchQuery('');
    item.open();
  }, []);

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

  const personalItems: Array<{ id: NavId; label: string; Icon: LucideIcon; count?: number }> = [
    { id: 'work', label: 'Work', Icon: Briefcase },
    { id: 'favorites', label: 'Favoriler', Icon: Star, count: favoriteCount || undefined },
    {
      id: 'prepared',
      label: 'Hazır paneller',
      Icon: LayoutGrid,
      count: visibleMindHubApps(MIND_HUB_APPS).length || undefined,
    },
  ];

  const categoryNav = useMemo(() => {
    const items: Array<{
      id: NavId;
      label: string;
      Icon: LucideIcon;
      group?: ErpDashboardGroup;
      count?: number;
    }> = [];

    for (const cat of LOGO_CATEGORIES) {
      const group = resolveErpGroup(erpGroups, cat.name, cat.id);
      const Icon = CATEGORY_ICONS[cat.icon] || FileBarChart2;
      items.push({
        id: `erp:${cat.id}`,
        label: catalog.reportCategoryName(language, cat.name, cat.name),
        Icon,
        group,
        count: group?.reports.length,
      });
    }

    const analiz = erpGroups.find((g) => g.isAnaliz || g.key === ANALIZ_REPORT_GROUP.id);
    if (analiz) {
      items.push({
        id: `erp:${ANALIZ_REPORT_GROUP.id}`,
        label: catalog.erpGroupName(language, analiz.key, analiz.name),
        Icon: BarChart3,
        group: analiz,
        count: analiz.reports.length,
      });
    }

    const custom = erpGroups.find((g) => g.isCustom || g.key === CUSTOM_REPORT_GROUP.id);
    if (custom && custom.reports.length > 0) {
      items.push({
        id: `erp:${CUSTOM_REPORT_GROUP.id}`,
        label: catalog.erpGroupName(language, custom.key, custom.name),
        Icon: Plus,
        group: custom,
        count: custom.reports.length,
      });
    }

    return items;
  }, [erpGroups, catalog, language]);

  const focusErpKey = nav.startsWith('erp:') ? nav.slice(4) : null;
  const showPrepared =
    nav === 'work' || nav === 'favorites' || nav === 'prepared';
  const preparedSection =
    nav === 'favorites' ? 'favorites' : nav === 'prepared' ? 'prepared' : 'work';
  const showErp =
    showErpReports &&
    onOpenErpGroup &&
    (nav === 'work' || Boolean(focusErpKey));

  const contentTitle = useMemo(() => {
    if (nav === 'favorites') return 'Favoriler';
    if (nav === 'prepared') return 'Hazır paneller';
    if (focusErpKey) {
      const hit = categoryNav.find((c) => c.id === nav);
      return hit?.label || 'ERP raporları';
    }
    return 'Dashboard’larım';
  }, [nav, focusErpKey, categoryNav]);

  const selectNav = (id: NavId) => {
    setNav(id);
    contentRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderSearch = (opts?: { mobile?: boolean }) => (
    <div
      className="relative w-full"
      ref={opts?.mobile ? undefined : searchWrapRef}
    >
      <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none z-10" />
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
        className="h-8 pl-7 text-[12px] rounded-sm border-slate-200 w-full bg-white shadow-none"
      />
      {showSuggest ? (
        <div
          id="dashboard-search-suggest"
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 max-h-[min(50vh,280px)] overflow-auto rounded-sm border border-slate-200 bg-white shadow-md"
        >
          {suggestions.length === 0 ? (
            <div className="px-2.5 py-2 text-[11px] text-slate-500">Sonuç yok</div>
          ) : (
            suggestions.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                className={cn(
                  'w-full flex items-start gap-2 px-2 py-1.5 text-left transition-colors border-b border-slate-100 last:border-b-0',
                  idx === activeIdx ? 'bg-slate-100' : 'hover:bg-slate-50',
                )}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => pickSuggestion(item)}
              >
                <span className="mt-0.5">
                  <KindIcon kind={item.kind} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium text-slate-900 leading-snug truncate">
                    {item.title}
                  </span>
                  <span className="block text-[10px] text-slate-500 truncate mt-0.5">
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
  );

  const NavButton = ({
    id,
    label,
    Icon,
    count,
  }: {
    id: NavId;
    label: string;
    Icon: LucideIcon;
    count?: number;
  }) => {
    const active = nav === id;
    return (
      <button
        type="button"
        onClick={() => selectNav(id)}
        className={cn(
          'relative flex items-center gap-2 px-2 py-1.5 text-left text-[12px] rounded-sm transition-colors w-full',
          active
            ? 'bg-slate-100 text-slate-900 font-semibold'
            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
        )}
      >
        {active ? (
          <span
            className="absolute left-0 top-1 bottom-1 w-[2px] rounded-sm"
            style={{ backgroundColor: EXFIN_NAVY }}
            aria-hidden
          />
        ) : null}
        <Icon className={cn('w-3.5 h-3.5 shrink-0', active ? 'text-[#1e3a8a]' : 'text-slate-400')} />
        <span className="min-w-0 truncate flex-1">{label}</span>
        {typeof count === 'number' && count > 0 ? (
          <span className="text-[10px] text-slate-400 tabular-nums">{count}</span>
        ) : null}
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 corp-page">
      {/* Sol rail — masaüstü: üstten alta tam yükseklik; arama + kategoriler */}
      <aside
        className="hidden md:flex w-[200px] lg:w-[220px] shrink-0 flex-col border-r border-slate-200 bg-[#f1f5f9] min-h-0"
        aria-label="Kategoriler"
      >
        <div className="shrink-0 px-2.5 pt-2.5 pb-2 border-b border-slate-200/80 space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 px-0.5">
            Ara
          </div>
          {renderSearch()}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-1.5 py-2 space-y-3 [scrollbar-width:thin]">
          <div>
            <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Personal
            </div>
            <div className="flex flex-col gap-0.5">
              {personalItems.map((item) => (
                <NavButton key={item.id} {...item} />
              ))}
            </div>
          </div>

          {showErpReports ? (
            <div>
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                Kategoriler
              </div>
              <div className="flex flex-col gap-0.5">
                {categoryNav.map((item) => (
                  <NavButton
                    key={item.id}
                    id={item.id}
                    label={item.label}
                    Icon={item.Icon}
                    count={item.count}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-slate-200 px-2.5 py-2">
          <Button
            onClick={onCreateNew}
            size="sm"
            className="h-8 w-full gap-1.5 rounded-sm text-[12px] bg-[#1e3a8a] hover:bg-[#1e3a8a]/90"
          >
            <Plus className="w-3.5 h-3.5" />
            Yeni panel
          </Button>
        </div>
      </aside>

      {/* Sağ içerik — üst araç çubuğu + altta dolan grid */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        <div className="corp-header shrink-0 pl-1.5 pr-2.5 sm:pr-3 py-1.5 sm:py-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="min-w-0 mr-auto">
              <h1 className="text-[14px] sm:text-[15px] font-semibold text-slate-900 tracking-tight truncate leading-tight">
                {contentTitle}
              </h1>
              <p className="text-[11px] text-slate-500 tabular-nums leading-tight mt-0.5">
                {dashboards.length} panel
                {favoriteCount > 0 ? ` · ${favoriteCount} favori` : ''}
                {erpGroups.length > 0 ? ` · ${erpGroups.length} kategori` : ''}
              </p>
            </div>

            {/* Mobil: arama üstte (masaüstünde solda) */}
            <div className="w-full md:hidden order-last">{renderSearch({ mobile: true })}</div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
                <SelectTrigger
                  className="h-8 w-[9.5rem] min-w-0 text-[12px] rounded-sm border-slate-200 gap-1 [&>span]:truncate hidden sm:flex"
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
                className="h-8 w-8 p-0 sm:w-auto sm:px-2.5 sm:gap-1.5 rounded-sm shrink-0 md:hidden"
                aria-label="Yeni panel"
                title="Yeni panel"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Yeni</span>
              </Button>
            </div>
          </div>

          {/* Mobil kategori şeridi */}
          {showErpReports ? (
            <div className="md:hidden flex gap-1 overflow-x-auto pt-2 pb-0.5 [scrollbar-width:none]">
              {[...personalItems, ...categoryNav.slice(0, 8)].map((item) => {
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectNav(item.id)}
                    className={cn(
                      'shrink-0 px-2 py-1 text-[11px] rounded-sm border transition-colors',
                      active
                        ? 'border-[#1e3a8a] bg-[#1e3a8a]/[0.08] text-[#1e3a8a] font-semibold'
                        : 'border-slate-200 text-slate-600 bg-white',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div ref={contentRef} className="flex-1 min-h-0 overflow-y-auto py-2 pr-2 pl-1.5 sm:py-2.5 sm:pr-2.5 sm:pl-1.5">
          <div className="w-full min-h-full flex flex-col gap-3 pb-6">
            {showPrepared && onOpenPreparedApp ? (
              <PreparedPanelsHub
                dashboards={filteredDashboards}
                searchQuery={searchQuery}
                section={preparedSection}
                onOpenApp={onOpenPreparedApp}
                onOpenDashboard={onSelectDashboard}
                onOpenSheet={onOpenPreparedSheet}
                onCreateNew={onCreateNew}
                onToggleDashboardFavorite={onToggleFavorite}
              />
            ) : null}

            {showErp ? (
              <ErpReportsGallerySection
                onOpenGroup={onOpenErpGroup!}
                onOpenPin={onOpenErpPin}
                onBrowseAllReports={onBrowseErpReports}
                focusCategoryId={focusErpKey}
                hideQuickFilters={Boolean(focusErpKey)}
                groupsOverride={erpGroups}
              />
            ) : null}

            {/* Alt dolgu — içerik az olsa bile alt alan boş kalmasın hissi */}
            <div className="mt-auto pt-4 border-t border-slate-200/80">
              <p className="text-[10px] text-slate-400 tabular-nums">
                EXFIN Insight · {contentTitle}
                {searchQuery ? ` · “${searchQuery}”` : ''}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
