/**
 * Ülke/bölge tercihi — KDV (VAT) rapor görünürlüğü.
 * Varsayılan: Irak (veya unset) → KDV gizli.
 * Türkiye seçilince KDV raporları açılır.
 */

export type TenantCountry = 'TR' | 'IQ';

export const TENANT_COUNTRY_STORAGE_KEY = 'exfin-tenant-country';
export const TENANT_COUNTRY_EVENT = 'exfin:tenant-country-changed';

/** Bilinen KDV / VAT rapor id’leri */
export const KDV_REPORT_IDS = new Set([
  'logo-102',
  'logo-103',
  'logo-127',
  'logo-128',
  'logo-129',
]);

const KDV_SHEET_RE = /^(sheet-kdv|chart-kdv|table-kdv)/i;
const KDV_CODE_RE = /(^L_KDV_|_KDV_|KDV_|_VAT$|^VAT_)/i;
/** Başlıkta KDV/VAT veya 191/391 */
const KDV_NAME_RE = /\b(kdv|vat)\b|191\s*\/\s*391/i;

export function normalizeTenantCountry(raw: unknown): TenantCountry {
  const s = String(raw || '')
    .trim()
    .toUpperCase();
  if (s === 'TR' || s === 'TURKIYE' || s === 'TÜRKIYE' || s === 'TURKEY' || s === 'TU') return 'TR';
  return 'IQ';
}

/** Okuma — localStorage yoksa / bozuksa Irak */
export function getTenantCountry(): TenantCountry {
  if (typeof window === 'undefined') return 'IQ';
  try {
    return normalizeTenantCountry(localStorage.getItem(TENANT_COUNTRY_STORAGE_KEY));
  } catch {
    return 'IQ';
  }
}

export function setTenantCountry(country: TenantCountry): void {
  if (typeof window === 'undefined') return;
  const next = normalizeTenantCountry(country);
  try {
    localStorage.setItem(TENANT_COUNTRY_STORAGE_KEY, next);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(TENANT_COUNTRY_EVENT, { detail: { country: next } }));
}

/** Türkiye dışındaki tüm değerlerde KDV gizli */
export function isKdvVisible(country?: TenantCountry | null): boolean {
  return normalizeTenantCountry(country ?? getTenantCountry()) === 'TR';
}

export function isKdvRelatedReport(item: {
  id?: string | null;
  code?: string | null;
  name?: string | null;
  description?: string | null;
  subtitle?: string | null;
  title?: string | null;
  queryId?: string | null;
  subcategory?: string | null;
}): boolean {
  const id = String(item.id || item.queryId || '').trim();
  const code = String(item.code || '').trim();
  const name = String(item.name || item.title || '').trim();
  const desc = String(item.description || item.subtitle || '').trim();
  const sub = String(item.subcategory || '').trim();

  if (id && KDV_REPORT_IDS.has(id)) return true;
  if (id && KDV_SHEET_RE.test(id)) return true;
  if (code && KDV_CODE_RE.test(code)) return true;
  // “KDV yok” / “no VAT” açıklamalı raporlar KDV paketi değil
  if (/kdv\s*yok|no\s*vat|without\s*vat/i.test(`${name} ${desc}`)) return false;
  if (KDV_NAME_RE.test(name)) return true;
  if (sub && /vergi|tax|vat/i.test(sub) && KDV_NAME_RE.test(`${name} ${desc}`)) return true;
  if (/\b(191|391)\b/.test(name) && /kdv|vat|vergi/i.test(`${name} ${desc}`)) return true;
  return false;
}

export function filterKdvReportsForCountry<T extends Parameters<typeof isKdvRelatedReport>[0]>(
  items: T[],
  country?: TenantCountry | null,
): T[] {
  if (isKdvVisible(country)) return items;
  return items.filter((item) => !isKdvRelatedReport(item));
}
