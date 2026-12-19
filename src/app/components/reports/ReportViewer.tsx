import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n';
import { AIChatPanel } from '@/app/components/ai/AIChatPanel';
import { exfinApi } from '@/lib/exfin-api';
import { useFirmPeriodOptional } from '@/contexts/FirmPeriodContext';
import { addDashboardPin, isPinned, removeDashboardPin } from '@/lib/dashboard-pins';
import { saveAiReportAndPinToDashboard } from '@/lib/saved-ai-reports';
import { isPoolQueryNotFoundError } from '@/lib/query-sql-overrides';
import {
  extractLogoTablesFromSql,
  parseSelectColumnNames,
} from '@/app/components/view-builder/erpViewBuilder';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Input } from '@/app/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import {
  ChevronLeft,
  CheckCircle2,
  Clock,
  FileDown,
  LayoutDashboard,
  Loader2,
  Maximize2,
  Menu,
  MoreHorizontal,
  RefreshCw,
  Save,
  Share2,
  Sparkles,
  XCircle,
  CalendarRange,
  Code2,
  LayoutGrid,
  Table2,
} from 'lucide-react';
import { QlikStyleSheet } from '@/app/components/dashboard/QlikStyleSheet';
import { AgingReportSheet } from '@/app/components/dashboard/AgingReportSheet';
import { InventoryReportSheet } from '@/app/components/dashboard/InventoryReportSheet';
import { TahsilatReportSheet } from '@/app/components/dashboard/TahsilatReportSheet';
import { KasaAnaliziSheet } from '@/app/components/dashboard/KasaAnaliziSheet';
import { ZamanAnaliziSheet } from '@/app/components/dashboard/ZamanAnaliziSheet';
import { IkiTarihKasaSheet } from '@/app/components/dashboard/IkiTarihKasaSheet';
import { KasaOzetSheet } from '@/app/components/dashboard/KasaOzetSheet';
import { InsightReportSheet } from '@/app/components/dashboard/InsightReportSheet';
import { ReportAnalyticsLoading } from '@/app/components/reports/ReportAnalyticsLoading';
import {
  isMindAgingQuery,
  isMindInventoryQuery,
  isMindTahsilatQuery,
  resolveInsightSheetKind,
  resolveKasaSheetKind,
} from '@/lib/mind-hub-apps';
import {
  FullscreenBodyPortal,
  FULLSCREEN_BODY_PORTAL_Z,
} from '@/devex/components/shared/FullscreenBodyPortal';

type ViewerPane = 'sheet' | 'sql' | 'structure';

interface ReportViewerProps {
  report: any;
  onBack?: () => void;
  /** Rapor açılınca üst menüyü gizle (varsayılan: true) */
  defaultImmersive?: boolean;
}

interface QueryResult {
  columns: string[];
  rows: any[];
  rowCount: number;
  /** Gerçek toplam (COUNT OVER); kesilmişse loaded < total */
  totalCount: number;
  truncated?: boolean;
  complete?: boolean;
  executionTime: number;
  sql?: string;
}

type Row = Record<string, unknown>;

