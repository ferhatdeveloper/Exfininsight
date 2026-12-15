/**
 * ERP kategori dashboard — grafik / KPI odaklı (düz tablo yok).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  ExternalLink,
  FileText,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { FirmPeriodBar } from './FirmPeriodBar';
import { ReportChartPanel } from './ReportChartPanel';
import { useFirmPeriod } from '@/contexts/FirmPeriodContext';
import { exfinApi } from '@/lib/exfin-api';
import { ReportViewer } from '@/app/components/reports/ReportViewer';
import type { LOGOReport } from '@/data/logo-reports';
import type { ErpDashboardGroup } from '@/lib/erp-dashboard-groups';
import { formatMoney, inferChartFromRows, num } from '@/lib/report-chart-infer';

const MAX_WIDGETS = 8;

/** Aynı queryId + farklı sheetKind (kasa özet/zaman) için benzersiz durum anahtarı */
function widgetKey(r: LOGOReport): string {
  return r.sheetKind ? `${r.id}::${r.sheetKind}` : r.id;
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
  if (data && typeof data === 'object' && Array.isArray((data as { data?: unknown }).data)) {
    const inner = (data as { data: Record<string, unknown>[]; row_count?: number }).data;
    return { rows: inner, rowCount: Number((data as { row_count?: number }).row_count ?? inner.length) };
  }
  return { rows: [], rowCount: 0 };
}

function needsDates(report: LOGOReport): boolean {
  const params = report.parameters || [];
  return params.includes('date_from') || params.includes('date_to');
}

interface ErpGroupDashboardProps {
  group: ErpDashboardGroup;
  onBack: () => void;
  onOpenAllReports?: () => void;
}

function ChartWidgetCard({
  report,
  state,
  loadingAll,
  tall,
  onOpen,
}: {
  report: LOGOReport;
  state: WidgetState;
  loadingAll: boolean;
  accent?: 'amber' | 'teal' | 'slate';
  tall?: boolean;
  onOpen: () => void;
}) {
  const { language, catalog } = useI18n();
  return (
    <Card
      className="corp-surface rounded-sm shadow-none hover:border-slate-400 transition-colors cursor-pointer"
      onClick={onOpen}
    >
      <CardHeader className="pb-1 flex flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle className="text-base truncate flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-slate-400 shrink-0" />
            {catalog.reportName(language, report.id, report.name)}
          </CardTitle>
          <CardDescription className="truncate text-xs">
            Canlı grafik · {report.id}
          </CardDescription>
        </div>
        {state.loading || loadingAll ? (
          <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0" />
        ) : (
          <Badge variant="outline" className="shrink-0 text-[10px]">
            {state.rowCount} kayıt
          </Badge>
        )}
      </CardHeader>
      <CardContent onClick={(e) => e.stopPropagation()}>
        <ReportChartPanel
          rows={state.rows}
          queryId={report.id}
          loading={state.loading || loadingAll}
          error={state.error}
          height={tall ? 320 : 240}
        />
        <Button
          variant="ghost"
          size="sm"
          className="mt-1 w-full text-slate-600 text-xs"
          onClick={onOpen}
        >
          Analiz sheet (grafik · tablo · alanlar)
        </Button>
      </CardContent>
    </Card>
  );
}

