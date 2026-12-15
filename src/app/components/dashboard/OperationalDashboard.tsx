import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  ExternalLink,
  Loader2,
  Package,
  RefreshCw,
  ShoppingCart,
  Users,
  Activity,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/components/ui/table';
import { exfinApi } from '@/lib/exfin-api';
import { useFirmPeriod } from '@/contexts/FirmPeriodContext';
import { FirmPeriodBar } from './FirmPeriodBar';
import {
  operationalDashboardPreset,
  type OperationalDashboardPreset,
  type OperationalWidgetDef,
} from '@/data/operational-dashboard-preset';
import { getPreparedPanelPreset } from '@/data/prepared-panel-presets';
import { useI18n } from '@/i18n';

interface OperationalDashboardProps {
  onBack?: () => void;
  /** true → üst sticky bar (Canlı Panel sekmesi); false → gömülü geri butonu */
  embedBar?: boolean;
  /** Hazır panel preset id (örn. preset-yonetici-ozet) */
  presetId?: string;
  /** Doğrudan preset nesnesi — presetId’den öncelikli */
  preset?: OperationalDashboardPreset;
}

type WidgetState = {
  loading: boolean;
  error?: string;
  rows: Record<string, unknown>[];
  rowCount: number;
};

function extractRows(payload: unknown): { rows: Record<string, unknown>[]; rowCount: number } {
  if (!payload || typeof payload !== 'object') return { rows: [], rowCount: 0 };
  const p = payload as Record<string, unknown>;
  const data = p.data;
  if (Array.isArray(data)) {
    return { rows: data as Record<string, unknown>[], rowCount: Number(p.row_count ?? data.length) };
  }
  if (data && typeof data === 'object' && Array.isArray((data as any).data)) {
    const inner = (data as any).data as Record<string, unknown>[];
    return { rows: inner, rowCount: Number((data as any).row_count ?? inner.length) };
  }
  return { rows: [], rowCount: 0 };
}

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function formatNumber(v: number): string {
  return v.toLocaleString('tr-TR', { maximumFractionDigits: 0 });
}

