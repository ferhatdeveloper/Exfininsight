/**
 * Mind AGING REPORT sheet aynası:
 * üstte DevEx pivot/grid · altta Branch + Salesman filtre · dağılım grafiği.
 * Düzenleme Aktif: grafik türü, boyut/ölçü ve ek grafik.
 */

import { useEffect, useMemo, useState } from 'react';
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
import { Eraser, Info, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import { CHART_PALETTE, formatCompact, formatMoney, num } from '@/lib/report-chart-infer';
import { buildReportTableColumns } from '@/lib/report-table-columns';
import type { ChartKind } from '@/lib/qlik-sheet-model';
import { FieldsEditToggle } from './FieldsEditToggle';
import { ChartViewPicker } from './ChartViewPicker';
import { ReportGridLayout } from './ReportGridLayout';
import type { ReportGridItem } from '@/lib/report-grid-layout';
import {
  ReportFilterChrome,
  ReportMobileFilterTrigger,
} from './ReportMobileFilters';
import { useResponsive } from '@/devex/hooks/useResponsive';
import { useI18n } from '@/i18n';

type Row = Record<string, unknown>;

type ChartSpec = {
  id: string;
  kind: ChartKind;
  dim: string;
  measure: string;
};

type Props = {
  reportId: string;
  reportName?: string;
  rows: Row[];
  columns?: string[];
  loading?: boolean;
  schemaNote?: string;
};

const COL_LABELS: Record<string, string> = {
  CUSTOMER_CODE: 'Customer Code',
  CUSTOMER: 'Customer',
  BRANCH: 'Branch',
  SALESMAN: 'Salesman',
  CREDIT_LIMIT: 'Credit Limit',
  TRADE_GROUP: 'TRADEGROUP',
  CREDIT_PERIOD: 'Credit Period',
  TODAY: 'TODAY',
  LATE_1_7: '1-7 DAYS (LATE)',
  LATE_8_15: '8-15 DAYS (LATE)',
  LATE_16_30: '16-30 DAYS (LATE)',
  LATE_31_45: '31-45 DAYS (LATE)',
  LATE_46_PLUS: '46+ DAYS',
  TOTAL_BALANCE: 'TOTAL_BALANCE', // i18n via sheets.total
};

function colLabel(key: string, tf: (k: string, fb: string) => string): string {
  if (key === 'TOTAL_BALANCE') return tf('sheets.total', 'Toplam');
  return COL_LABELS[key] || key;
}

const MONEY_KEYS = new Set([
  'CREDIT_LIMIT',
  'TODAY',
  'LATE_1_7',
  'LATE_8_15',
  'LATE_16_30',
  'LATE_31_45',
  'LATE_46_PLUS',
  'TOTAL_BALANCE',
]);

const PREFERRED_ORDER = [
  'CUSTOMER_CODE',
  'CUSTOMER',
  'BRANCH',
  'SALESMAN',
  'CREDIT_LIMIT',
  'TRADE_GROUP',
  'CREDIT_PERIOD',
  'TODAY',
  'LATE_1_7',
  'LATE_8_15',
  'LATE_16_30',
  'LATE_31_45',
  'LATE_46_PLUS',
  'TOTAL_BALANCE',
];

const DIM_OPTIONS = ['BRANCH', 'SALESMAN', 'TRADE_GROUP', 'CUSTOMER', 'CUSTOMER_CODE'] as const;
const MEASURE_OPTIONS = [
  'TOTAL_BALANCE',
  'CREDIT_LIMIT',
  'TODAY',
  'LATE_1_7',
  'LATE_8_15',
  'LATE_16_30',
  'LATE_31_45',
  'LATE_46_PLUS',
] as const;

const CHART_STORAGE = 'exfin_aging_charts_v1:';
const MAX_CHARTS = 3;

function defaultCharts(): ChartSpec[] {
  return [{ id: 'chart-1', kind: 'pie', dim: 'BRANCH', measure: 'TOTAL_BALANCE' }];
}

function loadCharts(reportId: string): ChartSpec[] {
  if (typeof window === 'undefined' || !reportId) return defaultCharts();
  try {
    const raw = localStorage.getItem(CHART_STORAGE + reportId);
    if (!raw) return defaultCharts();
    const parsed = JSON.parse(raw) as ChartSpec[];
    if (!Array.isArray(parsed) || !parsed.length) return defaultCharts();
    return parsed
      .filter((c) => c && c.id && c.kind && c.dim && c.measure)
      .slice(0, MAX_CHARTS)
      .map((c, i) => ({
        id: c.id || `chart-${i + 1}`,
        kind: c.kind,
        dim: DIM_OPTIONS.includes(c.dim as (typeof DIM_OPTIONS)[number]) ? c.dim : 'BRANCH',
        measure: MEASURE_OPTIONS.includes(c.measure as (typeof MEASURE_OPTIONS)[number])
          ? c.measure
          : 'TOTAL_BALANCE',
      }));
  } catch {
    return defaultCharts();
  }
}

function saveCharts(reportId: string, charts: ChartSpec[]) {
  if (typeof window === 'undefined' || !reportId) return;
  try {
    localStorage.setItem(CHART_STORAGE + reportId, JSON.stringify(charts));
  } catch {
    /* ignore */
  }
}

function buildLayout(chartCount: number): ReportGridItem[] {
  const base: ReportGridItem[] = [
    { i: 'table', x: 0, y: 0, w: 12, h: 8, minW: 6, minH: 4 },
    { i: 'branch', x: 0, y: 8, w: 3, h: 6, minW: 2, minH: 3 },
    { i: 'salesman', x: 3, y: 8, w: 3, h: 6, minW: 2, minH: 3 },
  ];
  if (chartCount <= 1) {
    base.push({ i: 'chart-1', x: 6, y: 8, w: 6, h: 6, minW: 3, minH: 3 });
    return base;
  }
  const w = chartCount === 2 ? 3 : 2;
  for (let i = 0; i < chartCount; i++) {
    base.push({
      i: `chart-${i + 1}`,
      x: 6 + i * w,
      y: 8,
      w,
      h: 6,
      minW: 2,
      minH: 3,
    });
  }
  return base;
}

function rowKey(r: Row): string {
  return `${String(r.CUSTOMER_CODE ?? '')}|${String(r.CUSTOMER ?? '')}|${String(r.BRANCH ?? '')}|${String(r.SALESMAN ?? '')}`;
}

function uniqueSorted(rows: Row[], field: string): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const v = String(r[field] ?? '').trim();
    if (v) set.add(v);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
}

