import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import {
  Play,
  Save,
  Download,
  Database,
  Table2,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  History,
  Code2,
  BoxSelect,
  Eraser,
  Copy,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { VisualQueryDesigner } from '@/app/components/view-builder/VisualQueryDesigner';
import { useFirmPeriodOptional } from '@/contexts/FirmPeriodContext';
import { exfinApi } from '@/lib/exfin-api';
import { toast } from 'sonner';
import { cn } from '@/app/components/ui/utils';

interface SQLQuery {
  id: string;
  query: string;
  database: string;
  executedAt: Date;
  duration: number;
  rows: number;
  status: 'success' | 'error';
  error?: string;
}

type LabTab = 'editor' | 'results' | 'history';

const TEMPLATES: Array<{ id: string; label: string; sql: string }> = [
  {
    id: 'cari',
    label: 'Cari liste',
    sql: `SELECT TOP 100 LOGICALREF, CODE, DEFINITION_, CITY
FROM LG_{FirmNo}_CLCARD WITH (NOLOCK)
WHERE ACTIVE = 0
ORDER BY CODE`,
  },
  {
    id: 'bakiye',
    label: 'Cari bakiye',
    sql: `SELECT TOP 200
  C.CODE,
  C.DEFINITION_,
  SUM(CASE WHEN F.SIGN = 0 THEN F.AMOUNT ELSE 0 END) AS TOPLAM_BORC,
  SUM(CASE WHEN F.SIGN = 1 THEN F.AMOUNT ELSE 0 END) AS TOPLAM_ALACAK,
  SUM(CASE WHEN F.SIGN = 0 THEN F.AMOUNT ELSE -F.AMOUNT END) AS BAKIYE
FROM LG_{FirmNo}_CLCARD C WITH (NOLOCK)
LEFT JOIN LG_{FirmNo}_{Period}_CLFLINE F WITH (NOLOCK) ON F.CLIENTREF = C.LOGICALREF
WHERE C.ACTIVE = 0
GROUP BY C.CODE, C.DEFINITION_
ORDER BY C.CODE`,
  },
  {
    id: 'stok',
    label: 'Stok kart',
    sql: `SELECT TOP 100 LOGICALREF, CODE, NAME, STGRPCODE, SPECODE2
FROM LG_{FirmNo}_ITEMS WITH (NOLOCK)
WHERE ACTIVE = 0
ORDER BY CODE`,
  },
  {
    id: 'fatura',
    label: 'Satış fatura',
    sql: `SELECT TOP 50 LOGICALREF, FICHENO, DATE_, NETTOTAL, TRCODE
FROM LG_{FirmNo}_{Period}_INVOICE WITH (NOLOCK)
WHERE TRCODE IN (7, 8)
ORDER BY DATE_ DESC`,
  },
];

function applyFirmTokens(sql: string, firmNo: string, period: string): string {
  return sql
    .replace(/\{FirmNo\}/gi, firmNo.padStart(3, '0'))
    .replace(/\{Period\}/gi, period.padStart(2, '0'));
}

interface SQLLabEditorProps {
  /** SQL Lab hub içinde — yükseklik parent’a uysun */
  embedded?: boolean;
  /** Hub’da View Builder sekmesine geç */
  onOpenViewBuilder?: () => void;
}

export function SQLLabEditor({ embedded = false, onOpenViewBuilder }: SQLLabEditorProps = {}) {
  const firmPeriod = useFirmPeriodOptional();
  const firmNo = firmPeriod?.firmNo || '001';
  const periodCode = firmPeriod?.periodCode || '01';
  const companyName = firmPeriod?.company?.name || 'Firma';

  const [activeTab, setActiveTab] = useState<LabTab>('editor');
  const [sqlQuery, setSqlQuery] = useState(
    () =>
      applyFirmTokens(TEMPLATES[0].sql, firmNo, periodCode),
  );
  const [isExecuting, setIsExecuting] = useState(false);
  const [queryHistory, setQueryHistory] = useState<SQLQuery[]>([]);
  const [results, setResults] = useState<Record<string, unknown>[]>([]);
  const [queryError, setQueryError] = useState('');
  const [executionTime, setExecutionTime] = useState(0);
  const [showVisualDesigner, setShowVisualDesigner] = useState(false);
  const [resultLimit, setResultLimit] = useState(200);
  const editorRef = useRef<HTMLTextAreaElement>(null);

  const resultColumns = useMemo(
    () => (results.length > 0 ? Object.keys(results[0]) : []),
    [results],
  );

  const visibleRows = useMemo(
    () => results.slice(0, resultLimit),
    [results, resultLimit],
  );

  const injectTemplate = (tplSql: string) => {
    setSqlQuery(applyFirmTokens(tplSql, firmNo, periodCode));
    setActiveTab('editor');
    editorRef.current?.focus();
  };

  const handleExecuteQuery = useCallback(async () => {
    if (!sqlQuery.trim()) {
      toast.error('SQL sorgusu boş');
      return;
    }

    setIsExecuting(true);
    setQueryError('');
    const startTime = Date.now();
    const rendered = applyFirmTokens(sqlQuery, firmNo, periodCode);

    try {
      const response = await exfinApi.executeSql(rendered, {
        firm_no: firmNo,
        period: periodCode,
      });
      const duration = Date.now() - startTime;
      setExecutionTime(duration);

      if (!response.success || !response.data) {
        throw new Error(response.error || 'Sorgu çalıştırılamadı');
      }

      const rows = Array.isArray(response.data.data) ? response.data.data : [];
      const rowCount = response.data.row_count ?? rows.length;
      setResults(rows as Record<string, unknown>[]);

      setQueryHistory((prev) => [
        {
          id: Date.now().toString(),
          query: rendered,
          database: `MSSQL · ${firmNo}/${periodCode}`,
          executedAt: new Date(),
          duration,
          rows: rowCount,
          status: 'success',
        },
        ...prev,
      ].slice(0, 40));

      toast.success(`${rowCount} satır · ${duration}ms`);
      setActiveTab('results');
    } catch (error: unknown) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      setQueryError(errorMsg);
      setExecutionTime(Date.now() - startTime);
      setQueryHistory((prev) => [
        {
          id: Date.now().toString(),
          query: rendered,
          database: `MSSQL · ${firmNo}/${periodCode}`,
          executedAt: new Date(),
          duration: Date.now() - startTime,
          rows: 0,
          status: 'error',
          error: errorMsg,
        },
        ...prev,
      ].slice(0, 40));
      toast.error(errorMsg);
      setActiveTab('results');
    } finally {
      setIsExecuting(false);
    }
  }, [sqlQuery, firmNo, periodCode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleExecuteQuery();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleExecuteQuery]);

  const handleSaveQuery = () => {
    const queryName = window.prompt('Sorgu adı:');
    if (queryName?.trim()) {
      toast.success(`“${queryName.trim()}” kaydedildi (yerel)`);
    }
  };

  const handleDownloadCSV = () => {
    if (results.length === 0) {
      toast.error('İndirilecek veri yok');
      return;
    }
    const headers = Object.keys(results[0]);
    const csvContent = [
      headers.join(','),
      ...results.map((row) =>
        headers.map((h) => JSON.stringify(row[h] ?? '')).join(','),
      ),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `sql_lab_${firmNo}_${Date.now()}.csv`;
    link.click();
    toast.success('CSV indirildi');
  };

  if (showVisualDesigner && !onOpenViewBuilder) {
    return (
      <div className={embedded ? 'h-full min-h-0' : 'h-[calc(100vh-3.5rem)] min-h-0'}>
        <VisualQueryDesigner onBack={() => setShowVisualDesigner(false)} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex min-h-0 bg-[#0f172a] text-slate-100',
        embedded ? 'h-full' : 'h-[calc(100vh-3.5rem)]',
      )}
    >
      {/* Schema rail */}
      <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-slate-800 bg-[#111827]">
        <div className="px-3 py-3 border-b border-slate-800">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <Database className="w-3.5 h-3.5 text-sky-400" />
            Bağlam
          </div>
          <p className="mt-2 text-sm font-semibold truncate text-slate-100" title={String(companyName)}>
            {companyName}
          </p>
          <p className="text-[11px] text-slate-400 font-mono mt-0.5">
            Firma {firmNo.padStart(3, '0')} · Dönem {periodCode.padStart(2, '0')}
          </p>
          <Badge
            variant="outline"
            className="mt-2 border-emerald-700/60 bg-emerald-950/40 text-emerald-300 text-[10px]"
          >
            MSSQL · canlı
          </Badge>
        </div>

        <div className="px-3 py-2 border-b border-slate-800">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-2">
            Şablonlar
          </p>
          <div className="space-y-1">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => injectTemplate(t.sql)}
                className="w-full flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <ChevronRight className="w-3 h-3 text-slate-500" />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-2">
            Sık tablolar
          </p>
          <ul className="space-y-1 text-[11px] font-mono text-slate-400">
            {[
              `LG_${firmNo.padStart(3, '0')}_CLCARD`,
              `LG_${firmNo.padStart(3, '0')}_${periodCode.padStart(2, '0')}_CLFLINE`,
              `LG_${firmNo.padStart(3, '0')}_ITEMS`,
              `LG_${firmNo.padStart(3, '0')}_${periodCode.padStart(2, '0')}_INVOICE`,
              `LG_${firmNo.padStart(3, '0')}_${periodCode.padStart(2, '0')}_STLINE`,
            ].map((name) => (
              <li key={name} className="flex items-center gap-1.5 truncate">
                <Table2 className="w-3 h-3 text-sky-600 shrink-0" />
                <span className="truncate" title={name}>
                  {name}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[10px] text-slate-600 leading-relaxed">
            Üst bardan firma/dönem değişince şablonlardaki {'{FirmNo}'} / {'{Period}'}{' '}
            otomatik uygulanır.
          </p>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Toolbar */}
        <header className="shrink-0 flex flex-wrap items-center gap-2 border-b border-slate-800 bg-[#0b1220] px-3 py-2">
          <div className="flex items-center gap-1 mr-1">
            {(
              [
                { id: 'editor', icon: Code2, label: 'Editör' },
                { id: 'results', icon: Table2, label: 'Sonuç' },
                { id: 'history', icon: History, label: 'Geçmiş' },
              ] as const
            ).map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold',
                  activeTab === id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100',
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1" />

          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-slate-300 hover:text-white hover:bg-slate-800"
            onClick={() => {
              if (onOpenViewBuilder) onOpenViewBuilder();
              else setShowVisualDesigner(true);
            }}
          >
            <BoxSelect className="w-3.5 h-3.5 mr-1.5" />
            View Builder
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-slate-300 hover:text-white hover:bg-slate-800"
            onClick={() => {
              setSqlQuery('');
              editorRef.current?.focus();
            }}
          >
            <Eraser className="w-3.5 h-3.5 mr-1.5" />
            Temizle
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-slate-300 hover:text-white hover:bg-slate-800"
            onClick={() => {
              void navigator.clipboard.writeText(sqlQuery);
              toast.success('SQL kopyalandı');
            }}
          >
            <Copy className="w-3.5 h-3.5 mr-1.5" />
            Kopyala
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-slate-300 hover:text-white hover:bg-slate-800"
            onClick={handleSaveQuery}
          >
            <Save className="w-3.5 h-3.5 mr-1.5" />
            Kaydet
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-slate-300 hover:text-white hover:bg-slate-800"
            onClick={handleDownloadCSV}
            disabled={results.length === 0}
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            CSV
          </Button>
          <Button
            size="sm"
            className="h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            onClick={() => void handleExecuteQuery()}
            disabled={!sqlQuery.trim() || isExecuting}
          >
            {isExecuting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                Çalışıyor
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 mr-1.5" />
                Çalıştır
              </>
            )}
          </Button>
        </header>

        {/* Body */}
        {activeTab === 'editor' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex items-center gap-2 px-3 py-1.5 border-b border-slate-800/80 bg-[#0b1220] text-[10px] text-slate-500">
              <Layers className="w-3 h-3" />
              <span>T-SQL · Ctrl/⌘+Enter çalıştır</span>
              <span className="ml-auto font-mono">{sqlQuery.length} karakter</span>
            </div>
            <textarea
              ref={editorRef}
              value={sqlQuery}
              onChange={(e) => setSqlQuery(e.target.value)}
              spellCheck={false}
              placeholder="SELECT TOP 100 * FROM LG_001_CLCARD WITH (NOLOCK)"
              className="flex-1 min-h-0 w-full resize-none bg-[#0f172a] px-4 py-3 font-mono text-[13px] leading-6 text-slate-100 outline-none placeholder:text-slate-600"
            />
            <div className="md:hidden shrink-0 border-t border-slate-800 px-3 py-2 flex flex-wrap gap-1.5 bg-[#111827]">
              {TEMPLATES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => injectTemplate(t.sql)}
                  className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-sky-600 hover:text-sky-300"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'results' && (
          <div className="flex-1 min-h-0 flex flex-col bg-[#0b1220]">
            {queryError ? (
              <div className="m-4 rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-200">
                <div className="flex items-center gap-2 font-semibold mb-1">
                  <AlertCircle className="w-4 h-4" />
                  Sorgu hatası
                </div>
                <pre className="whitespace-pre-wrap font-mono text-xs opacity-90">{queryError}</pre>
              </div>
            ) : null}

            {results.length > 0 ? (
              <>
                <div className="shrink-0 flex items-center gap-3 px-3 py-2 border-b border-slate-800 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {results.length} satır
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {executionTime}ms
                  </span>
                  <span className="ml-auto">
                    Göster{' '}
                    <select
                      className="ml-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5"
                      value={resultLimit}
                      onChange={(e) => setResultLimit(Number(e.target.value))}
                    >
                      {[50, 100, 200, 500, 1000].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </span>
                </div>
                <div className="flex-1 min-h-0 overflow-auto">
                  <table className="min-w-full text-left text-[12px]">
                    <thead className="sticky top-0 z-[1] bg-[#1e293b] text-slate-300">
                      <tr>
                        <th className="px-2 py-2 font-semibold border-b border-slate-700 w-10 text-slate-500">
                          #
                        </th>
                        {resultColumns.map((key) => (
                          <th
                            key={key}
                            className="px-3 py-2 font-semibold border-b border-slate-700 whitespace-nowrap"
                          >
                            {key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row, idx) => (
                        <tr
                          key={idx}
                          className="border-b border-slate-800/80 hover:bg-slate-800/40"
                        >
                          <td className="px-2 py-1.5 text-slate-600 tabular-nums">{idx + 1}</td>
                          {resultColumns.map((key) => {
                            const v = row[key];
                            const text =
                              v == null
                                ? '—'
                                : typeof v === 'object'
                                  ? JSON.stringify(v)
                                  : String(v);
                            return (
                              <td
                                key={key}
                                className="px-3 py-1.5 font-mono text-slate-200 whitespace-nowrap max-w-[28rem] truncate"
                                title={text}
                              >
                                {text}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              !queryError && (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
                  <Table2 className="w-10 h-10 mb-3 opacity-40" />
                  <p className="text-sm font-medium text-slate-400">Sonuç yok</p>
                  <p className="text-xs mt-1">Editörde sorgu yazıp Çalıştır’a basın</p>
                </div>
              )
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 bg-[#0b1220]">
            {queryHistory.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-500">
                <History className="w-10 h-10 mb-3 opacity-40" />
                <p className="text-sm">Geçmiş boş</p>
              </div>
            ) : (
              queryHistory.map((q) => (
                <div
                  key={q.id}
                  className="rounded-lg border border-slate-800 bg-[#111827] p-3"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      {q.status === 'success' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                      )}
                      <span>{q.executedAt.toLocaleString('tr-TR')}</span>
                      <span className="text-slate-600">·</span>
                      <span>{q.duration}ms</span>
                      <span className="text-slate-600">·</span>
                      <span>{q.rows} satır</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-sky-300 hover:text-sky-200"
                      onClick={() => {
                        setSqlQuery(q.query);
                        setActiveTab('editor');
                      }}
                    >
                      Editöre al
                    </Button>
                  </div>
                  <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap bg-slate-950/50 rounded-md p-2 border border-slate-800 max-h-28 overflow-auto">
                    {q.query}
                  </pre>
                  {q.error ? (
                    <p className="mt-2 text-[11px] text-red-300">{q.error}</p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
