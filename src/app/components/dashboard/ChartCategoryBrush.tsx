/**
 * Çok kategorili sütun/çizgi grafiklerinde görünür pencere + sürükle kaydırma.
 * Recharts Brush — kategori sayısı eşiği aşınca altta zoom/kaydırma çubuğu.
 */

import { Brush } from 'recharts';

/** İlk görünür kategori sayısı (sıkışmayı önler) */
export const CHART_CATEGORY_WINDOW = 16;

/** Agregasyonda üst sınır — brush ile gezinilir */
export const CHART_AGG_CAP = 120;

export function chartNeedsCategoryBrush(pointCount: number): boolean {
  return pointCount > CHART_CATEGORY_WINDOW;
}

type Props = {
  pointCount: number;
  /** dataKey — varsayılan kategori etiketi */
  dataKey?: string;
};

/** Bar / hbar / line / area için ortak Brush */
export function ChartCategoryBrush({ pointCount, dataKey = 'name' }: Props) {
  if (!chartNeedsCategoryBrush(pointCount)) return null;

  const endIndex = Math.min(CHART_CATEGORY_WINDOW - 1, pointCount - 1);

  return (
    <Brush
      dataKey={dataKey}
      height={28}
      stroke="#64748b"
      fill="#f8fafc"
      travellerWidth={10}
      startIndex={0}
      endIndex={endIndex}
      tickFormatter={(v) => (typeof v === 'string' ? v.slice(0, 10) : String(v))}
    />
  );
}

/** Brush varken X ekseni etiketleri + kaydırma çubuğu için alt boşluk */
export function chartBrushBottomMargin(pointCount: number, base = 28): number {
  return chartNeedsCategoryBrush(pointCount) ? Math.max(base, 12) : base;
}
