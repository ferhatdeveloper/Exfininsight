/**
 * Qlik Sense benzeri analiz sheet’i:
 * alanlar (boyut/ölçü) · filtre panelleri · seçim çubuğu · KPI · grafik · opsiyonel tablo.
 * RetailEX InteractiveReportExplorer + DevEx kolon görünürlüğü kalıbı.
 */

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Columns3,
  Database,
  Eraser,
  Gauge,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GripVertical,
  Layers,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Settings2,
  Table2,
  TrendingUp,
  X,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import { CHART_PALETTE, formatCompact, formatMoney } from '@/lib/report-chart-infer';
import {
  aggregateSheet,
  applySelections,
  classifyFields,
  fieldValueStates,
  humanLabel,
  isMoneyFieldId,
  isSummableKpiId,
  kpiTotals,
  loadSheetConfig,
  resolveKpiMeasures,
  saveSheetConfig,
  SELECTION_COLORS,
  toggleSelection,
  type ChartKind,
  type SheetConfig,
  type ViewMode,
} from '@/lib/qlik-sheet-model';
import { buildReportTableColumns } from '@/lib/report-table-columns';
import { ChartViewPicker } from './ChartViewPicker';
import {
  CHART_AGG_CAP,
  ChartCategoryBrush,
  chartBrushBottomMargin,
  chartNeedsCategoryBrush,
} from './ChartCategoryBrush';
import { FieldsEditToggle } from './FieldsEditToggle';
import { ReportGridLayout } from './ReportGridLayout';
import type { ReportGridItem } from '@/lib/report-grid-layout';
import {
  ReportFilterChrome,
  ReportMobileFilterTrigger,
} from './ReportMobileFilters';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/app/components/ui/sheet';
import { useI18n } from '@/i18n';

/** Filtre paneline eklenebilecek alan üst sınırı */
const MAX_FILTER_FIELDS = 8;
/** Grafikte aynı anda gösterilebilecek ölçü */
const MAX_CHART_MEASURES = 3;
/** KPI kartı üst sınırı */
const MAX_KPI_FIELDS = 8;

/** Split: grafik üstte, tablo altta — KPI yüksekliği tam değer görünsün */
const QLIK_SPLIT_LAYOUT: ReportGridItem[] = [
  { i: 'kpi', x: 0, y: 0, w: 12, h: 4, minW: 4, minH: 3 },
  { i: 'chart', x: 0, y: 4, w: 12, h: 5, minW: 4, minH: 3 },
  { i: 'table', x: 0, y: 9, w: 12, h: 8, minW: 4, minH: 5 },
];

const QLIK_CHART_LAYOUT: ReportGridItem[] = [
  { i: 'kpi', x: 0, y: 0, w: 12, h: 4, minW: 4, minH: 3 },
  { i: 'chart', x: 0, y: 4, w: 12, h: 8, minW: 4, minH: 4 },
];

const QLIK_TABLE_LAYOUT: ReportGridItem[] = [
  { i: 'kpi', x: 0, y: 0, w: 12, h: 4, minW: 4, minH: 3 },
  { i: 'table', x: 0, y: 4, w: 12, h: 10, minW: 4, minH: 6 },
];

type Props = {
  reportId: string;
  reportName?: string;
  rows: Record<string, unknown>[];
  columns?: string[];
  loading?: boolean;
};

function tipFmt(value: number, name: string, language = 'tr') {
  const money = /(tutar|ciro|bakiye|borc|borç|alacak|kar|kâr|deger|değer|net|total)/i.test(name);
  return [money ? formatMoney(value) : formatCompact(value), humanLabel(name, language)];
}

