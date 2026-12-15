/**
 * Mind INVENTORY REPORT sheet aynası:
 * üst: LOCATION × TON ON HAND bar
 * orta: ambar özet tablo
 * alt: ürün grid + SPECODE filtreleri
 * sağ: LOCATION + WAREHOUSES filter panes
 */

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eraser, Info } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import { formatCompact, num } from '@/lib/report-chart-infer';
import { roundNumber } from '@/devex/utils/formatNumber';
import { FieldsEditToggle } from './FieldsEditToggle';
import {
  ReportFilterChrome,
  ReportMobileFilterTrigger,
} from './ReportMobileFilters';
import { useI18n } from '@/i18n';

function roundRowNums(r: Row): Row {
  const out: Row = { ...r };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const qtyish = /(ton|qty|quantity|miktar|adet|onhand)/i.test(k);
    out[k] = roundNumber(v, qtyish ? 3 : 2);
  }
  return out;
}

type Row = Record<string, unknown>;

type Props = {
  reportId: string;
  reportName?: string;
  rows: Row[];
  columns?: string[];
  loading?: boolean;
  schemaNote?: string;
};

const WH_COLS = [
  { key: 'WAREHOUSE_NAME', header: 'WAREHOUSE NAME', type: 'text' as const },
  { key: 'TON_ON_HAND', header: 'TON ON HAND', type: 'number' as const, footerSum: true },
  { key: 'TOTAL_VALUE_IQD', header: 'TOTAL VALUE IQD', type: 'currency' as const, footerSum: true },
  { key: 'QTY_BY_PC', header: 'QTY BY PC', type: 'number' as const, footerSum: true },
  { key: 'TOTAL_VALUE_USD', header: 'TOTAL VALUE USD', type: 'currency' as const, footerSum: true },
];

const PRODUCT_COLS = [
  { key: 'CODE', header: 'CODE', type: 'text' as const },
  { key: 'NAME', header: 'NAME', type: 'text' as const },
  { key: 'UNIT_PRICE_TON', header: 'UNIT PRICE TON', type: 'currency' as const },
  { key: 'TON_ON_HAND', header: 'TON ON HAND', type: 'number' as const, footerSum: true },
  { key: 'TOTAL_VALUE_USD', header: 'TOTAL VALUE USD', type: 'currency' as const, footerSum: true },
  { key: 'TOTAL_VALUE_IQD', header: 'TOTAL VALUE IQD', type: 'currency' as const, footerSum: true },
];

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

