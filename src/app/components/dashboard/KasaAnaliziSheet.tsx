/**
 * Qlik «Kasa Analizi / Genel Durum Analizi» sheet aynası:
 * sol filtre panelleri · KPI (Bakiye / Borç / Alacak) · waterfall + sekmeli görünümler.
 */

import { useMemo, useState } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { LanguageProvider } from '@/devex/contexts/LanguageContext';
import { ReportColumnTable } from '@/devex/components/reports/shared/ReportDataGrid';
import { CHART_PALETTE, formatCompact, formatMoney, num } from '@/lib/report-chart-infer';
import { buildReportTableColumns } from '@/lib/report-table-columns';
import { FieldsEditToggle } from './FieldsEditToggle';
import {
  ReportFilterChrome,
  ReportMobileFilterTrigger,
} from './ReportMobileFilters';

type Row = Record<string, unknown>;

type Props = {
  reportId: string;
  reportName?: string;
  rows: Row[];
  columns?: string[];
  loading?: boolean;
};

const MONTH_ORDER = [
  'Oca',
  'Şub',
  'Mar',
  'Nis',
  'May',
  'Haz',
  'Tem',
  'Ağu',
  'Eyl',
  'Eki',
  'Kas',
  'Ara',
];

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
      return a.localeCompare(b, 'tr');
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

