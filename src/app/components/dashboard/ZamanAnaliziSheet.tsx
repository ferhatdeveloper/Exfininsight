/**
 * Qlik «Zaman Analizi» sheet aynası:
 * sol filtreler · aylık/kümüle çizgi · çeyrek / ay / hafta barları.
 */

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eraser } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { formatCompact, formatMoney, num } from '@/lib/report-chart-infer';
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
  loading?: boolean;
};

const MONTH_ORDER = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const POS = '#2F6F6A';
const NEG = '#8B3A3A';

function uniqueSorted(rows: Row[], field: string, order?: string[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const v = String(r[field] ?? '').trim();
    if (v) set.add(v);
  }
  const list = Array.from(set);
  if (order?.length) {
    return list.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      return a.localeCompare(b, 'tr', { numeric: true });
    });
  }
  return list.sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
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

function ayYilSortKey(label: string): number {
  const parts = label.trim().split(/\s+/);
  const mon = parts[0] || '';
  const y = Number(parts[1] || 0);
  const mi = MONTH_ORDER.indexOf(mon);
  return y * 12 + (mi < 0 ? 0 : mi);
}

export function ZamanAnaliziSheet({ reportName, rows, loading }: Props) {
  const { language, catalog, tf } = useI18n();
  const displayName = catalog.reportName(
    language,
    reportId,
    reportName || tf('sheets.fallbackTimeAnalysis', 'Zaman Analizi'),
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kasaSel, setKasaSel] = useState<Set<string>>(new Set());
  const [hareketSel, setHareketSel] = useState<Set<string>>(new Set());
  const [yilSel, setYilSel] = useState<Set<string>>(new Set());
  const [ceyrekSel, setCeyrekSel] = useState<Set<string>>(new Set());
  const [aySel, setAySel] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<'toplam' | 'kumule'>('toplam');

  const filtered = useMemo(() => {
    return rows.filter(
      (r) =>
        matchSel(kasaSel, r.KASA_ADI) &&
        matchSel(hareketSel, r.HAREKET_TURU) &&
        matchSel(yilSel, r.YIL) &&
        matchSel(ceyrekSel, r.CEYREK_ETIKET) &&
        matchSel(aySel, r.AY_ADI),
    );
  }, [rows, kasaSel, hareketSel, yilSel, ceyrekSel, aySel]);

  const monthly = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      const label =
        String(r.AY_YIL ?? '').trim() ||
        `${String(r.AY_ADI ?? '').trim()} ${String(r.YIL ?? '').trim()}`.trim();
      if (!label) continue;
      map.set(label, (map.get(label) || 0) + num(r.BAKIYE));
    }
    const pts = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => ayYilSortKey(a.name) - ayYilSortKey(b.name));
    let run = 0;
    return pts.map((p) => {
      run += p.value;
      return { ...p, kumule: run, color: p.value >= 0 ? POS : NEG };
    });
  }, [filtered]);

  const byQuarter = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      const q = String(r.CEYREK_ETIKET ?? '').trim();
      if (!q) continue;
      map.set(q, (map.get(q) || 0) + num(r.BAKIYE));
    }
    return ['Q1', 'Q2', 'Q3', 'Q4']
      .filter((q) => map.has(q))
      .map((name) => {
        const value = map.get(name) || 0;
        return { name, value, fill: value >= 0 ? POS : NEG };
      });
  }, [filtered]);

  const byMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      const m = String(r.AY_ADI ?? '').trim();
      if (!m) continue;
      map.set(m, (map.get(m) || 0) + num(r.BAKIYE));
    }
    return MONTH_ORDER.filter((m) => map.has(m)).map((name) => {
      const value = map.get(name) || 0;
      return { name, value, fill: value >= 0 ? POS : NEG };
    });
  }, [filtered]);

  const byWeek = useMemo(() => {
    const map = new Map<number, number>();
    for (const r of filtered) {
      const w = Number(r.HAFTA);
      if (!Number.isFinite(w)) continue;
      map.set(w, (map.get(w) || 0) + num(r.BAKIYE));
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([w, value]) => ({
        name: String(w),
        value,
        fill: value >= 0 ? POS : NEG,
      }));
  }, [filtered]);

  const lineData = monthly.map((p) => ({
    name: p.name,
    value: mode === 'toplam' ? p.value : p.kumule,
  }));

  const activeFilterCount =
    kasaSel.size + hareketSel.size + yilSel.size + ceyrekSel.size + aySel.size;
  const clearAll = activeFilterCount > 0;

  const filterPanels = (
    <>
      <FilterList
        title={tf('sheets.cashName', 'Kasa Adı')}
        items={uniqueSorted(rows, 'KASA_ADI')}
        selected={kasaSel}
        onToggle={(v) => setKasaSel((p) => toggleInSet(p, v))}
        searchable
      />
      <FilterList
        title={tf('sheets.movementType', 'Hareket Türü')}
        items={uniqueSorted(rows, 'HAREKET_TURU')}
        selected={hareketSel}
        onToggle={(v) => setHareketSel((p) => toggleInSet(p, v))}
      />
      <FilterList
        title={tf('sheets.dateYear', 'Tarih · Yıl')}
        items={uniqueSorted(rows, 'YIL')}
        selected={yilSel}
        onToggle={(v) => setYilSel((p) => toggleInSet(p, v))}
      />
      <FilterList
        title={tf('sheets.dateQuarter', 'Tarih · Çeyrek')}
        items={uniqueSorted(rows, 'CEYREK_ETIKET', ['Q1', 'Q2', 'Q3', 'Q4'])}
        selected={ceyrekSel}
        onToggle={(v) => setCeyrekSel((p) => toggleInSet(p, v))}
      />
      <FilterList
        title={tf('sheets.dateMonth', 'Tarih · Ay')}
        items={uniqueSorted(rows, 'AY_ADI', MONTH_ORDER)}
        selected={aySel}
        onToggle={(v) => setAySel((p) => toggleInSet(p, v))}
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
              {tf('sheets.timeAnalysisSubtitle', 'Aylık ve kümüle bakiye · {{filtered}}/{{total}} satır', { filtered: filtered.length, total: rows.length })}
              {loading ? tf('sheets.refreshing', ' · yenileniyor…') : ''}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
            <ReportMobileFilterTrigger
              activeCount={activeFilterCount}
              onClick={() => setFiltersOpen(true)}
              className="h-9 sm:h-8"
            />
            {clearAll ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="hidden md:inline-flex h-8 text-xs gap-1"
                onClick={() => {
                  setKasaSel(new Set());
                  setHareketSel(new Set());
                  setYilSel(new Set());
                  setCeyrekSel(new Set());
                  setAySel(new Set());
                }}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>{tf('sheets.clear', 'Temizle')}</span>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-2 gap-2">
          <div className="flex-1 min-h-[200px] sm:min-h-[220px] bg-white border border-slate-200 flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 border-b border-slate-100">
              <div className="text-[12px] font-semibold text-slate-700">{tf('sheets.timeAnalysis', 'Zaman Analizi')}</div>
              <div className="flex gap-1">
                <ModeBtn active={mode === 'toplam'} onClick={() => setMode('toplam')} label={tf('sheets.total', 'Toplam')} />
                <ModeBtn
                  active={mode === 'kumule'}
                  onClick={() => setMode('kumule')}
                  label={tf('sheets.cumulative', 'Kümüle')}
                />
              </div>
            </div>
            <div className="flex-1 min-h-0 p-2">
              {!lineData.length ? (
                <Empty />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={lineData} margin={{ top: 12, right: 8, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis
                      width={36}
                      tickFormatter={(v) => formatCompact(Number(v))}
                      tick={{ fontSize: 10 }}
                    />
                    <Tooltip formatter={(v: number) => formatMoney(v)} />
                    <Line
                      type="monotone"
                      dataKey="value"
                      name={mode === 'toplam' ? tf('sheets.total', 'Toplam') : tf('sheets.cumulative', 'Kümüle')}
                      stroke={POS}
                      strokeWidth={2}
                      dot={(props) => {
                        const { cx, cy, payload } = props;
                        const v = Number(payload?.value ?? 0);
                        return (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={3.5}
                            fill={v >= 0 ? POS : NEG}
                            stroke="#fff"
                            strokeWidth={1}
                          />
                        );
                      }}
                      label={{
                        position: 'top',
                        fontSize: 9,
                        formatter: (v: number) => formatCompact(v),
                      }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="h-auto min-h-[140px] sm:h-[38%] sm:min-h-[160px] grid grid-cols-1 sm:grid-cols-3 gap-2">
            <MiniBars title={tf('sheets.quarters', 'Çeyrekler')} data={byQuarter} />
            <MiniBars title={tf('sheets.months', 'Aylar')} data={byMonth} />
            <MiniBars title={tf('sheets.weeks', 'Haftalar')} data={byWeek} />
          </div>
        </div>
      </div>

      <ReportFilterChrome
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        activeCount={activeFilterCount}
        title={tf('sheets.timeFilters', 'Zaman filtreleri')}
        onClear={() => {
          setKasaSel(new Set());
          setHareketSel(new Set());
          setYilSel(new Set());
          setCeyrekSel(new Set());
          setAySel(new Set());
        }}
      >
        {filterPanels}
      </ReportFilterChrome>
    </div>
  );
}

function ModeBtn({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'h-7 px-2.5 text-[11px] border rounded-sm',
        active
          ? 'bg-slate-800 text-white border-slate-800'
          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400',
      ].join(' ')}
    >
      {label}
    </button>
  );
}

function MiniBars({
  title,
  data,
}: {
  title: string;
  data: { name: string; value: number; fill: string }[];
}) {
  return (
    <div className="bg-white border border-slate-200 flex flex-col min-h-0 h-[140px] sm:h-auto">
      <div className="px-2 py-1 text-[11px] font-semibold text-slate-600 border-b border-slate-100 shrink-0">
        {title}
      </div>
      <div className="flex-1 min-h-0 p-1">
        {!data.length ? (
          <Empty />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fontSize: 9 }} interval={0} />
              <YAxis hide />
              <Tooltip formatter={(v: number) => formatMoney(v)} />
              <Bar dataKey="value" name="Bakiye">
                {data.map((d) => (
                  <Cell key={d.name} fill={d.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function Empty() {
  const { tf } = useI18n();
  return (
    <div className="h-full flex items-center justify-center text-xs text-slate-400">
      {tf('sheets.noData', 'Veri yok')}
    </div>
  );
}

function FilterList({
  title,
  items,
  selected,
  onToggle,
  searchable,
}: {
  title: string;
  items: string[];
  selected: Set<string>;
  onToggle: (v: string) => void;
  searchable?: boolean;
}) {
  const { tf } = useI18n();
  const [q, setQ] = useState('');
  const visible = searchable
    ? items.filter((i) => i.toLowerCase().includes(q.toLowerCase()))
    : items;

  return (
    <div className="border-b border-slate-100">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
        <span className="whitespace-normal break-words leading-snug">{title}</span>
        <span className="shrink-0 font-normal normal-case text-slate-400">
          {selected.size ? `${selected.size}/` : ''}
          {items.length}
        </span>
      </div>
      {searchable ? (
        <div className="px-2 pt-1.5">
          <input
            className="w-full h-7 px-2 text-xs border border-slate-200 rounded-sm"
            placeholder={tf('sheets.search', 'Ara…')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      ) : null}
      <div className="max-h-36 overflow-y-auto px-1.5 py-1 space-y-0.5">
        {visible.map((item) => {
          const on = selected.has(item);
          return (
            <label
              key={item}
              className={[
                'flex items-start gap-2 px-2 py-1.5 text-[12px] cursor-pointer rounded-sm',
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

export default ZamanAnaliziSheet;
