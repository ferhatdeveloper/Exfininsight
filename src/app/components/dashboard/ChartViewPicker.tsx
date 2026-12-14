/**
 * Rapor düzenlemede grafik görünümü seçici — sütun / çizgi / pasta vb.
 */

import {
  BarChart3,
  BarChartHorizontal,
  ChartArea,
  ChartPie,
  LineChart as LineChartIcon,
} from 'lucide-react';
import type { AggMode, ChartKind } from '@/lib/qlik-sheet-model';
import { cn } from '@/lib/utils';

type Props = {
  chartKind: ChartKind;
  aggMode?: AggMode;
  onChartKindChange: (kind: ChartKind) => void;
  onAggModeChange?: (mode: AggMode) => void;
  className?: string;
  compact?: boolean;
};

const KINDS: {
  id: ChartKind;
  label: string;
  Icon: typeof BarChart3;
}[] = [
  { id: 'bar', label: 'Sütun', Icon: BarChart3 },
  { id: 'hbar', label: 'Yatay', Icon: BarChartHorizontal },
  { id: 'line', label: 'Çizgi', Icon: LineChartIcon },
  { id: 'area', label: 'Alan', Icon: ChartArea },
  { id: 'pie', label: 'Pasta', Icon: ChartPie },
  { id: 'donut', label: 'Halka', Icon: ChartPie },
];

const AGGS: { id: AggMode; label: string }[] = [
  { id: 'sum', label: 'Toplam' },
  { id: 'avg', label: 'Ort.' },
  { id: 'count', label: 'Adet' },
];

export function ChartViewPicker({
  chartKind,
  aggMode,
  onChartKindChange,
  onAggModeChange,
  className,
  compact,
}: Props) {
  return (
    <div className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      <div
        className="inline-flex items-stretch border border-slate-200 bg-white overflow-hidden"
        role="group"
        aria-label="Grafik türü"
      >
        {KINDS.map(({ id, label, Icon }, idx) => (
          <button
            key={id}
            type="button"
            title={label}
            onClick={() => onChartKindChange(id)}
            className={cn(
              'inline-flex items-center gap-1 h-7 px-2 text-[11px] font-medium transition-colors',
              idx > 0 && 'border-l border-slate-200',
              chartKind === id
                ? 'bg-slate-800 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
            )}
          >
            <Icon className="w-3.5 h-3.5" />
            {!compact ? <span className="hidden xl:inline">{label}</span> : null}
          </button>
        ))}
      </div>

      {onAggModeChange && aggMode ? (
        <div
          className="inline-flex items-stretch border border-slate-200 bg-white overflow-hidden"
          role="group"
          aria-label="Toplama"
        >
          {AGGS.map(({ id, label }, idx) => (
            <button
              key={id}
              type="button"
              onClick={() => onAggModeChange(id)}
              className={cn(
                'h-7 px-2 text-[11px] font-medium transition-colors',
                idx > 0 && 'border-l border-slate-200',
                aggMode === id
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default ChartViewPicker;
