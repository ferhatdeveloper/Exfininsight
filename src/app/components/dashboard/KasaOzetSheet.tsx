/**
 * Qlik Kasa Analizi «Özet» sheet — KPI + kasa özet kartları.
 * Filtreler: masaüstü yan şerit · mobil drawer.
 */

import { useMemo, useState } from 'react';
import { Eraser } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { formatMoney, num } from '@/lib/report-chart-infer';
import {
  ReportFilterChrome,
  ReportMobileFilterTrigger,
} from './ReportMobileFilters';

type Row = Record<string, unknown>;

type Props = {
  reportName?: string;
  rows: Row[];
  loading?: boolean;
};

function uniqueSorted(rows: Row[], field: string): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    const v = String(r[field] ?? '').trim();
    if (v) set.add(v);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
}

function moneyDisplay(v: number): string {
  return formatMoney(v);
}

export function KasaOzetSheet({ reportName, rows, loading }: Props) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kasaSel, setKasaSel] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    if (!kasaSel.size) return rows;
    return rows.filter((r) => kasaSel.has(String(r.KASA_ADI ?? '').trim()));
  }, [rows, kasaSel]);

  const kpi = useMemo(() => {
    let borc = 0;
    let alacak = 0;
    for (const r of filtered) {
      borc += num(r.BORC);
      alacak += num(r.ALACAK);
    }
    return { borc, alacak, bakiye: borc - alacak };
  }, [filtered]);

  const byKasa = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      const n = String(r.KASA_ADI ?? '(kasa)').trim();
      map.set(n, (map.get(n) || 0) + num(r.BAKIYE));
    }
    return Array.from(map.entries())
      .map(([name, bakiye]) => ({ name, bakiye }))
      .sort((a, b) => Math.abs(b.bakiye) - Math.abs(a.bakiye));
  }, [filtered]);

  const kasas = uniqueSorted(rows, 'KASA_ADI');
  const activeFilterCount = kasaSel.size;

  const filterPanels = (
    <div className="flex flex-col min-h-0 flex-1 overflow-hidden">
      <div className="px-2.5 py-1.5 bg-slate-50 text-[11px] font-semibold uppercase text-slate-600 shrink-0">
        Kasa Adı ({kasas.length})
        {kasaSel.size ? (
          <span className="ml-1 font-normal normal-case text-slate-400">· {kasaSel.size} seçili</span>
        ) : null}
      </div>
      <div className="flex-1 overflow-y-auto px-1.5 py-1 space-y-0.5 min-h-0 overscroll-contain">
        {kasas.map((item) => {
          const on = kasaSel.has(item);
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
                onCheckedChange={() => {
                  setKasaSel((prev) => {
                    const next = new Set(prev);
                    if (next.has(item)) next.delete(item);
                    else next.add(item);
                    return next;
                  });
                }}
                className="mt-0.5 shrink-0"
              />
              <span className="flex-1 break-words leading-snug">{item}</span>
            </label>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="h-full min-h-0 flex bg-slate-50">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
        <div className="corp-header px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-slate-900">{reportName || 'Özet'}</div>
            <div className="text-[11px] text-slate-500">
              Kasa Analizi özet · {filtered.length} satır
              {loading ? ' · yenileniyor…' : ''}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <ReportMobileFilterTrigger
              activeCount={activeFilterCount}
              onClick={() => setFiltersOpen(true)}
              className="h-9 sm:h-8"
            />
            {activeFilterCount ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() => setKasaSel(new Set())}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Temizle</span>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-slate-200 border border-slate-200">
            <div className="bg-white px-3 sm:px-4 py-3 flex flex-col gap-1 text-left sm:text-center min-w-0">
              <div className="text-[11px] uppercase text-slate-500 font-semibold">Bakiye</div>
              <div className="text-base sm:text-xl font-semibold text-teal-800 tabular-nums whitespace-normal break-all leading-snug">
                {moneyDisplay(kpi.bakiye)}
              </div>
            </div>
            <div className="bg-white px-3 sm:px-4 py-3 flex flex-col gap-1 text-left sm:text-center min-w-0">
              <div className="text-[11px] uppercase text-slate-500 font-semibold">Borç</div>
              <div className="text-base sm:text-xl font-semibold text-[#8B3A3A] tabular-nums whitespace-normal break-all leading-snug">
                {moneyDisplay(kpi.borc)}
              </div>
            </div>
            <div className="bg-white px-3 sm:px-4 py-3 flex flex-col gap-1 text-left sm:text-center min-w-0">
              <div className="text-[11px] uppercase text-slate-500 font-semibold">Alacak</div>
              <div className="text-base sm:text-xl font-semibold text-[#6B4C7A] tabular-nums whitespace-normal break-all leading-snug">
                {moneyDisplay(kpi.alacak)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {byKasa.map((k) => (
              <div key={k.name} className="bg-white border border-slate-200 px-3 py-2.5 min-w-0">
                <div className="text-[12px] font-medium text-slate-800 whitespace-normal break-words leading-snug">
                  {k.name}
                </div>
                <div
                  className={[
                    'text-sm font-semibold tabular-nums mt-1 whitespace-normal break-all leading-snug',
                    k.bakiye >= 0 ? 'text-teal-800' : 'text-[#8B3A3A]',
                  ].join(' ')}
                >
                  {moneyDisplay(k.bakiye)}
                </div>
              </div>
            ))}
          </div>
        </div>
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

export default KasaOzetSheet;
