/**
 * Qlik tarzı çok panelli insight sheet — DevEx tablo + sağ filtre.
 * Finansal Tablolar / SALES REPORT layout’ları.
 */

import { useMemo, useState, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eraser } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import { CHART_PALETTE, formatCompact, formatMoney, num } from '@/lib/report-chart-infer';
import { buildReportTableColumns } from '@/lib/report-table-columns';
import { FieldsEditToggle } from './FieldsEditToggle';
import {
  ReportFilterChrome,
  ReportMobileFilterTrigger,
} from './ReportMobileFilters';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';

export type InsightSheetLayout =
  | 'finans-ozet'
  | 'finans-table'
  | 'finans-oran'
  | 'sales-region'
  | 'sales-detailed'
  | 'sales-salesman'
  | 'sales-ar-ap'
  | 'sales-region-usd';

type Row = Record<string, unknown>;

type Props = {
  reportId: string;
  reportName?: string;
  rows: Row[];
  columns?: string[];
  loading?: boolean;
  layout: InsightSheetLayout;
};

const USD_RATE = 1310;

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

function pickField(row: Row, candidates: string[]): string {
  for (const c of candidates) {
    if (row[c] != null && String(row[c]).trim() !== '') return c;
  }
  return candidates[0];
}

function sumField(rows: Row[], field: string): number {
  return rows.reduce((s, r) => s + num(r[field]), 0);
}

function aggregateBy(
  rows: Row[],
  dimField: string,
  metrics: { key: string; from: string; mode?: 'sum' }[],
  limit = 80,
): Row[] {
  const map = new Map<string, Row>();
  for (const r of rows) {
    const name = String(r[dimField] ?? '—').trim() || '—';
    let b = map.get(name);
    if (!b) {
      b = { [dimField]: name };
      for (const m of metrics) b[m.key] = 0;
      map.set(name, b);
    }
    for (const m of metrics) {
      b[m.key] = num(b[m.key]) + num(r[m.from]);
    }
  }
  const out = Array.from(map.values());
  const sortKey = metrics[0]?.key;
  if (sortKey) out.sort((a, b) => num(b[sortKey]) - num(a[sortKey]));
  return out.slice(0, limit);
}

