import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  AlertTriangle,
  Loader2,
  Package,
  Users,
  BookOpen,
  Activity,
  Inbox,
  Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { FirmPeriodBar } from './FirmPeriodBar';
import { useFirmPeriod } from '@/contexts/FirmPeriodContext';
import { exfinApi } from '@/lib/exfin-api';
import {
  DASHBOARD_PINS_EVENT,
  ensureCoreFirmPins,
  listDashboardPins,
  type DashboardPin,
} from '@/lib/dashboard-pins';
import { removeDashboardPinWithUndo } from '@/lib/remove-with-undo';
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
import { X } from 'lucide-react';
import {
  getDevExPivotDashboard,
  parsePivotPinQueryId,
  pivotMetricDataKey,
  resolveSnapshotMetricIds,
} from '@/devex/utils/devExPivotDashboardStore';
import { limitPieChartPoints, toDevExPivotChartPoints } from '@/devex/utils/devExGroupPivot';
import { ReportChartPanel } from './ReportChartPanel';
import { ReportGridLayout } from './ReportGridLayout';
import type { ReportGridItem } from '@/lib/report-grid-layout';

const CHART_COLORS = ['#1e3a8a', '#06b6d4', '#10b981', '#f59e0b', '#0f766e', '#b45309'];

const LIVE_CORE_LAYOUT: ReportGridItem[] = [
  { i: 'kpi-cari', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'kpi-stok', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'kpi-hareketsiz', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'kpi-hesap', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'chart-specode', x: 0, y: 2, w: 6, h: 6, minW: 3, minH: 4 },
  { i: 'chart-stgrp', x: 6, y: 2, w: 6, h: 6, minW: 3, minH: 4 },
  { i: 'chart-cari-city', x: 0, y: 8, w: 6, h: 6, minW: 3, minH: 4 },
  { i: 'chart-stok-panel', x: 6, y: 8, w: 6, h: 6, minW: 3, minH: 4 },
];

type WidgetStatus = 'idle' | 'ok' | 'error';

interface WidgetState {
  status: WidgetStatus;
  data: any[];
  rowCount: number;
  error?: string;
  /** İlk veri henüz gelmedi */
  initial: boolean;
}

const emptyWidget = (): WidgetState => ({
  status: 'idle',
  data: [],
  rowCount: 0,
  initial: true,
});

async function safeRun(
  queryId: string,
  firmNo: string,
  periodCode: string,
  dates?: { date_from: string; date_to: string }
): Promise<Omit<WidgetState, 'initial'>> {
  try {
    // AI / yerel kayıtlı raporlar — Mind sheet benzeri SQL çalıştır
    if (queryId.startsWith('ai-rpt-')) {
      const { getSavedAiReport } = await import('@/lib/saved-ai-reports');
      const saved = getSavedAiReport(queryId);
      if (saved?.sql) {
        const exec = await exfinApi.executeSql(saved.sql, {
          firm_no: firmNo,
          period: periodCode,
        });
        if (!exec.success || !exec.data) {
          return {
            status: 'error',
            data: [],
            rowCount: 0,
            error: exec.error || 'AI rapor SQL başarısız',
          };
        }
        const rows = Array.isArray(exec.data.data) ? exec.data.data : [];
        return {
          status: 'ok',
          data: rows,
          rowCount: exec.data.row_count ?? rows.length,
        };
      }
      if (saved?.sourceQueryId) {
        queryId = saved.sourceQueryId;
      }
    }

    const res = await exfinApi.runPoolQuery(queryId, {
      firm_no: firmNo,
      period: periodCode,
      ...(dates || {}),
    });
    if (!res.success || !res.data) {
      return {
        status: 'error',
        data: [],
        rowCount: 0,
        error: res.error || 'Sorgu başarısız',
      };
    }
    const rows = Array.isArray(res.data.data) ? res.data.data : [];
    return {
      status: 'ok',
      data: rows,
      rowCount: res.data.row_count ?? rows.length,
    };
  } catch (err: any) {
    return {
      status: 'error',
      data: [],
      rowCount: 0,
      error: err?.message || String(err),
    };
  }
}

