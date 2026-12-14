/**
 * Mind Insight Advisor benzeri: NL → SQL → DevEx grid (gruplama) → kaydet → dashboard pin.
 */
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Loader2,
  Sparkles,
  Play,
  Save,
  LayoutDashboard,
  ChevronLeft,
  Layers,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Textarea } from '@/app/components/ui/textarea';
import { Badge } from '@/app/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { convertNLToSQL } from '@/lib/ai-nl-to-sql-service';
import { resolveFirmPeriodSql } from '@/lib/logo-schema-context';
import { exfinApi } from '@/lib/exfin-api';
import { useFirmPeriodOptional } from '@/contexts/FirmPeriodContext';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import {
  inferMasterItemsFromColumns,
  type MindMasterItem,
} from '@/lib/mind-insight-model';
import { buildReportTableColumns } from '@/lib/report-table-columns';
import { saveAiReportAndPinToDashboard, saveAiReport } from '@/lib/saved-ai-reports';
import { FieldsEditToggle } from '@/app/components/dashboard/FieldsEditToggle';

type Props = {
  onBack?: () => void;
  onSaved?: (reportId: string) => void;
};

type ResultRow = Record<string, unknown>;

export function AIReportBuilder({ onBack, onSaved }: Props) {
  const firmPeriod = useFirmPeriodOptional();
  const [prompt, setPrompt] = useState('');
  const [reportName, setReportName] = useState('');
  const [sql, setSql] = useState('');
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [groupByColumnId, setGroupByColumnId] = useState<string | null>(null);
  const [fieldsEditActive, setFieldsEditActive] = useState(false);
  const [masterItems, setMasterItems] = useState<MindMasterItem[]>([]);
  const [explanation, setExplanation] = useState('');

  const gridColumns = useMemo(() => {
    const base = buildReportTableColumns(rows, {
      keys: columns.length ? columns : undefined,
      maxVisible: 18,
    });
    if (!masterItems.length) return base;
    return base.map((c) => {
      const mi = masterItems.find((m) => m.field === c.key);
      if (!mi) return c;
      const isMeasure = mi.kind === 'measure';
      const type =
        mi.format === 'date'
          ? ('date' as const)
          : mi.format === 'currency' || isMeasure
            ? ('currency' as const)
            : mi.format === 'number'
              ? ('number' as const)
              : c.type;
      return {
        ...c,
        header: mi.name || c.header,
        type,
        align: type === 'text' || type === 'date' ? ('left' as const) : ('right' as const),
        footerSum: isMeasure || mi.format === 'currency' || mi.format === 'number' || c.footerSum,
      };
    });
  }, [columns, masterItems, rows]);

  const generate = async () => {
    if (!prompt.trim()) {
      toast.error('Ne rapor istediğinizi yazın');
      return;
    }
    setLoading(true);
    try {
      const nl = await convertNLToSQL({ query: prompt.trim(), language: 'tr' });
      if (!nl.success || !nl.sql) {
        throw new Error(nl.error || 'SQL üretilemedi');
      }
      const firm = firmPeriod?.firmNo || '001';
      const period = firmPeriod?.periodCode || '01';
      const rendered = resolveFirmPeriodSql(nl.sql, firm, period);
      setSql(rendered);
      setExplanation(nl.explanation || '');
      if (!reportName.trim()) {
        setReportName(prompt.trim().slice(0, 80));
      }
      toast.success('SQL üretildi — çalıştırabilirsiniz');
    } catch (e: any) {
      toast.error(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const runSql = async () => {
    if (!sql.trim()) {
      toast.error('Önce SQL üretin veya yapıştırın');
      return;
    }
    setRunning(true);
    try {
      const res = await exfinApi.executeSql(sql, {
        firm_no: firmPeriod?.firmNo,
        period: firmPeriod?.periodCode,
      });
      if (!res.success || !res.data) {
        throw new Error(res.error || 'Sorgu çalışmadı');
      }
      const data = Array.isArray(res.data.data) ? res.data.data : [];
      const cols = data.length > 0 ? Object.keys(data[0]) : [];
      setRows(data as ResultRow[]);
      setColumns(cols);
      const items = inferMasterItemsFromColumns(cols);
      setMasterItems(items);
      toast.success(`${data.length} satır`);
    } catch (e: any) {
      toast.error(e?.message || String(e));
    } finally {
      setRunning(false);
    }
  };

  const persist = (alsoPin: boolean) => {
    if (!reportName.trim()) {
      toast.error('Rapor adı gerekli');
      return;
    }
    if (!sql.trim() && rows.length === 0) {
      toast.error('Kaydedilecek SQL veya sonuç yok');
      return;
    }
    const payload = {
      name: reportName.trim(),
      description: explanation || prompt,
      category: 'AI Raporlar',
      sql,
      groupByColumnId,
      columnOrder: columns,
      masterItems,
      vizKind: 'table' as const,
    };
    const saved = alsoPin
      ? saveAiReportAndPinToDashboard(payload)
      : saveAiReport(payload);
    toast.success(
      alsoPin
        ? 'Rapor kaydedildi ve Canlı Panel’e eklendi'
        : 'Rapor kaydedildi',
    );
    onSaved?.(saved.id);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-50">
      <div className="border-b bg-white px-3 sm:px-4 py-3 flex flex-wrap items-center gap-2 justify-between">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <Button variant="ghost" size="sm" onClick={onBack}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-semibold flex items-center gap-2 truncate">
              <Sparkles className="h-5 w-5 text-amber-500 shrink-0" />
              AI ile rapor oluştur
            </h2>
            <p className="text-xs text-muted-foreground truncate">
              Mind Insight Advisor benzeri · NL→SQL · DevEx gruplama · dashboard pin
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!rows.length && !sql}
            onClick={() => persist(false)}
          >
            <Save className="h-4 w-4 mr-1.5" />
            Rapor kaydet
          </Button>
          <Button size="sm" disabled={!rows.length && !sql} onClick={() => persist(true)}>
            <LayoutDashboard className="h-4 w-4 mr-1.5" />
            Kaydet + Dashboard
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-4 space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">1. Niyet</CardTitle>
            <CardDescription>
              Doğal dilde isteyin. Model → alanlar → dimension/measure (master items) çıkarılır.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Örn: Bakiyesi 10.000 üzeri carileri şehir bazında listele"
              className="min-h-[88px] text-base"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="ai-report-name">Rapor adı</Label>
                <Input
                  id="ai-report-name"
                  value={reportName}
                  onChange={(e) => setReportName(e.target.value)}
                  placeholder="Kaydedilecek sheet adı"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button onClick={() => void generate()} disabled={loading} className="flex-1 sm:flex-none">
                  {loading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-2" />
                  )}
                  SQL üret
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void runSql()}
                  disabled={running || !sql}
                  className="flex-1 sm:flex-none"
                >
                  {running ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4 mr-2" />
                  )}
                  Çalıştır
                </Button>
              </div>
            </div>
            {explanation ? (
              <p className="text-xs text-slate-600 bg-slate-50 border rounded-md p-2">{explanation}</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">2. Query / model (SQL)</CardTitle>
            <CardDescription>Mind’deki query–model ayrımı: düzenleyip yeniden çalıştırın.</CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              className="font-mono text-xs min-h-[120px]"
              placeholder="SELECT …"
            />
          </CardContent>
        </Card>

        {masterItems.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base flex items-center gap-2">
                <Layers className="h-4 w-4" />
                Master items (dimension / measure)
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5">
              {masterItems.map((m) => (
                <Badge
                  key={m.id}
                  variant={m.kind === 'measure' ? 'default' : 'secondary'}
                  className="text-[11px]"
                >
                  {m.kind === 'measure' ? 'Σ' : '◈'} {m.name}
                </Badge>
              ))}
            </CardContent>
          </Card>
        )}

        {rows.length > 0 && (
          <Card className="overflow-hidden">
            <CardHeader className="pb-2 flex flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-base">3. Sheet (DevEx DataGrid)</CardTitle>
                <CardDescription>
                  RetailEX ile aynı grid — kolon başlığından gruplayın; kaydederken gruplama saklanır.
                  {groupByColumnId ? (
                    <span className="ml-1 text-blue-700">Grup: {groupByColumnId}</span>
                  ) : null}
                </CardDescription>
              </div>
              <FieldsEditToggle active={fieldsEditActive} onChange={setFieldsEditActive} />
            </CardHeader>
            <CardContent className="p-0 sm:p-2">
              <LanguageProvider>
                <div className="h-[min(520px,60vh)] min-h-[280px]">
                  <ReportColumnTable<ResultRow>
                    data={rows}
                    columns={gridColumns}
                    height="100%"
                    storageNamespace={`ai-builder-${reportName || 'draft'}`}
                    groupByColumnId={groupByColumnId}
                    onGroupByColumnIdChange={setGroupByColumnId}
                    enableGrouping={fieldsEditActive}
                    fieldsEditable={fieldsEditActive}
                    footerLabel="Toplam"
                    excelFileName={reportName || 'ai_rapor'}
                    onRefresh={() => void runSql()}
                    refreshing={running}
                  />
                </div>
              </LanguageProvider>
              {groupByColumnId ? (
                <p className="px-3 pb-3 text-xs text-blue-700">
                  Aktif gruplama: <strong>{groupByColumnId}</strong> — kayıtta saklanır
                </p>
              ) : (
                <p className="px-3 pb-3 text-xs text-muted-foreground">
                  Kolon başlığındaki katman ikonu ile gruplayın
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export default AIReportBuilder;