function withMargin(rows: Row[], salesKey: string, costKey: string, profitKey = 'Profit'): Row[] {
  return rows.map((r) => {
    const sales = num(r[salesKey]);
    const cost = num(r[costKey]);
    const profit = sales - cost;
    const margin = sales ? (profit / sales) * 100 : 0;
    return {
      ...r,
      [profitKey]: profit,
      'MARGIN %': margin,
      Sales: sales,
      Cost: cost,
      Profit: profit,
    };
  });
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
  const {tf, language} = useI18n();
  const [q, setQ] = useState('');
  const visible = searchable
    ? items.filter((i) => i.toLowerCase().includes(q.toLowerCase()))
    : items;
  return (
    <div className={cn('border-b border-slate-100', className)}>
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
        <span>{title}</span>
        <span className="font-normal normal-case text-slate-400">
          {selected.size ? `${selected.size}/` : ''}
          {items.length}
        </span>
      </div>
      {searchable ? (
        <div className="px-2 pt-1.5">
          <input
            className="w-full h-9 sm:h-7 px-2 text-sm sm:text-xs border border-slate-200 rounded-sm"
            placeholder={tf('sheets.search', 'Ara…')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      ) : null}
      <div className="max-h-56 sm:max-h-48 overflow-y-auto overflow-x-auto px-1.5 py-1 space-y-0.5 overscroll-contain">
        {visible.map((item) => {
          const on = selected.has(item);
          return (
            <label
              key={item}
              className={cn(
                'flex items-start gap-2 px-2 py-2 sm:py-1.5 text-[13px] sm:text-[12px] cursor-pointer rounded-sm min-h-[40px] sm:min-h-0',
                on ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-50',
              )}
            >
              <Checkbox
                checked={on}
                onCheckedChange={() => onToggle(item)}
                className={cn(
                  'mt-0.5 shrink-0',
                  on && 'border-white data-[state=checked]:bg-white data-[state=checked]:text-slate-900',
                )}
              />
              <span className="flex-1 break-words sm:whitespace-nowrap font-mono tabular-nums leading-snug">
                {item}
              </span>
            </label>
          );
        })}
        {!visible.length ? <p className="text-xs text-slate-400 px-2 py-2">{tf('sheets.noRecords', 'Kayıt yok')}</p> : null}
      </div>
    </div>
  );
}

function Panel({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('corp-surface flex flex-col min-h-0 overflow-hidden', className)}>
      <div className="px-2.5 py-1 border-b border-slate-200 bg-white shrink-0">
        <div className="text-[12px] font-semibold text-slate-800 truncate">{title}</div>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

function DevExPanel({
  title,
  rows,
  keys,
  labels,
  moneyKeys,
  fieldsEditable,
  storageKey,
  height = 220,
}: {
  title: string;
  rows: Row[];
  keys: string[];
  labels?: Record<string, string>;
  moneyKeys?: Set<string>;
  fieldsEditable: boolean;
  storageKey: string;
  height?: number;
}) {
  const { tf, language } = useI18n();
  const cols = useMemo(() => {
    const built = buildReportTableColumns(rows, {
      keys,
      labelOverrides: labels,
      maxVisible: 32,
      language,
    });
    return built.map((c) =>
      moneyKeys?.has(c.key) || /sales|cost|profit|tutar|ciro|bakiye|borc|alacak|net_/i.test(c.key)
        ? { ...c, type: 'currency' as const, align: 'right' as const, footerSum: true }
        : /margin|oran|%/i.test(c.key)
          ? { ...c, type: 'number' as const, align: 'right' as const }
          : c,
    );
  }, [rows, keys, labels, moneyKeys, language]);

  return (
    <Panel title={title} className="h-auto sm:h-full">
      <LanguageProvider>
        <ReportColumnTable
          data={rows}
          columns={cols}
          height={height}
          storageNamespace={storageKey}
          enableGrouping={fieldsEditable}
          enableFiltering
          fieldsEditable={fieldsEditable}
          footerLabel={tf('sheets.rowsTotalsFooter', '{{count}} satır · Toplamlar', { count: rows.length })}
        />
      </LanguageProvider>
    </Panel>
  );
}

export function InsightReportSheet({
  reportId,
  reportName,
  rows,
  loading,
  layout,
}: Props) {
  const { tf } = useI18n();
  const [fieldsEditActive, setFieldsEditActive] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<Record<string, Set<string>>>({});

  const filterFields = useMemo(() => {
    if (layout.startsWith('finans')) {
      return ['SINIF', 'SINIF_ADI', 'HESAP_KODU', 'HESAP_GRUP'].filter((f) =>
        rows.some((r) => r[f] != null),
      );
    }
    const candidates = [
      'YIL',
      'AY',
      'BOLGE',
      'LOCATION',
      'ISLEM_TURU',
      'SATIR_TURU',
      'PLASIYER',
      'SATIS_ELEMANI',
      'SPECODE2',
      'SPECODE3',
    ];
    return candidates.filter((f) => rows.some((r) => r[f] != null));
  }, [rows, layout]);

  const filtered = useMemo(() => {
    return rows.filter((r) =>
      filterFields.every((f) => matchSel(filters[f] || new Set(), r[f])),
    );
  }, [rows, filters, filterFields]);

  const clearFilters = () => setFilters({});
  const activeFilterCount = Object.values(filters).reduce((n, s) => n + s.size, 0);
  const hasFilter = activeFilterCount > 0;

  const salesDim = useMemo(() => {
    if (!filtered.length) return { region: 'BOLGE', customer: 'CARI_ADI', product: 'STOK_ADI', salesman: 'PLASIYER', sales: 'NET_CIRO', qty: 'NET_MIKTAR', cost: 'CIKIS_MALIYETI' };
    const sample = filtered[0];
    return {
      region: pickField(sample, ['BOLGE', 'LOCATION', 'Region', 'SUBE']),
      customer: pickField(sample, ['CARI_ADI', 'CUSTOMER', 'DEFINITION_', 'CARI']),
      product: pickField(sample, ['STOK_ADI', 'MALZEME_ADI', 'Product', 'STOK_GRUP', 'SPECODE2']),
      salesman: pickField(sample, ['PLASIYER', 'SATIS_ELEMANI', 'Salesman', 'SATIS_ELEMANI_KODU']),
      sales: pickField(sample, ['NET_CIRO', 'CIKIS_MAL_TUTARI', 'Sales', 'TOPLAM', 'GERCEK_TUTAR', 'BAKIYE']),
      qty: pickField(sample, ['NET_MIKTAR', 'CIKIS_MIKTARI', 'QTY_BY_TON', 'TON_ON_HAND', 'MIKTAR']),
      cost: pickField(sample, ['CIKIS_MALIYETI', 'Cost', 'MALIYET']),
    };
  }, [filtered]);

  const regionRows = useMemo(() => {
    const agg = aggregateBy(filtered, salesDim.region, [
      { key: 'QTY BY TON', from: salesDim.qty },
      { key: 'Sales', from: salesDim.sales },
      { key: 'Cost', from: salesDim.cost },
    ]);
    const withP = withMargin(agg, 'Sales', 'Cost');
    if (layout === 'sales-region-usd') {
      return withP.map((r) => ({
        Region: r[salesDim.region],
        'Sales $': num(r.Sales) / USD_RATE,
        'Cost IQD': num(r.Cost),
        'Profit IQD': num(r.Profit),
        'MARGIN %': num(r['MARGIN %']),
      }));
    }
    return withP.map((r) => ({
      Region: r[salesDim.region],
      'QTY BY TON': num(r['QTY BY TON']),
      Sales: num(r.Sales),
      Cost: num(r.Cost),
      Profit: num(r.Profit),
      'MARGIN %': num(r['MARGIN %']),
      'Sales USD': num(r.Sales) / USD_RATE,
      'Cost USD': num(r.Cost) / USD_RATE,
      'Profit USD': num(r.Profit) / USD_RATE,
    }));
  }, [filtered, salesDim, layout]);

  const customerRows = useMemo(() => {
    const agg = aggregateBy(
      filtered,
      salesDim.customer,
      [
        { key: 'QTY BY TON', from: salesDim.qty },
        { key: 'Sales', from: salesDim.sales },
        { key: 'Cost', from: salesDim.cost },
      ],
      100,
    );
    return withMargin(agg, 'Sales', 'Cost').map((r) => ({
      'CUSTOMER NAME': r[salesDim.customer],
      'QTY BY TON': num(r['QTY BY TON']),
      Sales: num(r.Sales),
      Cost: num(r.Cost),
      Profit: num(r.Profit),
      'MARGIN %': num(r['MARGIN %']),
      'Sales USD': num(r.Sales) / USD_RATE,
    }));
  }, [filtered, salesDim]);

  const productRows = useMemo(() => {
    const agg = aggregateBy(
      filtered,
      salesDim.product,
      [
        { key: 'QTY BY TON', from: salesDim.qty },
        { key: 'Sales', from: salesDim.sales },
        { key: 'Cost', from: salesDim.cost },
      ],
      80,
    );
    return withMargin(agg, 'Sales', 'Cost').map((r) => ({
      Product: r[salesDim.product],
      'QTY BY TON': num(r['QTY BY TON']),
      Sales: num(r.Sales),
      Cost: num(r.Cost),
      Profit: num(r.Profit),
      'MARGIN %': num(r['MARGIN %']),
      'SOLD TON': num(r['QTY BY TON']),
    }));
  }, [filtered, salesDim]);

  const salesmanRows = useMemo(() => {
    const agg = aggregateBy(
      filtered,
      salesDim.salesman,
      [
        { key: 'Sales', from: salesDim.sales },
        { key: 'Cost', from: salesDim.cost },
      ],
      60,
    );
    return withMargin(agg, 'Sales', 'Cost').map((r) => ({
      Salesman: r[salesDim.salesman],
      Sales: num(r.Sales),
      Cost: num(r.Cost),
      Profit: num(r.Profit),
      'MARGIN %': num(r['MARGIN %']),
    }));
  }, [filtered, salesDim]);

  const pieSalesman = useMemo(
    () =>
      salesmanRows.slice(0, 10).map((r) => ({
        name: String(r.Salesman),
        value: Math.abs(num(r.Sales)),
      })),
    [salesmanRows],
  );

  const finansKpis = useMemo(() => {
    if (!layout.startsWith('finans')) return [];
    if (layout === 'finans-oran') {
      const bySinif = new Map<string, number>();
      for (const r of filtered) {
        const s = String(r.SINIF ?? '').trim();
        bySinif.set(s, (bySinif.get(s) || 0) + num(r.BAKIYE ?? r.NET_ETKI));
      }
      const c1 = bySinif.get('1') || 0;
      const c2 = bySinif.get('2') || 0;
      const c3 = Math.abs(bySinif.get('3') || 0);
      const c4 = Math.abs(bySinif.get('4') || 0);
      const c5 = Math.abs(bySinif.get('5') || 0);
      const c6 = bySinif.get('6') || sumField(filtered, 'ALACAK');
      const c7 = bySinif.get('7') || sumField(filtered, 'BORC');
      return [
        { label: tf('sheets.currentRatio', 'Cari oran (1/3)'), value: c3 ? c1 / c3 : 0, pct: true },
        { label: tf('sheets.currentAssets', 'Dönen varlık'), value: c1 },
        { label: tf('sheets.shortTermLiab', 'KVYK'), value: c3 },
        { label: tf('sheets.equity', 'Özkaynak'), value: c5 },
        { label: tf('sheets.foreignEquity', 'Yabancı / öz'), value: c5 ? (c3 + c4) / c5 : 0, pct: true },
        { label: tf('sheets.totalAssets', 'Varlık toplam'), value: c1 + c2 },
        { label: tf('sheets.netIncome', 'Gelir net'), value: c6 },
        { label: tf('sheets.expense', 'Gider'), value: c7 },
      ];
    }
    return [
      { label: tf('sheets.debit', 'Borç'), value: sumField(filtered, 'BORC') },
      { label: tf('sheets.credit', 'Alacak'), value: sumField(filtered, 'ALACAK') },
      { label: tf('sheets.balanceNet', 'Bakiye / Net'), value: sumField(filtered, 'BAKIYE') || sumField(filtered, 'NET_ETKI') },
      { label: tf('sheets.rowLabel', 'Satır'), value: filtered.length, plain: true },
    ];
  }, [filtered, layout, tf]);

  return (
    <div className="h-full min-h-0 flex flex-col bg-slate-100">
      {/* Üst ReportViewer zaten rapor adını gösterir — tek ince satır */}
      <div className="corp-header px-2 sm:px-3 py-1 flex flex-wrap items-center justify-between gap-1 shrink-0">
        <div className="text-[10px] sm:text-[11px] text-slate-500 tabular-nums">
          {tf('sheets.rowsOfTotal', '{{filtered}}/{{total}} satır', { filtered: filtered.length, total: rows.length })}
          {loading ? tf('sheets.refreshing', ' · yenileniyor…') : ''}
        </div>
        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
          {filterFields.length ? (
            <ReportMobileFilterTrigger
              activeCount={activeFilterCount}
              onClick={() => setFiltersOpen(true)}
              className="h-7"
            />
          ) : null}
          <FieldsEditToggle active={fieldsEditActive} onChange={setFieldsEditActive} />
          {hasFilter ? (
            <Button
              variant="outline"
              size="sm"
              className="hidden md:inline-flex h-7 text-[11px] gap-1 rounded-sm shadow-none"
              onClick={clearFilters}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{tf('sheets.clear', 'Temizle')}</span>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 p-1.5 sm:p-2 overflow-auto">
          {layout === 'finans-ozet' || layout === 'finans-oran' ? (
            <div className="h-auto min-h-0 sm:h-full sm:min-h-[420px] flex flex-col gap-1.5 sm:gap-2">
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 shrink-0">
                {finansKpis.map((k) => (
                  <div key={k.label} className="corp-surface px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wide text-slate-500 font-semibold whitespace-normal break-words">
                      {k.label}
                    </div>
                    <div className="text-base font-semibold tabular-nums text-slate-900 mt-0.5 whitespace-normal break-all leading-snug">
                      {'plain' in k && k.plain
                        ? k.value.toLocaleString('tr-TR')
                        : 'pct' in k && k.pct
                          ? `${(k.value * (Math.abs(k.value) < 20 ? 100 : 1)).toLocaleString('tr-TR', { maximumFractionDigits: 2 })}%`
                          : formatMoney(k.value)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="min-h-0 sm:flex-1 sm:min-h-[280px]">
                <DevExPanel
                  title={layout === 'finans-oran' ? tf('sheets.ratioDetail', 'Oran detayı · hesap satırları') : tf('sheets.summaryTable', 'Özet tablo')}
                  rows={filtered}
                  keys={
                    columnsFromRows(filtered).length
                      ? columnsFromRows(filtered)
                      : [
                          'SINIF',
                          'SINIF_ADI',
                          'HESAP_KODU',
                          'HESAP_ADI',
                          'BORC',
                          'ALACAK',
                          'BAKIYE',
                          'NET_ETKI',
                        ]
                  }
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-finans-${reportId}`}
                  height={360}
                />
              </div>
            </div>
          ) : null}

          {layout === 'finans-table' ? (
            <div className="h-auto min-h-0 sm:h-full sm:min-h-[400px]">
              <DevExPanel
                title={tf('sheets.accountRows', 'Hesap satırları')}
                rows={filtered}
                keys={columnsFromRows(filtered)}
                fieldsEditable={fieldsEditActive}
                storageKey={`insight-ft-${reportId}`}
                height={520}
              />
            </div>
          ) : null}

          {layout === 'sales-region' || layout === 'sales-region-usd' ? (
            <div className="h-auto min-h-0 sm:h-full sm:min-h-[480px] grid grid-rows-[auto_auto] sm:grid-rows-[minmax(200px,1.1fr)_minmax(200px,1fr)] gap-1.5 sm:gap-2">
              <DevExPanel
                title="Location"
                rows={regionRows}
                keys={Object.keys(regionRows[0] || { Region: 1, Sales: 1 })}
                fieldsEditable={fieldsEditActive}
                storageKey={`insight-loc-${reportId}`}
                height={260}
              />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 sm:gap-2 min-h-0">
                <DevExPanel
                  title="CUSTOMER"
                  rows={customerRows}
                  keys={[
                    'CUSTOMER NAME',
                    'QTY BY TON',
                    'Sales',
                    'Cost',
                    'Profit',
                    'MARGIN %',
                    'Sales USD',
                  ]}
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-cust-${reportId}`}
                  height={240}
                />
                <DevExPanel
                  title="SALES BY CATEGORY"
                  rows={productRows}
                  keys={['Product', 'QTY BY TON', 'Sales', 'Cost', 'Profit', 'MARGIN %']}
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-cat-${reportId}`}
                  height={240}
                />
              </div>
            </div>
          ) : null}

          {layout === 'sales-detailed' ? (
            <div className="h-auto min-h-0 sm:h-full sm:min-h-[520px] grid grid-rows-[auto_auto] sm:grid-rows-[minmax(180px,0.9fr)_minmax(260px,1.2fr)] gap-1.5 sm:gap-2">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 sm:gap-2 min-h-0">
                <DevExPanel
                  title="Product"
                  rows={productRows}
                  keys={['Product', 'Sales', 'Cost', 'Profit', 'MARGIN %', 'SOLD TON']}
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-det-prod-${reportId}`}
                  height={200}
                />
                <Panel title={tf('sheets.sumTotalProduct', 'Sum(Toplam) · Product')} className="h-auto sm:h-full min-h-[160px] sm:min-h-[180px]">
                  <div className="h-[160px] sm:h-full p-2">
                    {productRows.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={productRows.slice(0, 12)}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="Product" tick={{ fontSize: 10 }} hide />
                          <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} width={48} />
                          <Tooltip formatter={(v: number) => formatMoney(v)} />
                          <Legend />
                          <Bar dataKey="Sales" fill={CHART_PALETTE[0]} name="Sales" />
                          <Bar dataKey="Profit" fill={CHART_PALETTE[3]} name="Profit" />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <Empty />
                    )}
                  </div>
                </Panel>
              </div>
              <DevExPanel
                title="DETAILED SALES ANALYSIS"
                rows={filtered}
                keys={columnsFromRows(filtered).slice(0, 14)}
                fieldsEditable={fieldsEditActive}
                storageKey={`insight-det-grid-${reportId}`}
                height={320}
              />
            </div>
          ) : null}

          {layout === 'sales-salesman' ? (
            <div className="h-auto min-h-0 sm:h-full sm:min-h-[480px] grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-1.5 sm:gap-2">
              <div className="grid grid-rows-none sm:grid-rows-2 gap-1.5 sm:gap-2 min-h-0">
                <DevExPanel
                  title="Salesman"
                  rows={salesmanRows}
                  keys={['Salesman', 'Sales', 'Cost', 'Profit', 'MARGIN %']}
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-sm-${reportId}`}
                  height={220}
                />
                <DevExPanel
                  title="Product"
                  rows={productRows}
                  keys={['Product', 'Sales', 'Cost', 'Profit', 'MARGIN %']}
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-sm-prod-${reportId}`}
                  height={220}
                />
              </div>
              <div className="grid grid-rows-none sm:grid-rows-2 gap-1.5 sm:gap-2 min-h-0">
                <Panel title="Salesman" className="min-h-[160px] sm:min-h-[200px]">
                  <div className="h-[160px] sm:h-full p-2">
                    {pieSalesman.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={pieSalesman} dataKey="value" nameKey="name" outerRadius="70%" innerRadius="35%">
                            {pieSalesman.map((_, i) => (
                              <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                            ))}
                          </Pie>
                          <Tooltip formatter={(v: number) => formatMoney(v)} />
                          <Legend wrapperStyle={{ fontSize: 10 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <Empty />
                    )}
                  </div>
                </Panel>
                <Panel title={tf('sheets.sumTotalAmount', 'Sum(Toplam Tutar)')} className="min-h-[150px] sm:min-h-[180px]">
                  <div className="h-[150px] sm:h-full p-2">
                    {productRows.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={productRows.slice(0, 10)}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="Product" tick={{ fontSize: 9 }} interval={0} angle={-20} height={48} />
                          <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} width={44} />
                          <Tooltip formatter={(v: number) => formatMoney(v)} />
                          <Bar dataKey="Sales" fill={CHART_PALETTE[1]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <Empty />
                    )}
                  </div>
                </Panel>
              </div>
            </div>
          ) : null}

          {layout === 'sales-ar-ap' ? (
            <div className="h-auto min-h-0 sm:h-full sm:min-h-[480px] grid grid-rows-[auto_auto] sm:grid-rows-[1fr_1fr] gap-1.5 sm:gap-2">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 sm:gap-2 min-h-0">
                <DevExPanel
                  title="Customer"
                  rows={customerRows}
                  keys={['CUSTOMER NAME', 'Sales', 'Cost', 'Profit', 'MARGIN %']}
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-arap-c-${reportId}`}
                  height={240}
                />
                <DevExPanel
                  title="Category / Product"
                  rows={productRows}
                  keys={['Product', 'QTY BY TON', 'Sales', 'Cost', 'Profit']}
                  fieldsEditable={fieldsEditActive}
                  storageKey={`insight-arap-p-${reportId}`}
                  height={240}
                />
              </div>
              <DevExPanel
                title="Product detail"
                rows={productRows}
                keys={['Product', 'Sales', 'Cost', 'Profit', 'MARGIN %', 'SOLD TON']}
                fieldsEditable={fieldsEditActive}
                storageKey={`insight-arap-d-${reportId}`}
                height={240}
              />
            </div>
          ) : null}
        </div>

        {filterFields.length ? (
          <ReportFilterChrome
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            activeCount={activeFilterCount}
            title={tf('sheets.reportFilters', 'Rapor filtreleri')}
            onClear={clearFilters}
          >
            {filterFields.map((fid) => (
              <FilterList
                key={fid}
                title={humanFilter(fid, tf)}
                items={uniqueSorted(rows, fid)}
                selected={filters[fid] || new Set()}
                onToggle={(v) =>
                  setFilters((prev) => ({
                    ...prev,
                    [fid]: toggleInSet(prev[fid] || new Set(), v),
                  }))
                }
                searchable={uniqueSorted(rows, fid).length > 8}
                className="min-h-[140px] border-b border-slate-200 last:border-b-0"
              />
            ))}
          </ReportFilterChrome>
        ) : null}
      </div>
    </div>
  );
}

function columnsFromRows(rows: Row[]): string[] {
  if (!rows.length) return [];
  return Object.keys(rows[0]);
}

function humanFilter(id: string, tf: (k: string, fb: string) => string): string {
  const map: Record<string, [string, string]> = {
    YIL: ['sheets.year', 'Yıl'],
    AY: ['sheets.tabMonthly', 'Month'],
    BOLGE: ['sheets.region', 'Bölge'],
    LOCATION: ['sheets.region', 'Location'],
    ISLEM_TURU: ['sheets.txType', 'İşlem Türü'],
    SATIR_TURU: ['sheets.lineType', 'Satır Türü'],
    PLASIYER: ['sheets.salesman', 'Salesman'],
    SATIS_ELEMANI: ['sheets.salesman', 'Salesman'],
    SPECODE2: ['sheets.specode2', 'Özel Kod 2'],
    SPECODE3: ['sheets.specode3', 'Özel Kod 3'],
    SINIF: ['sheets.classLabel', 'Sınıf'],
    SINIF_ADI: ['sheets.className', 'Sınıf adı'],
    HESAP_KODU: ['sheets.account', 'Hesap'],
    HESAP_GRUP: ['sheets.accountGroup', 'Hesap grup'],
  };
  const hit = map[id];
  if (hit) return tf(hit[0], hit[1]);
  return id.replace(/_/g, ' ');
}

function Empty() {
  const { tf } = useI18n();
  return (
    <div className="h-full flex items-center justify-center text-xs text-slate-400">
      {tf('sheets.noDataRelaxFilters', 'Veri yok — filtreleri gevşetin')}
    </div>
  );
}

export default InsightReportSheet;
