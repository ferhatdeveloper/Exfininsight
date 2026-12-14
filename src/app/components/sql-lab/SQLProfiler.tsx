import { useCallback, useMemo, useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Textarea } from '@/app/components/ui/textarea';
import { Input } from '@/app/components/ui/input';
import { Card, CardContent } from '@/app/components/ui/card';
import { Label } from '@/app/components/ui/label';
import { Badge } from '@/app/components/ui/badge';
import {
  Play,
  BarChart3,
  LineChart,
  PieChart as PieChartIcon,
  Table2,
  TrendingUp,
  Zap,
  Download,
  Sparkles,
  Loader2,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import {
  LineChart as RechartsLine,
  BarChart,
  PieChart,
  Line,
  Bar,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { toast } from 'sonner';
import { exfinApi } from '@/lib/exfin-api';
import { useFirmPeriodOptional } from '@/contexts/FirmPeriodContext';

interface SQLProfilerResult {
  data: Record<string, unknown>[];
  columns: string[];
  rowCount: number;
  executionTime: number;
  numericCols: string[];
  labelCol: string;
}

interface SQLProfilerProps {
  onBack?: () => void;
}

type Viz = 'table' | 'line' | 'bar' | 'pie';

function padFirm(firm: string): string {
  const s = String(firm || '001').trim();
  return /^\d+$/.test(s) ? s.padStart(3, '0') : s;
}

function padPeriod(period: string): string {
  const s = String(period || '01').trim();
  return /^\d+$/.test(s) ? s.padStart(2, '0') : s;
}

function applyFirmTokens(sql: string, firmNo: string, period: string): string {
  return sql
    .replace(/\{FirmNo\}/gi, padFirm(firmNo))
    .replace(/\{Period\}/gi, padPeriod(period));
}

function isNumericValue(v: unknown): boolean {
  if (typeof v === 'number' && Number.isFinite(v)) return true;
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return true;
  return false;
}

function toNumber(v: unknown): number {
  if (typeof v === 'number') return v;
  return Number(v) || 0;
}

function analyzeColumns(rows: Record<string, unknown>[]): {
  columns: string[];
  numericCols: string[];
  labelCol: string;
} {
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const sample = rows.slice(0, 20);
  const numericCols = columns.filter((col) => {
    if (/ref$|id$|logicalref/i.test(col)) return false;
    const hits = sample.filter((r) => isNumericValue(r[col])).length;
    return hits >= Math.max(1, Math.floor(sample.length * 0.6));
  });
  const labelCol =
    columns.find((c) => !numericCols.includes(c)) || columns[0] || 'x';
  return { columns, numericCols, labelCol };
}

const TEMPLATES: Array<{ name: string; sql: string }> = [
  {
    name: 'Cari bakiye',
    sql: `SELECT TOP 100
  C.CODE AS Kod,
  C.DEFINITION_ AS CariAdi,
  SUM(CASE WHEN F.SIGN = 0 THEN ISNULL(F.AMOUNT, 0) ELSE 0 END) AS Borc,
  SUM(CASE WHEN F.SIGN = 1 THEN ISNULL(F.AMOUNT, 0) ELSE 0 END) AS Alacak,
  SUM(CASE WHEN F.SIGN = 0 THEN ISNULL(F.AMOUNT, 0) ELSE -ISNULL(F.AMOUNT, 0) END) AS Bakiye
FROM LG_{FirmNo}_CLCARD C WITH (NOLOCK)
LEFT JOIN LG_{FirmNo}_{Period}_CLFLINE F WITH (NOLOCK) ON F.CLIENTREF = C.LOGICALREF
WHERE C.ACTIVE = 0
GROUP BY C.CODE, C.DEFINITION_
ORDER BY Bakiye DESC`,
  },
  {
    name: 'Aylık satış',
    sql: `SELECT TOP 24
  FORMAT(I.DATE_, 'yyyy-MM') AS Ay,
  SUM(I.NETTOTAL) AS ToplamSatis,
  COUNT(*) AS FaturaSayisi
FROM LG_{FirmNo}_{Period}_INVOICE I WITH (NOLOCK)
WHERE ISNULL(I.CANCELLED, 0) = 0
  AND I.TRCODE IN (7, 8)
GROUP BY FORMAT(I.DATE_, 'yyyy-MM')
ORDER BY Ay`,
  },
  {
    name: 'Stok grup',
    sql: `SELECT TOP 50
  ISNULL(STGRPCODE, N'(yok)') AS StokGrup,
  COUNT(*) AS KartSayisi
FROM LG_{FirmNo}_ITEMS WITH (NOLOCK)
WHERE ACTIVE = 0
GROUP BY STGRPCODE
ORDER BY KartSayisi DESC`,
  },
];

const CHART_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#ec4899'];

export function SQLProfiler({ onBack }: SQLProfilerProps) {
  const firmPeriod = useFirmPeriodOptional();
  const firmNo = firmPeriod?.firmNo || '001';
  const periodCode = firmPeriod?.periodCode || '01';
  const companyName = firmPeriod?.company?.name || 'Firma';

  const [sqlQuery, setSqlQuery] = useState(() =>
    applyFirmTokens(TEMPLATES[0].sql, firmNo, periodCode),
  );
  const [isExecuting, setIsExecuting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SQLProfilerResult | null>(null);
  const [selectedVisualization, setSelectedVisualization] = useState<Viz>('table');
  const [chartTitle, setChartTitle] = useState(TEMPLATES[0].name);
  const [valueCol, setValueCol] = useState<string>('');

  const activeValueCol = useMemo(() => {
    if (!result) return '';
    if (valueCol && result.numericCols.includes(valueCol)) return valueCol;
    return result.numericCols[0] || '';
  }, [result, valueCol]);

  const chartReady = Boolean(result && activeValueCol && result.labelCol);

  const handleLoadTemplate = (template: (typeof TEMPLATES)[0]) => {
    setSqlQuery(applyFirmTokens(template.sql, firmNo, periodCode));
    setChartTitle(template.name);
    setError('');
    toast.message(`Şablon: ${template.name}`);
  };

  const handleExecute = useCallback(async () => {
    if (!sqlQuery.trim()) {
      toast.error('SQL sorgusu boş');
      return;
    }

    setIsExecuting(true);
    setError('');
    const started = performance.now();
    const rendered = applyFirmTokens(sqlQuery, firmNo, periodCode);

    try {
      const res = await exfinApi.executeSql(rendered, {
        firm_no: firmNo,
        period: periodCode,
      });
      const ms = Math.round(performance.now() - started);

      if (!res.success || !res.data) {
        throw new Error(res.error || 'Sorgu başarısız');
      }

      const rows = (Array.isArray(res.data.data) ? res.data.data : []) as Record<
        string,
        unknown
      >[];
      const rowCount = res.data.row_count ?? rows.length;
      const { columns, numericCols, labelCol } = analyzeColumns(rows);

      setResult({
        data: rows,
        columns,
        rowCount,
        executionTime: ms,
        numericCols,
        labelCol,
      });
      setValueCol(numericCols[0] || '');
      setSelectedVisualization(numericCols.length > 0 ? 'bar' : 'table');
      toast.success(`${rowCount} satır · ${ms}ms`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setResult(null);
      toast.error(msg);
    } finally {
      setIsExecuting(false);
    }
  }, [sqlQuery, firmNo, periodCode]);

  const handleExportToCSV = () => {
    if (!result) return;
    const csvContent = [
      result.columns.join(','),
      ...result.data.map((row) =>
        result.columns
          .map((col) => {
            const v = row[col];
            const s = v == null ? '' : String(v);
            return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(','),
      ),
    ].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `profiler_${padFirm(firmNo)}_${Date.now()}.csv`;
    link.click();
    toast.success('CSV indirildi');
  };

  const chartData = useMemo(() => {
    if (!result || !activeValueCol) return [];
    return result.data.slice(0, 40).map((row) => ({
      name: String(row[result.labelCol] ?? ''),
      value: toNumber(row[activeValueCol]),
      [activeValueCol]: toNumber(row[activeValueCol]),
    }));
  }, [result, activeValueCol]);

  const renderVisualization = () => {
    if (!result || result.data.length === 0) {
      return (
        <p className="text-sm text-slate-500 text-center py-12">Sonuç satırı yok</p>
      );
    }

    if (selectedVisualization === 'table' || !chartReady) {
      return (
        <div className="overflow-auto max-h-[min(60vh,520px)] rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 sticky top-0">
              <tr>
                {result.columns.map((col) => (
                  <th
                    key={col}
                    className="px-3 py-2 text-left font-semibold text-slate-700 border-b whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.data.slice(0, 500).map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50 border-b border-slate-100">
                  {result.columns.map((col) => (
                    <td key={col} className="px-3 py-2 text-slate-700 whitespace-nowrap">
                      {isNumericValue(row[col])
                        ? toNumber(row[col]).toLocaleString('tr-TR')
                        : String(row[col] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {result.data.length > 500 && (
            <p className="text-xs text-slate-500 px-3 py-2 bg-slate-50">
              İlk 500 satır gösteriliyor · toplam {result.rowCount}
            </p>
          )}
        </div>
      );
    }

    if (selectedVisualization === 'line') {
      return (
        <ResponsiveContainer width="100%" height={400}>
          <RechartsLine data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey={activeValueCol}
              stroke="#0ea5e9"
              strokeWidth={2}
              dot={false}
            />
          </RechartsLine>
        </ResponsiveContainer>
      );
    }

    if (selectedVisualization === 'bar') {
      return (
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={70} />
            <YAxis tick={{ fontSize: 11 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey={activeValueCol} fill="#10b981" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      );
    }

    // pie — top 12 + diğer
    const top = chartData.slice(0, 12);
    const rest = chartData.slice(12).reduce((s, r) => s + r.value, 0);
    const pieData =
      rest > 0 ? [...top, { name: 'Diğer', value: rest, [activeValueCol]: rest }] : top;

    return (
      <ResponsiveContainer width="100%" height={400}>
        <PieChart>
          <Pie
            data={pieData}
            cx="50%"
            cy="50%"
            outerRadius={120}
            dataKey="value"
            nameKey="name"
            label={({ name }) => String(name).slice(0, 18)}
          >
            {pieData.map((_, index) => (
              <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    );
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-50">
      {onBack && (
        <div className="bg-white border-b border-slate-200 px-4 py-2 shrink-0">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Geri
          </Button>
        </div>
      )}

      <div className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
        {/* Sol: SQL */}
        <div className="lg:w-[42%] flex flex-col border-r border-slate-200 bg-white min-h-0">
          <div className="p-4 border-b border-slate-200 shrink-0 space-y-3">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-sky-50 p-2 text-sky-700">
                <Zap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">SQL Profiler</h2>
                <p className="text-xs text-slate-500 truncate">
                  {companyName} · firma {padFirm(firmNo)} / dönem {padPeriod(periodCode)} · MSSQL
                </p>
              </div>
            </div>

            <div>
              <Label className="text-xs">Grafik başlığı</Label>
              <Input
                value={chartTitle}
                onChange={(e) => setChartTitle(e.target.value)}
                placeholder="Rapor başlığı"
                className="mt-1 h-9"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TEMPLATES.map((template) => (
                <Button
                  key={template.name}
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => handleLoadTemplate(template)}
                >
                  <Sparkles className="w-3 h-3 mr-1" />
                  {template.name}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-4 gap-3">
            <Label className="text-xs shrink-0">SQL (T-SQL · {'{FirmNo}'} / {'{Period}'} destekli)</Label>
            <Textarea
              value={sqlQuery}
              onChange={(e) => setSqlQuery(e.target.value)}
              placeholder="SELECT TOP 100 ..."
              className="flex-1 min-h-[180px] font-mono text-[12px] leading-5 resize-none"
              spellCheck={false}
            />
            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <pre className="whitespace-pre-wrap font-sans">{error}</pre>
              </div>
            )}
            <Button
              onClick={() => void handleExecute()}
              disabled={isExecuting || !sqlQuery.trim()}
              className="gap-2 shrink-0"
            >
              {isExecuting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Çalışıyor…
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Çalıştır ve görselleştir
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Sağ: sonuç */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0">
          {result ? (
            <>
              <div className="p-4 border-b border-slate-200 bg-white shrink-0 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {chartTitle || 'Sorgu sonuçları'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {result.rowCount} satır · {result.executionTime}ms
                      {activeValueCol ? ` · değer: ${activeValueCol}` : ''}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleExportToCSV}>
                    <Download className="w-4 h-4 mr-1.5" />
                    CSV
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5 items-center">
                  {(
                    [
                      { id: 'table' as const, icon: Table2, label: 'Tablo' },
                      { id: 'bar' as const, icon: BarChart3, label: 'Çubuk', needNum: true },
                      { id: 'line' as const, icon: LineChart, label: 'Çizgi', needNum: true },
                      { id: 'pie' as const, icon: PieChartIcon, label: 'Pasta', needNum: true },
                    ] as const
                  ).map((btn) => {
                    if ('needNum' in btn && btn.needNum && result.numericCols.length === 0) {
                      return null;
                    }
                    const Icon = btn.icon;
                    return (
                      <Button
                        key={btn.id}
                        variant={selectedVisualization === btn.id ? 'default' : 'outline'}
                        size="sm"
                        className="h-8"
                        onClick={() => setSelectedVisualization(btn.id)}
                      >
                        <Icon className="w-3.5 h-3.5 mr-1.5" />
                        {btn.label}
                      </Button>
                    );
                  })}

                  {result.numericCols.length > 1 && selectedVisualization !== 'table' && (
                    <div className="flex items-center gap-1.5 ml-1">
                      <span className="text-[10px] text-slate-500 uppercase">Değer</span>
                      {result.numericCols.map((col) => (
                        <Badge
                          key={col}
                          variant={activeValueCol === col ? 'default' : 'outline'}
                          className="cursor-pointer text-[10px]"
                          onClick={() => setValueCol(col)}
                        >
                          {col}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 p-4 overflow-auto min-h-0">{renderVisualization()}</div>

              {result.numericCols.length > 0 && (
                <div className="p-3 border-t border-slate-200 bg-slate-50 shrink-0">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <TrendingUp className="w-3.5 h-3.5 text-sky-600" />
                    Sayısal kolonlar: {result.numericCols.join(', ')} · etiket: {result.labelCol}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6">
              <Card className="max-w-md border-slate-200 shadow-none">
                <CardContent className="pt-6 text-center space-y-3">
                  <Zap className="w-12 h-12 text-slate-300 mx-auto" />
                  <h3 className="font-semibold text-slate-900">SQL çalıştırın</h3>
                  <p className="text-sm text-slate-500">
                    Şablon seçin veya kendi sorgunuzu yazın. Sonuç tablo + otomatik çubuk/çizgi/pasta
                    olarak gelir. Üst bardaki firma/dönem kullanılır.
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
