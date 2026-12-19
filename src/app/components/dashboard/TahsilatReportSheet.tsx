/**
 * Mind TAHSİLAT RAPORU sheet:
 * müşteri IQD/USD · plasiyer+LOCATION · günlük COLLECTION DATE
 * filtreler: masaüstü yan şerit / mobil drawer — daraltma yok
 */

import { useMemo, useState } from 'react';
import { Eraser, Info } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import { num } from '@/lib/report-chart-infer';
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
  schemaNote?: string;
};

const CUSTOMER_COLS = [
  { key: 'CUSTOMER_NAME', header: 'CUSTOMER NAME', type: 'text' as const },
  { key: 'IQD_AMOUNT', header: 'IQD AMOUNT', type: 'currency' as const, footerSum: true },
  { key: 'USD_AMOUNT', header: 'USD AMOUNT', type: 'currency' as const, footerSum: true },
];

const SALESMAN_COLS = [
  { key: 'SALESMAN', header: 'SALESMAN', type: 'text' as const },
  { key: 'LOCATION', header: 'LOCATION', type: 'text' as const },
  { key: 'IQD_AMOUNT', header: 'IQD AMOUNT', type: 'currency' as const, footerSum: true },
  { key: 'USD_AMOUNT', header: 'USD AMOUNT', type: 'currency' as const, footerSum: true },
];

const DAILY_COLS = [
  { key: 'COLLECTION_DATE', header: 'COLLECTION DATE', type: 'text' as const },
  { key: 'IQD_AMOUNT', header: 'IQD AMOUNT', type: 'currency' as const, footerSum: true },
  { key: 'USD_AMOUNT', header: 'USD AMOUNT', type: 'currency' as const, footerSum: true },
];

function uniqueSorted(rows: Row[], field: string): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const v = String(r[field] ?? '').trim();
    if (v) set.add(v);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
}

function uniqueYears(rows: Row[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const v = String(r.COLLECTION_YEAR ?? '').trim();
    if (v) set.add(v);
  }
  return Array.from(set).sort((a, b) => Number(b) - Number(a));
}

function uniqueMonths(rows: Row[]): { key: string; label: string }[] {
  const map = new Map<string, string>();
  for (const r of rows) {
    const m = String(r.COLLECTION_MONTH ?? '').trim();
    if (!m) continue;
    const label = String(r.COLLECTION_MONTH_NAME ?? m).trim() || m;
    map.set(m, label);
  }
  return Array.from(map.entries())
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([key, label]) => ({ key, label }));
}

