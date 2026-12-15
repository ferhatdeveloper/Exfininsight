/**
 * Qlik Sense benzeri sheet modeli:
 * alanlar → boyut / ölçü, seçimler (associative), KPI, agregasyon, kalıcı tercih.
 */

import { reportColumnLabel } from '@/lib/report-table-columns';

export type FieldKind = 'dimension' | 'measure';

export type SheetField = {
  id: string;
  label: string;
  kind: FieldKind;
};

export type AggMode = 'sum' | 'avg' | 'count';

export type ChartKind = 'bar' | 'hbar' | 'line' | 'area' | 'pie' | 'donut';

export type ViewMode = 'chart' | 'split' | 'table';

/** Qlik selection states */
export type SelectionState = 'selected' | 'possible' | 'alternative' | 'excluded';

export type SheetConfig = {
  dimensions: string[];
  measures: string[];
  filterFields: string[];
  kpiMeasures: string[];
  chartKind: ChartKind;
  aggMode: AggMode;
  viewMode: ViewMode;
  /**
   * Alan düzenleme: true = Aktif (boyut/ölçü/kolon değiştirilebilir),
   * false = Pasif (görüntüleme; alanlar kilitli).
   */
  fieldsEditActive: boolean;
  /** Tablo kolon görünürlüğü */
  columnVisibility: Record<string, boolean>;
  /** Filtre paneli bölümü kapalı mı (fieldId → true = collapsed) */
  filterCollapsed: Record<string, boolean>;
  /** Alan seçimleri: fieldId → seçili değerler */
  selections: Record<string, string[]>;
};

const STORAGE_PREFIX = 'exfin_qlik_sheet_v1:';

const MONEY_HINT =
  /(amount|tutar|debit|credit|borc|borç|alacak|bakiye|balance|total|toplam|price|fiyat|ciro|net|kar|kâr|deger|değer|maliyet|cost|qty|quantity|miktar|adet|onhand)/i;
/** Kod / telefon / tarih / adres — sayı gibi dursa da ölçü değil */
const DIM_FORCE =
  /(kodu?|code|telefon|telnr|phone|adres|address|tarih|date|email|mail|unvan|definition|aciklama|açıklama)/i;
const SKIP = /^(id|ref|logicalref|rn|row|_)/i;

export function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function isMoneyFieldId(id: string): boolean {
  return MONEY_HINT.test(id);
}

/** Toplam KPI’ye uygun ölçü (para / miktar); kod-telefon-tarih hariç */
export function isSummableKpiId(id: string): boolean {
  if (DIM_FORCE.test(id) && !MONEY_HINT.test(id)) return false;
  return MONEY_HINT.test(id);
}

export function humanLabel(key: string, language: string = 'tr'): string {
  return reportColumnLabel(key, undefined, language);
}

function sampleNumericRatio(rows: Record<string, unknown>[], id: string): number {
  let numeric = 0;
  let checked = 0;
  for (const r of rows.slice(0, 50)) {
    const v = r[id];
    if (v == null || v === '') continue;
    checked++;
    if (typeof v === 'number' || (typeof v === 'string' && /^-?\d/.test(v.replace(/\s/g, '')))) {
      numeric++;
    }
  }
  return checked ? numeric / checked : 0;
}

/** Kolon gerçekten toplanabilir sayı mı? (metin/kod/telefon false) */
export function isNumericMeasureCol(rows: Record<string, unknown>[], id: string): boolean {
  if (DIM_FORCE.test(id) && !MONEY_HINT.test(id)) return false;
  if (MONEY_HINT.test(id)) return sampleNumericRatio(rows, id) >= 0.3;
  return sampleNumericRatio(rows, id) >= 0.7;
}

export function classifyFields(
  rows: Record<string, unknown>[],
  language: string = 'tr',
): SheetField[] {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0]).filter((k) => !SKIP.test(k));
  return keys.map((id) => {
    const ratio = sampleNumericRatio(rows, id);
    // Kod / telefon / tarih → her zaman boyut
    if (DIM_FORCE.test(id) && !MONEY_HINT.test(id)) {
      return { id, label: humanLabel(id, language), kind: 'dimension' };
    }
    const kind: FieldKind =
      ratio >= 0.7 || MONEY_HINT.test(id) ? 'measure' : 'dimension';
    // Para ipucu ama çoğunlukla metin → boyut
    if (kind === 'measure' && ratio < 0.4) {
      return { id, label: humanLabel(id, language), kind: 'dimension' };
    }
    return { id, label: humanLabel(id, language), kind };
  });
}