function formatMoney(v: number): string {
  if (!Number.isFinite(v)) return '0';
  const rounded = Math.round((v + Number.EPSILON) * 100) / 100;
  return rounded.toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function chartSeries(def: OperationalWidgetDef, rows: Record<string, unknown>[]) {
  const labelKey = def.labelField || 'name';
  const metricKey = def.metricField || 'value';
  let series = rows.map((r) => {
    let name = String(r[labelKey] ?? r.CODE ?? r.NAME ?? '—');
    if (r.YIL != null && r.AY != null && (labelKey === 'AY' || labelKey === 'YIL')) {
      name = `${r.YIL}-${String(r.AY).padStart(2, '0')}`;
    }
    return { name, value: num(r[metricKey]) };
  });

  if (def.aggregate === 'sumByLabel') {
    const map = new Map<string, number>();
    for (const s of series) {
      map.set(s.name, (map.get(s.name) || 0) + s.value);
    }
    series = [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }

  if (def.aggregate === 'countByLabel') {
    const map = new Map<string, number>();
    for (const r of rows) {
      const name = String(r[labelKey] ?? 'Diğer').trim() || 'Diğer';
      map.set(name, (map.get(name) || 0) + 1);
    }
    series = [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }

  if (def.limit && series.length > def.limit) {
    series = series.slice(0, def.limit);
  }
  return series;
}

function kpiValue(def: OperationalWidgetDef, rows: Record<string, unknown>[], rowCount: number): number {
  if (def.valueField === 'count') return rowCount || rows.length;
  if (!def.valueField) return rows.length;
  return rows.reduce((sum, r) => sum + num(r[def.valueField!]), 0);
}

export function OperationalDashboard({ onBack, presetId, preset: presetProp }: OperationalDashboardProps) {
  const { language, catalog } = useI18n();
  const preset =
    presetProp ||
    (presetId ? getPreparedPanelPreset(presetId) : undefined) ||
    operationalDashboardPreset;
  const presetTitle = catalog.panelName(language, preset.id, preset.name);
  const presetDesc = catalog.panelDescription(language, preset.id, preset.description);
  const { firmNo, periodCode, company, period, dateFrom, dateTo } = useFirmPeriod();
  const [states, setStates] = useState<Record<string, WidgetState>>({});
  const [loadingAll, setLoadingAll] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const uniqueQueries = useMemo(() => {
    const map = new Map<string, { needsDates?: boolean }>();
    for (const w of preset.widgets) {
      map.set(w.queryId, { needsDates: w.needsDates || map.get(w.queryId)?.needsDates });
    }
    return [...map.entries()];
  }, [preset.widgets]);

  const loadAll = useCallback(async () => {
    setLoadingAll(true);
    const dates = { date_from: dateFrom, date_to: dateTo };
    // Soft refresh: önceki satırları silme — sadece loading bayrağı
    setStates((prev) => {
      const next = { ...prev };
      for (const [queryId] of uniqueQueries) {
        const cur = prev[queryId];
        next[queryId] = {
          loading: true,
          rows: cur?.rows ?? [],
          rowCount: cur?.rowCount ?? 0,
          error: cur?.error,
        };
      }
      return next;
    });

    const results = await Promise.all(
      uniqueQueries.map(async ([queryId, meta]) => {
        try {
          const res = await exfinApi.runPoolQuery(queryId, {
            firm_no: firmNo,
            period: periodCode,
            ...(meta.needsDates ? dates : {}),
          });
          let state: WidgetState;
          if (!res.success || !res.data) {
            // Hata: eski veriyi koru
            setStates((prev) => {
              const cur = prev[queryId];
              const kept =
                cur && cur.rows.length > 0
                  ? {
                      loading: false,
                      rows: cur.rows,
                      rowCount: cur.rowCount,
                      error: res.error || 'Sorgu başarısız',
                    }
                  : {
                      loading: false,
                      error: res.error || 'Sorgu başarısız',
                      rows: [],
                      rowCount: 0,
                    };
              return { ...prev, [queryId]: kept };
            });
            state = {
              loading: false,
              error: res.error || 'Sorgu başarısız',
              rows: [],
              rowCount: 0,
            };
          } else {
            const { rows, rowCount } = extractRows(res.data);
            state = { loading: false, rows, rowCount };
            setStates((prev) => ({ ...prev, [queryId]: state }));
          }
          return state;
        } catch (e: any) {
          const errMsg = e?.message || 'Bağlantı hatası';
          setStates((prev) => {
            const cur = prev[queryId];
            const kept =
              cur && cur.rows.length > 0
                ? { loading: false, rows: cur.rows, rowCount: cur.rowCount, error: errMsg }
                : { loading: false, error: errMsg, rows: [], rowCount: 0 };
            return { ...prev, [queryId]: kept };
          });
          return {
            loading: false,
            error: errMsg,
            rows: [],
            rowCount: 0,
          };
        }
      })
    );

    setLastRefresh(new Date());
    setLoadingAll(false);

    const ok = results.filter((s) => !s.error).length;
    const fail = results.filter((s) => s.error).length;
    if (ok > 0 && fail === 0) {
      toast.success(`Operasyonel dashboard güncellendi (${ok} sorgu · ${firmNo}/${periodCode})`);
    } else if (ok > 0 && fail > 0) {
      toast.warning(`${fail} widget güncellenemedi — önceki veri korundu`);
    } else if (fail > 0) {
      toast.error('API sorguları çalıştırılamadı — bağlantıyı kontrol edin');
    }
  }, [uniqueQueries, firmNo, periodCode, dateFrom, dateTo]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const kpis = preset.widgets.filter((w) => w.kind === 'kpi');
  const charts = preset.widgets.filter((w) => w.kind === 'line' || w.kind === 'bar');
  const tables = preset.widgets.filter((w) => w.kind === 'table');

  const getState = (queryId: string): WidgetState =>
    states[queryId] || { loading: loadingAll, rows: [], rowCount: 0 };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      <FirmPeriodBar
        sticky
        showFirmPeriod={false}
        showDates
        refreshing={loadingAll}
        onRefreshData={() => void loadAll()}
      />

      <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 sm:py-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {onBack ? (
              <Button variant="ghost" size="sm" onClick={onBack} className="mt-0.5">
                <ArrowLeft className="w-4 h-4 mr-1" />
                Geri
              </Button>
            ) : null}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold text-slate-900">{presetTitle}</h1>
                <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
                  Canlı API
                </Badge>
                <Badge variant="outline">Insight-native</Badge>
                <Badge variant="outline" className="font-mono text-[11px]">
                  {firmNo}/{periodCode}
                </Badge>
              </div>
              <p className="text-sm text-slate-500 mt-1 max-w-2xl">{presetDesc}</p>
              <p className="text-xs text-slate-400 mt-1">
                {company?.name || 'Şirket'} · {period?.name || periodCode}. Grafana zorunlu değil —
                Insight içi panel. Opsiyonel:{' '}
                <a
                  className="underline text-slate-500 hover:text-slate-700"
                  href="/metrics"
                  target="_blank"
                  rel="noreferrer"
                >
                  /metrics
                </a>
                .
                {lastRefresh && (
                  <> · Son yenileme: {lastRefresh.toLocaleTimeString('tr-TR')}</>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <a href="/metrics" target="_blank" rel="noreferrer">
                <Activity className="w-4 h-4 mr-1" />
                /metrics
              </a>
            </Button>
            <Button
              size="sm"
              onClick={() => void loadAll()}
              disabled={loadingAll}
              className="h-8 w-8 md:w-auto md:gap-2 p-0 md:px-3"
              aria-label="Yenile"
              title="Yenile"
            >
              {loadingAll ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span className="hidden md:inline">Yenile</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-6 space-y-4 sm:space-y-6">
        {/* KPI row — mobilde 1 kolon */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {kpis.map((w, idx) => {
            const st = getState(w.queryId);
            const icons = [Users, Package, ShoppingCart, Activity];
            const Icon = icons[idx % icons.length];
            const hasRows = st.rows.length > 0 || st.rowCount > 0;
            const value = hasRows ? kpiValue(w, st.rows, st.rowCount) : null;
            const isMoney = w.valueField === 'TOPLAM_SATIS' || w.valueField === 'NET_TOPLAM';
            const showInitialSpinner = st.loading && !hasRows;
            return (
              <Card key={w.id} className="corp-surface rounded-sm shadow-none relative">
                {st.loading && hasRows && (
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-accent/40 overflow-hidden rounded-t-lg">
                    <div className="h-full w-1/3 bg-accent animate-pulse" />
                  </div>
                )}
                <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    {catalog.widgetTitle(language, w.id, w.title)}
                  </CardTitle>
                  <Icon className="w-4 h-4 text-slate-400" />
                </CardHeader>
                <CardContent>
                  {showInitialSpinner ? (
                    <div className="h-10 flex items-center">
                      <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                    </div>
                  ) : !hasRows && st.error ? (
                    <p className="text-sm text-destructive">{st.error}</p>
                  ) : (
                    <>
                      <div
                        className="text-3xl font-bold tracking-tight"
                        style={{ color: w.color || '#0f172a' }}
                      >
                        {value == null
                          ? '—'
                          : isMoney
                            ? formatMoney(value)
                            : formatNumber(value)}
                      </div>
                      {st.error && hasRows && (
                        <p className="text-[11px] text-amber-600 mt-1">Önceki veri · güncelleme hatası</p>
                      )}
                    </>
                  )}
                  <p className="text-xs text-slate-400 mt-2">{w.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {charts.map((w) => {
            const st = getState(w.queryId);
            const series = chartSeries(w, st.rows);
            return (
              <Card key={w.id} className="corp-surface rounded-sm shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">
                    {catalog.widgetTitle(language, w.id, w.title)}
                  </CardTitle>
                  <CardDescription>{w.description}</CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {st.loading || (loadingAll && !states[w.queryId]) ? (
                    <div className="h-full flex items-center justify-center text-slate-400 gap-2">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Yükleniyor…
                    </div>
                  ) : st.error ? (
                    <div className="h-full flex items-center justify-center text-sm text-destructive px-4 text-center">
                      {st.error}
                    </div>
                  ) : series.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-slate-400">
                      Veri yok
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      {w.kind === 'line' ? (
                        <LineChart data={series}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip
                            formatter={(v: number) => formatNumber(v)}
                            contentStyle={{ fontSize: 12 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="value"
                            stroke={w.color || '#0284c7'}
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                        </LineChart>
                      ) : (
                        <BarChart data={series}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis
                            dataKey="name"
                            tick={{ fontSize: 10 }}
                            interval={0}
                            angle={-20}
                            textAnchor="end"
                            height={56}
                          />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip
                            formatter={(v: number) => formatNumber(v)}
                            contentStyle={{ fontSize: 12 }}
                          />
                          <Bar dataKey="value" fill={w.color || '#4338ca'} radius={[4, 4, 0, 0]} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Tables */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {tables.map((w) => {
            const st = getState(w.queryId);
            const cols =
              w.columns && w.columns.length > 0
                ? w.columns
                : st.rows[0]
                  ? Object.keys(st.rows[0]).slice(0, 5)
                  : [];
            const displayRows = (w.limit ? st.rows.slice(0, w.limit) : st.rows).slice(0, 20);
            return (
              <Card key={w.id} className="corp-surface rounded-sm shadow-none overflow-hidden">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">
                        {catalog.widgetTitle(language, w.id, w.title)}
                      </CardTitle>
                      <CardDescription>
                        {w.description}
                        {!st.error && st.rowCount > 0 ? ` · ${st.rowCount} satır` : ''}
                      </CardDescription>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-300" />
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  {st.loading || (loadingAll && !states[w.queryId]) ? (
                    <div className="h-40 flex items-center justify-center text-slate-400 gap-2">
                      <Loader2 className="w-5 h-5 animate-spin" />
                    </div>
                  ) : st.error ? (
                    <p className="p-4 text-sm text-destructive">{st.error}</p>
                  ) : (
                    <div className="max-h-72 overflow-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            {cols.map((c) => (
                              <TableHead key={c} className="text-xs whitespace-nowrap">
                                {c}
                              </TableHead>
                            ))}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {displayRows.map((row, i) => (
                            <TableRow key={i}>
                              {cols.map((c) => {
                                const raw = row[c];
                                const display =
                                  typeof raw === 'number'
                                    ? formatNumber(raw)
                                    : raw == null
                                      ? '—'
                                      : String(raw);
                                return (
                                  <TableCell key={c} className="text-xs max-w-[180px] truncate">
                                    {display}
                                  </TableCell>
                                );
                              })}
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