export function InventoryReportSheet({
  reportId,
  reportName,
  rows,
  loading,
  schemaNote,
}: Props) {
  const { language, catalog, tf } = useI18n();
  const displayName = catalog.reportName(
    language,
    reportId,
    reportName || tf('sheets.fallbackInventory', 'Envanter Raporu'),
  );
  const [fieldsEditActive, setFieldsEditActive] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [locSel, setLocSel] = useState<Set<string>>(new Set());
  const [whSel, setWhSel] = useState<Set<string>>(new Set());
  const [spe2, setSpe2] = useState<Set<string>>(new Set());
  const [spe3, setSpe3] = useState<Set<string>>(new Set());
  const [spe5, setSpe5] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (locSel.size && !locSel.has(String(r.LOCATION ?? '').trim())) return false;
      if (whSel.size && !whSel.has(String(r.WAREHOUSE_NAME ?? '').trim())) return false;
      if (spe2.size && !spe2.has(String(r.SPECODE2 ?? '').trim())) return false;
      if (spe3.size && !spe3.has(String(r.SPECODE3 ?? '').trim())) return false;
      if (spe5.size && !spe5.has(String(r.SPECODE5 ?? '').trim())) return false;
      return true;
    });
  }, [rows, locSel, whSel, spe2, spe3, spe5]);

  const locations = useMemo(() => uniqueSorted(rows, 'LOCATION'), [rows]);
  const warehouses = useMemo(() => uniqueSorted(rows, 'WAREHOUSE_NAME'), [rows]);
  const spe2Opts = useMemo(() => uniqueSorted(rows, 'SPECODE2'), [rows]);
  const spe3Opts = useMemo(() => uniqueSorted(rows, 'SPECODE3'), [rows]);
  const spe5Opts = useMemo(() => uniqueSorted(rows, 'SPECODE5'), [rows]);

  const barData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      const loc = String(r.LOCATION ?? 'OTHER').trim() || 'OTHER';
      map.set(loc, (map.get(loc) || 0) + num(r.TON_ON_HAND));
    }
    return Array.from(map.entries())
      .map(([LOCATION, TON_ON_HAND]) => ({ LOCATION, TON_ON_HAND }))
      .sort((a, b) => b.TON_ON_HAND - a.TON_ON_HAND);
  }, [filtered]);

  const warehouseRows = useMemo(() => {
    const map = new Map<string, Row>();
    for (const r of filtered) {
      const name = String(r.WAREHOUSE_NAME ?? '').trim() || '(ambar yok)';
      const cur = map.get(name) || {
        WAREHOUSE_NAME: name,
        TON_ON_HAND: 0,
        TOTAL_VALUE_IQD: 0,
        QTY_BY_PC: 0,
        TOTAL_VALUE_USD: 0,
      };
      cur.TON_ON_HAND = num(cur.TON_ON_HAND) + num(r.TON_ON_HAND);
      cur.TOTAL_VALUE_IQD = num(cur.TOTAL_VALUE_IQD) + num(r.TOTAL_VALUE_IQD);
      cur.QTY_BY_PC = num(cur.QTY_BY_PC) + num(r.QTY_BY_PC);
      cur.TOTAL_VALUE_USD = num(cur.TOTAL_VALUE_USD) + num(r.TOTAL_VALUE_USD);
      map.set(name, cur);
    }
    return Array.from(map.values())
      .map(roundRowNums)
      .sort((a, b) => num(b.TOTAL_VALUE_IQD) - num(a.TOTAL_VALUE_IQD));
  }, [filtered]);

  const productRows = useMemo(() => {
    const map = new Map<string, Row>();
    for (const r of filtered) {
      const code = String(r.CODE ?? '');
      const name = String(r.NAME ?? '');
      const key = `${code}|${name}`;
      const cur = map.get(key) || {
        CODE: code,
        NAME: name,
        TON_ON_HAND: 0,
        TOTAL_VALUE_IQD: 0,
        TOTAL_VALUE_USD: 0,
        QTY_BY_PC: 0,
        UNIT_PRICE_TON: 0,
      };
      cur.TON_ON_HAND = num(cur.TON_ON_HAND) + num(r.TON_ON_HAND);
      cur.TOTAL_VALUE_IQD = num(cur.TOTAL_VALUE_IQD) + num(r.TOTAL_VALUE_IQD);
      cur.TOTAL_VALUE_USD = num(cur.TOTAL_VALUE_USD) + num(r.TOTAL_VALUE_USD);
      cur.QTY_BY_PC = num(cur.QTY_BY_PC) + num(r.QTY_BY_PC);
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((r) =>
        roundRowNums({
          ...r,
          UNIT_PRICE_TON:
            num(r.TON_ON_HAND) > 0 ? num(r.TOTAL_VALUE_IQD) / num(r.TON_ON_HAND) : 0,
        }),
      )
      .sort((a, b) => num(b.TON_ON_HAND) - num(a.TON_ON_HAND))
      .slice(0, 2000);
  }, [filtered]);

  const clearFilters = () => {
    setLocSel(new Set());
    setWhSel(new Set());
    setSpe2(new Set());
    setSpe3(new Set());
    setSpe5(new Set());
  };

  const activeFilterCount =
    locSel.size + whSel.size + spe2.size + spe3.size + spe5.size;
  const hasFilter = activeFilterCount > 0;

  return (
    <div className="flex h-full min-h-0 bg-white border border-slate-200">
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="corp-header flex flex-wrap items-center justify-between gap-2 px-2 sm:px-3 py-1.5 shrink-0">
          <div className="min-w-0 flex-1 basis-[min(100%,12rem)]">
            <div className="text-[13px] font-semibold text-slate-900 truncate">
              {displayName}
            </div>
            <div className="text-[11px] text-slate-500">
              {tf('sheets.rowsCount', '{{count}} satır', { count: filtered.length })}
              {loading ? tf('sheets.loadingSuffix', ' · yükleniyor…') : ''}
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap justify-end">
            <ReportMobileFilterTrigger
              activeCount={activeFilterCount}
              onClick={() => setFiltersOpen(true)}
            />
            <FieldsEditToggle active={fieldsEditActive} onChange={setFieldsEditActive} />
            {hasFilter ? (
              <Button
                variant="outline"
                size="sm"
                className="hidden md:inline-flex h-8 gap-1 text-xs rounded-sm shadow-none"
                onClick={clearFilters}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{tf('sheets.clear', 'Temizle')}</span>
              </Button>
            ) : null}
          </div>
        </div>

        {schemaNote ? (
          <div className="flex items-start gap-2 px-2 sm:px-3 py-2 bg-amber-50 border-b border-amber-100 text-[11px] sm:text-[12px] text-amber-900">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{schemaNote}</span>
          </div>
        ) : null}

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden flex flex-col">
          {/* Üst: bar + ambar tablo */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 border-b border-slate-200 shrink-0">
            <div className="p-2 border-b lg:border-b-0 lg:border-r border-slate-200 h-[200px] sm:h-[240px]">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 px-1 mb-1">
                Sum(TON ON HAND) by LOCATION
              </div>
              {barData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  {tf('sheets.noData', 'Veri yok')}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="90%">
                  <BarChart data={barData} margin={{ top: 8, right: 8, left: 0, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="LOCATION" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={40} />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => formatCompact(Number(v))} />
                    <Tooltip formatter={(v: number) => [formatCompact(v), 'TON ON HAND']} />
                    <Bar dataKey="TON_ON_HAND" fill="#0f766e" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="min-h-[200px] h-[200px] sm:min-h-[240px] sm:h-[240px]">
              <LanguageProvider>
                <ReportColumnTable
                  data={warehouseRows as Row[]}
                  columns={WH_COLS.map((c) => ({
                    key: c.key,
                    header: c.header,
                    type: c.type,
                    align: c.type === 'text' ? 'left' : 'right',
                    footerSum: Boolean(c.footerSum),
                  }))}
                  height="100%"
                  storageNamespace={`inv-wh-${reportId}`}
                  enableGrouping={false}
                  fieldsEditable={fieldsEditActive}
                  footerLabel={tf('sheets.warehouseSummary', 'Ambar özeti')}
                />
              </LanguageProvider>
            </div>
          </div>

          {/* SPECODE chip filters */}
          <div className="flex flex-wrap gap-2 sm:gap-3 px-2 sm:px-3 py-2 border-b border-slate-100 bg-slate-50/80 shrink-0">
            <ChipFilter label="SPECODE2" items={spe2Opts} selected={spe2} onToggle={(v) => setSpe2((p) => toggleInSet(p, v))} />
            <ChipFilter label="SPECODE3" items={spe3Opts} selected={spe3} onToggle={(v) => setSpe3((p) => toggleInSet(p, v))} />
            <ChipFilter label="SPECODE5" items={spe5Opts} selected={spe5} onToggle={(v) => setSpe5((p) => toggleInSet(p, v))} />
          </div>

          {/* Alt: ürün grid */}
          <div className="h-[min(50vh,420px)] lg:flex-1 lg:min-h-[200px] lg:h-auto">
            <LanguageProvider>
              <ReportColumnTable
                data={productRows as Row[]}
                columns={PRODUCT_COLS.map((c) => ({
                  key: c.key,
                  header: c.header,
                  type: c.type,
                  align: c.type === 'text' ? 'left' : 'right',
                  footerSum: Boolean(c.footerSum),
                }))}
                height="100%"
                storageNamespace={`inv-prod-${reportId}`}
                enableGrouping={fieldsEditActive}
                fieldsEditable={fieldsEditActive}
                footerLabel={tf('sheets.productPivot', 'Ürün pivot')}
              />
            </LanguageProvider>
          </div>
        </div>
      </div>

      <ReportFilterChrome
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        activeCount={locSel.size + whSel.size}
        title={tf('sheets.inventoryFilters', 'Envanter filtreleri')}
        onClear={clearFilters}
      >
        <FilterList
          title="LOCATION"
          items={locations}
          selected={locSel}
          onToggle={(v) => setLocSel((p) => toggleInSet(p, v))}
          className="min-h-[160px] lg:max-h-[45%]"
        />
        <FilterList
          title="WAREHOUSES"
          items={warehouses}
          selected={whSel}
          onToggle={(v) => setWhSel((p) => toggleInSet(p, v))}
          searchable
          className="flex-1 min-h-[200px] border-t border-slate-200"
        />
      </ReportFilterChrome>
    </div>
  );
}

function ChipFilter({
  label,
  items,
  selected,
  onToggle,
}: {
  label: string;
  items: string[];
  selected: Set<string>;
  onToggle: (v: string) => void;
}) {
  const { tf } = useI18n();
  if (!items.length) return null;
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
        {label}
      </div>
      <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto">
        {items.map((item) => {
          const on = selected.has(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => onToggle(item)}
              className={[
                'px-1.5 py-0.5 text-[10px] border rounded-sm whitespace-normal break-words text-left max-w-full leading-snug',
                on
                  ? 'bg-teal-800 text-white border-teal-800'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400',
              ].join(' ')}
            >
              {item || tf('sheets.emptyParen', '(boş)')}
            </button>
          );
        })}
      </div>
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
    <div className={['flex flex-col min-h-0', className || 'max-h-[45%]'].join(' ')}>
      <div className="corp-header px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
        {title}
        {selected.size ? (
          <span className="ml-1 font-normal normal-case text-slate-400">({selected.size})</span>
        ) : null}
      </div>
      {searchable ? (
        <input
          className="mx-2 mb-1 h-9 sm:h-7 px-2 text-sm sm:text-xs border border-slate-200 rounded-sm"
          placeholder={tf('sheets.search', 'Ara…')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      ) : null}
      <div className="flex-1 overflow-y-auto px-1.5 pb-2 space-y-0.5 overscroll-contain">
        {visible.map((item) => {
          const on = selected.has(item);
          return (
            <label
              key={item}
              className={[
                'flex items-start gap-2 px-2 py-2 sm:py-1.5 text-[13px] sm:text-[12px] cursor-pointer rounded-sm min-h-[40px] sm:min-h-0',
                on ? 'bg-teal-900 text-white' : 'text-slate-700 hover:bg-slate-50',
              ].join(' ')}
              title={item}
            >
              <Checkbox checked={on} onCheckedChange={() => onToggle(item)} className="mt-0.5 shrink-0" />
              <span className="flex-1 break-words sm:whitespace-nowrap font-mono tabular-nums leading-snug">{item}</span>
            </label>
          );
        })}
        {!visible.length ? <p className="text-xs text-slate-400 px-2 py-2">{tf('sheets.noRecords', 'Kayıt yok')}</p> : null}
      </div>
    </div>
  );
}

export default InventoryReportSheet;