function toggleInSet(prev: Set<string>, value: string): Set<string> {
  const next = new Set(prev);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function aggregateChart(rows: Row[], dim: string, measure: string) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const raw = String(r[dim] ?? '').trim();
    const name = raw || '(bos)';
    map.set(name, (map.get(name) || 0) + num(r[measure]));
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value: Math.abs(value) }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);
}

function ChartBody({
  kind,
  data,
  total,
}: {
  kind: ChartKind;
  data: { name: string; value: number }[];
  total: number;
}) {
  if (!data.length) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-slate-400">
        Grafik için veri yok
      </div>
    );
  }

  if (kind === 'pie' || kind === 'donut') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="42%"
            cy="50%"
            innerRadius={kind === 'donut' ? '38%' : 0}
            outerRadius="68%"
            paddingAngle={1.5}
            stroke="#fff"
            strokeWidth={1}
            label={({ percent }) =>
              (percent || 0) >= 0.06 ? `${((percent || 0) * 100).toFixed(0)}%` : ''
            }
            labelLine={false}
          >
            {data.map((_, i) => (
              <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip formatter={(value: number, name: string) => [formatMoney(value), name]} />
          <Legend
            layout="vertical"
            align="right"
            verticalAlign="middle"
            iconType="square"
            iconSize={10}
            wrapperStyle={{
              fontSize: 10,
              maxHeight: '90%',
              overflow: 'auto',
              lineHeight: '16px',
            }}
            formatter={(value) => {
              const hit = data.find((d) => d.name === value);
              const pct = total && hit ? ((hit.value / total) * 100).toFixed(1) : '0';
              return `${value} (${pct}%)`;
            }}
          />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (kind === 'hbar') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart layout="vertical" data={data} margin={{ left: 4, right: 12 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
          <XAxis type="number" tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} />
          <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 10 }} />
          <Tooltip formatter={(v: number) => [formatMoney(v), '']} />
          <Bar dataKey="value" fill={CHART_PALETTE[0]} radius={[0, 0, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  if (kind === 'line' || kind === 'area') {
    const Chart = kind === 'area' ? AreaChart : LineChart;
    return (
      <ResponsiveContainer width="100%" height="100%">
        <Chart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 28 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={48} />
          <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} width={48} />
          <Tooltip formatter={(v: number) => [formatMoney(v), '']} />
          {kind === 'area' ? (
            <Area
              type="monotone"
              dataKey="value"
              stroke={CHART_PALETTE[0]}
              fill={CHART_PALETTE[0]}
              fillOpacity={0.15}
            />
          ) : (
            <Line type="monotone" dataKey="value" stroke={CHART_PALETTE[0]} strokeWidth={2} dot={{ r: 2 }} />
          )}
        </Chart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ bottom: 28 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-20} textAnchor="end" height={48} />
        <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} width={48} />
        <Tooltip formatter={(v: number) => [formatMoney(v), '']} />
        <Bar dataKey="value" fill={CHART_PALETTE[0]} radius={[0, 0, 0, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

const selectCls =
  'h-7 max-w-[140px] border border-slate-200 bg-white px-1.5 text-[11px] text-slate-700 rounded-none';

export function AgingReportSheet({
  reportId,
  reportName,
  rows,
  columns,
  loading,
  schemaNote,
}: Props) {
  const { language, catalog, tf } = useI18n();
  const displayName = catalog.reportName(
    language,
    reportId,
    reportName || tf('sheets.fallbackAging', 'Borç Yaşlandırma'),
  );
  const { isMobile } = useResponsive();
  const [fieldsEditActive, setFieldsEditActive] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [branchSel, setBranchSel] = useState<Set<string>>(new Set());
  const [salesSel, setSalesSel] = useState<Set<string>>(new Set());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [charts, setCharts] = useState<ChartSpec[]>(() => loadCharts(reportId));
  const activeFilterCount = branchSel.size + salesSel.size;

  useEffect(() => {
    setCharts(loadCharts(reportId));
  }, [reportId]);

  useEffect(() => {
    saveCharts(reportId, charts);
  }, [reportId, charts]);

  const keys = useMemo(() => {
    const fromCols = columns?.length ? columns : rows[0] ? Object.keys(rows[0]) : [];
    const ordered = [
      ...PREFERRED_ORDER.filter((k) => fromCols.includes(k)),
      ...fromCols.filter((k) => !PREFERRED_ORDER.includes(k)),
    ];
    return ordered;
  }, [columns, rows]);

  const availableDims = useMemo(
    () => DIM_OPTIONS.filter((d) => keys.includes(d) || rows.some((r) => r[d] != null)),
    [keys, rows],
  );
  const availableMeasures = useMemo(
    () => MEASURE_OPTIONS.filter((m) => keys.includes(m) || rows.some((r) => r[m] != null)),
    [keys, rows],
  );

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (branchSel.size) {
        const b = String(r.BRANCH ?? '').trim();
        if (!branchSel.has(b)) return false;
      }
      if (salesSel.size) {
        const s = String(r.SALESMAN ?? '').trim();
        if (!salesSel.has(s)) return false;
      }
      return true;
    });
  }, [rows, branchSel, salesSel]);

  const displayRows = useMemo(() => {
    if (!selectedKey) return filtered;
    const hit = filtered.find((r) => rowKey(r) === selectedKey);
    return hit ? [hit, ...filtered.filter((r) => rowKey(r) !== selectedKey)] : filtered;
  }, [filtered, selectedKey]);

  const branches = useMemo(() => uniqueSorted(rows, 'BRANCH'), [rows]);
  const salesmen = useMemo(() => uniqueSorted(rows, 'SALESMAN'), [rows]);

  const chartSeries = useMemo(
    () =>
      charts.map((c) => {
        const data = aggregateChart(filtered, c.dim, c.measure);
        return { spec: c, data, total: data.reduce((s, d) => s + d.value, 0) };
      }),
    [charts, filtered],
  );

  const gridCols = useMemo(() => {
    const cols = buildReportTableColumns(displayRows.length ? displayRows : filtered, {
      keys,
      preferredOrder: PREFERRED_ORDER,
      labelOverrides: COL_LABELS,
      maxVisible: 32,
      language,
    });
    return cols.map((c) =>
      MONEY_KEYS.has(c.key)
        ? {
            ...c,
            type: 'currency' as const,
            align: 'right' as const,
            footerSum: c.key !== 'CREDIT_LIMIT',
          }
        : c,
    );
  }, [keys, displayRows, filtered, language]);

  const layoutDefaults = useMemo(() => buildLayout(charts.length), [charts.length]);

  const clearFilters = () => {
    setBranchSel(new Set());
    setSalesSel(new Set());
    setSelectedKey(null);
  };

  const patchChart = (id: string, partial: Partial<ChartSpec>) => {
    setCharts((prev) => prev.map((c) => (c.id === id ? { ...c, ...partial } : c)));
  };

  const addChart = () => {
    setCharts((prev) => {
      if (prev.length >= MAX_CHARTS) return prev;
      const n = prev.length + 1;
      return [
        ...prev,
        {
          id: `chart-${n}`,
          kind: 'bar',
          dim: availableDims[0] || 'BRANCH',
          measure: availableMeasures[0] || 'TOTAL_BALANCE',
        },
      ];
    });
  };

  const removeChart = (id: string) => {
    setCharts((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((c) => c.id !== id).map((c, i) => ({ ...c, id: `chart-${i + 1}` }));
    });
  };

  const hasFilter = branchSel.size > 0 || salesSel.size > 0 || Boolean(selectedKey);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white border border-slate-200">
      <div className="corp-header flex flex-wrap items-center justify-between gap-1 px-2 sm:px-3 py-1 shrink-0">
        <div className="min-w-0 flex-1 basis-[min(100%,10rem)]">
          <div className="text-[13px] font-semibold text-slate-900 truncate leading-tight">
            {displayName}
          </div>
          <div className="text-[10px] text-slate-500 leading-tight">
            {tf('sheets.agingSubtitle', 'IQD · {{count}} satır', { count: filtered.length })}
            {loading ? tf('sheets.loadingSuffix', ' · yükleniyor…') : ''}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
          <ReportMobileFilterTrigger
            activeCount={activeFilterCount}
            onClick={() => setFiltersOpen(true)}
          />
          <FieldsEditToggle active={fieldsEditActive} onChange={setFieldsEditActive} />
          {fieldsEditActive && charts.length < MAX_CHARTS ? (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-1.5 text-[11px] rounded-sm shadow-none"
              onClick={addChart}
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tf('sheets.addChart', 'Grafik ekle')}</span>
            </Button>
          ) : null}
          {hasFilter ? (
            <Button
              variant="outline"
              size="sm"
              className="hidden md:inline-flex h-7 gap-1 text-[11px] rounded-sm shadow-none"
              onClick={clearFilters}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{tf('sheets.clear', 'Temizle')}</span>
            </Button>
          ) : null}
        </div>
      </div>

      {schemaNote ? (
        <div className="flex items-start gap-2 px-3 py-2 bg-amber-50 border-b border-amber-100 text-[12px] text-amber-900">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>{schemaNote}</span>
        </div>
      ) : null}

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-h-0 overflow-auto p-2">
        <ReportGridLayout
          storageKey={`aging-${reportId}-c${charts.length}`}
          defaults={layoutDefaults}
          rowHeight={40}
          compact
          editMode={fieldsEditActive}
          showReset={fieldsEditActive}
          panels={[
            {
              id: 'table',
              title: tf('sheets.agingTable', 'Yaşlandırma tablosu'),
              subtitle: selectedKey
                ? tf('sheets.agingRowSelected', 'Seçili satır vurgulu · tıklayarak filtrele')
                : tf('sheets.agingRowHint', 'Satıra tıkla → şube/plasiyer seçimi'),
              children: (
                <div className="h-full min-h-[200px]">
                  <LanguageProvider>
                    <ReportColumnTable
                      data={displayRows as Row[]}
                      columns={gridCols}
                      height="100%"
                      storageNamespace={`aging-sheet-${reportId}`}
                      enableGrouping={fieldsEditActive}
                      enableFiltering
                      fieldsEditable={fieldsEditActive}
                      onRowClick={(row) => {
                        const k = rowKey(row as Row);
                        setSelectedKey((prev) => (prev === k ? null : k));
                        const b = String((row as Row).BRANCH ?? '').trim();
                        const s = String((row as Row).SALESMAN ?? '').trim();
                        if (b) setBranchSel(new Set([b]));
                        if (s) setSalesSel(new Set([s]));
                      }}
                      footerLabel={
                        selectedKey
                          ? tf('sheets.agingRowSelected', 'Seçili satır vurgulu · tıklayarak filtrele')
                          : tf('sheets.agingRowHint', 'Satıra tıkla → şube/plasiyer seçimi')
                      }
                    />
                  </LanguageProvider>
                </div>
              ),
            },
            ...(!isMobile
              ? [
                  {
                    id: 'branch',
                    title: 'Branch',
                    children: (
                      <FilterList
                        title=""
                        items={branches}
                        selected={branchSel}
                        onToggle={(v) => setBranchSel((prev) => toggleInSet(prev, v))}
                        bare
                      />
                    ),
                  },
                  {
                    id: 'salesman',
                    title: 'Salesman',
                    children: (
                      <FilterList
                        title=""
                        items={salesmen}
                        selected={salesSel}
                        onToggle={(v) => setSalesSel((prev) => toggleInSet(prev, v))}
                        searchable
                        bare
                      />
                    ),
                  },
                ]
              : []),
            ...chartSeries.map(({ spec, data, total }) => ({
              id: spec.id,
              title: `${colLabel(spec.dim, tf)} · ${colLabel(spec.measure, tf)}`,
              subtitle: fieldsEditActive ? tf('sheets.editChartStructure', 'Grafik yapısını düzenleyin') : undefined,
              children: (
                <div className="h-full min-h-[140px] p-2 flex flex-col gap-1.5">
                  {fieldsEditActive ? (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <ChartViewPicker
                        chartKind={spec.kind}
                        onChartKindChange={(kind) => patchChart(spec.id, { kind })}
                        compact
                      />
                      <select
                        className={selectCls}
                        value={spec.dim}
                        onChange={(e) => patchChart(spec.id, { dim: e.target.value })}
                        aria-label={tf('sheets.dimension', 'Boyut')}
                        title={tf('sheets.dimension', 'Boyut')}
                      >
                        {(availableDims.length ? availableDims : DIM_OPTIONS).map((d) => (
                          <option key={d} value={d}>
                            {colLabel(d, tf)}
                          </option>
                        ))}
                      </select>
                      <select
                        className={selectCls}
                        value={spec.measure}
                        onChange={(e) => patchChart(spec.id, { measure: e.target.value })}
                        aria-label={tf('sheets.measure', 'Ölçü')}
                        title={tf('sheets.measure', 'Ölçü')}
                      >
                        {(availableMeasures.length ? availableMeasures : MEASURE_OPTIONS).map(
                          (m) => (
                            <option key={m} value={m}>
                              {colLabel(m, tf)}
                            </option>
                          ),
                        )}
                      </select>
                      {charts.length > 1 ? (
                        <button
                          type="button"
                          className="h-7 w-7 inline-flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-slate-50 border border-slate-200"
                          title="Grafiği kaldır"
                          onClick={() => removeChart(spec.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="flex-1 min-h-0">
                    <ChartBody kind={spec.kind} data={data} total={total} />
                  </div>
                </div>
              ),
            })),
          ]}
        />
        </div>

        <ReportFilterChrome
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          activeCount={activeFilterCount}
          title={tf('sheets.reportFilters', 'Rapor filtreleri')}
          onClear={clearFilters}
        >
          <FilterList
            title="Branch"
            items={branches}
            selected={branchSel}
            onToggle={(v) => setBranchSel((prev) => toggleInSet(prev, v))}
          />
          <FilterList
            title="Salesman"
            items={salesmen}
            selected={salesSel}
            onToggle={(v) => setSalesSel((prev) => toggleInSet(prev, v))}
            searchable
          />
        </ReportFilterChrome>
      </div>
    </div>
  );
}

function FilterList({
  title,
  items,
  selected,
  onToggle,
  searchable,
  bare,
}: {
  title: string;
  items: string[];
  selected: Set<string>;
  onToggle: (v: string) => void;
  searchable?: boolean;
  bare?: boolean;
}) {
  const { tf } = useI18n();
  const [q, setQ] = useState('');
  const visible = searchable
    ? items.filter((v) => !q || v.toLowerCase().includes(q.toLowerCase()))
    : items;

  return (
    <div className="h-full min-h-0 flex flex-col px-2 py-1.5">
      {!bare && title ? (
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
          {title}
        </div>
      ) : null}
      {searchable ? (
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tf('sheets.search', 'Ara…')}
          className="mb-1.5 h-7 px-2 text-[12px] border border-slate-200 rounded-none"
        />
      ) : null}
      <div className="flex-1 overflow-y-auto space-y-0.5">
        {visible.map((v) => {
          const on = selected.has(v);
          return (
            <label
              key={v}
              className={[
                'flex items-center gap-2 px-1.5 py-1 cursor-pointer text-[12px]',
                on ? 'bg-slate-100 text-slate-900 font-medium' : 'text-slate-700 hover:bg-slate-50',
              ].join(' ')}
            >
              <Checkbox checked={on} onCheckedChange={() => onToggle(v)} />
              <span className="whitespace-nowrap font-mono tabular-nums leading-snug">
                {v}
              </span>
            </label>
          );
        })}
        {!visible.length ? (
          <p className="text-[11px] text-slate-400 px-1.5 py-2">{tf('sheets.noRecords', 'Kayıt yok')}</p>
        ) : null}
      </div>
    </div>
  );
}

export default AgingReportSheet;
