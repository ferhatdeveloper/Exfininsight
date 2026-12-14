function clampFractionDigits(decimals: unknown, fallback = 2): number {
  const n = typeof decimals === 'number' ? decimals : Number(decimals);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.trunc(n);
  if (clamped < 0) return 0;
  if (clamped > 20) return 20;
  return clamped;
}

/** Float çöpünü kes (655.6684400000001 → 655.668) */
export function roundNumber(value: number, decimals: number = 2): number {
  if (!Number.isFinite(value)) return 0;
  const d = clampFractionDigits(decimals);
  const f = 10 ** d;
  return Math.round((value + Number.EPSILON) * f) / f;
}

/**
 * Format number with Turkish formatting (dot for thousands, comma for decimals)
 * @param value - Number to format
 * @param decimals - Number of decimal places (default: 2)
 * @param showDecimals - Force showing decimals (default: true)
 */
export const formatNumber = (
  value: number,
  decimals: number = 2,
  showDecimals: boolean = true,
): string => {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return '0';
  }

  const safeDecimals = clampFractionDigits(decimals);
  const rounded = roundNumber(Number(value), safeDecimals);

  const options: Intl.NumberFormatOptions = {
    minimumFractionDigits: showDecimals ? safeDecimals : 0,
    maximumFractionDigits: safeDecimals,
  };

  let formatted = rounded.toLocaleString('tr-TR', options);

  // Trailing ,00 / ,0 temizle (tam sayı görünümü)
  if (formatted.includes(',')) {
    formatted = formatted.replace(/,0+$/, '');
  }

  return formatted;
};

/**
 * Para / tutar gösterimi — TRY/₺/TL yazılmaz.
 * IQD/USD/EUR verilirse eklenir; aksi halde birimsiz sayı.
 */
export const formatCurrency = (
  value: number,
  currency: string = '',
  decimals: number = 2,
): string => {
  const formatted = formatNumber(value, decimals, true);
  const cur = String(currency || '').trim();
  if (!cur || /^(TRY|TL|₺)$/i.test(cur)) return formatted;
  return `${formatted} ${cur.toUpperCase()}`;
};

/**
 * Parse Turkish formatted string to number
 */
export const parseNumber = (value: string): number => {
  const normalized = value.replace(/\./g, '').replace(/,/g, '.');
  return parseFloat(normalized) || 0;
};
