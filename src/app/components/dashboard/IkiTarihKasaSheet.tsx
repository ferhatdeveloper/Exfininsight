/**
 * Qlik «İki Tarih Arası Genel Durum» sheet aynası:
 * Dönem Başı / Dönem İçi / Dönem Sonu KPI · kasa kartları · döviz / detay sekmeleri.
 * Filtreler: masaüstü yan şerit · mobil drawer.
 */

import { useMemo, useState } from 'react';
import { Eraser } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import { formatMoney, num } from '@/lib/report-chart-infer';
import { buildReportTableColumns } from '@/lib/report-table-columns';
import { FieldsEditToggle } from './FieldsEditToggle';
import {
  ReportFilterChrome,
  ReportMobileFilterTrigger,
} from './ReportMobileFilters';
import { useI18n } from '@/i18n';

type Row = Record<string, unknown>;

type Props = {
  reportId: string;
  reportName?: string;
  rows: Row[];
  columns?: string[];
  loading?: boolean;
  dateFrom?: string;
  dateTo?: string;
};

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

function matchSel(sel: Set<string>, value: unknown): boolean {
  if (!sel.size) return true;
  return sel.has(String(value ?? '').trim());
}

function moneyDisplay(v: number): string {
  return formatMoney(v);
}

export function IkiTarihKasaSheet({
  reportId,
  reportName,
  rows,
  columns,
  loading,
  dateFrom,
  dateTo,
}: Props) {
  const { language, catalog, tf } = useI18n();
  const displayName = catalog.reportName(
    language,
    reportId,
    reportName || tf('sheets.fallbackTwoDateCash', 'İki Tarih Arası Genel Durum'),
  );
  const [fieldsEditActive, setFieldsEditActive] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kasaSel, setKasaSel] = useState<Set<string>>(new Set());
  const [dovizSel, setDovizSel] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    return rows.filter(
      (r) => matchSel(kasaSel, r.KASA_ADI) && matchSel(dovizSel, r.DOVIZ),
    );
  }, [rows, kasaSel, dovizSel]);

  const kpi = useMemo(() => {
    let basi = 0;
    let ici = 0;
    let sonu = 0;
    for (const r of filtered) {
      basi += num(r.DONEM_BASI_BAKIYE);
      ici += num(r.DONEM_ICI_BAKIYE);
      sonu += num(r.DONEM_SONU_BAKIYE);
    }
    return { basi, ici, sonu };
  }, [filtered]);

  const byDoviz = useMemo(() => {
    const map = new Map<
      string,
      { doviz: string; borc: number; alacak: number; bakiye: number; basi: number; sonu: number }
    >();
    for (const r of filtered) {
      const d = String(r.DOVIZ ?? 'IQD').trim() || 'IQD';
      const cur = map.get(d) || { doviz: d, borc: 0, alacak: 0, bakiye: 0, basi: 0, sonu: 0 };
      cur.borc += num(r.DONEM_ICI_BORC);
      cur.alacak += num(r.DONEM_ICI_ALACAK);
      cur.bakiye += num(r.DONEM_ICI_BAKIYE);
      cur.basi += num(r.DONEM_BASI_BAKIYE);
      cur.sonu += num(r.DONEM_SONU_BAKIYE);
      map.set(d, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.doviz.localeCompare(b.doviz, 'tr'));
  }, [filtered]);

  const detailCols = useMemo(
    () =>
      buildReportTableColumns(filtered, {
        keys: columns?.length
          ? columns
          : [
              'KASA_ADI',
              'KASA_KODU',
              'DOVIZ',
              'DONEM_BASI_BAKIYE',
              'DONEM_ICI_BORC',
              'DONEM_ICI_ALACAK',
              'DONEM_ICI_BAKIYE',
              'DONEM_SONU_BAKIYE',
            ],
        preferredOrder: [
          'KASA_ADI',
          'KASA_KODU',
          'DOVIZ',
          'DONEM_BASI_BAKIYE',
          'DONEM_ICI_BORC',
          'DONEM_ICI_ALACAK',
          'DONEM_ICI_BAKIYE',
          'DONEM_SONU_BAKIYE',
        ],
        language,
      }),
    [filtered, columns, language],
  );

  const activeFilterCount = kasaSel.size + dovizSel.size;
  const clearAll = activeFilterCount > 0;
  const rangeLabel =
    dateFrom && dateTo ? `${dateFrom} → ${dateTo}` : dateFrom || dateTo || tf('sheets.dateRange', 'tarih aralığı');

  const filterPanels = (
    <>
      <FilterList
        title={tf('sheets.cashName', 'Kasa Adı')}
        items={uniqueSorted(rows, 'KASA_ADI')}
        selected={kasaSel}
        onToggle={(v) => setKasaSel((p) => toggleInSet(p, v))}
        searchable
        className="min-h-[200px] lg:flex-[1.4] lg:min-h-0 border-b border-slate-200"
      />
      <FilterList
        title={tf('sheets.currency', 'Döviz')}
        items={uniqueSorted(rows, 'DOVIZ')}
        selected={dovizSel}
        onToggle={(v) => setDovizSel((p) => toggleInSet(p, v))}
        className="min-h-[120px] lg:flex-1 lg:min-h-0"
      />
    </>
  );

  return (
    <div className="h-full min-h-0 flex bg-slate-50">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <div className="corp-header px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1 basis-[min(100%,10rem)]">
            <div className="text-[13px] font-semibold text-slate-900 whitespace-normal break-words">
              {displayName}
            </div>
            <div className="text-[11px] text-slate-500">
              {rangeLabel} · {tf('sheets.kasaOfTotal', '{{filtered}}/{{total}} kasa', { filtered: filtered.length, total: rows.length })}
              {loading ? tf('sheets.refreshing', ' · yenileniyor…') : ''}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            <ReportMobileFilterTrigger
              activeCount={activeFilterCount}
              onClick={() => setFiltersOpen(true)}
              className="h-9 sm:h-8"
            />
            <FieldsEditToggle active={fieldsEditActive} onChange={setFieldsEditActive} />
            {clearAll ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="hidden md:inline-flex h-8 text-xs gap-1"
                onClick={() => {
                  setKasaSel(new Set());
                  setDovizSel(new Set());
                }}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>{tf('sheets.clear', 'Temizle')}</span>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-px bg-slate-200 border-b border-slate-200 shrink-0">
          <Kpi label={tf('sheets.periodStart', 'Dönem Başı')} value={kpi.basi} tone="blue" />
          <Kpi label={tf('sheets.periodMid', 'Dönem İçi')} value={kpi.ici} tone="maroon" />
          <Kpi label={tf('sheets.periodEnd', 'Dönem Sonu')} value={kpi.sonu} tone="purple" />
        </div>

        <Tabs defaultValue="kasa" className="flex-1 min-h-0 flex flex-col">
          <div className="px-1.5 sm:px-2 pt-1 border-b border-slate-200 bg-white shrink-0 overflow-x-auto">
            <TabsList className="h-10 sm:h-9 bg-transparent p-0 gap-0 rounded-none w-max min-w-full sm:min-w-0">
              <TabsTrigger value="kasa" className={tabCls}>
                {tf('sheets.tabCash', 'Kasa')}
              </TabsTrigger>
              <TabsTrigger value="doviz" className={tabCls}>
                {tf('sheets.tabCurrency', 'Döviz')}
              </TabsTrigger>
              <TabsTrigger value="detay" className={tabCls}>
                {tf('sheets.tabDetail', 'Detay')}
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent
            value="kasa"
            className="flex-1 min-h-0 mt-0 p-2.5 sm:p-3 overflow-y-auto data-[state=inactive]:hidden"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
              {filtered.map((r) => {
                const name = String(r.KASA_ADI ?? r.KASA_KODU ?? '—');
                return (
                  <div
                    key={`${r.KASA_KODU}-${name}`}
                    className="bg-white border border-slate-200 rounded-sm p-3 shadow-sm min-w-0"
                  >
                    <div className="text-[13px] font-semibold text-slate-800 whitespace-normal break-words leading-snug">
                      {name}
                    </div>
                    <div className="mt-2 space-y-1.5 text-[12px]">
                      <MetricRow label={tf('sheets.periodMidDebit', 'Dönem İçi Borç')} value={num(r.DONEM_ICI_BORC)} />
                      <MetricRow label={tf('sheets.periodMidCredit', 'Dönem İçi Alacak')} value={num(r.DONEM_ICI_ALACAK)} />
                      <MetricRow
                        label={tf('sheets.periodMidBalance', 'Dönem İçi Bakiye')}
                        value={num(r.DONEM_ICI_BAKIYE)}
                        emphasize
                      />
                    </div>
                  </div>
                );
              })}
              {!filtered.length ? (
                <p className="text-sm text-slate-400 col-span-full text-center py-12">
                  Kasa kaydı yok — tarih / filtreleri kontrol edin
                </p>
              ) : null}
            </div>
          </TabsContent>

          <TabsContent
            value="doviz"
            className="flex-1 min-h-0 mt-0 p-2.5 sm:p-3 overflow-y-auto data-[state=inactive]:hidden"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
              {byDoviz.map((d) => (
                <div key={d.doviz} className="bg-white border border-slate-200 rounded-sm p-3 min-w-0">
                  <div className="text-[13px] font-semibold text-slate-800">{d.doviz}</div>
                  <div className="mt-2 space-y-1.5 text-[12px]">
                    <MetricRow label={tf('sheets.periodStart', 'Dönem Başı')} value={d.basi} />
                    <MetricRow label={tf('sheets.periodMidDebit', 'Dönem İçi Borç')} value={d.borc} />
                    <MetricRow label={tf('sheets.periodMidCredit', 'Dönem İçi Alacak')} value={d.alacak} />
                    <MetricRow label={tf('sheets.periodMidBalance', 'Dönem İçi Bakiye')} value={d.bakiye} emphasize />
                    <MetricRow label={tf('sheets.periodEnd', 'Dönem Sonu')} value={d.sonu} />
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="detay" className="flex-1 min-h-0 mt-0 p-2 data-[state=inactive]:hidden">
            <div className="h-full min-h-[280px] bg-white border border-slate-200 overflow-hidden">
              <LanguageProvider>
                <ReportColumnTable
                  data={filtered as Row[]}
                  columns={detailCols}
                  height="100%"
                  storageNamespace={`kasa-iki-${reportId}`}
                  enableGrouping={fieldsEditActive}
                  enableFiltering
                  fieldsEditable={fieldsEditActive}
                  excelFileName={reportName || 'kasa-iki-tarih'}
                  footerLabel={tf('sheets.kasaTwoDateFooter', '{{count}} kasa · iki tarih arası', { count: filtered.length })}
                />
              </LanguageProvider>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <ReportFilterChrome
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        activeCount={activeFilterCount}
        title={tf('sheets.kasaFilters', 'Kasa filtreleri')}
        onClear={() => {
          setKasaSel(new Set());
          setDovizSel(new Set());
        }}
      >
        {filterPanels}
      </ReportFilterChrome>
    </div>
  );
}

const tabCls =
  'rounded-none border-b-2 border-transparent data-[state=active]:border-slate-800 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-3 sm:px-2.5 h-10 sm:h-9 text-[12px] sm:text-[11px] whitespace-nowrap flex-1 sm:flex-none';

function Kpi({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'blue' | 'maroon' | 'purple';
}) {
  const color =
    tone === 'blue' ? 'text-sky-800' : tone === 'maroon' ? 'text-[#8B3A3A]' : 'text-[#6B4C7A]';
  return (
    <div className="bg-white px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col gap-1 text-left sm:text-center min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">
        {label}
      </div>
      <div
        className={`text-base sm:text-xl font-semibold tabular-nums leading-snug whitespace-normal break-all ${color}`}
        title={moneyDisplay(value)}
      >
        {moneyDisplay(value)}
      </div>
    </div>
  );
}

function MetricRow({
  label,
  value,
  emphasize,
}: {
  label: string;
  value: number;
  emphasize?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 min-w-0">
      <span className="text-slate-500 whitespace-normal break-words min-w-0">{label}</span>
      <span
        className={[
          'tabular-nums shrink-0 text-right whitespace-normal break-all leading-snug max-w-[55%]',
          emphasize ? 'font-semibold text-slate-900' : 'text-slate-700',
        ].join(' ')}
      >
        {moneyDisplay(value)}
      </span>
    </div>
  );
}

function FilterList({
  title,
  items,
  selected,
  onToggle,
  searchable,
  className,
}: {
  title: string;
  items: string[];
  selected: Set<string>;
  onToggle: (v: string) => void;
  searchable?: boolean;
  className?: string;
}) {
  const { tf } = useI18n();
  const [q, setQ] = useState('');
  const visible = searchable
    ? items.filter((i) => i.toLowerCase().includes(q.toLowerCase()))
    : items;

  return (
    <div className={['flex flex-col min-h-0 overflow-hidden', className || ''].join(' ')}>
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600 shrink-0">
        <span className="whitespace-normal break-words leading-snug">{title}</span>
        <span className="shrink-0 font-normal normal-case text-slate-400">
          {selected.size ? `${selected.size}/` : ''}
          {items.length}
        </span>
      </div>
      {searchable ? (
        <div className="px-2 pt-1.5 shrink-0">
          <input
            className="w-full h-9 sm:h-7 px-2 text-sm sm:text-xs border border-slate-200 rounded-sm"
            placeholder={tf('sheets.search', 'Ara…')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      ) : null}
      <div className="flex-1 overflow-y-auto px-1.5 py-1 space-y-0.5 min-h-0 overscroll-contain">
        {visible.map((item) => {
          const on = selected.has(item);
          return (
            <label
              key={item}
              className={[
                'flex items-start gap-2 px-2 py-2 sm:py-1.5 text-[13px] sm:text-[12px] cursor-pointer rounded-sm min-h-[40px] sm:min-h-0',
                on ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-50',
              ].join(' ')}
            >
              <Checkbox
                checked={on}
                onCheckedChange={() => onToggle(item)}
                className={`mt-0.5 shrink-0 ${on ? 'border-white data-[state=checked]:bg-white data-[state=checked]:text-slate-900' : ''}`}
              />
              <span className="flex-1 break-words leading-snug">{item}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export default IkiTarihKasaSheet;
