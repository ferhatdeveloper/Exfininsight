/**
 * DevEx gruplama → pivot / grafik için satır agregasyonu.
 */

export type DevExPivotMetricDef = {
  id: string;
  label: string;
};

export type DevExPivotRow = {
  key: string;
  label: string;
  count: number;
  values: Record<string, number>;
};

export type DevExPivotChartPoint = {
  name: string;
  count: number;
  [metricId: string]: string | number;
};

function normalizeGroupLabel(raw: unknown): string {
  if (raw == null) return '—';
  const s = String(raw).trim();
  return s || '—';
}

/**
 * Detay satırlarını grup anahtarına göre toplar (adet + sayısal metrikler).
 */
export function aggregateDevExGroupPivot<T>(
  data: readonly T[],
  getGroupLabel: (row: T) => unknown,
  metrics: Array<{ id: string; getValue: (row: T) => number }>,
): DevExPivotRow[] {
  const map = new Map<string, { count: number; values: Record<string, number> }>();

  for (const row of data) {
    const label = normalizeGroupLabel(getGroupLabel(row));
    let bucket = map.get(label);
    if (!bucket) {
      bucket = { count: 0, values: {} };
      for (const m of metrics) bucket.values[m.id] = 0;
      map.set(label, bucket);
    }
    bucket.count += 1;
    for (const m of metrics) {
      const n = Number(m.getValue(row));
      bucket.values[m.id] = (bucket.values[m.id] || 0) + (Number.isFinite(n) ? n : 0);
    }
  }

  const out: DevExPivotRow[] = [];
  for (const [label, bucket] of map) {
    out.push({
      key: label,
      label,
      count: bucket.count,
      values: { ...bucket.values },
    });
  }
  out.sort((a, b) => a.label.localeCompare(b.label, 'tr', { sensitivity: 'base' }));
  return out;
}

export type DevExPivotChartAgg = 'sum' | 'count' | 'avg';

/**
 * Recharts için düz noktalar (name + count + metrik id’leri).
 * agg=avg → metrik / kayıt adedi; count → yalnızca count serisi kullanılır (değerler count).
 */
export function toDevExPivotChartPoints(
  rows: readonly DevExPivotRow[],
  agg: DevExPivotChartAgg = 'sum',
): DevExPivotChartPoint[] {
  return rows.map((r) => {
    const name = r.label.length > 28 ? `${r.label.slice(0, 26)}…` : r.label;
    const count = r.count;
    if (agg === 'count') {
      return { name, count };
    }
    if (agg === 'avg') {
      const values: Record<string, number> = {};
      for (const [id, raw] of Object.entries(r.values)) {
        const n = Number(raw) || 0;
        values[id] = count > 0 ? n / count : 0;
      }
      return { name, count, ...values };
    }
    return { name, count, ...r.values };
  });
}

/** Pasta/halka: çok dilimde legend boğulmasın — en büyük N + Diğer. */
export const PIE_CHART_MAX_SLICES = 12;

export type LimitPieChartPointsResult = {
  points: DevExPivotChartPoint[];
  shown: number;
  hidden: number;
  otherValue: number;
};

export function limitPieChartPoints(
  points: readonly DevExPivotChartPoint[],
  dataKey: string,
  maxSlices = PIE_CHART_MAX_SLICES,
  otherLabel = 'Diğer',
): LimitPieChartPointsResult {
  const key = dataKey || 'count';
  const scored = points
    .map((p) => ({
      point: p,
      value: Math.abs(Number(p[key]) || 0),
    }))
    .filter((x) => Number.isFinite(x.value) && x.value > 0)
    .sort((a, b) => b.value - a.value);

  if (scored.length <= maxSlices) {
    return {
      points: scored.map((x) => x.point),
      shown: scored.length,
      hidden: 0,
      otherValue: 0,
    };
  }

  const top = scored.slice(0, Math.max(1, maxSlices - 1));
  const rest = scored.slice(Math.max(1, maxSlices - 1));
  let otherValue = 0;
  let otherCount = 0;
  for (const x of rest) {
    otherValue += Number(x.point[key]) || 0;
    otherCount += Number(x.point.count) || 0;
  }

  const other: DevExPivotChartPoint = {
    name: `${otherLabel} (${rest.length})`,
    count: otherCount,
    [key]: otherValue,
  };

  return {
    points: [...top.map((x) => x.point), other],
    shown: top.length,
    hidden: rest.length,
    otherValue,
  };
}