/** KPI için ölçü listesi — para/miktar öncelikli; kod-telefon-tarih elenir */
export function resolveKpiMeasures(
  fields: SheetField[],
  preferred?: string[],
  measureIds?: string[],
): string[] {
  const fieldIds = new Set(fields.map((f) => f.id));
  const moneyish = fields
    .filter((f) => fieldIds.has(f.id) && isSummableKpiId(f.id))
    .map((f) => f.id);

  const fromPreferred = (preferred || []).filter(
    (id) => fieldIds.has(id) && isSummableKpiId(id),
  );
  if (fromPreferred.length) return fromPreferred.slice(0, 6);

  if (moneyish.length) return moneyish.slice(0, 4);

  const fromMeasures = (
    measureIds || fields.filter((f) => f.kind === 'measure').map((f) => f.id)
  ).filter((id) => fieldIds.has(id) && isSummableKpiId(id));
  if (fromMeasures.length) return fromMeasures.slice(0, 4);

  return fields
    .filter((f) => f.kind === 'measure' && !DIM_FORCE.test(f.id))
    .map((f) => f.id)
    .slice(0, 4);
}

export function defaultSheetConfig(fields: SheetField[]): SheetConfig {
  const dims = fields.filter((f) => f.kind === 'dimension').map((f) => f.id);
  const measures = fields.filter((f) => f.kind === 'measure').map((f) => f.id);
  const moneyMeas = measures.filter((id) => isSummableKpiId(id));
  const dim0 = dims[0];
  const meas = (moneyMeas.length ? moneyMeas : measures).slice(0, 2);
  const vis: Record<string, boolean> = {};
  for (const f of fields) vis[f.id] = true;

  const filterDims = dims.slice(0, 4);
  const kpiMeasures = resolveKpiMeasures(fields, undefined, measures);
  return {
    dimensions: dim0 ? [dim0] : [],
    measures: meas.length ? meas : measures.slice(0, 1),
    filterFields: filterDims,
    kpiMeasures,
    chartKind: 'bar',
    aggMode: 'sum',
    /** Grafik + tablo + KPI — salt tablo KPI’yi gizlemesin */
    viewMode: 'split',
    fieldsEditActive: false,
    columnVisibility: vis,
    filterCollapsed: {},
    selections: {},
  };
}

export function loadSheetConfig(reportId: string, fields: SheetField[]): SheetConfig {
  const base = defaultSheetConfig(fields);
  if (typeof window === 'undefined' || !reportId) return base;
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + reportId);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SheetConfig>;
    const fieldIds = new Set(fields.map((f) => f.id));
    const pick = (arr: string[] | undefined, fallback: string[]) =>
      (arr || []).filter((id) => fieldIds.has(id)).length
        ? (arr || []).filter((id) => fieldIds.has(id))
        : fallback;
    const rawMeasures = pick(parsed.measures, base.measures);
    // Eski kayıtlarda kod/telefon ölçü kalmışsa para alanlarına düş
    const measures =
      rawMeasures.filter((id) => isSummableKpiId(id)).length > 0
        ? rawMeasures.filter((id) => isSummableKpiId(id)).slice(0, 4)
        : rawMeasures.length
          ? rawMeasures
          : base.measures;
    const kpiMeasures = resolveKpiMeasures(
      fields,
      pick(parsed.kpiMeasures, base.kpiMeasures),
      measures,
    );
    return {
      ...base,
      ...parsed,
      dimensions: pick(parsed.dimensions, base.dimensions),
      measures,
      filterFields: pick(parsed.filterFields, base.filterFields),
      kpiMeasures,
      columnVisibility: { ...base.columnVisibility, ...(parsed.columnVisibility || {}) },
      filterCollapsed: {
        ...base.filterCollapsed,
        ...(parsed.filterCollapsed && typeof parsed.filterCollapsed === 'object'
          ? parsed.filterCollapsed
          : {}),
      },
      selections: parsed.selections || {},
      chartKind: parsed.chartKind || base.chartKind,
      aggMode: parsed.aggMode || base.aggMode,
      viewMode: parsed.viewMode || base.viewMode,
      fieldsEditActive:
        typeof parsed.fieldsEditActive === 'boolean'
          ? parsed.fieldsEditActive
          : base.fieldsEditActive,
    };
  } catch {
    return base;
  }
}

export function saveSheetConfig(reportId: string, cfg: SheetConfig): void {
  if (typeof window === 'undefined' || !reportId) return;
  try {
    localStorage.setItem(STORAGE_PREFIX + reportId, JSON.stringify(cfg));
  } catch {
    /* ignore */
  }
}

/** Seçimlere göre satırları filtrele (alanlar arası AND). */
export function applySelections(
  rows: Record<string, unknown>[],
  selections: Record<string, string[]>,
): Record<string, unknown>[] {
  const active = Object.entries(selections).filter(([, vals]) => vals?.length);
  if (!active.length) return rows;
  return rows.filter((row) =>
    active.every(([field, vals]) => vals.includes(String(row[field] ?? '—'))),
  );
}

/**
 * Bir filtre alanındaki değerlerin Qlik durumları.
 * Seçili alan dışındaki seçimler “mümkün” kümesini belirler.
 */