export function ErpGroupDashboard({ group, onBack, onOpenAllReports }: ErpGroupDashboardProps) {
  const { language, catalog } = useI18n();
  const groupTitle = catalog.erpGroupName(language, group.key, group.name);
  const { firmNo, periodCode, dateFrom, dateTo } = useFirmPeriod();
  const [states, setStates] = useState<Record<string, WidgetState>>({});
  const [loadingAll, setLoadingAll] = useState(true);
  const [selectedReport, setSelectedReport] = useState<LOGOReport | null>(null);

  const maxWidgets = group.isPrepared ? 12 : MAX_WIDGETS;
  const widgets = useMemo(
    () => group.reports.slice(0, maxWidgets),
    [group.reports, maxWidgets],
  );
  const hiddenCount = Math.max(0, group.reports.length - widgets.length);

  const byKey = useMemo(() => {
    const m = new Map<string, LOGOReport>();
    for (const r of group.reports) m.set(widgetKey(r), r);
    return m;
  }, [group.reports]);

  const loadAll = useCallback(async () => {
    if (!widgets.length) {
      setLoadingAll(false);
      return;
    }
    setLoadingAll(true);
    const dates = { date_from: dateFrom, date_to: dateTo };
    setStates((prev) => {
      const next = { ...prev };
      for (const r of widgets) {
        const key = widgetKey(r);
        const cur = prev[key];
        next[key] = {
          loading: true,
          rows: cur?.rows ?? [],
          rowCount: cur?.rowCount ?? 0,
          error: cur?.error,
        };
      }
      return next;
    });

    await Promise.all(
      widgets.map(async (report) => {
        const key = widgetKey(report);
        try {
          const res = await exfinApi.runPoolQuery(report.id, {
            firm_no: firmNo,
            period: periodCode,
            ...(needsDates(report) ? dates : {}),
          });
          if (!res.success || !res.data) {
            setStates((prev) => {
              const cur = prev[key];
              return {
                ...prev,
                [key]:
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
                      },
              };
            });
            return;
          }
          const { rows, rowCount } = extractRows(res.data);
          setStates((prev) => ({
            ...prev,
            [key]: { loading: false, rows, rowCount },
          }));
        } catch (e: unknown) {
          const errMsg = e instanceof Error ? e.message : 'Bağlantı hatası';
          setStates((prev) => {
            const cur = prev[key];
            return {
              ...prev,
              [key]:
                cur && cur.rows.length > 0
                  ? { loading: false, rows: cur.rows, rowCount: cur.rowCount, error: errMsg }
                  : { loading: false, error: errMsg, rows: [], rowCount: 0 },
            };
          });
        }
      }),
    );

    setLoadingAll(false);
    toast.success(`${groupTitle} güncellendi · ${firmNo}/${periodCode}`);
  }, [widgets, firmNo, periodCode, dateFrom, dateTo, groupTitle]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const getState = (key: string): WidgetState =>
    states[key] || { loading: loadingAll, rows: [], rowCount: 0 };

  const executiveKpi = useMemo(() => {
    if (!group.isExecutive) return null;
    const row = getState('logo-072').rows[0];
    if (!row) return null;
    return [
      { key: 'NET_CIRO', label: 'Net ciro', value: num(row.NET_CIRO) },
      { key: 'TAHMINI_KAR', label: 'Tahmini kâr', value: num(row.TAHMINI_KAR) },
      { key: 'IADE_NET', label: 'İade', value: num(row.IADE_NET) },
      { key: 'ACIK_ALACAK_BAKIYE', label: 'Açık alacak', value: num(row.ACIK_ALACAK_BAKIYE) },
      { key: 'AKTIF_CARI_SAYISI', label: 'Aktif cari', value: num(row.AKTIF_CARI_SAYISI) },
      { key: 'SATILAN_STOK_CESIDI', label: 'Satılan stok', value: num(row.SATILAN_STOK_CESIDI) },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.isExecutive, states['logo-072']?.rows, loadingAll]);

  if (selectedReport) {
    return (
      <ReportViewer report={selectedReport} onBack={() => setSelectedReport(null)} />
    );
  }

  const openReport = (idOrKey: string) => {
    const r =
      byKey.get(idOrKey) ||
      group.reports.find((x) => x.id === idOrKey || widgetKey(x) === idOrKey);
    if (r) setSelectedReport(r);
  };

  const groupBadge = group.isPrepared ? (
    <Badge variant="outline" className="rounded-sm border-slate-300 text-slate-700 font-normal shrink-0">
      Hazır panel
    </Badge>
  ) : group.isExecutive ? (
    <Badge variant="outline" className="rounded-sm border-slate-300 text-slate-700 font-normal shrink-0">
      {catalog.reportCategoryName(language, 'yonetici', 'Yönetici')}
    </Badge>
  ) : group.isAccounting ? (
    <Badge variant="outline" className="rounded-sm border-slate-300 text-slate-700 font-normal shrink-0">
      {catalog.reportCategoryName(language, 'muhasebe', 'Muhasebe')}
    </Badge>
  ) : group.isAnaliz ? (
    <Badge variant="outline" className="rounded-sm border-slate-300 text-slate-700 font-normal shrink-0">
      {catalog.reportCategoryName(language, 'analiz', 'Analiz')}
    </Badge>
  ) : group.isCustom ? (
    <Badge variant="outline" className="rounded-sm border-slate-300 text-slate-700 font-normal shrink-0">
      Özel
    </Badge>
  ) : (
    <Badge variant="outline" className="rounded-sm font-normal shrink-0">
      ERP
    </Badge>
  );

  const toolbarTitle = group.isPrepared
    ? 'Hazır panel · sheet’e tıklayın'
    : group.isExecutive
      ? 'KPI ve grafikler · detayda özelleştirme'
      : group.isAccounting
        ? 'Mizan · bilanço · gelir tablosu · canlı grafik'
        : group.isAnaliz
          ? 'Analiz · canlı grafik'
          : 'Canlı grafik · detayda özelleştirme';

  return (
    <div className="flex flex-col h-full corp-page">
      <FirmPeriodBar
        sticky
        compact
        showFirmPeriod={false}
        showDates
        refreshing={loadingAll}
        onRefreshData={() => void loadAll()}
        leading={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="h-8 px-2 shrink-0 text-slate-700"
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              Geri
            </Button>
            <div className="hidden sm:block h-5 w-px bg-slate-200 shrink-0" aria-hidden />
            <div className="flex items-center gap-2 min-w-0">
              {group.isExecutive ? (
                <TrendingUp className="w-4 h-4 text-slate-600 shrink-0" />
              ) : (
                <BarChart3 className="w-4 h-4 text-slate-500 shrink-0" />
              )}
              <h1
                className="text-sm sm:text-base font-semibold text-slate-900 truncate tracking-tight max-w-[40vw] sm:max-w-[280px] lg:max-w-[420px]"
                title={toolbarTitle}
              >
                {groupTitle}
              </h1>
              {groupBadge}
            </div>
          </>
        }
        trailing={
          onOpenAllReports ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-sm"
              onClick={onOpenAllReports}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden md:inline">ERP Raporları</span>
            </Button>
          ) : null
        }
      />

      <div className="flex-1 overflow-auto p-3 sm:p-5">
        <div className="max-w-[1600px] mx-auto w-full space-y-4">
          {!widgets.length ? (
            <Card className="p-12 text-center">
              <FileText className="w-12 h-12 mx-auto text-slate-300 mb-3" />
              <h3 className="font-semibold text-slate-900 mb-1">Bu kategoride rapor yok</h3>
            </Card>
          ) : group.isExecutive ? (
            <>
              {/* KPI şeridi */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {(executiveKpi ||
                  [
                    { key: 'a', label: 'Net ciro', value: 0 },
                    { key: 'b', label: 'Tahmini kâr', value: 0 },
                    { key: 'c', label: 'İade', value: 0 },
                    { key: 'd', label: 'Açık alacak', value: 0 },
                    { key: 'e', label: 'Aktif cari', value: 0 },
                    { key: 'f', label: 'Satılan stok', value: 0 },
                  ]).map((item) => {
                  const money =
                    !/SAYISI|CESIDI|ÇEŞİDİ/i.test(item.key) && !/cari|stok/i.test(item.label);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => openReport('logo-072')}
                      className="corp-kpi text-left px-3 py-3 hover:border-slate-400 transition-colors"
                    >
                      <div className="corp-kpi-label">{item.label}</div>
                      <div className="corp-kpi-value mt-1">
                        {getState('logo-072').loading && !executiveKpi ? (
                          <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                        ) : money ? (
                          formatMoney(item.value)
                        ) : (
                          item.value.toLocaleString('tr-TR')
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {byKey.get('logo-073') ? (
                  <ChartWidgetCard
                    report={byKey.get('logo-073')!}
                    state={getState('logo-073')}
                    loadingAll={loadingAll}
                    accent="teal"
                    tall
                    onOpen={() => openReport('logo-073')}
                  />
                ) : null}
                {byKey.get('logo-074') ? (
                  <ChartWidgetCard
                    report={byKey.get('logo-074')!}
                    state={getState('logo-074')}
                    loadingAll={loadingAll}
                    accent="amber"
                    tall
                    onOpen={() => openReport('logo-074')}
                  />
                ) : null}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {(['logo-075', 'logo-076', 'logo-078'] as const).map((id) => {
                  const r = byKey.get(id);
                  if (!r) return null;
                  return (
                    <ChartWidgetCard
                      key={id}
                      report={r}
                      state={getState(id)}
                      loadingAll={loadingAll}
                      onOpen={() => openReport(id)}
                    />
                  );
                })}
              </div>

              {byKey.get('logo-077') ? (
                <ChartWidgetCard
                  report={byKey.get('logo-077')!}
                  state={getState('logo-077')}
                  loadingAll={loadingAll}
                  accent="amber"
                  tall
                  onOpen={() => openReport('logo-077')}
                />
              ) : null}
            </>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {widgets.map((report) => {
                const key = widgetKey(report);
                const st = getState(key);
                const inferred = inferChartFromRows(st.rows, { queryId: report.id });
                return (
                  <ChartWidgetCard
                    key={key}
                    report={report}
                    state={st}
                    loadingAll={loadingAll}
                    tall={inferred?.kind === 'line' || inferred?.kind === 'hbar'}
                    onOpen={() => setSelectedReport(report)}
                  />
                );
              })}
            </div>
          )}

          {hiddenCount > 0 ? (
            <Card className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-100/80 border-dashed">
              <p className="text-sm text-slate-600">
                +{hiddenCount} rapor daha — grafik panelinde ilk {maxWidgets} gösterilir
              </p>
              {onOpenAllReports ? (
                <Button size="sm" variant="secondary" onClick={onOpenAllReports}>
                  Tümünü ERP Raporları’nda aç
                </Button>
              ) : null}
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
