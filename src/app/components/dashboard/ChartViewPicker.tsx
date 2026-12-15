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
import { useI18n } from '@/i18n';

type Props = {
  chartKind: ChartKind;
  aggMode?: AggMode;
  onChartKindChange: (kind: ChartKind) => void;
  onAggModeChange?: (mode: AggMode) => void;
  className?: string;
  compact?: boolean;
};

const KIND_KEYS: {
  id: ChartKind;
  labelKey: string;
  fallback: string;
  Icon: typeof BarChart3;
}[] = [
  { id: 'bar', labelKey: 'sheets.chartBar', fallback: 'Sütun', Icon: BarChart3 },
  { id: 'hbar', labelKey: 'sheets.chartHbar', fallback: 'Yatay', Icon: BarChartHorizontal },
  { id: 'line', labelKey: 'sheets.chartLine', fallback: 'Çizgi', Icon: LineChartIcon },
  { id: 'area', labelKey: 'sheets.chartArea', fallback: 'Alan', Icon: ChartArea },
  { id: 'pie', labelKey: 'sheets.chartPie', fallback: 'Pasta', Icon: ChartPie },
  { id: 'donut', labelKey: 'sheets.chartDonut', fallback: 'Halka', Icon: ChartPie },
];

const AGG_KEYS: { id: AggMode; labelKey: string; fallback: string }[] = [
  { id: 'sum', labelKey: 'sheets.agg.sum', fallback: 'Toplam' },
  { id: 'avg', labelKey: 'sheets.agg.avg', fallback: 'Ort.' },
  { id: 'count', labelKey: 'sheets.agg.count', fallback: 'Adet' },
];

export function ChartViewPicker({
  chartKind,
  aggMode,
  onChartKindChange,
  onAggModeChange,
  className,
  compact,
}: Props) {
  const { tf } = useI18n();

  return (
    <div className={cn('inline-flex flex-wrap items-center gap-1.5', className)}>
      <div
        className="inline-flex items-stretch border border-slate-200 bg-white overflow-hidden"
        role="group"
        aria-label={tf('sheets.chartKind.aria', 'Grafik türü')}
      >
        {KIND_KEYS.map(({ id, labelKey, fallback, Icon }, idx) => {
          const label = tf(labelKey, fallback);
          return (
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
          );
        })}
      </div>

      {onAggModeChange && aggMode ? (
        <div
          className="inline-flex items-stretch border border-slate-200 bg-white overflow-hidden"
          role="group"
          aria-label={tf('sheets.agg.aria', 'Toplama')}
        >
          {AGG_KEYS.map(({ id, labelKey, fallback }, idx) => (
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
              {tf(labelKey, fallback)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