function toggleInSet(prev: Set<string>, value: string): Set<string> {
  const next = new Set(prev);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

function fmtDate(v: unknown): string {
  if (v == null) return '';
  if (v instanceof Date) {
    const d = v;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}.${mm}.${d.getFullYear()}`;
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  return s;
}

export function TahsilatReportSheet({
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
    reportName || tf('sheets.fallbackCollection', 'Tahsilat Raporu'),
  );
  const [fieldsEditActive, setFieldsEditActive] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [yearSel, setYearSel] = useState<Set<string>>(new Set());
  const [monthSel, setMonthSel] = useState<Set<string>>(new Set());
  const [locSel, setLocSel] = useState<Set<string>>(new Set());
  const [smSel, setSmSel] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (yearSel.size && !yearSel.has(String(r.COLLECTION_YEAR ?? '').trim())) return false;
      if (monthSel.size && !monthSel.has(String(r.COLLECTION_MONTH ?? '').trim())) return false;
      if (locSel.size && !locSel.has(String(r.LOCATION ?? '').trim())) return false;
      if (smSel.size && !smSel.has(String(r.SALESMAN ?? '').trim())) return false;
      return true;
    });
  }, [rows, yearSel, monthSel, locSel, smSel]);

  const years = useMemo(() => uniqueYears(rows), [rows]);
  const months = useMemo(() => uniqueMonths(rows), [rows]);
  const locations = useMemo(() => uniqueSorted(rows, 'LOCATION'), [rows]);
  const salesmen = useMemo(() => uniqueSorted(rows, 'SALESMAN'), [rows]);

  const customerRows = useMemo(() => {
    const map = new Map<string, Row>();
    for (const r of filtered) {
      const name = String(r.CUSTOMER_NAME ?? '').trim() || tf('sheets.noCustomer', '(müşteri yok)');
      const cur = map.get(name) || {
        CUSTOMER_NAME: name,
        IQD_AMOUNT: 0,
        USD_AMOUNT: 0,
      };
      cur.IQD_AMOUNT = num(cur.IQD_AMOUNT) + num(r.IQD_AMOUNT);
      cur.USD_AMOUNT = num(cur.USD_AMOUNT) + num(r.USD_AMOUNT);
      map.set(name, cur);
    }
    return Array.from(map.values()).sort((a, b) => num(b.IQD_AMOUNT) - num(a.IQD_AMOUNT));
  }, [filtered]);

  const salesmanRows = useMemo(() => {
    const map = new Map<string, Row>();
    for (const r of filtered) {
      const sm = String(r.SALESMAN ?? '').trim() || '(atanmamış)';
      const loc = String(r.LOCATION ?? '').trim() || '(lokasyon yok)';
      const key = `${sm}|${loc}`;
      const cur = map.get(key) || {
        SALESMAN: sm,
        LOCATION: loc,
        IQD_AMOUNT: 0,
        USD_AMOUNT: 0,
      };
      cur.IQD_AMOUNT = num(cur.IQD_AMOUNT) + num(r.IQD_AMOUNT);
      cur.USD_AMOUNT = num(cur.USD_AMOUNT) + num(r.USD_AMOUNT);
      map.set(key, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        String(a.SALESMAN).localeCompare(String(b.SALESMAN), 'tr') ||
        num(b.IQD_AMOUNT) - num(a.IQD_AMOUNT),
    );
  }, [filtered]);

  const dailyRows = useMemo(() => {
    const map = new Map<string, Row>();
    for (const r of filtered) {
      const raw = r.COLLECTION_DATE;
      const key =
        raw instanceof Date
          ? raw.toISOString().slice(0, 10)
          : String(raw ?? '').trim().slice(0, 10);
      if (!key) continue;
      const cur = map.get(key) || {
        COLLECTION_DATE: fmtDate(raw),
        _sort: key,
        IQD_AMOUNT: 0,
        USD_AMOUNT: 0,
      };
      cur.IQD_AMOUNT = num(cur.IQD_AMOUNT) + num(r.IQD_AMOUNT);
      cur.USD_AMOUNT = num(cur.USD_AMOUNT) + num(r.USD_AMOUNT);
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) =>
      String(a._sort).localeCompare(String(b._sort)),
    );
  }, [filtered]);

  const clearFilters = () => {
    setYearSel(new Set());
    setMonthSel(new Set());
    setLocSel(new Set());
    setSmSel(new Set());
  };

  const activeFilterCount =
    yearSel.size + monthSel.size + locSel.size + smSel.size;
  const hasFilter = activeFilterCount > 0;

  const totals = useMemo(() => {
    let iqd = 0;
    let usd = 0;
    for (const r of filtered) {
      iqd += num(r.IQD_AMOUNT);
      usd += num(r.USD_AMOUNT);
    }
    return { iqd, usd };
  }, [filtered]);

  const filterPanels = (
    <>
      <FilterList
        title="COLLECTION YEAR"
        items={years}
        selected={yearSel}
        onToggle={(v) => setYearSel((p) => toggleInSet(p, v))}
        className="min-h-[140px] lg:flex-1 lg:min-h-0 border-b border-slate-200"
      />
      <FilterList
        title="COLLECTION MONTH"
        items={months.map((m) => m.label)}
        selected={
          new Set(months.filter((m) => monthSel.has(m.key)).map((m) => m.label))
        }
        onToggle={(label) => {
          const hit = months.find((m) => m.label === label);
          if (hit) setMonthSel((p) => toggleInSet(p, hit.key));
        }}
        className="min-h-[140px] lg:flex-1 lg:min-h-0 border-b border-slate-200"
      />
      <FilterList
        title="LOCATION"
        items={locations}
        selected={locSel}
        onToggle={(v) => setLocSel((p) => toggleInSet(p, v))}
        className="min-h-[160px] lg:flex-1 lg:min-h-0 border-b border-slate-200"
      />
      <FilterList
        title="SALESMAN"
        items={salesmen}
        selected={smSel}
        onToggle={(v) => setSmSel((p) => toggleInSet(p, v))}
        searchable
        className="min-h-[200px] lg:flex-[1.2] lg:min-h-0"
      />
    </>
  );

  return (
    <div className="flex h-full min-h-0 bg-white border border-slate-200">
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="corp-header flex flex-wrap items-center justify-between gap-2 px-2 sm:px-3 py-1.5 shrink-0">
          <div className="min-w-0 flex-1 basis-[min(100%,12rem)]">
            <div className="text-[13px] font-semibold text-slate-900 truncate">
              {displayName}
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums break-words">
              {tf('sheets.rowsOfTotal', '{{filtered}}/{{total}} satır', { filtered: filtered.length, total: rows.length })}
              {loading ? tf('sheets.refreshing', ' · yenileniyor…') : ''}
              {' · '}
              IQD {totals.iqd.toLocaleString('tr-TR', { maximumFractionDigits: 0 })}
              {' · '}
              USD {totals.usd.toLocaleString('en-US', { maximumFractionDigits: 2 })}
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

        {/* Mobil: dikey kaydırma · lg+: 2 sütun */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden">
          <div className="min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-0 lg:h-full">
            <div className="flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-slate-200 lg:h-full">
              <div className="h-[min(42vh,320px)] lg:h-[42%] lg:min-h-[180px] border-b border-slate-200">
                <LanguageProvider>
                  <ReportColumnTable
                    data={customerRows as Row[]}
                    columns={CUSTOMER_COLS.map((c) => ({
                      key: c.key,
                      header: c.header,
                      type: c.type,
                      align: c.type === 'text' ? 'left' : 'right',
                      footerSum: Boolean(c.footerSum),
                    }))}
                    height="100%"
                    storageNamespace={`tahsilat-cust-${reportId}`}
                    enableGrouping={false}
                    fieldsEditable={fieldsEditActive}
                    footerLabel={tf('sheets.customerTotal', 'Müşteri toplam')}
                  />
                </LanguageProvider>
              </div>
              <div className="h-[min(48vh,360px)] lg:flex-1 lg:min-h-[200px] border-b lg:border-b-0 border-slate-200">
                <LanguageProvider>
                  <ReportColumnTable
                    data={salesmanRows as Row[]}
                    columns={SALESMAN_COLS.map((c) => ({
                      key: c.key,
                      header: c.header,
                      type: c.type,
                      align: c.type === 'text' ? 'left' : 'right',
                      footerSum: Boolean(c.footerSum),
                    }))}
                    height="100%"
                    storageNamespace={`tahsilat-sm-${reportId}`}
                    enableGrouping={fieldsEditActive}
                    fieldsEditable={fieldsEditActive}
                    footerLabel={tf('sheets.salesmanLocation', 'Plasiyer + LOCATION')}
                  />
                </LanguageProvider>
              </div>
            </div>

            <div className="h-[min(48vh,360px)] lg:h-full lg:min-h-0 min-w-0">
              <LanguageProvider>
                <ReportColumnTable
                  data={dailyRows as Row[]}
                  columns={DAILY_COLS.map((c) => ({
                    key: c.key,
                    header: c.header,
                    type: c.type,
                    align: c.type === 'text' ? 'left' : 'right',
                    footerSum: Boolean(c.footerSum),
                  }))}
                  height="100%"
                  storageNamespace={`tahsilat-day-${reportId}`}
                  enableGrouping={false}
                  fieldsEditable={fieldsEditActive}
                  footerLabel={tf('sheets.dailyCollection', 'Günlük tahsilat')}
                />
              </LanguageProvider>
            </div>
          </div>
        </div>
      </div>

      <ReportFilterChrome
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        activeCount={activeFilterCount}
        title={tf('sheets.collectionFilters', 'Tahsilat filtreleri')}
        onClear={clearFilters}
      >
        {filterPanels}
      </ReportFilterChrome>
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
      <div className="corp-header px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600 shrink-0">
        {title}
        {selected.size ? (
          <span className="ml-1 font-normal normal-case text-slate-400">({selected.size})</span>
        ) : null}
      </div>
      {searchable ? (
        <input
          className="mx-2 mb-1 h-9 sm:h-7 px-2 text-sm sm:text-xs border border-slate-200 rounded-sm shrink-0"
          placeholder={tf('sheets.search', 'Ara…')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      ) : null}
      <div className="flex-1 overflow-y-auto overflow-x-auto px-1.5 pb-2 space-y-0.5 min-h-0 overscroll-contain">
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
              <span className="flex-1 break-words sm:whitespace-nowrap leading-snug">{item}</span>
            </label>
          );
        })}
        {!visible.length ? <p className="text-xs text-slate-400 px-2 py-2">{tf('sheets.noRecords', 'Kayıt yok')}</p> : null}
      </div>
    </div>
  );
}

export default TahsilatReportSheet;