/** Soft merge: hata + eski veri varsa eskiyi koru */
function mergeWidget(prev: WidgetState, next: Omit<WidgetState, 'initial'>): WidgetState {
  if (next.status === 'error' && !prev.initial && prev.data.length > 0) {
    return {
      ...prev,
      status: 'ok',
      error: next.error,
      initial: false,
    };
  }
  if (next.status === 'error') {
    return { ...next, initial: false };
  }
  return { ...next, error: undefined, initial: false };
}

function formatNumber(n: number): string {
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(n);
}

/** Grid paneli içinde KPI gövdesi (chrome ReportGridLayout’ta) */
function LiveKpiBody({
  value,
  icon: Icon,
  widget,
  refreshing,
}: {
  value: string;
  icon: typeof Users;
  widget: WidgetState;
  refreshing: boolean;
}) {
  const showSkeleton = widget.initial && widget.status !== 'ok';
  const showErrorOnly = widget.status === 'error' && widget.initial;

  return (
    <div className={`relative h-full flex flex-col justify-center px-3 py-2 ${refreshing && !widget.initial ? 'opacity-95' : ''}`}>
      {refreshing && !widget.initial && (
        <div className="absolute top-0 left-0 right-0 h-0.5 overflow-hidden">
          <div className="h-full w-1/3 bg-accent animate-pulse" />
        </div>
      )}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {showSkeleton ? (
            <div className="flex items-center gap-2 text-muted-foreground text-sm py-1">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : showErrorOnly ? (
            <div className="flex items-start gap-2 text-amber-700 text-xs">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span className="line-clamp-2">{widget.error || 'Veri alınamadı'}</span>
            </div>
          ) : (
            <>
              <div className="text-2xl font-semibold text-primary tracking-tight tabular-nums">
                {value}
              </div>
              {widget.error && (
                <p className="text-[11px] text-amber-600 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Önceki veri
                </p>
              )}
            </>
          )}
        </div>
        <div className="p-1.5 rounded-md bg-primary/5 text-primary shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}

function ChartOrTableShell({
  widget,
  refreshing,
  emptyLabel,
  children,
}: {
  widget: WidgetState;
  refreshing: boolean;
  emptyLabel: string;
  children: React.ReactNode;
}) {
  if (widget.initial && widget.status !== 'ok') {
    if (widget.status === 'error') {
      return (
        <div className="h-full min-h-[120px] flex items-center justify-center text-amber-700 gap-2 text-sm px-4 text-center">
          <AlertTriangle className="w-4 h-4" />
          {widget.error || 'Veri alınamadı'}
        </div>
      );
    }
    return (
      <div className="h-full min-h-[120px] flex items-center justify-center text-muted-foreground gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Yükleniyor…
      </div>
    );
  }

  if (widget.status === 'ok' && widget.data.length === 0 && !refreshing) {
    return (
      <div className="h-full min-h-[120px] flex items-center justify-center text-muted-foreground text-sm">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className={`relative ${refreshing ? 'opacity-90' : ''}`}>
      {refreshing && (
        <div className="absolute top-0 right-0 z-10">
          <Badge variant="secondary" className="gap-1 text-[10px] h-5">
            <Loader2 className="w-3 h-3 animate-spin" />
            Güncelleniyor
          </Badge>
        </div>
      )}
      {widget.error && !widget.initial && (
        <p className="text-[11px] text-amber-600 mb-2 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" />
          Güncelleme hatası — önceki veri gösteriliyor
        </p>
      )}
      {children}
    </div>
  );
}

export function InsightLiveDashboard() {
  const { language, catalog, t } = useI18n();
  const { firmNo, periodCode, dateFrom, dateTo } = useFirmPeriod();
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  /** Varsayılan kapalı — temiz izleme; açıkken DnD / resize / silme */
  const [layoutEditMode, setLayoutEditMode] = useState(false);
  const hasLoadedOnce = useRef(false);

  const [cariler, setCariler] = useState<WidgetState>(emptyWidget);
  const [stok, setStok] = useState<WidgetState>(emptyWidget);
  const [hareketsiz, setHareketsiz] = useState<WidgetState>(emptyWidget);
  const [hesap, setHesap] = useState<WidgetState>(emptyWidget);
  const [pins, setPins] = useState<DashboardPin[]>(() => listDashboardPins());
  const [pinStates, setPinStates] = useState<Record<string, WidgetState>>({});
  const [pendingRemovePin, setPendingRemovePin] = useState<DashboardPin | null>(null);

  useEffect(() => {
    setPins(ensureCoreFirmPins());
  }, []);

  useEffect(() => {
    const sync = () => setPins(listDashboardPins());
    window.addEventListener(DASHBOARD_PINS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DASHBOARD_PINS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    setBannerError(null);
    const dates =
      dateFrom && dateTo ? { date_from: dateFrom, date_to: dateTo } : undefined;
    const currentPins = listDashboardPins();
    setPins(currentPins);

    // Her widget bağımsız bitsin — biri yavaşsa diğerleri beklenmesin
    const jobs: Array<Promise<Omit<WidgetState, 'initial'>>> = [
      safeRun('ornek_cariler', firmNo, periodCode).then((r) => {
        setCariler((prev) => mergeWidget(prev, r));
        return r;
      }),
      safeRun('logo-006', firmNo, periodCode).then((r) => {
        setStok((prev) => mergeWidget(prev, r));
        return r;
      }),
      safeRun('logo-056', firmNo, periodCode, dates).then((r) => {
        setHareketsiz((prev) => mergeWidget(prev, r));
        return r;
      }),
      safeRun('logo-031', firmNo, periodCode).then((r) => {
        setHesap((prev) => mergeWidget(prev, r));
        return r;
      }),
      ...currentPins
        .filter((p) => !parsePivotPinQueryId(p.queryId))
        .map((p) =>
          safeRun(p.queryId, firmNo, periodCode, dates).then((r) => {
            setPinStates((prev) => ({
              ...prev,
              [p.queryId]: mergeWidget(prev[p.queryId] || emptyWidget(), r),
            }));
            return r;
          })
        ),
    ];

    const settled = await Promise.allSettled(jobs);
    const results = settled.map((s) =>
      s.status === 'fulfilled'
        ? s.value
        : {
            status: 'error' as const,
            data: [],
            rowCount: 0,
            error: String((s as PromiseRejectedResult).reason || 'Hata'),
          }
    );

    setPinStates((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        if (!currentPins.some((p) => p.queryId === key)) delete next[key];
      }
      return next;
    });

    const fails = results.filter((x) => x.status === 'error');
    const oks = results.filter((x) => x.status === 'ok');

    if (fails.length > 0 && oks.length === 0) {
      const msg = fails[0].error || 'Sorgular çalıştırılamadı';
      setBannerError(msg);
      toast.error('Panel güncellenemedi', { description: msg });
    } else if (fails.length > 0) {
      toast.warning(`${fails.length} widget güncellenemedi — önceki veri korundu`);
      setBannerError(`${fails.length} sorgu hata verdi; mevcut veriler ekranda.`);
    } else if (hasLoadedOnce.current) {
      toast.success(`Panel güncellendi · ${firmNo}/${periodCode}`);
    }

    hasLoadedOnce.current = true;
    setRefreshing(false);
  }, [firmNo, periodCode, dateFrom, dateTo]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshKey]);

  const stokGroupChart = useMemo(() => {
    if (stok.data.length === 0) return [];
    const map = new Map<string, number>();
    for (const row of stok.data) {
      const name = String(row.STGRPCODE || row.SPECODE2 || 'Diğer').trim() || 'Diğer';
      map.set(name, (map.get(name) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [stok]);

  const speCodeChart = useMemo(() => {
    if (stok.data.length === 0) return [];
    const map = new Map<string, number>();
    for (const row of stok.data) {
      const name = String(row.SPECODE2 || row.SPECODE || 'Diğer').trim() || 'Diğer';
      map.set(name, (map.get(name) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [stok]);

  const cariCityChart = useMemo(() => {
    if (cariler.data.length === 0) return [];
    const map = new Map<string, number>();
    for (const row of cariler.data) {
      const name = String(row.CITY || row.SPECODE || row.COUNTRY || 'Diğer').trim() || 'Diğer';
      map.set(name, (map.get(name) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name: name.slice(0, 20), value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [cariler]);

  return (
    <div className="flex flex-col min-h-full bg-slate-50">
      {refreshing && (
        <div className="h-0.5 w-full bg-slate-200 overflow-hidden sticky top-0 z-40">
          <div className="h-full w-1/3 bg-accent animate-[pulse_1s_ease-in-out_infinite] origin-left" />
        </div>
      )}

      <FirmPeriodBar
        sticky
        showFirmPeriod={false}
        showDates
        refreshing={refreshing}
        onRefreshData={() => setRefreshKey((k) => k + 1)}
      />

      <div className="max-w-[1800px] mx-auto w-full px-3 sm:px-4 md:px-6 py-4 sm:py-5 space-y-4 sm:space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-5 h-5 text-accent shrink-0" />
            <h2 className="text-lg sm:text-xl font-semibold text-primary truncate">
              Canlı Operasyon Paneli
            </h2>
            {refreshing && (
              <Badge variant="secondary" className="gap-1 text-xs shrink-0">
                <Loader2 className="w-3 h-3 animate-spin" />
                Güncelleniyor
              </Badge>
            )}
            {layoutEditMode ? (
              <Badge variant="default" className="text-xs shrink-0">
                Düzenleme aktif
              </Badge>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <p className="text-xs text-muted-foreground hidden md:block">
              Şirket/dönem üst barda · tarih üstteki aralıkta
            </p>
            <Button
              type="button"
              variant={layoutEditMode ? 'default' : 'outline'}
              size="sm"
              className="h-8 gap-1.5 shrink-0"
              onClick={() => setLayoutEditMode((v) => !v)}
              title={
                layoutEditMode
                  ? 'Düzenlemeyi kapat — temiz izleme'
                  : 'Düzeni taşı / boyutlandır / widget sil'
              }
            >
              <Pencil className="w-3.5 h-3.5" />
              {layoutEditMode ? 'Düzenlemeyi kapat' : 'Düzenleme aktif'}
            </Button>
          </div>
        </div>

        {bannerError && (
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{bannerError}</span>
          </div>
        )}

        <ReportGridLayout
          storageKey="live-ops-core"
          defaults={LIVE_CORE_LAYOUT}
          rowHeight={48}
          compact
          editMode={layoutEditMode}
          showReset={layoutEditMode}
          panels={[
            {
              id: 'kpi-cari',
              title: catalog.widgetTitle(language, 'kpi-cari', 'Cari kayıt'),
              subtitle: 'ornek_cariler',
              children: (
                <LiveKpiBody
                  widget={cariler}
                  refreshing={refreshing}
                  value={formatNumber(cariler.rowCount)}
                  icon={Users}
                />
              ),
            },
            {
              id: 'kpi-stok',
              title: catalog.widgetTitle(language, 'kpi-stok', 'Stok kartı'),
              subtitle: 'logo-006',
              children: (
                <LiveKpiBody
                  widget={stok}
                  refreshing={refreshing}
                  value={formatNumber(stok.rowCount)}
                  icon={Package}
                />
              ),
            },
            {
              id: 'kpi-hareketsiz',
              title: catalog.widgetTitle(language, 'kpi-hareketsiz', 'Hareketsiz stok'),
              subtitle: 'logo-056',
              children: (
                <LiveKpiBody
                  widget={hareketsiz}
                  refreshing={refreshing}
                  value={formatNumber(hareketsiz.rowCount)}
                  icon={Inbox}
                />
              ),
            },
            {
              id: 'kpi-hesap',
              title: catalog.widgetTitle(language, 'kpi-hesap', 'Hesap planı'),
              subtitle: 'logo-031',
              children: (
                <LiveKpiBody
                  widget={hesap}
                  refreshing={refreshing}
                  value={formatNumber(hesap.rowCount)}
                  icon={BookOpen}
                />
              ),
            },
            {
              id: 'chart-specode',
              title: catalog.widgetTitle(language, 'chart-specode', 'Stok özel kod dağılımı'),
              subtitle: 'logo-006 · SPECODE2 üst 8',
              children: (
                <div className="h-full min-h-[180px] p-2">
                  <ChartOrTableShell
                    widget={stok}
                    refreshing={refreshing}
                    emptyLabel="Özel kod verisi yok"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={speCodeChart}
                        margin={{ top: 8, right: 8, left: 0, bottom: 48 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="name"
                          tick={{ fontSize: 11 }}
                          interval={0}
                          angle={-25}
                          textAnchor="end"
                          height={60}
                        />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="value" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartOrTableShell>
                </div>
              ),
            },
            {
              id: 'chart-stgrp',
              title: catalog.widgetTitle(language, 'chart-stgrp', 'Stok grup dağılımı'),
              subtitle: 'logo-006 · STGRPCODE',
              children: (
                <div className="h-full min-h-[180px] p-2">
                  <ChartOrTableShell
                    widget={stok}
                    refreshing={refreshing}
                    emptyLabel="Stok grubu yok"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stokGroupChart}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius="70%"
                          label={({ name, percent }) =>
                            `${name} ${((percent || 0) * 100).toFixed(0)}%`
                          }
                        >
                          {stokGroupChart.map((_, i) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </ChartOrTableShell>
                </div>
              ),
            },
            {
              id: 'chart-cari-city',
              title: catalog.widgetTitle(language, 'chart-cari-city', 'Cari dağılım'),
              subtitle: `Şehir / özel kod · üst 10${
                !cariler.initial ? ` · ${cariler.rowCount} kayıt` : ''
              }`,
              children: (
                <div className="h-full min-h-[180px] p-2">
                  <ChartOrTableShell
                    widget={cariler}
                    refreshing={refreshing}
                    emptyLabel="Cari kaydı yok"
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={cariCityChart}
                        layout="vertical"
                        margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#e2e8f0"
                          horizontal={false}
                        />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={96}
                          tick={{ fontSize: 10 }}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="value"
                          fill="#0f766e"
                          radius={[0, 4, 4, 0]}
                          name="Adet"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartOrTableShell>
                </div>
              ),
            },
            {
              id: 'chart-stok-panel',
              title: catalog.widgetTitle(language, 'chart-stok-panel', 'Stok kart özeti'),
              subtitle: 'logo-006 · otomatik grafik',
              children: (
                <div className="h-full min-h-[180px] p-2">
                  <ChartOrTableShell
                    widget={stok}
                    refreshing={refreshing}
                    emptyLabel="Stok kaydı yok"
                  >
                    <ReportChartPanel
                      rows={(stok.data || []) as Record<string, unknown>[]}
                      queryId="logo-006"
                      loading={refreshing && stok.initial}
                      height={260}
                    />
                  </ChartOrTableShell>
                </div>
              ),
            },
          ]}
        />

        {pins.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-primary">
                ERP’den eklenen raporlar
              </h3>
              <Badge variant="outline">{pins.length} widget</Badge>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {pins.map((pin) => {
                const pivotId = parsePivotPinQueryId(pin.queryId);
                if (pivotId) {
                  const snap = getDevExPivotDashboard(pivotId);
                  const metricIds = snap ? resolveSnapshotMetricIds(snap) : ['__count__'];
                  const points = snap
                    ? toDevExPivotChartPoints(snap.rows, snap.aggMode || 'sum')
                    : [];
                  const series = metricIds.map((id, i) => ({
                    id,
                    dataKey: pivotMetricDataKey(id),
                    label:
                      id === '__count__'
                        ? 'Kayıt adedi'
                        : snap?.metrics.find((m) => m.id === id)?.label || id,
                    color: CHART_COLORS[i % CHART_COLORS.length],
                  }));
                  const kind = snap?.chartKind || 'bar';
                  return (
                    <Card key={pin.queryId} className="corp-surface rounded-sm shadow-none">
                      <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                        <div className="min-w-0">
                          <CardTitle className="text-base truncate">
                            {catalog.reportName(language, pin.queryId, pin.name)}
                          </CardTitle>
                          <CardDescription className="truncate">
                            {pin.description
                              ? catalog.reportDescription(
                                  language,
                                  pin.queryId,
                                  pin.description,
                                )
                              : `${snap?.groupColumnLabel || 'Grup'} · ${kind}`}
                          </CardDescription>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Badge variant="outline">{snap?.rows.length || 0} grup</Badge>
                          {layoutEditMode ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title={t('dashboard.gallery.removePin')}
                              onClick={() => setPendingRemovePin(pin)}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          ) : null}
                        </div>
                      </CardHeader>
                      <CardContent>
                        {!snap ? (
                          <p className="text-sm text-muted-foreground py-8 text-center">
                            Kayıtlı grup grafiği bulunamadı
                          </p>
                        ) : (
                          <div className="h-[260px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              {kind === 'pie' || kind === 'donut' ? (
                                (() => {
                                  const dataKey = series[0]?.dataKey || 'count';
                                  const limited = limitPieChartPoints(points, dataKey, 8, 'Diğer');
                                  const pieData = limited.points;
                                  return (
                                    <PieChart>
                                      <Pie
                                        data={pieData}
                                        dataKey={dataKey}
                                        nameKey="name"
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={kind === 'donut' ? '36%' : 0}
                                        outerRadius="62%"
                                      >
                                        {pieData.map((_, i) => (
                                          <Cell
                                            key={i}
                                            fill={
                                              i === pieData.length - 1 && limited.hidden > 0
                                                ? '#94a3b8'
                                                : CHART_COLORS[i % CHART_COLORS.length]
                                            }
                                          />
                                        ))}
                                      </Pie>
                                      <Tooltip />
                                    </PieChart>
                                  );
                                })()
                              ) : kind === 'line' || kind === 'area' ? (
                                <LineChart data={points}>
                                  <CartesianGrid strokeDasharray="3 3" />
                                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                                  <YAxis tick={{ fontSize: 10 }} />
                                  <Tooltip />
                                  <Legend />
                                  {series.map((s) => (
                                    <Line
                                      key={s.id}
                                      type="monotone"
                                      dataKey={s.dataKey}
                                      name={s.label}
                                      stroke={s.color}
                                      strokeWidth={2}
                                    />
                                  ))}
                                </LineChart>
                              ) : (
                                <BarChart data={points} layout={kind === 'hbar' ? 'vertical' : 'horizontal'}>
                                  <CartesianGrid strokeDasharray="3 3" />
                                  {kind === 'hbar' ? (
                                    <>
                                      <XAxis type="number" tick={{ fontSize: 10 }} />
                                      <YAxis type="category" dataKey="name" width={72} tick={{ fontSize: 10 }} />
                                    </>
                                  ) : (
                                    <>
                                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                                      <YAxis tick={{ fontSize: 10 }} />
                                    </>
                                  )}
                                  <Tooltip />
                                  <Legend />
                                  {series.map((s) => (
                                    <Bar
                                      key={s.id}
                                      dataKey={s.dataKey}
                                      name={s.label}
                                      fill={s.color}
                                      stackId={kind === 'stacked' ? 'stack' : undefined}
                                    />
                                  ))}
                                </BarChart>
                              )}
                            </ResponsiveContainer>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                }

                const w = pinStates[pin.queryId] || emptyWidget();
                return (
                  <Card key={pin.queryId} className="corp-surface rounded-sm shadow-none">
                    <CardHeader className="pb-2 flex flex-row items-start justify-between gap-2">
                      <div className="min-w-0">
                        <CardTitle className="text-base truncate">
                          {catalog.reportName(language, pin.queryId, pin.name)}
                        </CardTitle>
                        <CardDescription className="truncate">Canlı grafik</CardDescription>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!w.initial && (
                          <Badge variant="outline">{w.rowCount} kayıt</Badge>
                        )}
                        {layoutEditMode ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title={t('dashboard.gallery.removePin')}
                            onClick={() => setPendingRemovePin(pin)}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        ) : null}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <ChartOrTableShell
                        widget={w}
                        refreshing={refreshing}
                        emptyLabel="Veri yok"
                      >
                        <ReportChartPanel
                          rows={(w.data || []) as Record<string, unknown>[]}
                          queryId={pin.queryId}
                          loading={refreshing && w.initial}
                          height={280}
                        />
                      </ChartOrTableShell>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-xs text-muted-foreground pb-4">
          ERP Raporları’ndan «Dashboard’a ekle» ile hazır sorguları buraya pin’leyin;
          şirket/dönem seçimine göre yenilenir. Cari bakiye (logo-002) SIGN+AMOUNT ile
          düzeltilmiştir. Opsiyonel Grafana JSON:{' '}
          <code className="text-[11px]">grafana/dashboards/exfin-erp-pins.json</code>
        </p>
      </div>

      <AlertDialog
        open={pendingRemovePin != null}
        onOpenChange={(open) => {
          if (!open) setPendingRemovePin(null);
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
                if (!pendingRemovePin) return;
                removeDashboardPinWithUndo(
                  pendingRemovePin,
                  {
                    removed: t('dashboard.gallery.removed'),
                    undo: t('common.undo'),
                  },
                  () => setPins(listDashboardPins()),
                );
                setPendingRemovePin(null);
              }}
            >
              {t('dashboard.gallery.confirmRemove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
