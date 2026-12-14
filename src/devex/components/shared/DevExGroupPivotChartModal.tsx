/**
 * Gruplama → pivot + seçilebilir grafik + kaydedilebilir dashboard.
 * RetailEX DevExGroupPivotChartModal ile aynı giriş noktası; stacked/combo/donut,
 * sum/avg/count ölçü, PNG/SVG/yazdır ve mobil uyum eklenmiştir.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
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
  AreaChart as AreaChartIcon,
  ArrowLeft,
  BarChart3,
  Bookmark,
  BookmarkPlus,
  Download,
  FileImage,
  Layers,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Pin,
  Printer,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { PercentBodyModal } from './PercentBodyModal';
import { useLanguage } from '../../contexts/LanguageContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useResponsive } from '../../hooks/useResponsive';
import {
  limitPieChartPoints,
  toDevExPivotChartPoints,
  type DevExPivotMetricDef,
  type DevExPivotRow,
  type DevExPivotChartPoint,
} from '../../utils/devExGroupPivot';
import {
  deleteDevExPivotDashboard,
  listDevExPivotDashboards,
  MAX_COMPARE_METRICS,
  normalizePivotMetricIds,
  pickBestPivotMetricId,
  pivotMetricDataKey,
  pivotMetricsHaveData,
  pivotPinQueryId,
  resolveSnapshotMetricIds,
  saveDevExPivotDashboard,
  type DevExPivotAggMode,
  type DevExPivotChartKind,
  type DevExPivotDashboardSnapshot,
} from '../../utils/devExPivotDashboardStore';
import { formatNumber } from '../../utils/formatNumber';
import { exportGroupDashboardToExcel } from '../../utils/groupDashboardExcelExport';
import { exportChartPng, exportChartSvg, printChart } from '../../utils/devExChartExport';
import { addDashboardPin } from '@/lib/dashboard-pins';

const CHART_COLORS = [
  '#1e3a8a',
  '#059669',
  '#d97706',
  '#dc2626',
  '#0891b2',
  '#7c3aed',
  '#db2777',
  '#65a30d',
];

const CHART_KINDS: Array<{
  id: DevExPivotChartKind;
  icon: typeof BarChart3;
  labelKey: string;
  fallback: string;
}> = [
  { id: 'pivot', icon: Table2, labelKey: 'gridPivotTab', fallback: 'Pivot' },
  { id: 'bar', icon: BarChart3, labelKey: 'gridChartBarTab', fallback: 'Sütun' },
  { id: 'hbar', icon: BarChart3, labelKey: 'gridChartHBarTab', fallback: 'Yatay' },
  { id: 'stacked', icon: Layers, labelKey: 'gridChartStackedTab', fallback: 'Yığın' },
  { id: 'line', icon: LineChartIcon, labelKey: 'gridChartLineTab', fallback: 'Çizgi' },
  { id: 'area', icon: AreaChartIcon, labelKey: 'gridChartAreaTab', fallback: 'Alan' },
  { id: 'combo', icon: BarChart3, labelKey: 'gridChartComboTab', fallback: 'Kombo' },
  { id: 'pie', icon: PieChartIcon, labelKey: 'gridChartPieTab', fallback: 'Pasta' },
  { id: 'donut', icon: PieChartIcon, labelKey: 'gridChartDonutTab', fallback: 'Halka' },
];

const AGG_MODES: Array<{ id: DevExPivotAggMode; labelKey: string; fallback: string }> = [
  { id: 'sum', labelKey: 'gridPivotAggSum', fallback: 'Toplam' },
  { id: 'avg', labelKey: 'gridPivotAggAvg', fallback: 'Ortalama' },
  { id: 'count', labelKey: 'gridPivotAggCount', fallback: 'Adet' },
];

export type DevExGroupPivotChartModalProps = {
  onClose: () => void;
  groupColumnLabel: string;
  rows: DevExPivotRow[];
  metrics: DevExPivotMetricDef[];
  defaultMetricId?: string | null;
  storageNamespace?: string;
  reportTitle?: string;
};

function applyAggMode(
  points: DevExPivotChartPoint[],
  rows: readonly DevExPivotRow[],
  metricIds: readonly string[],
  aggMode: DevExPivotAggMode,
): DevExPivotChartPoint[] {
  if (aggMode === 'sum') return points;
  if (aggMode === 'count') {
    return points.map((p, i) => ({
      ...p,
      count: (rows[i]?.count != null ? Number(rows[i].count) : Number(p.count)) || 0,
    }));
  }
  // avg: her metrik için sum / count
  return points.map((p, i) => {
    const count = Math.max(1, (rows[i]?.count != null ? Number(rows[i].count) : Number(p.count)) || 1);
    const next: DevExPivotChartPoint = { ...p };
    for (const id of metricIds) {
      if (id === '__count__') continue;
      const key = pivotMetricDataKey(id);
      const raw = Number(p[key]);
      next[key] = Number.isFinite(raw) ? raw / count : 0;
    }
    return next;
  });
}

export function DevExGroupPivotChartModal({
  onClose,
  groupColumnLabel,
  rows: initialRows,
  metrics: initialMetrics,
  defaultMetricId,
  storageNamespace = 'default',
  reportTitle,
}: DevExGroupPivotChartModalProps) {
  const { tm } = useLanguage();
  const { darkMode } = useTheme();
  const { isMobile } = useResponsive();
  const scope = storageNamespace.trim() || 'default';
  const chartHostRef = useRef<HTMLDivElement>(null);

  const [rows, setRows] = useState(initialRows);
  const [metrics, setMetrics] = useState(initialMetrics);
  const [groupLabel, setGroupLabel] = useState(groupColumnLabel);
  const [chartKind, setChartKind] = useState<DevExPivotChartKind>('bar');
  const [aggMode, setAggMode] = useState<DevExPivotAggMode>('sum');
  const [metricIds, setMetricIds] = useState<string[]>(() =>
    normalizePivotMetricIds([
      pickBestPivotMetricId(initialRows, initialMetrics, defaultMetricId),
    ]),
  );
  const [metricsMenuOpen, setMetricsMenuOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [dashTitle, setDashTitle] = useState(
    () => `${reportTitle || tm('gridPivotChartTitle') || 'Dashboard'} — ${groupColumnLabel}`.slice(0, 80),
  );
  const [saved, setSaved] = useState<DevExPivotDashboardSnapshot[]>(() => listDevExPivotDashboards(scope));
  const [activeDashId, setActiveDashId] = useState<string | null>(null);

  useEffect(() => {
    setRows(initialRows);
    setMetrics(initialMetrics);
    setGroupLabel(groupColumnLabel);
    setMetricIds(
      normalizePivotMetricIds([
        pickBestPivotMetricId(initialRows, initialMetrics, defaultMetricId),
      ]),
    );
  }, [initialRows, initialMetrics, groupColumnLabel, defaultMetricId]);

  const basePoints = useMemo(() => toDevExPivotChartPoints(rows), [rows]);
  const metricOptions = useMemo(
    () => [{ id: '__count__', label: tm('gridPivotRowCount') || 'Kayıt adedi' }, ...metrics],
    [metrics, tm],
  );

  const effectiveMetricIds = useMemo(() => {
    if (aggMode === 'count') return ['__count__'];
    if (chartKind === 'pie' || chartKind === 'donut') {
      return normalizePivotMetricIds(metricIds.slice(0, 1));
    }
    return normalizePivotMetricIds(metricIds);
  }, [aggMode, chartKind, metricIds]);

  const chartPoints = useMemo(
    () => applyAggMode(basePoints, rows, effectiveMetricIds, aggMode),
    [basePoints, rows, effectiveMetricIds, aggMode],
  );

  const selectedSeries = useMemo(() => {
    return effectiveMetricIds.map((id, i) => {
      const opt = metricOptions.find((m) => m.id === id);
      const baseLabel = opt?.label || id;
      const label =
        aggMode === 'avg' && id !== '__count__'
          ? `${baseLabel} (${tm('gridPivotAggAvg') || 'Ort.'})`
          : baseLabel;
      return {
        id,
        dataKey: pivotMetricDataKey(id),
        label,
        color: CHART_COLORS[i % CHART_COLORS.length],
      };
    });
  }, [effectiveMetricIds, metricOptions, aggMode, tm]);

  const hasChartData = pivotMetricsHaveData(
    rows,
    selectedSeries.map((s) => s.id),
  );

  const groupSummary = useMemo(() => {
    const totalRecords = rows.reduce((a, r) => a + (Number(r.count) || 0), 0);
    let top = rows[0] || null;
    for (const r of rows) {
      if (!top || (Number(r.count) || 0) > (Number(top.count) || 0)) top = r;
    }
    const primaryId = selectedSeries[0]?.id || '__count__';
    const primaryTotal =
      primaryId === '__count__'
        ? totalRecords
        : rows.reduce((a, r) => a + (Number(r.values[primaryId]) || 0), 0);
    const primaryLabel = selectedSeries[0]?.label || tm('gridPivotRowCount') || 'Kayıt';
    return {
      groupCount: rows.length,
      totalRecords,
      topLabel: top?.label || '—',
      topCount: top?.count || 0,
      primaryLabel,
      primaryTotal:
        aggMode === 'avg' && primaryId !== '__count__' && totalRecords > 0
          ? primaryTotal / totalRecords
          : primaryTotal,
    };
  }, [rows, selectedSeries, aggMode, tm]);

  const toggleMetricId = (id: string) => {
    if (aggMode === 'count') return;
    setMetricIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return normalizePivotMetricIds(prev.filter((x) => x !== id));
      }
      if (chartKind === 'pie' || chartKind === 'donut') {
        return [id];
      }
      if (prev.length >= MAX_COMPARE_METRICS) {
        toast.message(
          (tm('gridPivotMetricsMax') || `En fazla ${MAX_COMPARE_METRICS} metrik`).replace(
            '{count}',
            String(MAX_COMPARE_METRICS),
          ),
        );
        return prev;
      }
      return normalizePivotMetricIds([...prev, id]);
    });
  };

  const shell = darkMode ? 'bg-gray-800 text-gray-100 border-gray-600' : 'bg-white text-gray-900 border-gray-200';
  const muted = darkMode ? 'text-gray-400' : 'text-gray-500';
  const card = darkMode ? 'bg-gray-800 border-gray-600' : 'bg-white border-gray-200';
  const inputCls = darkMode
    ? 'bg-gray-700 border-gray-600 text-gray-100'
    : 'bg-white border-gray-300 text-gray-900';

  const refreshSaved = () => setSaved(listDevExPivotDashboards(scope));

  const handleExportExcel = () => {
    exportGroupDashboardToExcel(
      {
        groupColumnLabel: groupLabel,
        countLabel: tm('gridPivotRowCount') || 'Kayıt adedi',
        metrics,
        rows,
        chartKind,
        selectedMetricIds: selectedSeries.map((s) => s.id),
      },
      'grup_dashboard',
    );
    toast.success(tm('exportExcel') || 'Excel');
  };

  const handleExportPng = async () => {
    if (chartKind === 'pivot') {
      toast.message(tm('gridChartExportNeedChart') || 'Önce bir grafik tipi seçin.');
      return;
    }
    const ok = await exportChartPng(chartHostRef.current, dashTitle || 'grafik');
    if (ok) toast.success(tm('gridChartExportPngOk') || 'PNG indirildi');
    else toast.error(tm('gridChartExportFail') || 'Grafik dışa aktarılamadı');
  };

  const handleExportSvg = () => {
    if (chartKind === 'pivot') {
      toast.message(tm('gridChartExportNeedChart') || 'Önce bir grafik tipi seçin.');
      return;
    }
    const ok = exportChartSvg(chartHostRef.current, dashTitle || 'grafik');
    if (ok) toast.success(tm('gridChartExportSvgOk') || 'SVG indirildi');
    else toast.error(tm('gridChartExportFail') || 'Grafik dışa aktarılamadı');
  };

  const handlePrint = () => {
    if (chartKind === 'pivot') {
      window.print();
      return;
    }
    const ok = printChart(chartHostRef.current, dashTitle || tm('gridPivotChartTitle') || 'Grafik');
    if (!ok) toast.error(tm('gridChartExportFail') || 'Yazdırma hazırlanamadı');
  };

  const persistSnapshot = (existingId?: string | null) =>
    saveDevExPivotDashboard({
      id: existingId || undefined,
      title: dashTitle,
      scope,
      groupColumnLabel: groupLabel,
      chartKind,
      metricId: metricIds[0] || '__count__',
      metricIds,
      aggMode,
      rows,
      metrics,
    });

  const handleSave = () => {
    const snap = persistSnapshot(activeDashId);
    setActiveDashId(snap.id);
    refreshSaved();
    toast.success(tm('gridPivotDashSaved') || 'Dashboard kaydedildi');
  };

  const handlePinToDashboard = () => {
    const snap = persistSnapshot(activeDashId);
    setActiveDashId(snap.id);
    refreshSaved();
    addDashboardPin({
      queryId: pivotPinQueryId(snap.id),
      name: snap.title,
      category: 'Grup grafiği',
      description: `${snap.groupColumnLabel} · ${snap.chartKind} · ${snap.aggMode || 'sum'}`,
      kind: 'bar',
    });
    toast.success(tm('gridPivotDashPinned') || 'Canlı panele eklendi');
  };

  const handleLoad = (dash: DevExPivotDashboardSnapshot) => {
    setActiveDashId(dash.id);
    setDashTitle(dash.title);
    setGroupLabel(dash.groupColumnLabel);
    setRows(dash.rows);
    setMetrics(dash.metrics);
    setChartKind(dash.chartKind);
    setAggMode(dash.aggMode || 'sum');
    setMetricIds(resolveSnapshotMetricIds(dash));
    setSavedOpen(false);
    toast.message(tm('gridPivotDashLoaded') || 'Dashboard yüklendi');
  };

  const handleDelete = (id: string) => {
    deleteDevExPivotDashboard(id);
    if (activeDashId === id) setActiveDashId(null);
    refreshSaved();
  };

  const tickFill = darkMode ? '#d1d5db' : '#374151';
  const gridStroke = darkMode ? '#4b5563' : '#e5e7eb';

  const renderChart = () => {
    if (!hasChartData) {
      return (
        <div className={`flex h-full w-full items-center justify-center ${card}`}>
          <p className={`text-sm px-6 text-center max-w-md ${muted}`}>
            {tm('gridPivotMetricEmpty') ||
              'Seçili metrikte değer yok. Başka bir metrik seçin (ör. tutar veya Kayıt adedi).'}
          </p>
        </div>
      );
    }

    const commonMargin = { top: 16, right: 20, left: 8, bottom: 8 };

    const wrap = (node: ReactNode) => (
      <div
        ref={chartHostRef}
        className={`relative h-full w-full min-h-[min(60vh,420px)] sm:min-h-[min(68vh,560px)] rounded-xl border shadow-sm ${card}`}
      >
        <div className="absolute inset-0 p-2 sm:p-3">{node}</div>
      </div>
    );

    if (chartKind === 'pie' || chartKind === 'donut') {
      const pie = selectedSeries[0];
      const dataKey = pie?.dataKey || 'count';
      const limited = limitPieChartPoints(
        chartPoints,
        dataKey,
        isMobile ? 8 : 12,
        tm('gridChartPieOther') || 'Diğer',
      );
      const pieData = limited.points;
      const total = pieData.reduce((a, p) => a + (Math.abs(Number(p[dataKey]) || 0)), 0) || 1;
      const inner = chartKind === 'donut' ? '42%' : '0%';
      return wrap(
        <div className="flex h-full w-full min-h-0 flex-col sm:flex-row gap-2 p-1">
          <div className="relative flex-1 min-h-[220px] sm:min-h-0 min-w-0">
            {limited.hidden > 0 && (
              <p className={`absolute left-2 top-1 z-[1] text-[10px] font-medium ${muted}`}>
                {(tm('gridChartPieTopN') || 'İlk {shown} dilim + Diğer ({hidden} grup)')
                  .replace('{shown}', String(limited.shown))
                  .replace('{hidden}', String(limited.hidden))}
              </p>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey={dataKey}
                  nameKey="name"
                  cx="50%"
                  cy="52%"
                  innerRadius={inner}
                  outerRadius={isMobile ? '58%' : '68%'}
                  paddingAngle={pieData.length > 8 ? 1 : 2}
                >
                  {pieData.map((_, i) => (
                    <Cell
                      key={`c-${i}`}
                      fill={
                        i === pieData.length - 1 && limited.hidden > 0
                          ? darkMode
                            ? '#64748b'
                            : '#94a3b8'
                          : CHART_COLORS[i % CHART_COLORS.length]
                      }
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v: number, name: string) => [
                    `${formatNumber(Number(v) || 0, 2)} (${Math.round(((Math.abs(Number(v) || 0) / total) * 100))}%)`,
                    name,
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <aside
            className={`sm:w-52 shrink-0 max-h-[38%] sm:max-h-none overflow-y-auto rounded-lg border px-2 py-1.5 ${
              darkMode ? 'border-gray-700 bg-gray-900/60' : 'border-gray-200 bg-slate-50'
            }`}
          >
            <p className={`sticky top-0 pb-1 text-[9px] font-bold uppercase tracking-wide ${muted}`}>
              {tm('gridChartPieLegend') || 'Dilimler'}
              {limited.hidden > 0 ? ` · ${pieData.length}` : ''}
            </p>
            <ul className="space-y-1">
              {pieData.map((p, i) => {
                const val = Math.abs(Number(p[dataKey]) || 0);
                const pct = Math.round((val / total) * 100);
                const color =
                  i === pieData.length - 1 && limited.hidden > 0
                    ? darkMode
                      ? '#64748b'
                      : '#94a3b8'
                    : CHART_COLORS[i % CHART_COLORS.length];
                return (
                  <li key={`${p.name}-${i}`} className="flex items-start gap-1.5 text-[11px]">
                    <span
                      className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm"
                      style={{ backgroundColor: color }}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium" title={String(p.name)}>
                        {p.name}
                      </span>
                      <span className={`tabular-nums ${muted}`}>
                        {formatNumber(val, 2)} · %{pct}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </aside>
        </div>,
      );
    }

    if (chartKind === 'hbar') {
      return wrap(
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartPoints} layout="vertical" margin={{ ...commonMargin, left: isMobile ? 48 : 80 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis type="number" tick={{ fontSize: 11, fill: tickFill }} />
            <YAxis
              type="category"
              dataKey="name"
              width={isMobile ? 46 : 78}
              tick={{ fontSize: isMobile ? 9 : 11, fill: tickFill }}
            />
            <Tooltip formatter={(v: number) => formatNumber(Number(v) || 0, 2)} />
            <Legend />
            {selectedSeries.map((s) => (
              <Bar key={s.id} dataKey={s.dataKey} name={s.label} fill={s.color} radius={[0, 4, 4, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>,
      );
    }

    if (chartKind === 'line') {
      return wrap(
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartPoints} margin={{ ...commonMargin, bottom: 48 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis dataKey="name" angle={-22} textAnchor="end" height={58} tick={{ fontSize: 11, fill: tickFill }} />
            <YAxis tick={{ fontSize: 11, fill: tickFill }} />
            <Tooltip formatter={(v: number) => formatNumber(Number(v) || 0, 2)} />
            <Legend />
            {selectedSeries.map((s) => (
              <Line
                key={s.id}
                type="monotone"
                dataKey={s.dataKey}
                name={s.label}
                stroke={s.color}
                strokeWidth={2.5}
                dot
              />
            ))}
          </LineChart>
        </ResponsiveContainer>,
      );
    }

    if (chartKind === 'area') {
      return wrap(
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartPoints} margin={{ ...commonMargin, bottom: 48 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis dataKey="name" angle={-22} textAnchor="end" height={58} tick={{ fontSize: 11, fill: tickFill }} />
            <YAxis tick={{ fontSize: 11, fill: tickFill }} />
            <Tooltip formatter={(v: number) => formatNumber(Number(v) || 0, 2)} />
            <Legend />
            {selectedSeries.map((s) => (
              <Area
                key={s.id}
                type="monotone"
                dataKey={s.dataKey}
                name={s.label}
                stroke={s.color}
                fill={s.color}
                fillOpacity={0.35}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>,
      );
    }

    if (chartKind === 'stacked') {
      return wrap(
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartPoints} margin={{ ...commonMargin, bottom: 48 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis dataKey="name" angle={-22} textAnchor="end" height={58} tick={{ fontSize: 11, fill: tickFill }} />
            <YAxis tick={{ fontSize: 11, fill: tickFill }} />
            <Tooltip formatter={(v: number) => formatNumber(Number(v) || 0, 2)} />
            <Legend />
            {selectedSeries.map((s) => (
              <Bar
                key={s.id}
                dataKey={s.dataKey}
                name={s.label}
                stackId="stack"
                fill={s.color}
                radius={[0, 0, 0, 0]}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>,
      );
    }

    if (chartKind === 'combo') {
      const [first, ...rest] = selectedSeries;
      return wrap(
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartPoints} margin={{ ...commonMargin, bottom: 48 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
            <XAxis dataKey="name" angle={-22} textAnchor="end" height={58} tick={{ fontSize: 11, fill: tickFill }} />
            <YAxis tick={{ fontSize: 11, fill: tickFill }} />
            <Tooltip formatter={(v: number) => formatNumber(Number(v) || 0, 2)} />
            <Legend />
            {first ? (
              <Bar dataKey={first.dataKey} name={first.label} fill={first.color} radius={[4, 4, 0, 0]} />
            ) : null}
            {rest.map((s) => (
              <Line
                key={s.id}
                type="monotone"
                dataKey={s.dataKey}
                name={s.label}
                stroke={s.color}
                strokeWidth={2.5}
                dot
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>,
      );
    }

    return wrap(
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartPoints} margin={{ ...commonMargin, bottom: 48 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
          <XAxis dataKey="name" angle={-22} textAnchor="end" height={58} tick={{ fontSize: 11, fill: tickFill }} />
          <YAxis tick={{ fontSize: 11, fill: tickFill }} />
          <Tooltip formatter={(v: number) => formatNumber(Number(v) || 0, 2)} />
          <Legend />
          {selectedSeries.map((s) => (
            <Bar key={s.id} dataKey={s.dataKey} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>,
    );
  };

  const savedPanel = (
    <aside
      className={`${
        isMobile
          ? savedOpen
            ? 'absolute inset-x-0 bottom-0 z-10 max-h-[45%] rounded-t-xl border-t shadow-xl'
            : 'hidden'
          : 'relative w-52 shrink-0 border-l'
      } flex flex-col min-h-0 ${darkMode ? 'bg-gray-900 border-gray-700' : 'bg-white border-gray-200'}`}
    >
      <p
        className={`px-3 py-2 text-[10px] font-bold uppercase tracking-wide flex items-center justify-between gap-1 border-b ${muted} ${
          darkMode ? 'border-gray-700' : 'border-gray-100'
        }`}
      >
        <span className="inline-flex items-center gap-1">
          <Bookmark className="w-3 h-3" />
          {tm('gridPivotDashList') || 'Kayıtlı'}
        </span>
        {isMobile && (
          <button type="button" className="p-1" onClick={() => setSavedOpen(false)} aria-label={tm('close') || 'Kapat'}>
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </p>
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {saved.length === 0 ? (
          <p className={`text-[11px] px-1 ${muted}`}>{tm('gridPivotDashEmpty') || 'Henüz kayıt yok.'}</p>
        ) : (
          saved.map((d) => (
            <div
              key={d.id}
              className={`rounded-lg border px-2 py-1.5 ${
                activeDashId === d.id
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40'
                  : darkMode
                    ? 'border-gray-600 bg-gray-800'
                    : 'border-gray-200 bg-slate-50'
              }`}
            >
              <button type="button" className="w-full text-left" onClick={() => handleLoad(d)}>
                <div className="text-[11px] font-semibold truncate">{d.title}</div>
                <div className={`text-[10px] ${muted} truncate`}>
                  {d.groupColumnLabel} · {d.chartKind}
                  {d.aggMode ? ` · ${d.aggMode}` : ''}
                </div>
              </button>
              <button
                type="button"
                className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-red-600 hover:underline"
                onClick={() => handleDelete(d.id)}
              >
                <Trash2 className="w-3 h-3" />
                {tm('delete') || 'Sil'}
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  );

  return (
    <PercentBodyModal
      onClose={onClose}
      size="viewport"
      shellClassName={darkMode ? '!bg-gray-900 text-gray-100' : ''}
      ariaLabel={tm('gridPivotChartTitle') || 'Grup pivot / grafik'}
    >
      <div className={`flex items-center justify-between gap-3 px-3 sm:px-4 py-2.5 border-b shrink-0 ${shell}`}>
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className={`inline-flex items-center gap-1.5 shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              darkMode
                ? 'border-gray-600 hover:bg-gray-700 text-gray-100'
                : 'border-gray-300 hover:bg-gray-50 text-gray-800'
            }`}
            aria-label={tm('back') || 'Geri dön'}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{tm('back') || 'Geri dön'}</span>
          </button>
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight truncate">
              {tm('gridPivotDashTitle') || 'Grup dashboard'}
            </h2>
            <p className={`text-[11px] ${muted} truncate`}>
              {groupLabel}
              {' · '}
              {rows.length} {tm('gridPivotGroups') || 'grup'}
              {activeDashId ? ` · ${tm('gridPivotDashSavedBadge') || 'Kayıtlı'}` : ''}
              {' · '}
              {aggMode}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`p-1.5 rounded-lg ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`}
          aria-label={tm('close') || 'Kapat'}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div
        className={`grid grid-cols-2 sm:grid-cols-4 gap-2 px-3 sm:px-4 py-2 border-b shrink-0 ${
          darkMode ? 'bg-gray-900/80 border-gray-700' : 'bg-slate-50 border-gray-200'
        }`}
        aria-label={tm('gridPivotSummary') || 'Grup özeti'}
      >
        <div className={`rounded-lg border px-2.5 py-1.5 ${card}`}>
          <div className={`text-[9px] uppercase tracking-wide font-bold ${muted}`}>
            {tm('gridPivotGroups') || 'Gruplar'}
          </div>
          <div className="text-sm font-bold tabular-nums">{formatNumber(groupSummary.groupCount, 0)}</div>
        </div>
        <div className={`rounded-lg border px-2.5 py-1.5 ${card}`}>
          <div className={`text-[9px] uppercase tracking-wide font-bold ${muted}`}>
            {tm('gridPivotTotalRecords') || 'Toplam kayıt'}
          </div>
          <div className="text-sm font-bold tabular-nums">{formatNumber(groupSummary.totalRecords, 0)}</div>
        </div>
        <div className={`rounded-lg border px-2.5 py-1.5 ${card}`}>
          <div className={`text-[9px] uppercase tracking-wide font-bold ${muted}`}>
            {tm('gridPivotTopGroup') || 'En büyük grup'}
          </div>
          <div className="text-sm font-bold truncate" title={groupSummary.topLabel}>
            {groupSummary.topLabel}
            <span className={`ml-1 text-[10px] font-semibold ${muted}`}>
              ({formatNumber(groupSummary.topCount, 0)})
            </span>
          </div>
        </div>
        <div className={`rounded-lg border px-2.5 py-1.5 ${card}`}>
          <div className={`text-[9px] uppercase tracking-wide font-bold truncate ${muted}`}>
            {groupSummary.primaryLabel}
          </div>
          <div className="text-sm font-bold tabular-nums">
            {formatNumber(groupSummary.primaryTotal, groupSummary.primaryLabel === (tm('gridPivotRowCount') || 'Kayıt adedi') ? 0 : 2)}
          </div>
        </div>
      </div>

      <div
        className={`flex flex-wrap items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-2 border-b shrink-0 ${
          darkMode ? 'bg-gray-800/80 border-gray-700' : 'bg-white border-gray-200'
        }`}
      >
        <div className="flex flex-wrap gap-1 max-w-full">
          {CHART_KINDS.map(({ id, icon: Icon, labelKey, fallback }) => {
            const active = chartKind === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setChartKind(id)}
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 sm:px-2 py-1.5 text-[10px] font-semibold ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : darkMode
                      ? 'border-gray-600 bg-gray-800 text-gray-200 hover:border-indigo-400'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className={isMobile ? 'sr-only sm:not-sr-only' : ''}>{tm(labelKey) || fallback}</span>
              </button>
            );
          })}
        </div>

        <div className="flex rounded-md border overflow-hidden">
          {AGG_MODES.map(({ id, labelKey, fallback }) => {
            const active = aggMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setAggMode(id)}
                className={`px-2 py-1.5 text-[10px] font-semibold ${
                  active
                    ? 'bg-slate-800 text-white'
                    : darkMode
                      ? 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                      : 'bg-white text-gray-700 hover:bg-slate-50'
                }`}
              >
                {tm(labelKey) || fallback}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <button
            type="button"
            disabled={chartKind === 'pivot' || aggMode === 'count'}
            onClick={() => setMetricsMenuOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-semibold disabled:opacity-50 ${
              darkMode
                ? 'border-gray-600 bg-gray-800 text-gray-100 hover:border-indigo-400'
                : 'border-gray-200 bg-white text-gray-800 hover:border-indigo-300'
            }`}
          >
            <span className="uppercase tracking-wide text-[9px] opacity-70">
              {tm('gridPivotMetrics') || 'Metrikler'}
            </span>
            <span className="tabular-nums">
              {selectedSeries.length}/{metricOptions.length}
            </span>
          </button>
          {metricsMenuOpen && chartKind !== 'pivot' && aggMode !== 'count' && (
            <div
              className={`absolute left-0 top-full z-20 mt-1 w-64 max-h-64 overflow-y-auto rounded-lg border shadow-lg p-2 space-y-1 ${
                darkMode ? 'bg-gray-900 border-gray-600' : 'bg-white border-gray-200'
              }`}
            >
              <p className={`px-1 pb-1 text-[10px] ${muted}`}>
                {chartKind === 'pie' || chartKind === 'donut'
                  ? tm('gridPivotMetricsPieHint') || 'Pasta/halka: tek metrik'
                  : tm('gridPivotMetricsCompareHint') ||
                    `Karşılaştırma için birden fazla seçin (max ${MAX_COMPARE_METRICS})`}
              </p>
              {metricOptions.map((m) => {
                const checked = metricIds.includes(m.id);
                return (
                  <label
                    key={m.id}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs cursor-pointer ${
                      darkMode ? 'hover:bg-gray-800' : 'hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="rounded border-gray-400"
                      checked={checked}
                      onChange={() => toggleMetricId(m.id)}
                    />
                    <span className="truncate">{m.label}</span>
                  </label>
                );
              })}
              <button
                type="button"
                className={`w-full mt-1 rounded-md px-2 py-1 text-[10px] font-bold ${
                  darkMode ? 'bg-gray-800 text-gray-300' : 'bg-slate-100 text-slate-600'
                }`}
                onClick={() => setMetricsMenuOpen(false)}
              >
                {tm('close') || 'Kapat'}
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-[4px]" />

        <input
          className={`rounded-md border px-2 py-1.5 text-xs w-36 sm:w-44 max-w-full ${inputCls}`}
          value={dashTitle}
          onChange={(e) => setDashTitle(e.target.value)}
          placeholder={tm('gridPivotDashTitlePh') || 'Dashboard adı'}
        />

        <button
          type="button"
          onClick={handleExportExcel}
          disabled={rows.length === 0}
          className="inline-flex items-center gap-1 rounded-md border border-emerald-600 bg-emerald-50 px-2 sm:px-3 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
          title={tm('exportExcel') || 'Excel'}
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{tm('exportExcel') || 'Excel'}</span>
        </button>
        <button
          type="button"
          onClick={() => void handleExportPng()}
          disabled={rows.length === 0 || chartKind === 'pivot'}
          className="inline-flex items-center gap-1 rounded-md border border-sky-600 bg-sky-50 px-2 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
          title={tm('gridChartExportPng') || 'PNG'}
        >
          <FileImage className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">PNG</span>
        </button>
        <button
          type="button"
          onClick={handleExportSvg}
          disabled={rows.length === 0 || chartKind === 'pivot'}
          className="inline-flex items-center gap-1 rounded-md border border-violet-600 bg-violet-50 px-2 py-1.5 text-[11px] font-bold text-violet-800 hover:bg-violet-100 disabled:opacity-50"
          title={tm('gridChartExportSvg') || 'SVG'}
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">SVG</span>
        </button>
        <button
          type="button"
          onClick={handlePrint}
          disabled={rows.length === 0}
          className="inline-flex items-center gap-1 rounded-md border border-slate-400 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          title={tm('print') || 'Yazdır'}
        >
          <Printer className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2 sm:px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700"
        >
          <BookmarkPlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {activeDashId ? tm('gridPivotDashUpdate') || 'Güncelle' : tm('gridPivotDashSaveBtn') || 'Kaydet'}
          </span>
        </button>
        <button
          type="button"
          onClick={handlePinToDashboard}
          disabled={rows.length === 0}
          className="inline-flex items-center gap-1 rounded-md border border-sky-600 bg-sky-50 px-2 sm:px-3 py-1.5 text-[11px] font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-50"
          title={tm('gridPivotDashPinHint') || 'Canlı panele pinle'}
        >
          <Pin className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{tm('gridPivotDashPin') || 'Panele pinle'}</span>
        </button>
        {isMobile && (
          <button
            type="button"
            onClick={() => setSavedOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] font-bold ${
              darkMode ? 'border-gray-600' : 'border-gray-300'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className={`relative flex-1 min-h-0 flex gap-0 overflow-hidden ${darkMode ? 'bg-gray-950' : 'bg-slate-100'}`}>
        <div className="flex-1 min-w-0 min-h-0 p-2 sm:p-3 flex flex-col">
          {rows.length === 0 ? (
            <div className={`flex-1 flex items-center justify-center rounded-xl border ${card}`}>
              <p className={`text-sm ${muted}`}>{tm('gridPivotNoData') || 'Grafik için grup verisi yok.'}</p>
            </div>
          ) : chartKind === 'pivot' ? (
            <div className={`flex-1 min-h-0 overflow-auto rounded-xl border shadow-sm ${card}`}>
              <table className="min-w-full text-xs">
                <thead className={darkMode ? 'bg-indigo-950/80 sticky top-0 z-[1]' : 'bg-indigo-50 sticky top-0 z-[1]'}>
                  <tr>
                    <th className="text-left px-3 py-2.5 font-bold border-b">{groupLabel}</th>
                    <th className="text-right px-3 py-2.5 font-bold border-b">
                      {tm('gridPivotRowCount') || 'Kayıt adedi'}
                    </th>
                    {metrics.map((m) => (
                      <th key={m.id} className="text-right px-3 py-2.5 font-bold border-b">
                        {m.label}
                        {aggMode === 'avg' ? ` (${tm('gridPivotAggAvg') || 'Ort.'})` : ''}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => (
                    <tr
                      key={r.key}
                      className={
                        idx % 2 === 0
                          ? darkMode
                            ? 'bg-gray-800'
                            : 'bg-white'
                          : darkMode
                            ? 'bg-gray-800/60'
                            : 'bg-slate-50'
                      }
                    >
                      <td className="px-3 py-2 border-b font-medium">{r.label}</td>
                      <td className="px-3 py-2 border-b text-right tabular-nums">{formatNumber(r.count, 0)}</td>
                      {metrics.map((m) => {
                        const raw = Number(r.values[m.id] ?? 0);
                        const value = aggMode === 'avg' ? raw / Math.max(1, r.count) : raw;
                        return (
                          <td key={m.id} className="px-3 py-2 border-b text-right tabular-nums">
                            {formatNumber(value, 2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="flex-1 min-h-0 w-full">{renderChart()}</div>
          )}
        </div>

        {!isMobile && savedPanel}
        {isMobile && savedOpen && savedPanel}
      </div>

      <div className={`flex justify-between items-center gap-2 px-4 py-2 border-t shrink-0 ${shell}`}>
        <button
          type="button"
          onClick={onClose}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-semibold rounded-lg border ${
            darkMode ? 'border-gray-600 hover:bg-gray-700' : 'border-gray-300 hover:bg-gray-50'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
          {tm('back') || 'Geri dön'}
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`px-4 py-1.5 text-sm font-semibold rounded-lg border ${
            darkMode ? 'border-gray-600 hover:bg-gray-700' : 'border-gray-300 hover:bg-gray-50'
          }`}
        >
          {tm('close') || 'Kapat'}
        </button>
      </div>
    </PercentBodyModal>
  );
}

export default DevExGroupPivotChartModal;