/** Multi-select filtre paneli — accordion + sürükle/↑↓ sıra + arama */
function QlikFilterPane({
  fieldId,
  label,
  rows,
  selections,
  onToggle,
  collapsed,
  onToggleCollapsed,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
}: {
  fieldId: string;
  label: string;
  rows: Record<string, unknown>[];
  selections: Record<string, string[]>;
  onToggle: (val: string) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const { tf } = useI18n();
  const [q, setQ] = useState('');
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: fieldId,
  });
  const states = fieldValueStates(rows, fieldId, selections);
  const selectedCount = selections[fieldId]?.length ?? 0;
  const values = Array.from(states.entries())
    .filter(([val]) => !q.trim() || val.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => {
      const order = { selected: 0, possible: 1, alternative: 2, excluded: 3 };
      return order[a[1]] - order[b[1]] || a[0].localeCompare(b[0], 'tr');
    });

  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.72 : undefined,
    zIndex: isDragging ? 2 : undefined,
    position: 'relative',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="border-b border-slate-100 last:border-b-0 bg-white"
    >
      <div className="flex items-center gap-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 px-1 py-1 bg-slate-50 border-b border-slate-100">
        <button
          type="button"
          className="shrink-0 inline-flex h-7 w-7 items-center justify-center text-slate-400 hover:text-slate-700 cursor-grab active:cursor-grabbing touch-none"
          aria-label={tf('sheets.reorderFilter', 'Filtre sırasını değiştir')}
          title={tf('sheets.reorderFilter', 'Filtre sırasını değiştir')}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="w-3.5 h-3.5" aria-hidden />
        </button>
        <button
          type="button"
          className="min-w-0 flex-1 flex items-center gap-1 text-left px-0.5 py-1 hover:text-slate-800"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          title={
            collapsed
              ? tf('sheets.expandFilter', 'Genişlet')
              : tf('sheets.collapseFilter', 'Daralt')
          }
        >
          {collapsed ? (
            <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden />
          )}
          <span className="min-w-0 whitespace-normal break-words leading-snug">{label}</span>
          {selectedCount ? (
            <span className="shrink-0 font-normal normal-case text-slate-400 ml-auto">
              {selectedCount}
            </span>
          ) : null}
        </button>
        <div className="flex items-center shrink-0">
          <button
            type="button"
            className="inline-flex h-7 w-6 items-center justify-center text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:pointer-events-none"
            disabled={!canMoveUp}
            onClick={onMoveUp}
            aria-label={tf('sheets.moveFilterUp', 'Yukarı taşı')}
            title={tf('sheets.moveFilterUp', 'Yukarı taşı')}
          >
            <ChevronUp className="w-3.5 h-3.5" aria-hidden />
          </button>
          <button
            type="button"
            className="inline-flex h-7 w-6 items-center justify-center text-slate-400 hover:text-slate-700 disabled:opacity-30 disabled:pointer-events-none"
            disabled={!canMoveDown}
            onClick={onMoveDown}
            aria-label={tf('sheets.moveFilterDown', 'Aşağı taşı')}
            title={tf('sheets.moveFilterDown', 'Aşağı taşı')}
          >
            <ChevronDown className="w-3.5 h-3.5" aria-hidden />
          </button>
        </div>
      </div>
      {!collapsed ? (
        <>
          <div className="px-2 pt-1.5 pb-1">
            <input
              className="w-full h-7 px-2 text-xs border border-slate-200 rounded-sm bg-white"
              placeholder={tf('sheets.search', 'Ara…')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="max-h-64 overflow-y-auto overflow-x-auto py-0.5 pb-2">
            {values.map(([val, state]) => (
              <button
                key={val}
                type="button"
                disabled={state === 'excluded'}
                onClick={() => onToggle(val)}
                className={`w-full min-w-max text-left text-[12px] px-2.5 py-1.5 border-l-2 whitespace-nowrap font-mono tabular-nums leading-snug rounded-none ${SELECTION_COLORS[state]}`}
              >
                {state === 'selected' ? '✓ ' : ''}
                {val}
              </button>
            ))}
            {!values.length ? (
              <p className="text-xs text-slate-400 px-2.5 py-2">
                {tf('sheets.noMatchingValues', 'Eşleşen değer yok')}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function QlikStyleSheet({ reportId, reportName, rows, columns, loading }: Props) {
  const { language, catalog, tf } = useI18n();
  const displayName = catalog.reportName(language, reportId, reportName || reportId);
  const hl = (key: string) => humanLabel(key, language);
  const tip = (value: number, name: string) => tipFmt(value, name, language);

  const fields = useMemo(() => {
    const fromRows = classifyFields(rows, language);
    if (fromRows.length) return fromRows;
    return (columns || []).map((id) => ({
      id,
      label: humanLabel(id, language),
      kind: 'dimension' as const,
    }));
  }, [rows, columns, language]);

  /** Alan kimlikleri — satır yenilenince config sıfırlanmasın */
  const fieldsSignature = useMemo(
    () => fields.map((f) => `${f.id}:${f.kind}`).join('|'),
    [fields],
  );

  const [cfg, setCfg] = useState<SheetConfig>(() => loadSheetConfig(reportId, fields));
  /** Alan düzenleme Aktif iken alan paneli; Pasif’te kapalı kalır */
  const [assetsOpen, setAssetsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showColPicker, setShowColPicker] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  /** Alanlar paneli arama — boyut / ölçü / filtre listesi */
  const [fieldQuery, setFieldQuery] = useState('');

  const filterDndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
  );

  const onFilterDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setCfg((c) => {
      const from = c.filterFields.indexOf(String(active.id));
      const to = c.filterFields.indexOf(String(over.id));
      if (from < 0 || to < 0) return c;
      return { ...c, filterFields: arrayMove(c.filterFields, from, to) };
    });
  };

  const moveFilterField = (fieldId: string, dir: -1 | 1) => {
    setCfg((c) => {
      const from = c.filterFields.indexOf(fieldId);
      if (from < 0) return c;
      const to = from + dir;
      if (to < 0 || to >= c.filterFields.length) return c;
      return { ...c, filterFields: arrayMove(c.filterFields, from, to) };
    });
  };

  const toggleFilterCollapsed = (fieldId: string) => {
    setCfg((c) => {
      const collapsed = { ...(c.filterCollapsed || {}) };
      collapsed[fieldId] = !collapsed[fieldId];
      return { ...c, filterCollapsed: collapsed };
    });
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Rapor veya alan şeması değişince tercihleri yükle
  useEffect(() => {
    setCfg(loadSheetConfig(reportId, fields));
    setHydrated(true);
    // fieldsSignature değişince yeterli; fields içerik için loadSheetConfig’e gider
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportId, fieldsSignature]);

  useEffect(() => {
    if (!hydrated) return;
    saveSheetConfig(reportId, cfg);
  }, [reportId, cfg, hydrated]);

  const patch = (partial: Partial<SheetConfig>) => setCfg((c) => ({ ...c, ...partial }));

  const setFieldsEditActive = (active: boolean) => {
    patch({ fieldsEditActive: active });
    if (active) {
      setAssetsOpen(true);
    } else {
      setAssetsOpen(false);
      setShowColPicker(false);
    }
  };

  const filteredRows = useMemo(
    () => applySelections(rows, cfg.selections),
    [rows, cfg.selections],
  );

  const dimId = cfg.dimensions[0];
  const chartPoints = useMemo(
    () =>
      aggregateSheet(
        filteredRows,
        dimId,
        cfg.aggMode === 'count' ? [] : cfg.measures,
        cfg.aggMode,
        CHART_AGG_CAP,
      ),
    [filteredRows, dimId, cfg.measures, cfg.aggMode],
  );

  const effectiveKpiIds = useMemo(
    () => resolveKpiMeasures(fields, cfg.kpiMeasures, cfg.measures),
    [fields, cfg.kpiMeasures, cfg.measures],
  );

  // Eski kod/telefon ölçü & KPI → para/miktar alanlarına düzelt
  useEffect(() => {
    const moneyMeasures = fields
      .filter((f) => f.kind === 'measure' && isSummableKpiId(f.id))
      .map((f) => f.id)
      .slice(0, 2);
    const next: Partial<SheetConfig> = {};
    if (
      effectiveKpiIds.length > 0 &&
      effectiveKpiIds.join('|') !== cfg.kpiMeasures.join('|')
    ) {
      next.kpiMeasures = effectiveKpiIds;
    }
    if (
      moneyMeasures.length > 0 &&
      (cfg.measures.some((id) => !isSummableKpiId(id)) ||
        cfg.measures.filter(isSummableKpiId).length === 0)
    ) {
      next.measures = moneyMeasures;
    }
    if (Object.keys(next).length) patch(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportId, fieldsSignature, effectiveKpiIds.join('|'), cfg.measures.join('|')]);

  const kpis = useMemo(
    () => kpiTotals(filteredRows, effectiveKpiIds, cfg.aggMode),
    [filteredRows, effectiveKpiIds, cfg.aggMode],
  );

  const selectionChips = useMemo(() => {
    const chips: { field: string; value: string }[] = [];
    for (const [field, vals] of Object.entries(cfg.selections)) {
      for (const value of vals) chips.push({ field, value });
    }
    return chips;
  }, [cfg.selections]);

  const tableCols = useMemo(() => {
    const keys = columns?.length ? columns : fields.map((f) => f.id);
    const preferred = [
      'TARIH',
      'PLASIYER',
      'SATIS_ELEMANI',
      'CARI_ADI',
      'CARI_KODU',
      'STOK_ADI',
      'STOK_KODU',
      'KASA_ADI',
      'KASA_KODU',
      'BOLGE',
      'MARKA',
      'YIL',
      'AY_ADI',
      'AY_YIL',
      'CEYREK_ETIKET',
    ];
    return buildReportTableColumns(filteredRows.length ? filteredRows : rows, {
      keys,
      visibility: cfg.columnVisibility,
      preferredOrder: preferred,
      maxVisible: 32,
      keepHiddenKeys: false,
      language,
    });
  }, [columns, fields, cfg.columnVisibility, filteredRows, rows, language]);

  const valueKeys =
    cfg.aggMode === 'count' ? ['count'] : cfg.measures.length ? cfg.measures : ['count'];

  const toggleInList = (list: string[], id: string, max?: number) => {
    if (list.includes(id)) return list.filter((x) => x !== id);
    const next = [...list, id];
    return max ? next.slice(-max) : next;
  };

  const dims = fields.filter((f) => f.kind === 'dimension');
  const measures = fields.filter((f) => f.kind === 'measure');

  const fieldQ = fieldQuery.trim().toLowerCase();
  const matchField = (f: { id: string; label: string }) =>
    !fieldQ ||
    f.label.toLowerCase().includes(fieldQ) ||
    f.id.toLowerCase().includes(fieldQ);
  const dimsFiltered = dims.filter(matchField);
  const measuresFiltered = measures.filter(matchField);
  const kpiCandidates = (measures.length ? measures : fields).filter(matchField);
  /** Filtre paneli sırası: etkin alanlar filterFields düzeninde, sonra kalanlar */
  const filterPanelDims = useMemo(() => {
    const byId = new Map(dims.map((f) => [f.id, f]));
    const ordered = cfg.filterFields
      .map((id) => byId.get(id))
      .filter((f): f is NonNullable<typeof f> => Boolean(f));
    const rest = dims.filter((f) => !cfg.filterFields.includes(f.id));
    return [...ordered, ...rest].filter(matchField);
    // matchField/fieldQ dims ile birlikte
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dims, cfg.filterFields, fieldQ]);

  const fieldBtn = (active: boolean) =>
    [
      'w-full text-left px-2.5 py-2 text-[13px] leading-snug border-l-2 transition-colors',
      active
        ? 'border-l-slate-800 bg-slate-100 text-slate-900 font-semibold'
        : 'border-l-transparent text-slate-700 hover:bg-slate-50 hover:border-l-slate-300',
    ].join(' ');

  const selectionCount = Object.values(cfg.selections).reduce(
    (n, arr) => n + (arr?.length || 0),
    0,
  );

  const assetsBody = (
    <div className="flex-1 overflow-y-auto min-h-0 flex flex-col">
      <div className="shrink-0 px-2.5 pt-2.5 pb-2 border-b border-slate-100">
        <input
          className="w-full h-8 px-2.5 text-xs border border-slate-200 rounded-sm bg-white"
          placeholder={tf('sheets.searchFields', 'Alan ara…')}
          value={fieldQuery}
          onChange={(e) => setFieldQuery(e.target.value)}
          aria-label={tf('sheets.searchFields', 'Alan ara…')}
        />
        <p className="mt-1.5 px-0.5 text-[10px] leading-snug text-slate-400">
          {tf(
            'sheets.fieldsPanelHint',
            'Boyut/ölçü seçin · filtre paneline alan ekleyin (en fazla {{max}})',
            { max: MAX_FILTER_FIELDS },
          )}
        </p>
      </div>

      <section className="border-b border-slate-100 px-2 py-2.5">
        <h4 className="px-1.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5" /> {tf('sheets.dimensions', 'Boyutlar')}
        </h4>
        <div className="space-y-0.5">
          {dimsFiltered.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => patch({ dimensions: toggleInList(cfg.dimensions, f.id, 1) })}
              className={fieldBtn(cfg.dimensions.includes(f.id))}
              title={f.label}
            >
              <span className="block truncate">{f.label}</span>
            </button>
          ))}
          {!dimsFiltered.length ? (
            <p className="text-slate-400 px-2.5 py-1 text-xs">
              {dims.length
                ? tf('sheets.noMatchingValues', 'Eşleşen değer yok')
                : tf('sheets.noDimensionFields', 'Boyut alanı yok')}
            </p>
          ) : null}
        </div>
      </section>

      <section className="border-b border-slate-100 px-2 py-2.5">
        <h4 className="px-1.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5" /> {tf('sheets.measures', 'Ölçüler')}
          <span className="font-normal normal-case text-slate-400">
            ({cfg.measures.length}/{MAX_CHART_MEASURES})
          </span>
        </h4>
        <div className="space-y-0.5">
          {measuresFiltered.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() =>
                patch({ measures: toggleInList(cfg.measures, f.id, MAX_CHART_MEASURES) })
              }
              className={fieldBtn(cfg.measures.includes(f.id))}
              title={f.label}
            >
              <span className="block truncate">{f.label}</span>
            </button>
          ))}
          {!measuresFiltered.length ? (
            <p className="text-slate-400 px-2.5 py-1 text-xs">
              {measures.length
                ? tf('sheets.noMatchingValues', 'Eşleşen değer yok')
                : tf('sheets.noMeasureFields', 'Ölçü alanı yok — Adet kullanın')}
            </p>
          ) : null}
        </div>
      </section>

      <section className="border-b border-slate-100 px-2 py-2.5">
        <h4 className="px-1.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
          <Gauge className="w-3.5 h-3.5" /> {tf('sheets.customizeKpi', 'KPI özelleştir')}
        </h4>
        <div className="space-y-0.5">
          {kpiCandidates.map((f) => {
            const on = cfg.kpiMeasures.includes(f.id);
            return (
              <label
                key={f.id}
                className={[
                  'flex items-center gap-2 px-2.5 py-1.5 cursor-pointer text-[13px]',
                  on ? 'bg-slate-100 text-slate-900 font-medium' : 'text-slate-700 hover:bg-slate-50',
                ].join(' ')}
              >
                <Checkbox
                  checked={on}
                  onCheckedChange={() =>
                    patch({
                      kpiMeasures: toggleInList(cfg.kpiMeasures, f.id, MAX_KPI_FIELDS),
                    })
                  }
                />
                <span className="truncate">{f.label}</span>
              </label>
            );
          })}
          {!kpiCandidates.length ? (
            <p className="text-slate-400 px-2.5 py-1 text-xs">
              {tf('sheets.noMatchingValues', 'Eşleşen değer yok')}
            </p>
          ) : null}
        </div>
      </section>

      <section className="px-2 py-2.5">
        <h4 className="px-1.5 mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          {tf('sheets.filterPanels', 'Filtre panelleri')}
          <span className="ml-1 font-normal normal-case text-slate-400">
            ({cfg.filterFields.length}/{MAX_FILTER_FIELDS})
          </span>
        </h4>
        <p className="px-1.5 mb-1.5 text-[10px] text-slate-400 leading-snug">
          {tf(
            'sheets.addFilterFieldHint',
            'İşaretlenen alanlar sol filtre şeridine (mobilde sağ drawer) eklenir',
          )}
        </p>
        <div className="space-y-0.5">
          {dimsFiltered.map((f) => {
            const on = cfg.filterFields.includes(f.id);
            const atCap = !on && cfg.filterFields.length >= MAX_FILTER_FIELDS;
            return (
              <label
                key={f.id}
                className={[
                  'flex items-center gap-2 px-2.5 py-1.5 text-[13px]',
                  atCap ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
                  on ? 'bg-slate-100 text-slate-900 font-medium' : 'text-slate-700 hover:bg-slate-50',
                ].join(' ')}
              >
                <Checkbox
                  checked={on}
                  disabled={atCap}
                  onCheckedChange={() =>
                    patch({
                      filterFields: toggleInList(
                        cfg.filterFields,
                        f.id,
                        MAX_FILTER_FIELDS,
                      ),
                    })
                  }
                />
                <span className="truncate">{f.label}</span>
              </label>
            );
          })}
          {!dimsFiltered.length ? (
            <p className="text-slate-400 px-2.5 py-1 text-xs">
              {dims.length
                ? tf('sheets.noMatchingValues', 'Eşleşen değer yok')
                : tf('sheets.noDimensionFields', 'Boyut alanı yok')}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );

  return (
    <div className="relative flex h-full min-h-0 overflow-hidden corp-page border border-slate-200 rounded-none">
      {/* Masaüstü alanlar paneli */}
      {!isMobile && cfg.fieldsEditActive && assetsOpen ? (
        <aside className="flex w-[280px] shrink-0 border-r border-slate-200 bg-white flex-col">
          <div className="corp-header px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900">
              <Database className="w-4 h-4 text-slate-700" />
              {tf('sheets.fields', 'Alanlar')}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-slate-500"
              onClick={() => setAssetsOpen(false)}
              title={tf('sheets.closePanel', 'Paneli kapat')}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
          {assetsBody}
        </aside>
      ) : null}

      {/* Mobil alanlar drawer — yalnızca dar ekranda (overlay çakışmasın) */}
      <Sheet
        open={isMobile && cfg.fieldsEditActive && assetsOpen}
        onOpenChange={(o) => setAssetsOpen(o)}
      >
        <SheetContent
          side="left"
          className="w-[88vw] max-w-sm p-0 gap-0 flex flex-col [&>button]:hidden"
        >
          <SheetHeader className="corp-header flex-row items-center justify-between gap-2 px-3 py-2.5 space-y-0 border-b border-slate-200">
            <SheetTitle className="text-[13px] font-semibold">{tf('sheets.fields', 'Alanlar')}</SheetTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => setAssetsOpen(false)}
              aria-label={tf('sheets.close', 'Kapat')}
            >
              <X className="w-4 h-4" />
            </Button>
          </SheetHeader>
          {assetsBody}
        </SheetContent>
      </Sheet>

      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar — mobil: filtre + görünüm; düzenleme ikincil */}
        <div className="corp-header flex flex-col gap-1.5 px-2 sm:px-3 py-2 sm:py-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {cfg.filterFields.length > 0 ? (
              <ReportMobileFilterTrigger
                activeCount={selectionCount}
                onClick={() => setFiltersOpen(true)}
                className="h-9 sm:h-8"
              />
            ) : null}

            <div className="flex flex-1 items-stretch border border-slate-200 bg-white overflow-hidden min-w-0">
              {(
                [
                  ['chart', tf('sheets.chart', 'Grafik'), BarChart3],
                  ['split', tf('sheets.splitView', 'G+T'), Columns3],
                  ['table', tf('sheets.table', 'Tablo'), Table2],
                ] as const
              ).map(([mode, label, Icon], idx) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => patch({ viewMode: mode as ViewMode })}
                  className={[
                    'flex flex-1 sm:flex-none items-center justify-center gap-1 px-2 sm:px-2.5 h-9 sm:h-8 text-[11px] font-medium transition-colors',
                    idx > 0 ? 'border-l border-slate-200' : '',
                    cfg.viewMode === mode
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                  ].join(' ')}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <span className="hidden sm:inline tabular-nums text-[11px] text-slate-500 shrink-0">
              {loading ? '…' : `${filteredRows.length}/${rows.length}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
            <FieldsEditToggle
              active={cfg.fieldsEditActive}
              onChange={setFieldsEditActive}
              className="shrink-0"
            />

            {cfg.fieldsEditActive && !assetsOpen ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs rounded-sm shadow-none border-slate-300 shrink-0"
                onClick={() => setAssetsOpen(true)}
              >
                <Settings2 className="w-3.5 h-3.5" />
                {tf('sheets.fields', 'Alanlar')}
              </Button>
            ) : null}

            {cfg.fieldsEditActive ? (
              <ChartViewPicker
                chartKind={cfg.chartKind}
                aggMode={cfg.aggMode}
                onChartKindChange={(kind) => {
                  patch({
                    chartKind: kind,
                    ...(cfg.viewMode === 'table' ? { viewMode: 'split' as ViewMode } : {}),
                  });
                }}
                onAggModeChange={(mode) => patch({ aggMode: mode })}
                compact
              />
            ) : null}

            {cfg.fieldsEditActive && (cfg.viewMode === 'table' || cfg.viewMode === 'split') ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1 text-xs rounded-sm shadow-none border-slate-200 shrink-0"
                onClick={() => setShowColPicker((v) => !v)}
              >
                <Columns3 className="w-3.5 h-3.5" />
                Kolonlar
              </Button>
            ) : null}

            <span className="sm:hidden ml-auto tabular-nums text-[11px] text-slate-500 shrink-0">
              {filteredRows.length}/{rows.length} satır
            </span>
          </div>
        </div>

        {/* Selection bar — minimal: alan bir kez, değer chip’leri */}
        {selectionChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1 border-b border-slate-200 bg-white text-[11px]">
            {(() => {
              const byField = new Map<string, string[]>();
              for (const c of selectionChips) {
                const list = byField.get(c.field) || [];
                list.push(c.value);
                byField.set(c.field, list);
              }
              return Array.from(byField.entries()).map(([field, values]) => (
                <div key={field} className="inline-flex flex-wrap items-center gap-1 min-w-0">
                  <span className="text-slate-400 shrink-0">{hl(field)}</span>
                  {values.map((value) => (
                    <button
                      key={`${field}:${value}`}
                      type="button"
                      className="inline-flex items-center gap-0.5 max-w-[220px] px-1.5 py-0.5 text-slate-800 bg-slate-100 hover:bg-slate-200/80 transition-colors"
                      onClick={() =>
                        patch({
                          selections: toggleSelection(cfg.selections, field, value),
                        })
                      }
                      title={`${hl(field)}: ${value}`}
                    >
                      <span className="min-w-0 whitespace-normal break-words leading-snug text-left">
                        {value}
                      </span>
                      <X className="w-3 h-3 shrink-0 text-slate-400" />
                    </button>
                  ))}
                </div>
              ));
            })()}
            <button
              type="button"
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 ml-auto shrink-0"
              onClick={() => patch({ selections: {} })}
              title={tf('sheets.clearSelections', 'Tüm seçimleri temizle')}
            >
              <Eraser className="w-3 h-3" />
              {tf('sheets.clear', 'Temizle')}
            </button>
          </div>
        ) : null}

        {/* Column visibility picker — yalnızca alan düzenleme Aktif */}
        {cfg.fieldsEditActive && showColPicker ? (
          <div className="px-3 py-2 border-b border-slate-200 bg-white flex flex-wrap gap-x-3 gap-y-1">
            {fields.map((f) => (
              <label key={f.id} className="flex items-center gap-1.5 text-xs text-slate-700">
                <Checkbox
                  checked={cfg.columnVisibility[f.id] !== false}
                  onCheckedChange={(on) =>
                    patch({
                      columnVisibility: {
                        ...cfg.columnVisibility,
                        [f.id]: Boolean(on),
                      },
                    })
                  }
                />
                {f.label}
              </label>
            ))}
          </div>
        ) : null}

        <div className="flex-1 flex min-h-0 overflow-hidden">
          {cfg.filterFields.length > 0 ? (
            <ReportFilterChrome
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              activeCount={selectionCount}
              title={tf('sheets.filterPanels', 'Filtre panelleri')}
              asideClassName="!border-l-0 border-r border-slate-200"
              onClear={() => patch({ selections: {} })}
            >
              <DndContext
                sensors={filterDndSensors}
                collisionDetection={closestCenter}
                onDragEnd={onFilterDragEnd}
              >
                <SortableContext
                  items={cfg.filterFields}
                  strategy={verticalListSortingStrategy}
                >
                  {cfg.filterFields.map((fid, idx) => (
                    <QlikFilterPane
                      key={fid}
                      fieldId={fid}
                      label={hl(fid)}
                      rows={rows}
                      selections={cfg.selections}
                      onToggle={(val) =>
                        patch({ selections: toggleSelection(cfg.selections, fid, val) })
                      }
                      collapsed={Boolean(cfg.filterCollapsed?.[fid])}
                      onToggleCollapsed={() => toggleFilterCollapsed(fid)}
                      canMoveUp={idx > 0}
                      canMoveDown={idx < cfg.filterFields.length - 1}
                      onMoveUp={() => moveFilterField(fid, -1)}
                      onMoveDown={() => moveFilterField(fid, 1)}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            </ReportFilterChrome>
          ) : null}

          <div className="flex-1 overflow-auto p-0 sm:p-2 min-h-0">
            {(() => {
              const gridDefaults =
                cfg.viewMode === 'table'
                  ? QLIK_TABLE_LAYOUT
                  : cfg.viewMode === 'chart'
                    ? QLIK_CHART_LAYOUT
                    : QLIK_SPLIT_LAYOUT;

              const chartBody = !chartPoints.length ? (
                <p className="text-sm text-muted-foreground text-center py-16">
                  Boyut / ölçü seçin veya seçimleri gevşetin
                </p>
              ) : cfg.chartKind === 'pie' || cfg.chartKind === 'donut' ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartPoints}
                      dataKey={valueKeys[0]}
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={cfg.chartKind === 'donut' ? '40%' : 0}
                      outerRadius="65%"
                    >
                      {chartPoints.map((_, i) => (
                        <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={tip as never} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : cfg.chartKind === 'hbar' ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={chartPoints}
                    margin={{
                      left: 8,
                      right: 12,
                      bottom: chartBrushBottomMargin(chartPoints.length, 4),
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => formatCompact(Number(v))}
                      tick={{ fontSize: 10 }}
                    />
                    <YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={tip as never} />
                    {valueKeys.map((vk, i) => (
                      <Bar
                        key={vk}
                        dataKey={vk}
                        fill={CHART_PALETTE[i % CHART_PALETTE.length]}
                        name={hl(vk)}
                        radius={[0, 0, 0, 0]}
                      />
                    ))}
                    <ChartCategoryBrush pointCount={chartPoints.length} />
                  </BarChart>
                </ResponsiveContainer>
              ) : cfg.chartKind === 'line' || cfg.chartKind === 'area' ? (
                <ResponsiveContainer width="100%" height="100%">
                  {cfg.chartKind === 'area' ? (
                    <AreaChart
                      data={chartPoints}
                      margin={{ bottom: chartBrushBottomMargin(chartPoints.length) }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis
                        tickFormatter={(v) => formatCompact(Number(v))}
                        tick={{ fontSize: 10 }}
                      />
                      <Tooltip formatter={tip as never} />
                      <Legend />
                      {valueKeys.map((vk, i) => (
                        <Area
                          key={vk}
                          type="monotone"
                          dataKey={vk}
                          stroke={CHART_PALETTE[i % CHART_PALETTE.length]}
                          fill={CHART_PALETTE[i % CHART_PALETTE.length]}
                          fillOpacity={0.12}
                          name={hl(vk)}
                        />
                      ))}
                      <ChartCategoryBrush pointCount={chartPoints.length} />
                    </AreaChart>
                  ) : (
                    <LineChart
                      data={chartPoints}
                      margin={{ bottom: chartBrushBottomMargin(chartPoints.length) }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis
                        tickFormatter={(v) => formatCompact(Number(v))}
                        tick={{ fontSize: 10 }}
                      />
                      <Tooltip formatter={tip as never} />
                      <Legend />
                      {valueKeys.map((vk, i) => (
                        <Line
                          key={vk}
                          type="monotone"
                          dataKey={vk}
                          stroke={CHART_PALETTE[i % CHART_PALETTE.length]}
                          strokeWidth={2}
                          name={hl(vk)}
                          dot={{ r: 2 }}
                        />
                      ))}
                      <ChartCategoryBrush pointCount={chartPoints.length} />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartPoints}
                    margin={{
                      bottom: chartBrushBottomMargin(chartPoints.length, 28),
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10 }}
                      angle={-25}
                      textAnchor="end"
                      height={chartNeedsCategoryBrush(chartPoints.length) ? 40 : 50}
                      interval={0}
                    />
                    <YAxis
                      tickFormatter={(v) => formatCompact(Number(v))}
                      tick={{ fontSize: 10 }}
                    />
                    <Tooltip formatter={tip as never} />
                    <Legend
                      wrapperStyle={{ fontSize: 11 }}
                      iconSize={10}
                    />
                    {valueKeys.map((vk, i) => (
                      <Bar
                        key={vk}
                        dataKey={vk}
                        fill={CHART_PALETTE[i % CHART_PALETTE.length]}
                        name={hl(vk)}
                        radius={[0, 0, 0, 0]}
                      />
                    ))}
                    <ChartCategoryBrush pointCount={chartPoints.length} />
                  </BarChart>
                </ResponsiveContainer>
              );

              const panels = [
                ...(effectiveKpiIds.length > 0
                  ? [
                      {
                        id: 'kpi',
                        title: tf('sheets.kpi', 'KPI'),
                        subtitle: tf('sheets.kpiSubtitle', 'Ölçü toplamları'),
                        children: (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 p-2.5 content-start">
                            {kpis.map((k, i) => {
                              const money = isMoneyFieldId(k.id);
                              let display: string;
                              if (k.mode === 'distinct') {
                                display = tf('sheets.unitCount', '{{count}} adet', { count: k.value.toLocaleString('tr-TR') });
                              } else if (k.mode === 'count' || cfg.aggMode === 'count') {
                                display = k.value.toLocaleString('tr-TR');
                              } else if (money) {
                                display = formatMoney(k.value);
                              } else {
                                display = k.value.toLocaleString('tr-TR', {
                                  maximumFractionDigits: 2,
                                });
                              }
                              return (
                                <div
                                  key={k.id}
                                  className="corp-kpi flex flex-col gap-1 px-3 py-2.5 rounded-none min-w-0"
                                >
                                  <div className="corp-kpi-label whitespace-normal break-words">
                                    {hl(k.id)}
                                  </div>
                                  <div
                                    className="corp-kpi-value text-base sm:text-lg leading-snug whitespace-normal break-all tabular-nums"
                                    style={{
                                      color: CHART_PALETTE[i % CHART_PALETTE.length],
                                    }}
                                    title={display}
                                  >
                                    {display}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ),
                      },
                    ]
                  : []),
                ...(cfg.viewMode !== 'table'
                  ? [
                      {
                        id: 'chart',
                        title: tf('sheets.chart', 'Grafik'),
                        subtitle: tf('sheets.chartSubtitle', 'Boyut: {{dim}} · Ölçü: {{measure}}', {
                          dim: dimId ? hl(dimId) : '—',
                          measure:
                            cfg.aggMode === 'count'
                              ? tf('sheets.count', 'Adet')
                              : cfg.measures.map(hl).join(', ') || '—',
                        }),
                        children: (
                          <div className="h-full min-h-[160px] p-2 flex flex-col">
                            {cfg.fieldsEditActive ? (
                              <div className="flex flex-wrap items-center gap-2 mb-2 shrink-0">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                  {tf('sheets.view', 'Görünüm')}
                                </span>
                                <ChartViewPicker
                                  chartKind={cfg.chartKind}
                                  aggMode={cfg.aggMode}
                                  onChartKindChange={(kind) => patch({ chartKind: kind })}
                                  onAggModeChange={(mode) => patch({ aggMode: mode })}
                                  compact
                                />
                                <select
                                  className="h-7 max-w-[130px] border border-slate-200 bg-white px-1.5 text-[11px] text-slate-700"
                                  value={cfg.dimensions[0] || ''}
                                  onChange={(e) => {
                                    const id = e.target.value;
                                    if (!id) return;
                                    patch({ dimensions: [id] });
                                  }}
                                  aria-label={tf('sheets.dimension', 'Boyut')}
                                  title={tf('sheets.dimension', 'Boyut')}
                                >
                                  {dims.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.label}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  className="h-7 max-w-[130px] border border-slate-200 bg-white px-1.5 text-[11px] text-slate-700"
                                  value={cfg.measures[0] || ''}
                                  disabled={cfg.aggMode === 'count'}
                                  onChange={(e) => {
                                    const id = e.target.value;
                                    if (!id) return;
                                    const rest = cfg.measures.filter((m) => m !== id);
                                    patch({ measures: [id, ...rest].slice(0, 3) });
                                  }}
                                  aria-label={tf('sheets.measure', 'Ölçü')}
                                  title={tf('sheets.measure', 'Ölçü')}
                                >
                                  {measures.map((f) => (
                                    <option key={f.id} value={f.id}>
                                      {f.label}
                                    </option>
                                  ))}
                                </select>
                                {!assetsOpen ? (
                                  <button
                                    type="button"
                                    className="h-7 px-2 text-[11px] border border-slate-200 text-slate-600 hover:bg-slate-50"
                                    onClick={() => setAssetsOpen(true)}
                                  >
                                    {tf('sheets.addFieldKpi', '+ Alan / KPI')}
                                  </button>
                                ) : null}
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1 text-[11px] text-slate-500 shrink-0">
                                {cfg.chartKind === 'line' || cfg.chartKind === 'area' ? (
                                  <LineChartIcon className="w-3.5 h-3.5" />
                                ) : cfg.chartKind === 'pie' || cfg.chartKind === 'donut' ? (
                                  <PieChartIcon className="w-3.5 h-3.5" />
                                ) : (
                                  <BarChart3 className="w-3.5 h-3.5" />
                                )}
                                <span className="capitalize text-slate-500">
                                  {cfg.chartKind === 'bar'
                                    ? tf('sheets.chartBar', 'Sütun')
                                    : cfg.chartKind === 'hbar'
                                      ? tf('sheets.chartHbar', 'Yatay')
                                      : cfg.chartKind === 'line'
                                        ? tf('sheets.chartLine', 'Çizgi')
                                        : cfg.chartKind === 'area'
                                          ? tf('sheets.chartArea', 'Alan')
                                          : cfg.chartKind === 'pie'
                                            ? tf('sheets.chartPie', 'Pasta')
                                            : tf('sheets.chartDonut', 'Halka')}
                                </span>
                                {chartNeedsCategoryBrush(chartPoints.length) &&
                                cfg.chartKind !== 'pie' &&
                                cfg.chartKind !== 'donut' ? (
                                  <span className="text-[10px] text-slate-400">
                                    {tf(
                                      'sheets.chartBrushHint',
                                      '· {{count}} kategori · alt çubuğu sürükleyerek kaydırın',
                                      { count: chartPoints.length },
                                    )}
                                  </span>
                                ) : null}
                              </div>
                            )}
                            <div className="flex-1 min-h-0">{chartBody}</div>
                          </div>
                        ),
                      },
                    ]
                  : []),
                ...(cfg.viewMode === 'table' || cfg.viewMode === 'split'
                  ? [
                      {
                        id: 'table',
                        title: tf('sheets.table', 'Tablo'),
                        subtitle: tf('sheets.tableSubtitle', 'Kolonlar özelleştirilebilir · gruplama aktif'),
                        children: (
                          <div className="h-full min-h-[180px]">
                            <LanguageProvider>
                              <ReportColumnTable<Record<string, unknown>>
                                data={filteredRows}
                                columns={tableCols}
                                height="100%"
                                storageNamespace={`qlik-sheet-${reportId}`}
                                enableGrouping={cfg.fieldsEditActive}
                                enableFiltering
                                fieldsEditable={cfg.fieldsEditActive}
                                columnVisibility={cfg.columnVisibility}
                                onColumnVisibilityChange={(vis) =>
                                  patch({ columnVisibility: { ...cfg.columnVisibility, ...vis } })
                                }
                                footerLabel={tf('sheets.rowsTotalFooter', '{{count}} satır · toplam', { count: filteredRows.length })}
                                excelFileName={displayName || reportId || 'sheet'}
                              />
                            </LanguageProvider>
                          </div>
                        ),
                      },
                    ]
                  : []),
              ];

              // KPI yoksa layout’tan çıkar
              const defaults =
                effectiveKpiIds.length === 0
                  ? gridDefaults.filter((d) => d.i !== 'kpi')
                  : gridDefaults;

              return (
                <ReportGridLayout
                  storageKey={`qlik-${reportId}-${cfg.viewMode}`}
                  defaults={defaults}
                  panels={panels}
                  rowHeight={40}
                  compact
                  editMode={cfg.fieldsEditActive}
                  showReset={cfg.fieldsEditActive}
                />
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}