export function fieldValueStates(
  rows: Record<string, unknown>[],
  fieldId: string,
  selections: Record<string, string[]>,
): Map<string, SelectionState> {
  const selected = new Set(selections[fieldId] || []);
  const otherSel = { ...selections };
  delete otherSel[fieldId];
  const possibleRows = applySelections(rows, otherSel);
  const possible = new Set(possibleRows.map((r) => String(r[fieldId] ?? '—')));
  const all = new Set(rows.map((r) => String(r[fieldId] ?? '—')));

  const out = new Map<string, SelectionState>();
  for (const v of all) {
    if (selected.has(v)) {
      out.set(v, possible.has(v) ? 'selected' : 'excluded');
    } else if (possible.has(v)) {
      out.set(v, selected.size > 0 ? 'alternative' : 'possible');
    } else {
      out.set(v, 'excluded');
    }
  }
  // Seçim yokken hepsi possible
  if (selected.size === 0) {
    for (const v of possible) out.set(v, 'possible');
  }
  return out;
}

export function toggleSelection(
  selections: Record<string, string[]>,
  fieldId: string,
  value: string,
): Record<string, string[]> {
  const cur = new Set(selections[fieldId] || []);
  if (cur.has(value)) cur.delete(value);
  else cur.add(value);
  const next = { ...selections };
  if (cur.size === 0) delete next[fieldId];
  else next[fieldId] = Array.from(cur);
  return next;
}

export type AggPoint = Record<string, string | number>;

export function aggregateSheet(
  rows: Record<string, unknown>[],
  dimensionId: string | undefined,
  measureIds: string[],
  aggMode: AggMode,
  limit = 24,
): AggPoint[] {
  if (!rows.length) return [];
  if (aggMode === 'count' || !measureIds.length) {
    if (!dimensionId) {
      return [{ name: 'Toplam', count: rows.length }];
    }
    const map = new Map<string, number>();
    for (const r of rows) {
      const k = String(r[dimensionId] ?? '—');
      map.set(k, (map.get(k) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name: name.slice(0, 32), count }))
      .sort((a, b) => Number(b.count) - Number(a.count))
      .slice(0, limit);
  }

  if (!dimensionId) {
    const point: AggPoint = { name: 'Toplam' };
    for (const m of measureIds) {
      const sum = rows.reduce((s, r) => s + num(r[m]), 0);
      point[m] = aggMode === 'avg' ? sum / Math.max(1, rows.length) : sum;
    }
    point.count = rows.length;
    return [point];
  }

  const map = new Map<string, { count: number; sums: Record<string, number> }>();
  for (const r of rows) {
    const k = String(r[dimensionId] ?? '—');
    let b = map.get(k);
    if (!b) {
      b = { count: 0, sums: {} };
      for (const m of measureIds) b.sums[m] = 0;
      map.set(k, b);
    }
    b.count += 1;
    for (const m of measureIds) b.sums[m] += num(r[m]);
  }

  const primary = measureIds[0];
  return Array.from(map.entries())
    .map(([name, b]) => {
      const point: AggPoint = { name: name.slice(0, 32), count: b.count };
      for (const m of measureIds) {
        point[m] = aggMode === 'avg' ? b.sums[m] / Math.max(1, b.count) : b.sums[m];
      }
      return point;
    })
    .sort((a, b) => Number(b[primary] || 0) - Number(a[primary] || 0))
    .slice(0, limit);
}

export type KpiTotal = {
  id: string;
  value: number;
  /** sum/avg: sayısal toplam; distinct: metin/kod için benzersiz adet; count: satır */
  mode: 'sum' | 'avg' | 'count' | 'distinct';
};

export function kpiTotals(
  rows: Record<string, unknown>[],
  measureIds: string[],
  aggMode: AggMode,
): KpiTotal[] {
  return measureIds.map((id) => {
    if (aggMode === 'count') return { id, value: rows.length, mode: 'count' };
    if (!isNumericMeasureCol(rows, id)) {
      const uniq = new Set(rows.map((r) => String(r[id] ?? ''))).size;
      return { id, value: uniq, mode: 'distinct' };
    }
    const sum = rows.reduce((s, r) => s + num(r[id]), 0);
    return {
      id,
      value: aggMode === 'avg' ? sum / Math.max(1, rows.length) : sum,
      mode: aggMode === 'avg' ? 'avg' : 'sum',
    };
  });
}

export const SELECTION_COLORS: Record<SelectionState, string> = {
  selected: 'bg-slate-800 text-white border-l-slate-800',
  possible: 'bg-white text-slate-800 border-l-transparent hover:bg-slate-50',
  alternative: 'bg-slate-50 text-slate-500 border-l-slate-200',
  excluded: 'bg-slate-100 text-slate-400 border-l-slate-200 opacity-70',
};