function reportNeedsDates(report: any): boolean {
  const params: string[] = report?.parameters || [];
  if (params.includes('date_from') || params.includes('date_to')) return true;
  const sql = String(report?.sqlTemplate || report?.sql_template || report?.sql || report?.query || '');
  return /@BaslangicTarihi|@BitisTarihi|\{date_from\}|\{date_to\}|@date_from|@date_to/i.test(sql);
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeFileName(name: unknown): string {
  return String(name || 'rapor').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'rapor';
}

const btnFlat = 'h-7 rounded-sm shadow-none text-xs font-medium border-slate-200';

const PANE_DEFS: { id: ViewerPane; labelKey: string; fallback: string; icon: typeof LayoutGrid }[] = [
  { id: 'sheet', labelKey: 'reports.viewer.analysis', fallback: 'Analiz', icon: LayoutGrid },
  { id: 'sql', labelKey: 'reports.viewer.sql', fallback: 'SQL', icon: Code2 },
  { id: 'structure', labelKey: 'reports.viewer.structure', fallback: 'Yapı', icon: Table2 },
];

export function ReportViewer({ report, onBack, defaultImmersive = false }: ReportViewerProps) {
  const { t, tf, language, catalog } = useI18n();
  const panes = PANE_DEFS.map((p) => ({
    id: p.id,
    icon: p.icon,
    label: tf(p.labelKey, p.fallback),
  }));
  const reportTitle = catalog.reportName(
    language,
    String(report?.id || ''),
    String(report?.name || ''),
  );
  const reportDescFallback = String(report?.description || report?.description_tr || '');
  const reportDesc = reportDescFallback
    ? catalog.reportDescription(language, String(report?.id || ''), reportDescFallback)
    : '';
  const firmPeriod = useFirmPeriodOptional();
  const firmNo = firmPeriod?.firmNo;
  const periodCode = firmPeriod?.periodCode;
  const ctxDateFrom = firmPeriod?.dateFrom;
  const ctxDateTo = firmPeriod?.dateTo;
  const needsDates = useMemo(() => reportNeedsDates(report), [report]);

  const [loading, setLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState<{ loaded: number; total: number | null } | null>(
    null,
  );
  const [result, setResult] = useState<QueryResult | null>(null);
  const resultRef = useRef<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isAIChatOpen, setIsAIChatOpen] = useState(false);
  const [viewerPane, setViewerPane] = useState<ViewerPane>('sheet');
  /** Üst nav / breadcrumb gizli — tam viewport rapor */
  const [immersive, setImmersive] = useState(defaultImmersive);
  const [groupByColumnId] = useState<string | null>(() => report?.groupByColumnId ?? null);
  const queryId = String(report?.id || report?.code || '');
  const [pinned, setPinned] = useState(() => (queryId ? isPinned(queryId) : false));

  // Yerel override; context değişince senkron
  const [localFrom, setLocalFrom] = useState(ctxDateFrom || '');
  const [localTo, setLocalTo] = useState(ctxDateTo || '');

  useEffect(() => {
    if (ctxDateFrom) setLocalFrom(ctxDateFrom);
    if (ctxDateTo) setLocalTo(ctxDateTo);
  }, [ctxDateFrom, ctxDateTo]);

  useEffect(() => {
    setPinned(queryId ? isPinned(queryId) : false);
  }, [queryId]);

  const executeReport = useCallback(async () => {
    setLoading(true);
    setLoadProgress(null);
    setError(null);
    // Soft refresh: önceki sonucu silme

    try {
      if (!queryId) {
        throw new Error('Rapor kimliği bulunamadı');
      }
      if (needsDates && (!localFrom || !localTo)) {
        throw new Error('Bu rapor için başlangıç ve bitiş tarihi gerekli');
      }

      const started = performance.now();
      // Chunked: büyük sonuçlarda sayfa sayfa; küçüklerde tek istek (pageSize=0 → API TOP lift)
      const response = await exfinApi.runPoolQueryAll(queryId, {
        ...(firmNo ? { firm_no: firmNo } : {}),
        ...(periodCode ? { period: periodCode } : {}),
        ...(needsDates && localFrom ? { date_from: localFrom } : {}),
        ...(needsDates && localTo ? { date_to: localTo } : {}),
        pageSize: 2000,
        maxPages: 50,
        onProgress: (p) => setLoadProgress({ loaded: p.loaded, total: p.total }),
      });

      if (!response.success || !response.data) {
        throw new Error(response.error || 'Sorgu çalıştırılamadı');
      }

      const rows = Array.isArray(response.data.data) ? response.data.data : [];
      const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
      const executionTime = Math.round(performance.now() - started);
      const rowCount = response.data.row_count ?? rows.length;
      const totalCount = response.data.total_count ?? rowCount;
      const truncated = Boolean(response.data.truncated);
      const complete = response.data.complete !== false && !truncated;

      const next: QueryResult = {
        columns,
        rows,
        rowCount,
        totalCount,
        truncated,
        complete,
        executionTime,
        sql:
          response.data.sql_rendered ||
          report?.sqlTemplate ||
          report?.sql_template ||
          report?.sql ||
          report?.query ||
          '',
      };
      resultRef.current = next;
      setResult(next);
      const countLabel = complete
        ? `${totalCount.toLocaleString('tr-TR')} satır (tümü)`
        : `${rowCount.toLocaleString('tr-TR')} / ${totalCount.toLocaleString('tr-TR')} satır`;
      toast.success(t('common.success'), {
        description: `${t('reports.executed')} - ${countLabel} (${executionTime}ms)`,
      });
    } catch (err: any) {
      const message = err?.message || String(err);
      setError(message);
      // Soft: eski sonuç varsa koru
      if (!resultRef.current) {
        toast.error(t('common.error'), { description: message });
      } else {
        toast.warning('Yenileme başarısız — önceki veri korundu', { description: message });
      }
    } finally {
      setLoading(false);
      setLoadProgress(null);
    }
  }, [queryId, needsDates, localFrom, localTo, firmNo, periodCode, report, t]);

  useEffect(() => {
    void executeReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.id, firmNo, periodCode, needsDates ? localFrom : null, needsDates ? localTo : null]);

  // Immersive: body scroll kilidi
  useEffect(() => {
    if (!immersive) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [immersive]);

  // Esc: önce menüyü göster, tekrar Esc / zaten menüdeyse geri
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isAIChatOpen) return;
      e.preventDefault();
      if (immersive) {
        setImmersive(false);
        return;
      }
      onBack?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [immersive, onBack, isAIChatOpen]);

  const onDateFromChange = (value: string) => {
    setLocalFrom(value);
    firmPeriod?.setDateFrom(value);
  };

  const onDateToChange = (value: string) => {
    setLocalTo(value);
    firmPeriod?.setDateTo(value);
  };

  const togglePin = () => {
    if (!queryId) return;
    if (pinned) {
      removeDashboardPin(queryId);
      setPinned(false);
      toast.success('Canlı Panel’den kaldırıldı');
    } else {
      addDashboardPin({
        queryId,
        name: report?.name || queryId,
        category: report?.category,
        description: report?.description || report?.description_tr,
        kind: 'bar',
      });
      setPinned(true);
      toast.success('Canlı Panel’e eklendi', {
        description: 'Dashboards → Canlı Panel sekmesinde görünür',
      });
    }
  };

  const saveGroupedAsReport = () => {
    if (!result) return;
    try {
      const saved = saveAiReportAndPinToDashboard({
        name: groupByColumnId
          ? `${report?.name || queryId} (gruplu)`
          : `${report?.name || queryId} (kayıtlı)`,
        description: report?.description || report?.description_tr,
        category: 'AI Raporlar',
        sourceQueryId: queryId || undefined,
        sql: result.sql || undefined,
        groupByColumnId,
        columnOrder: result.columns,
        vizKind: 'table',
      });
      toast.success('Rapor kaydedildi', {
        description: `${saved.name} — Canlı Panel’e eklendi`,
      });
    } catch (err: any) {
      toast.error(t('common.error'), { description: err?.message });
    }
  };

  const exportToCSV = () => {
    if (!result) return;
    try {
      const esc = (v: unknown) => {
        const s = String(v ?? '').replace(/"/g, '""');
        return /[",\n\r;]/.test(s) ? `"${s}"` : s;
      };
      const headers = result.columns.map(esc).join(',');
      const lines = result.rows.map((row) => result.columns.map((col) => esc(row[col])).join(','));
      const csv = '\uFEFF' + [headers, ...lines].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${safeFileName(report?.name)}_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success(t('common.success'), { description: t('reports.exported') });
    } catch (err: any) {
      toast.error(t('common.error'), { description: err?.message });
    }
  };

  const exportToExcel = () => {
    if (!result) return;
    try {
      const headers = result.columns.map((col) => `<th>${escapeHtml(col)}</th>`).join('');
      const rows = result.rows
        .map(
          (row) =>
            `<tr>${result.columns.map((col) => `<td>${escapeHtml(row[col])}</td>`).join('')}</tr>`,
        )
        .join('');
      const html = `<html xmlns:x="urn:schemas-microsoft-com:office:excel">
<head>
<meta charset="UTF-8">
<xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
<x:Name>${escapeHtml(String(report?.name || 'Rapor').slice(0, 31))}</x:Name>
<x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml>
</head>
<body><table><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></body>
</html>`;
      const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${safeFileName(report?.name)}_${new Date().toISOString().split('T')[0]}.xls`;
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success(t('common.success'), { description: t('reports.exported') });
    } catch (err: any) {
      toast.error(t('common.error'), { description: err?.message });
    }
  };

  const sqlText = String(
    result?.sql || report?.sqlTemplate || report?.sql_template || report?.sql || report?.query || '',
  );
  const sqlTables = useMemo(() => (sqlText ? extractLogoTablesFromSql(sqlText) : []), [sqlText]);
  const sqlSelectColumns = useMemo(() => (sqlText ? parseSelectColumnNames(sqlText) : []), [sqlText]);

  const renderSheet = (res: QueryResult) => {
    const rows = res.rows as Row[];
    const common = {
      reportId: queryId || String(report?.name || 'report'),
      reportName: String(report?.name || ''),
      rows,
      columns: res.columns,
      loading,
    };
    const sheetKind: string | undefined = report?.sheetKind;
    const kasaKind = resolveKasaSheetKind(queryId, sheetKind);
    const insightKind = resolveInsightSheetKind(sheetKind);

    if (kasaKind === 'kasa-iki-tarih') {
      return <IkiTarihKasaSheet {...common} dateFrom={localFrom} dateTo={localTo} />;
    }
    if (kasaKind === 'kasa-ozet') {
      return <KasaOzetSheet reportName={common.reportName} rows={rows} loading={loading} />;
    }
    if (kasaKind === 'kasa-zaman') {
      return (
        <ZamanAnaliziSheet
          reportId={common.reportId}
          reportName={common.reportName}
          rows={rows}
          loading={loading}
        />
      );
    }
    if (kasaKind === 'kasa') {
      return <KasaAnaliziSheet {...common} />;
    }
    if (insightKind) {
      return <InsightReportSheet {...common} layout={insightKind} />;
    }
    if (isMindAgingQuery(queryId)) {
      return (
        <AgingReportSheet
          {...common}
          schemaNote={
            rows.length === 0
              ? 'Satır yok — firma/dönem kontrol edin (güncel veri için firma 002 / 2025 dönemi). CLFLINE SIGN+AMOUNT; CITY=Branch; DBSLIMIT1=Credit Limit; PAYPLANS=Credit Period.'
              : 'Şema: CLFLINE SIGN+AMOUNT yaşlandırma; Branch=CLCARD.CITY; Salesman=son CLFLINE.SALESMANREF; Credit Limit=DBSLIMIT1; Credit Period=PAYPLANS. IQD.'
          }
        />
      );
    }
    if (isMindInventoryQuery(queryId)) {
      return (
        <InventoryReportSheet
          {...common}
          schemaNote={
            rows.length === 0
              ? 'Satır yok — LV_{firm}_{period}_STINVTOT / L_CAPIWHOUSE / LG_ITEMS. Firma 002 önerilir.'
              : 'Şema notu: TON ON HAND ≈ ONHAND/1000 (net kg alanı yok); TOTAL VALUE USD ≈ IQD/1310 sabit kur; LOCATION ambar adından türetilir; SPECODE2/3/5 = ITEMS.'
          }
        />
      );
    }
    if (isMindTahsilatQuery(queryId)) {
      return (
        <TahsilatReportSheet
          {...common}
          schemaNote={
            rows.length === 0
              ? 'Satır yok — firma/dönem ve tarih aralığını kontrol edin.'
              : undefined
          }
        />
      );
    }
    return <QlikStyleSheet {...common} />;
  };

  const shell = (
    <div
      className={
        immersive
          ? 'flex flex-col h-full min-h-0 w-full bg-slate-50 corp-page'
          : 'flex flex-col h-full min-h-[70vh] corp-page bg-slate-50'
      }
    >
      {/* 2 satır: başlık+aksiyon · araçlar (pane/export/meta). CSV ayrı şerit yok. */}
      <div className="corp-header px-2 sm:px-3 py-1 shrink-0 space-y-1">
        <div className="flex items-center gap-1 min-w-0">
          {onBack ? (
            <Button
              variant="outline"
              size="sm"
              className={`${btnFlat} w-7 p-0 shrink-0`}
              onClick={onBack}
              title={tf('reports.viewer.backEsc', 'Geri (Esc)')}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          <div className="min-w-0 flex-1 px-0.5">
            <h2
              className="text-[13px] font-semibold text-slate-900 leading-tight truncate"
              title={reportDesc || reportTitle}
            >
              {reportTitle}
            </h2>
          </div>

          <Button
            onClick={() => void executeReport()}
            disabled={loading}
            size="sm"
            variant="outline"
            className={`${btnFlat} w-7 md:w-auto md:px-2 p-0 md:gap-1 shrink-0`}
            title={tf('reports.viewer.refresh', 'Yenile')}
            aria-label={tf('reports.viewer.refresh', 'Yenile')}
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">{tf('reports.viewer.refresh', 'Yenile')}</span>
          </Button>

          <div className="hidden md:flex items-center gap-0.5 shrink-0">
            <Button
              variant="outline"
              size="sm"
              className={`${btnFlat} w-7 p-0`}
              onClick={() => setImmersive((v) => !v)}
              title={immersive ? tf('reports.viewer.showMenu', 'Menüyü göster') : tf('reports.viewer.fullscreen', 'Tam ekran')}
            >
              {immersive ? <Menu className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </Button>
            {queryId ? (
              <Button
                variant="outline"
                size="sm"
                className={`${btnFlat} w-7 p-0`}
                onClick={togglePin}
                title={pinned ? tf('reports.viewer.pinRemove', 'Panelden çıkar') : tf('reports.viewer.pinAdd', 'Panele ekle')}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            {result ? (
              <Button
                variant="outline"
                size="sm"
                className={`${btnFlat} w-7 p-0`}
                onClick={() => setIsAIChatOpen(true)}
                title={tf('reports.viewer.aiComment', 'AI yorum')}
              >
                <Sparkles className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={`${btnFlat} w-7 p-0 shrink-0`}
                title={tf('reports.viewer.more', 'Daha fazla')}
                aria-label={tf('reports.viewer.more', 'Daha fazla')}
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={() => setImmersive((v) => !v)}>
                {immersive ? (
                  <>
                    <Menu className="h-4 w-4 mr-2" /> {tf('reports.viewer.showMenu', 'Menüyü göster')}
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-4 w-4 mr-2" /> {tf('reports.viewer.fullscreen', 'Tam ekran')}
                  </>
                )}
              </DropdownMenuItem>
              {queryId ? (
                <DropdownMenuItem onClick={togglePin}>
                  <LayoutDashboard className="h-4 w-4 mr-2" />
                  {pinned ? tf('reports.viewer.pinRemove', 'Panelden çıkar') : tf('reports.viewer.pinAdd', 'Panele ekle')}
                </DropdownMenuItem>
              ) : null}
              {result ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setIsAIChatOpen(true)}>
                    <Sparkles className="h-4 w-4 mr-2" /> {tf('reports.viewer.aiComment', 'AI yorum')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={saveGroupedAsReport}>
                    <Save className="h-4 w-4 mr-2" /> {tf('reports.viewer.save', 'Kaydet')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={exportToCSV}>
                    <FileDown className="h-4 w-4 mr-2" /> CSV
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={exportToExcel}>
                    <FileDown className="h-4 w-4 mr-2" /> Excel
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      void navigator.clipboard
                        ?.writeText(window.location.href)
                        .then(() => toast.success(tf('reports.viewer.linkCopied', 'Bağlantı kopyalandı')))
                        .catch(() => undefined);
                    }}
                  >
                    <Share2 className="h-4 w-4 mr-2" /> {t('common.share')}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Tarih satırı (ayrı) · Analiz/SQL/Yapı · CSV/Excel/Paylaş · meta */}
        <div className="flex flex-col gap-1 min-w-0">
          {needsDates ? (
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <div className="inline-flex items-center gap-1 border border-slate-200 bg-white h-7 px-1.5 shrink-0">
                <CalendarRange className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden />
                <Input
                  id="report-date-from"
                  type="date"
                  value={localFrom}
                  onChange={(e) => onDateFromChange(e.target.value)}
                  className="h-6 min-w-[8.5rem] w-[8.5rem] sm:min-w-[9rem] sm:w-[9rem] border-0 shadow-none bg-transparent px-1 text-[11px] rounded-none focus-visible:ring-0 shrink-0"
                  aria-label={tf('reports.viewer.dateFrom', 'Başlangıç')}
                />
                <span className="text-slate-300 text-[10px] shrink-0 select-none" aria-hidden>
                  –
                </span>
                <Input
                  id="report-date-to"
                  type="date"
                  value={localTo}
                  min={localFrom}
                  onChange={(e) => onDateToChange(e.target.value)}
                  className="h-6 min-w-[8.5rem] w-[8.5rem] sm:min-w-[9rem] sm:w-[9rem] border-0 shadow-none bg-transparent px-1 text-[11px] rounded-none focus-visible:ring-0 shrink-0"
                  aria-label={tf('reports.viewer.dateTo', 'Bitiş')}
                />
              </div>
              <Button
                size="sm"
                className="h-7 px-2.5 text-[11px] rounded-sm shadow-none shrink-0"
                onClick={() => void executeReport()}
                disabled={loading || !localFrom || !localTo}
              >
                {tf('reports.viewer.apply', 'Uygula')}
              </Button>
            </div>
          ) : null}

          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <div className="inline-flex items-stretch border border-slate-200 bg-white shrink-0" role="tablist">
              {panes.map(({ id, label, icon: Icon }, i) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={viewerPane === id}
                  onClick={() => setViewerPane(id)}
                  className={`inline-flex items-center gap-1 px-1.5 sm:px-2 h-7 text-[11px] font-medium whitespace-nowrap ${
                    i > 0 ? 'border-l border-slate-200' : ''
                  } ${
                    viewerPane === id
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden min-[380px]:inline">{label}</span>
                </button>
              ))}
            </div>

            {result ? (
              <div className="inline-flex items-stretch border border-slate-200 bg-white shrink-0">
                <button
                  type="button"
                  onClick={exportToCSV}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2 h-7 text-[11px] text-slate-700 hover:bg-slate-50 border-r border-slate-200"
                  title="CSV"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">CSV</span>
                </button>
                <button
                  type="button"
                  onClick={exportToExcel}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2 h-7 text-[11px] text-slate-700 hover:bg-slate-50 border-r border-slate-200"
                  title="Excel"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(window.location.href)
                      .then(() => toast.success(tf('reports.viewer.linkCopied', 'Bağlantı kopyalandı')))
                      .catch(() => undefined);
                  }}
                  className="inline-flex items-center gap-1 px-1.5 sm:px-2 h-7 text-[11px] text-slate-700 hover:bg-slate-50"
                  title={t('common.share')}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('common.share')}</span>
                </button>
              </div>
            ) : null}

            {report?.category ? (
              <Badge
                variant="outline"
                className="hidden md:inline-flex rounded-sm font-normal text-[10px] h-5 px-1.5"
              >
                {report.category}
              </Badge>
            ) : null}

            {result ? (
              <div className="ml-auto flex items-center gap-1 text-[10px] sm:text-[11px] text-slate-500 shrink-0 pl-1">
                {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                <span className="inline-flex items-center gap-0.5 tabular-nums hidden sm:inline">
                  <Clock className="h-3 w-3" />
                  {result.executionTime}ms
                </span>
                <span
                  className="inline-flex items-center gap-0.5 tabular-nums"
                  title={
                    result.complete
                      ? `${result.totalCount.toLocaleString('tr-TR')} satır (tümü)`
                      : `Yüklenen ${result.rowCount.toLocaleString('tr-TR')} / toplam ${result.totalCount.toLocaleString('tr-TR')}`
                  }
                >
                  <CheckCircle2
                    className={`h-3 w-3 ${result.complete ? 'text-emerald-600' : 'text-amber-500'}`}
                  />
                  {result.complete
                    ? `${result.totalCount.toLocaleString('tr-TR')} (tümü)`
                    : `${result.rowCount.toLocaleString('tr-TR')}/${result.totalCount.toLocaleString('tr-TR')}`}
                </span>
              </div>
            ) : loading && loadProgress ? (
              <div className="ml-auto flex items-center gap-1 text-[11px] text-slate-500 shrink-0 pl-1 tabular-nums">
                <Loader2 className="h-3 w-3 animate-spin" />
                {loadProgress.total != null
                  ? `${loadProgress.loaded.toLocaleString('tr-TR')} / ${loadProgress.total.toLocaleString('tr-TR')}`
                  : `${loadProgress.loaded.toLocaleString('tr-TR')}…`}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {loading && !result && (
          <ReportAnalyticsLoading
            progressLabel={
              loadProgress
                ? loadProgress.total != null
                  ? `${loadProgress.loaded.toLocaleString('tr-TR')} / ${loadProgress.total.toLocaleString('tr-TR')}`
                  : `${loadProgress.loaded.toLocaleString('tr-TR')}…`
                : null
            }
          />
        )}

        {error && !result && !loading && (
          <div className="flex items-center justify-center min-h-[40vh] h-full p-4 sm:p-8">
            <Card className="max-w-md">
              <CardHeader>
                <div className="flex items-center gap-2 text-red-600">
                  <XCircle className="h-5 w-5" />
                  <CardTitle>
                    {isPoolQueryNotFoundError(error)
                      ? tf('reports.viewer.notInApiTitle', 'Rapor hazır değil')
                      : t('common.error')}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4 break-words">{error}</p>
                {isPoolQueryNotFoundError(error) ? (
                  <div className="flex flex-col gap-2">
                    {onBack ? (
                      <Button onClick={onBack} className="w-full" variant="default">
                        <ChevronLeft className="h-4 w-4 mr-2" />
                        {tf('reports.viewer.backToCatalog', 'Kataloga dön')}
                      </Button>
                    ) : null}
                    <Button
                      onClick={() => void executeReport()}
                      className="w-full"
                      variant="outline"
                    >
                      <RefreshCw className="h-4 w-4 mr-2" />
                      {tf('reports.viewer.checkAgain', 'Durumu kontrol et')}
                    </Button>
                  </div>
                ) : (
                  <Button onClick={() => void executeReport()} className="w-full">
                    <RefreshCw className="h-4 w-4 mr-2" />
                    {t('common.retry')}
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {result && error && (
          <div className="shrink-0 px-3 sm:px-4 py-1.5 text-xs bg-amber-50 text-amber-800 border-b border-amber-200">
            Son yenileme başarısız — önceki veri gösteriliyor: {error}
          </div>
        )}

        {result && viewerPane === 'sheet' && (
          <div className={`flex-1 min-h-0 overflow-auto ${immersive ? '' : 'min-h-[480px]'}`}>
            {renderSheet(result)}
          </div>
        )}

        {result && viewerPane === 'sql' && (
          <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4">
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="text-base">{t('reports.sqlQuery')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[60vh]">
                  <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto whitespace-pre-wrap break-words">
                    <code>{sqlText}</code>
                  </pre>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        )}

        {result && viewerPane === 'structure' && (
          <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4 grid gap-3 md:grid-cols-2 content-start">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Kaynak tablolar</CardTitle>
              </CardHeader>
              <CardContent>
                {sqlTables.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {report?.table || report?.table_name || 'Tablo bilgisi bulunamadı'}
                  </p>
                ) : (
                  <ul className="space-y-1 text-sm font-mono">
                    {sqlTables.map((tbl) => (
                      <li key={tbl}>{tbl}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Kolonlar ({result.columns.length || sqlSelectColumns.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-1.5">
                  {(result.columns.length ? result.columns : sqlSelectColumns).map((col) => (
                    <Badge key={col} variant="outline" className="rounded-sm font-mono text-[11px]">
                      {col}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <AIChatPanel
        isOpen={isAIChatOpen}
        onClose={() => setIsAIChatOpen(false)}
        report={report}
        reportData={result || undefined}
      />
    </div>
  );

  if (immersive) {
    return (
      <>
        {/* Yer tutucu: portal dışında layout boş/beyaz kalmasın */}
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 bg-slate-50 px-4 text-center text-sm text-slate-500">
          <p>Rapor tam ekranda açık</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={btnFlat}
            onClick={() => setImmersive(false)}
          >
            <Menu className="h-3.5 w-3.5 mr-1.5" />
            Menüyü göster
          </Button>
        </div>
        <FullscreenBodyPortal
          zIndex={FULLSCREEN_BODY_PORTAL_Z}
          className="bg-slate-50 flex flex-col h-[100dvh] min-h-[100dvh]"
          role="dialog"
          aria-modal="true"
          aria-label={reportTitle || 'Rapor'}
        >
          {shell}
        </FullscreenBodyPortal>
      </>
    );
  }

  return shell;
}
