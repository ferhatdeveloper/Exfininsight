/**
 * Cari Hesap Analizi — canlı Logo API (logo-002 bakiyeler, logo-003 aylık hareket).
 * Mock ABC Ltd vb. yok. DnD grid + KPI + bar/line + DevEx tablo.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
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
  Pencil,
  RefreshCw,
  Users,
  Wallet,
  TrendingUp,
  TrendingDown,
  Scale,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { FirmPeriodBar } from './FirmPeriodBar';
import { ReportGridLayout } from './ReportGridLayout';
import { useFirmPeriod } from '@/contexts/FirmPeriodContext';
import { exfinApi } from '@/lib/exfin-api';
import { formatMoney, num } from '@/lib/report-chart-infer';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import type { ReportGridItem } from '@/lib/report-grid-layout';
import { useI18n } from '@/i18n';

type Row = Record<string, unknown>;

type WidgetState = {
  loading: boolean;
  error?: string;
  rows: Row[];
  rowCount: number;
};

const EMPTY: WidgetState = { loading: true, rows: [], rowCount: 0 };

const DEFAULT_LAYOUT: ReportGridItem[] = [
  { i: 'kpi-count', x: 0, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'kpi-borc', x: 3, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'kpi-alacak', x: 6, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'kpi-bakiye', x: 9, y: 0, w: 3, h: 2, minW: 2, minH: 2 },
  { i: 'bar-bakiye', x: 0, y: 2, w: 7, h: 6, minW: 4, minH: 4 },
  { i: 'line-aylik', x: 7, y: 2, w: 5, h: 6, minW: 3, minH: 4 },
  { i: 'table-cari', x: 0, y: 8, w: 12, h: 8, minW: 6, minH: 4 },
];

const MONTH_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function softMerge(prev: WidgetState, next: WidgetState): WidgetState {
  if (next.error && prev.rows.length > 0) {
    return { ...prev, loading: false, error: next.error };
  }
  return next;
}

async function runQuery(
  queryId: string,
  firmNo: string,
  periodCode: string,
  dates?: { date_from: string; date_to: string },
): Promise<WidgetState> {
  try {
    const res = await exfinApi.runPoolQuery(queryId, {
      firm_no: firmNo,
      period: periodCode,
      ...(dates || {}),
    });
    if (!res.success || !res.data) {
      return { loading: false, error: res.error || 'Sorgu başarısız', rows: [], rowCount: 0 };
    }
    const rows = Array.isArray(res.data.data) ? (res.data.data as Row[]) : [];
    return {
      loading: false,
      rows,
      rowCount: res.data.row_count ?? rows.length,
    };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return { loading: false, error: msg, rows: [], rowCount: 0 };
  }
}

function parseDate(v: unknown): Date | null {
  if (v == null) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const s = String(v).trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

type Props = {
  onBack?: () => void;
  onOpenAging?: () => void;
  /** Dashboard başlığı (kayıtlı dashboard adı) */
  title?: string;
};

