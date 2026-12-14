import { formatNumber } from './formatNumber';

/** Yasaklı etiketler — UI’da gösterilmez */
const HIDDEN_CURRENCY = /^(TRY|TL|₺)$/i;

/**
 * Varsayılan defter para birimi — boş (birimsiz sayı).
 * IQD/USD yalnızca kolon adından veya açık parametreden gelir.
 */
export function getGlobalCurrency(): string {
  return '';
}

export function getFirmLedgerCurrency(
  _firm?: { ana_para_birimi?: string; raporlama_para_birimi?: string } | null,
  fallback?: string,
): string {
  return (
    _firm?.ana_para_birimi ||
    _firm?.raporlama_para_birimi ||
    fallback ||
    getGlobalCurrency()
  );
}

/** Kolon adından IQD / USD çıkar (gösterilebilir birimler) */
export function inferDisplayCurrencyFromColumn(columnId?: string | null): string | null {
  if (!columnId) return null;
  const s = String(columnId).toUpperCase();
  if (/\bIQD\b|_IQD$|IQD_/.test(s) || s.includes('IQD')) return 'IQD';
  if (/\bUSD\b|_USD$|USD_|\$/.test(s) || s.includes('USD')) return 'USD';
  if (/\bEUR\b|_EUR$|EUR_/.test(s) || s.includes('EUR')) return 'EUR';
  return null;
}

function isQtyLikeColumn(columnId?: string | null): boolean {
  if (!columnId) return false;
  return /(ton|qty|quantity|miktar|adet|count|onhand|on_hand)(_|$)/i.test(String(columnId));
}

/**
 * Defter tutarı — tr-TR sayı; TRY/₺/TL etiketi yok.
 * Yalnızca IQD/USD/EUR gibi açık birimler (kolon veya parametre) eklenir.
 */
export function formatLedgerAmount(
  value: number,
  currency?: string | null,
  columnId?: string | null,
): string {
  const decimals = isQtyLikeColumn(columnId) ? 3 : 2;
  const formatted = formatNumber(value, decimals, true);
  const fromCol = inferDisplayCurrencyFromColumn(columnId);
  const raw = (fromCol || currency || '').trim();
  if (!raw || HIDDEN_CURRENCY.test(raw)) return formatted;
  return `${formatted} ${raw.toUpperCase()}`;
}