export function KasaAnaliziSheet({ reportId, reportName, rows, columns, loading }: Props) {
  const [fieldsEditActive, setFieldsEditActive] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kasaSel, setKasaSel] = useState<Set<string>>(new Set());
  const [hareketSel, setHareketSel] = useState<Set<string>>(new Set());
  const [yilSel, setYilSel] = useState<Set<string>>(new Set());
  const [ceyrekSel, setCeyrekSel] = useState<Set<string>>(new Set());
  const [aySel, setAySel] = useState<Set<string>>(new Set());
  const [dovizSel, setDovizSel] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    return rows.filter(
      (r) =>
        matchSel(kasaSel, r.KASA_ADI) &&
        matchSel(hareketSel, r.HAREKET_TURU) &&
        matchSel(yilSel, r.YIL) &&
        matchSel(ceyrekSel, r.CEYREK_ETIKET) &&
        matchSel(aySel, r.AY_ADI) &&
        matchSel(dovizSel, r.DOVIZ),
    );
  }, [rows, kasaSel, hareketSel, yilSel, ceyrekSel, aySel, dovizSel]);

  const kpi = useMemo(() => {
    let borc = 0;
    let alacak = 0;
    for (const r of filtered) {
      borc += num(r.BORC);
      alacak += num(r.ALACAK);
    }
    return { borc, alacak, bakiye: borc - alacak };
  }, [filtered]);

  const waterfall = useMemo(
    () => [
      { name: 'Borç', value: kpi.borc, fill: '#8B3A3A', kind: 'pos' },
      { name: 'Alacak', value: -kpi.alacak, fill: '#6B4C7A', kind: 'neg' },
      { name: 'Bakiye', value: kpi.bakiye, fill: '#2F6F6A', kind: 'sub' },
    ],
    [kpi],
  );

  const byKasa = useMemo(() => {
    const map = new Map<string, { name: string; bakiye: number; borc: number; alacak: number }>();
    for (const r of filtered) {
      const name = String(r.KASA_ADI ?? '(kasa yok)').trim() || '(kasa yok)';
      const cur = map.get(name) || { name, bakiye: 0, borc: 0, alacak: 0 };
      cur.borc += num(r.BORC);
      cur.alacak += num(r.ALACAK);
      cur.bakiye += num(r.BAKIYE);
      map.set(name, cur);
    }
    return Array.from(map.values()).sort((a, b) => Math.abs(b.bakiye) - Math.abs(a.bakiye));
  }, [filtered]);

  const byDoviz = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      const d = String(r.DOVIZ ?? 'IQD').trim() || 'IQD';
      map.set(d, (map.get(d) || 0) + num(r.BAKIYE));
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  }, [filtered]);

  const byAy = useMemo(() => {
    const map = new Map<string, { name: string; bakiye: number; borc: number; alacak: number }>();
    for (const r of filtered) {
      const name = String(r.AY_ADI ?? '').trim() || '?';
      const cur = map.get(name) || { name, bakiye: 0, borc: 0, alacak: 0 };
      cur.borc += num(r.BORC);
      cur.alacak += num(r.ALACAK);
      cur.bakiye += num(r.BAKIYE);
      map.set(name, cur);
    }
    return Array.from(map.values()).sort((a, b) => {
      const ia = MONTH_ORDER.indexOf(a.name);
      const ib = MONTH_ORDER.indexOf(b.name);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  }, [filtered]);

  const tableCols = useMemo(() => {
    const preferred = [
      'TARIH',
      'KASA_ADI',
      'HAREKET_TURU',
      'ISLEM_TURU',
      'ACIKLAMA',
      'CARI',
      'DOVIZ',
      'BORC',
      'ALACAK',
      'BAKIYE',
      'YIL',
      'CEYREK_ETIKET',
      'AY_ADI',
    ];
    const fromRows = columns?.length
      ? columns
      : filtered[0]
        ? Object.keys(filtered[0])
        : preferred;
    return buildReportTableColumns(filtered, {
      keys: fromRows,
      preferredOrder: preferred,
      maxVisible: 32,
      labelOverrides: {
        ACIKLAMA: 'Açıklama',
        CARI: 'Cari',
      },
    });
  }, [columns, filtered]);

  const activeFilterCount =
    kasaSel.size + hareketSel.size + yilSel.size + ceyrekSel.size + aySel.size + dovizSel.size;
  const clearAll = activeFilterCount > 0;

  const filterPanels = (
    <>
      <FilterList
        title="Kasa Adı"
        items={uniqueSorted(rows, 'KASA_ADI')}
        selected={kasaSel}
        onToggle={(v) => setKasaSel((p) => toggleInSet(p, v))}
        searchable
      />
      <FilterList
        title="Hareket Türü"
        items={uniqueSorted(rows, 'HAREKET_TURU')}
        selected={hareketSel}
        onToggle={(v) => setHareketSel((p) => toggleInSet(p, v))}
      />
      <FilterList
        title="Tarih · Yıl"
        items={uniqueSorted(rows, 'YIL')}
        selected={yilSel}
        onToggle={(v) => setYilSel((p) => toggleInSet(p, v))}
      />
      <FilterList
        title="Tarih · Çeyrek"
        items={uniqueSorted(rows, 'CEYREK_ETIKET', ['Q1', 'Q2', 'Q3', 'Q4'])}
        selected={ceyrekSel}
        onToggle={(v) => setCeyrekSel((p) => toggleInSet(p, v))}
      />
      <FilterList
        title="Tarih · Ay"
        items={uniqueSorted(rows, 'AY_ADI', MONTH_ORDER)}
        selected={aySel}
        onToggle={(v) => setAySel((p) => toggleInSet(p, v))}
      />
      <FilterList
        title="Döviz"
        items={uniqueSorted(rows, 'DOVIZ')}
        selected={dovizSel}
        onToggle={(v) => setDovizSel((p) => toggleInSet(p, v))}
      />
    </>
  );

  return (
    <div className="h-full min-h-0 flex bg-slate-50">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <div className="corp-header px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1 basis-[min(100%,10rem)]">
            <div className="text-[13px] font-semibold text-slate-900 whitespace-normal break-words leading-snug">
              {reportName || 'Kasa Analizi'}
            </div>
            <div className="text-[11px] text-slate-500">
              Genel Durum Analizi · {filtered.length}/{rows.length} satır
              {loading ? ' · yenileniyor…' : ''}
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
                className="h-8 text-xs gap-1"
                onClick={() => {
                  setKasaSel(new Set());
                  setHareketSel(new Set());
                  setYilSel(new Set());
                  setCeyrekSel(new Set());
                  setAySel(new Set());
                  setDovizSel(new Set());
                }}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Temizle</span>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-px bg-slate-200 border-b border-slate-200 shrink-0">
          <KpiCard label="Bakiye" value={kpi.bakiye} tone="teal" />
          <KpiCard label="Borç" value={kpi.borc} tone="maroon" />
          <KpiCard label="Alacak" value={kpi.alacak} tone="purple" />
        </div>

        <Tabs defaultValue="genel" className="flex-1 min-h-0 flex flex-col">
          <div className="px-1.5 sm:px-2 pt-1 border-b border-slate-200 bg-white shrink-0 overflow-x-auto">
            <TabsList className="h-10 sm:h-9 bg-transparent p-0 gap-0 rounded-none w-max">
              {[
                ['genel', 'Genel'],
                ['dagilim', 'Dağılım'],
                ['bakiyeler', 'Bakiyeler'],
                ['doviz', 'Döviz'],
                ['aylik', 'Aylık'],
                ['detay', 'Detay'],
              ].map(([id, label]) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-slate-800 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-3 sm:px-2.5 h-10 sm:h-9 text-[12px] sm:text-[11px] whitespace-nowrap"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

            <TabsContent value="genel" className="flex-1 min-h-0 mt-0 p-3 data-[state=inactive]:hidden">
              <div className="h-full min-h-[280px] bg-white border border-slate-200">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfall} margin={{ top: 24, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v: number) => formatMoney(v)} />
                    <Legend
                      payload={[
                        { value: 'Positive', type: 'square', color: '#8B3A3A' },
                        { value: 'Negative', type: 'square', color: '#6B4C7A' },
                        { value: 'Subtotal', type: 'square', color: '#2F6F6A' },
                      ]}
                    />
                    <Bar dataKey="value" name="Tutar" radius={[0, 0, 0, 0]}>
                      {waterfall.map((d) => (
                        <Cell key={d.name} fill={d.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TabsContent>

            <TabsContent value="dagilim" className="flex-1 min-h-0 mt-0 p-3 data-[state=inactive]:hidden">
              <div className="h-full min-h-[280px] bg-white border border-slate-200 p-2">
                {!byKasa.length ? (
                  <EmptyChart />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={byKasa.slice(0, 12).map((d) => ({ name: d.name, value: Math.abs(d.bakiye) }))}
                        dataKey="value"
                        nameKey="name"
                        cx="45%"
                        cy="50%"
                        outerRadius="70%"
                        label={({ name }) => String(name)}
                      >
                        {byKasa.slice(0, 12).map((_, i) => (
                          <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => formatMoney(v)} />
                      <Legend layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 11 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </TabsContent>

            <TabsContent value="bakiyeler" className="flex-1 min-h-0 mt-0 p-3 data-[state=inactive]:hidden">
              <div className="h-full min-h-[280px] bg-white border border-slate-200">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={byKasa.slice(0, 20)}
                    margin={{ left: 8, right: 16, top: 8, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                    <XAxis type="number" tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={140}
                      tick={{ fontSize: 10 }}
                      tickFormatter={(v) => String(v)}
                    />
                    <Tooltip formatter={(v: number) => formatMoney(v)} />
                    <Bar dataKey="bakiye" name="Bakiye" fill="#2F6F6A" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TabsContent>

            <TabsContent value="doviz" className="flex-1 min-h-0 mt-0 p-3 data-[state=inactive]:hidden">
              <div className="h-full min-h-[280px] bg-white border border-slate-200">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byDoviz} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v: number) => formatMoney(v)} />
                    <Bar dataKey="value" name="Bakiye" fill="#3B6EA5" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TabsContent>

            <TabsContent value="aylik" className="flex-1 min-h-0 mt-0 p-3 data-[state=inactive]:hidden">
              <div className="h-full min-h-[280px] bg-white border border-slate-200">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byAy} margin={{ top: 16, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={(v) => formatCompact(Number(v))} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(v: number) => formatMoney(v)} />
                    <Legend />
                    <Bar dataKey="borc" name="Borç" fill="#8B3A3A" stackId="a" />
                    <Bar dataKey="alacak" name="Alacak" fill="#6B4C7A" stackId="b" />
                    <Bar dataKey="bakiye" name="Bakiye" fill="#2F6F6A" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </TabsContent>

            <TabsContent value="detay" className="flex-1 min-h-0 mt-0 p-2 data-[state=inactive]:hidden">
              <div className="h-full min-h-0 bg-white border border-slate-200 overflow-hidden">
                <LanguageProvider>
                  <ReportColumnTable
                    data={filtered as Row[]}
                    columns={tableCols}
                    height="100%"
                    storageNamespace={`kasa-analiz-${reportId}`}
                    enableGrouping={fieldsEditActive}
                    enableFiltering
                    fieldsEditable={fieldsEditActive}
                    excelFileName={reportName || 'kasa-analizi'}
                    footerLabel={`${filtered.length} satır · kasa detayı`}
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
        title="Kasa filtreleri"
      >
        {filterPanels}
      </ReportFilterChrome>
    </div>
  );
}

function KpiCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'teal' | 'maroon' | 'purple';
}) {
  const color =
    tone === 'teal' ? 'text-teal-800' : tone === 'maroon' ? 'text-[#8B3A3A]' : 'text-[#6B4C7A]';
  return (
    <div className="bg-white px-3 sm:px-4 py-2.5 sm:py-3 flex flex-col gap-1 text-left sm:text-center min-w-0">
      <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold">
        {label}
      </div>
      <div
        className={`text-base sm:text-xl font-semibold tabular-nums whitespace-normal break-all leading-snug ${color}`}
        title={formatMoney(value)}
      >
        {formatMoney(value)}
      </div>
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="h-full flex items-center justify-center text-xs text-slate-400">
      Grafik için satır yok — filtreleri gevşetin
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
  const [q, setQ] = useState('');
  const visible = searchable
    ? items.filter((i) => i.toLowerCase().includes(q.toLowerCase()))
    : items;

  return (
    <div className="border-b border-slate-100 flex flex-col min-h-0">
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
            placeholder="Ara…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      ) : null}
      <div className="max-h-48 lg:max-h-40 overflow-y-auto px-1.5 py-1 space-y-0.5">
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
        {!visible.length ? <p className="text-xs text-slate-400 px-2 py-2">Kayıt yok</p> : null}
      </div>
    </div>
  );
}

export default KasaAnaliziSheet;