export function CariHesapAnaliziDashboard({
  onBack,
  onOpenAging,
  title,
}: Props) {
  const { tf } = useI18n();
  const pageTitle = title || tf('sheets.fallbackCariAnalysis', 'Cari Hesap Analizi');
  const { firmNo, periodCode, company, period, dateFrom, dateTo } = useFirmPeriod();
  const [bakiyeler, setBakiyeler] = useState<WidgetState>(EMPTY);
  const [hareketler, setHareketler] = useState<WidgetState>(EMPTY);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [layoutEditMode, setLayoutEditMode] = useState(false);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    setBakiyeler((p) => ({ ...p, loading: true }));
    setHareketler((p) => ({ ...p, loading: true }));

    const dates = { date_from: dateFrom, date_to: dateTo };
    const [b, h] = await Promise.all([
      runQuery('logo-002', firmNo, periodCode),
      runQuery('logo-003', firmNo, periodCode, dates),
    ]);

    setBakiyeler((prev) => softMerge(prev, b));
    setHareketler((prev) => softMerge(prev, h));
    setLastRefresh(new Date());
    setRefreshing(false);

    const ok = [b, h].filter((s) => !s.error).length;
    const fail = [b, h].filter((s) => s.error).length;
    if (ok === 2) {
      toast.success(tf('sheets.toastCariUpdated', 'Cari analiz güncellendi · {{firm}}/{{period}}', { firm: firmNo, period: periodCode }));
    } else if (ok > 0) {
      toast.warning(tf('sheets.toastPartialUpdate', 'Kısmi güncelleme — önceki veri korundu'));
    } else if (fail) {
      toast.error(tf('sheets.toastCariFailed', 'Cari sorguları çalıştırılamadı'));
    }
  }, [firmNo, periodCode, dateFrom, dateTo, tf]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const kpis = useMemo(() => {
    const rows = bakiyeler.rows;
    let borc = 0;
    let alacak = 0;
    let bakiye = 0;
    let nonZero = 0;
    for (const r of rows) {
      const tb = num(r.TOPLAM_BORC ?? r.DEBIT);
      const ta = num(r.TOPLAM_ALACAK ?? r.CREDIT);
      const bal = num(r.BAKIYE ?? tb - ta);
      borc += tb;
      alacak += ta;
      bakiye += bal;
      if (Math.abs(bal) > 0.01) nonZero += 1;
    }
    return {
      count: nonZero || bakiyeler.rowCount || rows.length,
      borc,
      alacak,
      bakiye,
    };
  }, [bakiyeler]);

  const barSeries = useMemo(() => {
    return [...bakiyeler.rows]
      .map((r) => ({
        name: String(r.DEFINITION_ ?? r.CODE ?? '—').slice(0, 28),
        value: Math.abs(num(r.BAKIYE ?? num(r.TOPLAM_BORC) - num(r.TOPLAM_ALACAK))),
        raw: num(r.BAKIYE ?? num(r.TOPLAM_BORC) - num(r.TOPLAM_ALACAK)),
      }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }, [bakiyeler.rows]);

  const lineSeries = useMemo(() => {
    const map = new Map<string, { name: string; value: number; sort: number }>();
    for (const r of hareketler.rows) {
      const d = parseDate(r.DATE_);
      if (!d) continue;
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const amount = num(r.BORC) + num(r.ALACAK) || num(r.AMOUNT);
      const cur = map.get(key) || { name: `${MONTH_TR[m]} ${String(y).slice(2)}`, value: 0, sort: y * 12 + m };
      cur.value += amount;
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => a.sort - b.sort).slice(-12);
  }, [hareketler.rows]);

  const tableCols = useMemo(
    () => [
      { key: 'CODE', header: tf('sheets.cariCode', 'Cari kod'), type: 'text' as const },
      { key: 'DEFINITION_', header: tf('sheets.cariName', 'Cari adı'), type: 'text' as const },
      {
        key: 'TOPLAM_BORC',
        header: tf('sheets.debit', 'Borç'),
        type: 'currency' as const,
        align: 'right' as const,
        footerSum: true,
      },
      {
        key: 'TOPLAM_ALACAK',
        header: tf('sheets.credit', 'Alacak'),
        type: 'currency' as const,
        align: 'right' as const,
        footerSum: true,
      },
      {
        key: 'BAKIYE',
        header: tf('sheets.balance', 'Bakiye'),
        type: 'currency' as const,
        align: 'right' as const,
        footerSum: true,
      },
    ],
    [tf],
  );

  const tableRows = useMemo(() => {
    return [...bakiyeler.rows]
      .map((r) => ({
        ...r,
        TOPLAM_BORC: num(r.TOPLAM_BORC ?? r.DEBIT),
        TOPLAM_ALACAK: num(r.TOPLAM_ALACAK ?? r.CREDIT),
        BAKIYE: num(r.BAKIYE ?? num(r.TOPLAM_BORC) - num(r.TOPLAM_ALACAK)),
      }))
      .sort((a, b) => Math.abs(num(b.BAKIYE)) - Math.abs(num(a.BAKIYE)));
  }, [bakiyeler.rows]);

  const kpiCard = (
    id: string,
    label: string,
    value: string,
    icon: ReactNode,
    color: string,
    subtitle: string,
    state: WidgetState,
  ) => ({
    id,
    title: label,
    subtitle,
    children: (
      <div className="flex flex-col justify-center h-full px-3 py-2 relative">
        {state.loading && state.rows.length > 0 ? (
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-accent/40 overflow-hidden">
            <div className="h-full w-1/3 bg-accent animate-pulse" />
          </div>
        ) : null}
        <div className="flex items-start justify-between gap-2">
          <div
            className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums"
            style={{ color }}
          >
            {state.loading && !state.rows.length ? (
              <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
            ) : state.error && !state.rows.length ? (
              <span className="text-sm text-destructive font-normal">Hata</span>
            ) : (
              value
            )}
          </div>
          <div className="text-slate-400 shrink-0">{icon}</div>
        </div>
        {state.error && state.rows.length > 0 ? (
          <p className="text-[10px] text-amber-600 mt-1">{tf('sheets.previousDataError', 'Önceki veri · güncelleme hatası')}</p>
        ) : null}
      </div>
    ),
  });

  const panels = [
    kpiCard(
      'kpi-count',
      tf('sheets.activeCari', 'Aktif cari'),
      kpis.count.toLocaleString('tr-TR'),
      <Users className="w-4 h-4" />,
      '#0e7490',
      'logo-002 · bakiyeli',
      bakiyeler,
    ),
    kpiCard(
      'kpi-borc',
      tf('sheets.totalDebit', 'Toplam borç'),
      formatMoney(kpis.borc),
      <TrendingUp className="w-4 h-4" />,
      '#b45309',
      'TOPLAM_BORC',
      bakiyeler,
    ),
    kpiCard(
      'kpi-alacak',
      tf('sheets.totalCredit', 'Toplam alacak'),
      formatMoney(kpis.alacak),
      <TrendingDown className="w-4 h-4" />,
      '#047857',
      'TOPLAM_ALACAK',
      bakiyeler,
    ),
    kpiCard(
      'kpi-bakiye',
      tf('sheets.netBalance', 'Net bakiye'),
      formatMoney(kpis.bakiye),
      <Scale className="w-4 h-4" />,
      '#1e3a8a',
      'BAKIYE',
      bakiyeler,
    ),
    {
      id: 'bar-bakiye',
      title: tf('sheets.cariBalances', 'Cari hesap bakiyeleri'),
      subtitle: 'logo-002 · |bakiye| top 12',
      children: (
        <div className="h-full min-h-[180px] p-2">
          {bakiyeler.loading && !barSeries.length ? (
            <div className="h-full flex items-center justify-center gap-2 text-slate-400 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              {tf('sheets.loadingEllipsis', 'Yükleniyor…')}
            </div>
          ) : bakiyeler.error && !barSeries.length ? (
            <p className="text-sm text-destructive p-4 text-center">{bakiyeler.error}</p>
          ) : !barSeries.length ? (
            <p className="text-sm text-slate-400 p-8 text-center">{tf('sheets.noBalanceData', 'Bakiye verisi yok')}</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barSeries} margin={{ bottom: 48, left: 4, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10 }}
                  interval={0}
                  angle={-28}
                  textAnchor="end"
                  height={56}
                />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => formatMoney(Number(v))} />
                <Tooltip
                  formatter={(v: number) => formatMoney(v)}
                  contentStyle={{ fontSize: 12 }}
                />
                <Bar dataKey="value" fill="#1e3a8a" name={tf('sheets.balance', 'Bakiye')} radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      ),
    },
    {
      id: 'line-aylik',
      title: tf('sheets.monthlyCariMovement', 'Aylık cari hareket'),
      subtitle: 'logo-003 · tarih aralığı',
      children: (
        <div className="h-full min-h-[180px] p-2">
          {hareketler.loading && !lineSeries.length ? (
            <div className="h-full flex items-center justify-center gap-2 text-slate-400 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              {tf('sheets.loadingEllipsis', 'Yükleniyor…')}
            </div>
          ) : hareketler.error && !lineSeries.length ? (
            <p className="text-sm text-destructive p-4 text-center">{hareketler.error}</p>
          ) : !lineSeries.length ? (
            <p className="text-sm text-slate-400 p-8 text-center">
              {tf('sheets.noMovementInRange', 'Seçili tarih aralığında hareket yok')}
            </p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={lineSeries} margin={{ left: 4, right: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => formatMoney(Number(v))} />
                <Tooltip formatter={(v: number) => formatMoney(v)} contentStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#06b6d4"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  name={tf('sheets.movement', 'Hareket')}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      ),
    },
    {
      id: 'table-cari',
      title: tf('sheets.cariBalanceTable', 'Cari bakiye tablosu'),
      subtitle: tf('sheets.rowsSubtitle', '{{id}} · {{count}} satır', { id: 'logo-002', count: tableRows.length }),
      children: (
        <div className="h-full min-h-[200px]">
          {bakiyeler.loading && !tableRows.length ? (
            <div className="h-40 flex items-center justify-center gap-2 text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : bakiyeler.error && !tableRows.length ? (
            <p className="p-4 text-sm text-destructive">{bakiyeler.error}</p>
          ) : (
            <LanguageProvider>
              <ReportColumnTable<Row>
                data={tableRows}
                columns={tableCols}
                height="100%"
                storageNamespace="cari-analiz-002"
                enableGrouping
                footerLabel={tf('sheets.total', 'Toplam')}
                excelFileName="cari-bakiyeler"
                onRefresh={() => void loadAll()}
                refreshing={refreshing}
              />
            </LanguageProvider>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-50">
      <FirmPeriodBar
        sticky
        showFirmPeriod={false}
        showDates
        refreshing={refreshing}
        onRefreshData={() => void loadAll()}
        leading={
          onBack ? (
            <Button variant="ghost" size="sm" onClick={onBack} className="h-8 gap-1 -ml-1">
              <ArrowLeft className="w-4 h-4" />
              {tf('sheets.back', 'Geri')}
            </Button>
          ) : null
        }
        trailing={
          <>
            {onOpenAging ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 rounded-sm"
                onClick={onOpenAging}
              >
                <Wallet className="w-3.5 h-3.5" />
                {tf('sheets.agingLink', 'Borç yaşlandırma')}
                <ExternalLink className="w-3 h-3 opacity-60" />
              </Button>
            ) : null}
            <Button
              size="sm"
              className="h-8 w-8 md:w-auto md:gap-1.5 p-0 md:px-3"
              onClick={() => void loadAll()}
              disabled={refreshing}
              aria-label={tf('sheets.refresh', 'Yenile')}
              title={tf('sheets.refresh', 'Yenile')}
            >
              {refreshing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">{tf('sheets.refresh', 'Yenile')}</span>
            </Button>
          </>
        }
      />

      <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{pageTitle}</h1>
              <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">{tf('sheets.liveApi', 'Canlı API')}</Badge>
              <Badge variant="outline" className="font-mono text-[11px]">
                {firmNo}/{periodCode}
              </Badge>
              {layoutEditMode ? (
                <Badge variant="default" className="text-xs">
                  {tf('sheets.editActive', 'Düzenleme aktif')}
                </Badge>
              ) : null}
            </div>
            <p className="text-sm text-slate-500 mt-1">
              {company?.name || tf('sheets.company', 'Şirket')} · {period?.name || periodCode} · logo-002 / logo-003
              {lastRefresh ? tf('sheets.lastRefresh', ' · Son yenileme: {{time}}', { time: lastRefresh.toLocaleTimeString('tr-TR') }) : ''}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {layoutEditMode
                ? tf('sheets.editHintOn', 'Widget’ları sürükleyip yeniden boyutlandırabilirsiniz — düzen kaydedilir.')
                : tf('sheets.editHintOff', 'Temiz izleme · düzenlemek için «Düzenleme aktif» açın.')}
            </p>
          </div>
          <Button
            type="button"
            variant={layoutEditMode ? 'default' : 'outline'}
            size="sm"
            className="h-8 gap-1.5 shrink-0"
            onClick={() => setLayoutEditMode((v) => !v)}
          >
            <Pencil className="w-3.5 h-3.5" />
            {layoutEditMode ? tf('sheets.editClose', 'Düzenlemeyi kapat') : tf('sheets.editActive', 'Düzenleme aktif')}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-4">
        <ReportGridLayout
          storageKey="cari-hesap-analizi"
          defaults={DEFAULT_LAYOUT}
          panels={panels}
          rowHeight={48}
          compact
          editMode={layoutEditMode}
          showReset={layoutEditMode}
        />
      </div>
    </div>
  );
}
