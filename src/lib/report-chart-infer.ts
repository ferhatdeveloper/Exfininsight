/**
 * Satır verisinden grafik görünümü çıkarır — düz tablo yerine görsel öncelik.
 */

import { reportColumnLabel } from '@/lib/report-table-columns';

export type ChartKind = 'kpi' | 'bar' | 'hbar' | 'line' | 'pie' | 'area';

export type InferredChart = {
  kind: ChartKind;
  labelKey: string;
  valueKeys: string[];
  /** KPI: her sayısal kolon için değer */
  kpiItems?: { key: string; label: string; value: number }[];
  points: Record<string, string | number>[];
};

const LABEL_HINTS =
  /^(cari|stok|grup|ambar|ay|yil|yıl|name|ad|kod|eleman|marka|tur|tür|kategori|label)/i;
const SKIP_KEYS = /^(id|ref|logicalref|rn|row)/i;
const MONEY_HINTS = /(tutar|ciro|bakiye|borc|borç|alacak|kar|kâr|deger|değer|net|maliyet|fiyat)/i;

export function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function formatCompact(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${(v / 1_000_000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}M`;
  if (abs >= 1_000) return `${(v / 1_000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}K`;
  return v.toLocaleString('tr-TR', { maximumFractionDigits: 0 });
}

/** Para / tutar — tr-TR birimsiz (TRY/₺/TL yok; IQD/USD kolon adından gelir) */
export function formatMoney(v: number): string {
  if (!Number.isFinite(v)) return '0';
  const rounded = Math.round((v + Number.EPSILON) * 100) / 100;
  return rounded.toLocaleString('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function isNumericCol(rows: Record<string, unknown>[], key: string): boolean {
  let hits = 0;
  let checked = 0;
  for (const r of rows.slice(0, 40)) {
    const v = r[key];
    if (v == null || v === '') continue;
    checked++;
    if (typeof v === 'number' || (typeof v === 'string' && /^-?\d/.test(v.replace(/\s/g, '')))) {
      hits++;
    }
  }
  return checked > 0 && hits / checked >= 0.7;
}

function isLabelCol(rows: Record<string, unknown>[], key: string): boolean {
  if (SKIP_KEYS.test(key)) return false;
  if (isNumericCol(rows, key)) return false;
  return true;
}

function humanLabel(key: string, language = 'tr'): string {
  return reportColumnLabel(key, undefined, language);
}

/** Bilinen yönetici rapor id → tercih edilen grafik */
export function preferredKindForQuery(queryId: string): ChartKind | null {
  switch (queryId) {
    case 'logo-072':
    case 'logo-130':
    case 'logo-145':
      return 'kpi';
    case 'logo-073':
    case 'logo-131':
    case 'logo-137':
    case 'logo-144':
      return 'line';
    case 'logo-074':
    case 'logo-076':
    case 'logo-077':
    case 'logo-133':
    case 'logo-135':
    case 'logo-141':
    case 'logo-143':
      return 'hbar';
    case 'logo-075':
    case 'logo-078':
    case 'logo-132':
    case 'logo-134':
    case 'logo-136':
    case 'logo-138':
    case 'logo-139':
    case 'logo-140':
    case 'logo-142':
      return 'bar';
    default:
      return null;
  }
}

export function inferChartFromRows(
  rows: Record<string, unknown>[],
  opts?: { queryId?: string; limit?: number },
): InferredChart | null {
  if (!rows?.length) return null;
  const limit = opts?.limit ?? 12;
  const keys = Object.keys(rows[0] || {}).filter((k) => !SKIP_KEYS.test(k));
  if (!keys.length) return null;

  const numericKeys = keys.filter((k) => isNumericCol(rows, k));
  const labelKeys = keys.filter((k) => isLabelCol(rows, k));

  const preferred = opts?.queryId ? preferredKindForQuery(opts.queryId) : null;

  // Tek satır + çok sayısal → KPI kartları
  if (rows.length === 1 && numericKeys.length >= 2) {
    const kpiItems = numericKeys.map((key) => ({
      key,
      label: humanLabel(key),
      value: num(rows[0][key]),
    }));
    return {
      kind: 'kpi',
      labelKey: '',
      valueKeys: numericKeys,
      kpiItems,
      points: [],
    };
  }

  if (!numericKeys.length) return null;

  let labelKey =
    labelKeys.find((k) => LABEL_HINTS.test(k)) ||
    labelKeys.find((k) => /AY_ADI|AY|YIL|NAME|ADI|KODU|GRUP|AMBAR/i.test(k)) ||
    labelKeys[0] ||
    keys[0];

  // Aylık trend: YIL+AY varsa birleşik etiket
  const hasYil = keys.some((k) => /^YIL$/i.test(k));
  const hasAy = keys.some((k) => /^AY$/i.test(k) || /^AY_ADI$/i.test(k));
  if (hasYil && hasAy) {
    const ayKey = keys.find((k) => /^AY_ADI$/i.test(k)) || keys.find((k) => /^AY$/i.test(k))!;
    const yilKey = keys.find((k) => /^YIL$/i.test(k))!;
    const valueKey =
      numericKeys.find((k) => /NET_CIRO|CIRO|SATIS|KAR/i.test(k)) || numericKeys[0];
    const extra = numericKeys.filter((k) => k !== valueKey).slice(0, 2);
    const points = rows.slice(0, limit).map((r) => {
      const y = String(r[yilKey] ?? '');
      const a = String(r[ayKey] ?? '');
      const point: Record<string, string | number> = {
        name: `${a} ${y}`.trim() || '—',
        [valueKey]: num(r[valueKey]),
      };
      for (const ek of extra) point[ek] = num(r[ek]);
      return point;
    });
    return {
      kind: preferred === 'bar' ? 'bar' : 'line',
      labelKey: 'name',
      valueKeys: [valueKey, ...extra],
      points,
    };
  }

  // Değer kolonları: para birimi ipuçlu önce
  const moneyKeys = numericKeys.filter((k) => MONEY_HINTS.test(k));
  const valueKeys = (moneyKeys.length ? moneyKeys : numericKeys).slice(0, 2);
  const primary = valueKeys[0];

  // Sıralı al (büyükten küçüğe) — bar/hbar için
  const sorted = [...rows].sort((a, b) => num(b[primary]) - num(a[primary]));
  const slice = sorted.slice(0, limit);
  const points = slice.map((r) => {
    const point: Record<string, string | number> = {
      name: String(r[labelKey] ?? '—').slice(0, 28) || '—',
    };
    for (const vk of valueKeys) point[vk] = num(r[vk]);
    return point;
  });

  let kind: ChartKind = preferred || 'bar';
  if (!preferred) {
    if (slice.length <= 6 && valueKeys.length === 1) kind = 'pie';
    else if (slice.length > 8) kind = 'hbar';
    else kind = 'bar';
  }

  return {
    kind,
    labelKey: 'name',
    valueKeys,
    points,
  };
}

/**
 * Kategorik grafik paleti — dilimler / seriler birbirinden kolay ayırt edilir.
 * Tonlar birbirine yakın lacivert-gri değil; hue ayrımı yüksek.
 */
export const CHART_PALETTE = [
  '#1d4ed8', // mavi
  '#0d9488', // teal
  '#d97706', // amber
  '#dc2626', // kırmızı
  '#7c3aed', // mor
  '#059669', // yeşil
  '#db2777', // pembe
  '#0891b2', // cyan
  '#ca8a04', // sarı-olive
  '#4f46e5', // indigo
  '#ea580c', // turuncu
  '#64748b', // slate (yedek)
];
