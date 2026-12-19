/**
 * Katalog çevirileri — rapor / panel / widget / mind sheet.
 * Anahtar yoksa TR kaynak metin (fallback) kullanılır.
 */
import type { Language } from './index';
import catalogTr from './locales/catalog/tr.json';
import catalogEn from './locales/catalog/en.json';
import catalogAr from './locales/catalog/ar.json';
import catalogKu from './locales/catalog/ku-sorani.json';
import { isShoutyLatinTitle, titleCaseTr } from '@/lib/title-case-tr';

const CATALOGS: Record<string, any> = {
  tr: catalogTr,
  en: catalogEn,
  ar: catalogAr,
  'ku-sorani': catalogKu,
};

function lookup(lang: string, parts: string[]): string | undefined {
  let cur: any = CATALOGS[lang] ?? CATALOGS.tr;
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[p];
  }
  return typeof cur === 'string' ? cur : undefined;
}

/** Dil → katalog yolu → yoksa fallback (genelde TR kaynak string). */
export function catalogText(
  language: Language | string,
  path: string[],
  fallback: string,
): string {
  return (
    lookup(language, path) ??
    lookup('tr', path) ??
    fallback
  );
}

function normalizeReportDisplayName(language: Language | string, name: string): string {
  const lang = String(language || 'tr');
  if (lang === 'tr' || lang.startsWith('tr')) {
    return titleCaseTr(name);
  }
  // Uzak havuz / katalogda kalan Latin ALL CAPS başlıkları düzelt
  if (isShoutyLatinTitle(name)) {
    return titleCaseTr(name);
  }
  return name;
}

export function reportName(language: Language | string, id: string, fallback: string): string {
  return normalizeReportDisplayName(
    language,
    catalogText(language, ['reports', id, 'name'], fallback),
  );
}

export function reportDescription(
  language: Language | string,
  id: string,
  fallback: string,
): string {
  return catalogText(language, ['reports', id, 'description'], fallback);
}

function trSlug(s: string): string {
  const map: Record<string, string> = {
    ç: 'c',
    ğ: 'g',
    ı: 'i',
    i: 'i',
    ö: 'o',
    ş: 's',
    ü: 'u',
    Ç: 'c',
    Ğ: 'g',
    İ: 'i',
    I: 'i',
    Ö: 'o',
    Ş: 's',
    Ü: 'u',
  };
  return s
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .toLowerCase();
}

export function reportCategoryName(
  language: Language | string,
  categoryIdOrName: string,
  fallback?: string,
): string {
  const fb = fallback ?? categoryIdOrName;
  const byId = lookup(language, ['logoCategories', categoryIdOrName]);
  if (byId) return byId;
  const slug = trSlug(categoryIdOrName);
  return (
    lookup(language, ['reportCategories', slug]) ??
    lookup('tr', ['logoCategories', categoryIdOrName]) ??
    lookup('tr', ['reportCategories', slug]) ??
    fb
  );
}

/** ERP grup kartı adı — özel paket (`__…__`) reports katalogundan, diğerleri kategori. */
export function erpGroupName(
  language: Language | string,
  groupKey: string,
  fallback: string,
): string {
  if (groupKey.startsWith('__')) {
    return reportName(language, groupKey, fallback);
  }
  return reportCategoryName(language, groupKey, fallback);
}

/** ERP grup kartı açıklaması — özel paket reports katalogundan. */
export function erpGroupDescription(
  language: Language | string,
  groupKey: string,
  fallback: string,
): string {
  if (groupKey.startsWith('__')) {
    return reportDescription(language, groupKey, fallback);
  }
  return fallback;
}

export function panelName(language: Language | string, id: string, fallback: string): string {
  return catalogText(language, ['panels', id, 'name'], fallback);
}

export function panelDescription(
  language: Language | string,
  id: string,
  fallback: string,
): string {
  return catalogText(language, ['panels', id, 'description'], fallback);
}

export function widgetTitle(language: Language | string, id: string, fallback: string): string {
  return catalogText(language, ['widgets', id], fallback);
}

export function templateName(language: Language | string, id: string, fallback: string): string {
  return catalogText(language, ['templates', id, 'name'], fallback);
}

export function templateDescription(
  language: Language | string,
  id: string,
  fallback: string,
): string {
  return catalogText(language, ['templates', id, 'description'], fallback);
}

export function templateChartTitle(
  language: Language | string,
  id: string,
  fallback: string,
): string {
  return catalogText(language, ['templateCharts', id], fallback);
}

function mindAppField(
  language: Language | string,
  id: string,
  field: 'name' | 'description',
  fallback: string,
): string {
  const fromLang =
    lookup(language, ['mindApps', id, field]) ??
    (field === 'name' ? lookup(language, ['mindApps', id]) : undefined);
  if (fromLang) return fromLang;
  const fromTr =
    lookup('tr', ['mindApps', id, field]) ??
    (field === 'name' ? lookup('tr', ['mindApps', id]) : undefined);
  return fromTr ?? fallback;
}

export function mindAppName(language: Language | string, id: string, fallback: string): string {
  return mindAppField(language, id, 'name', fallback);
}

export function mindAppDescription(
  language: Language | string,
  id: string,
  fallback: string,
): string {
  return mindAppField(language, id, 'description', fallback);
}

export function mindSheetName(language: Language | string, id: string, fallback: string): string {
  return catalogText(language, ['mindSheets', id, 'name'], fallback);
}

export function mindSheetSubtitle(
  language: Language | string,
  id: string,
  fallback: string,
): string {
  return catalogText(language, ['mindSheets', id, 'subtitle'], fallback);
}

/** SQL / rapor kolon başlığı — fields kataloğu (TR fallback). */
export function fieldLabel(
  language: Language | string,
  key: string,
  fallback?: string,
): string {
  const raw = String(key || '');
  const up = raw.toUpperCase();
  const fb =
    fallback ??
    raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();
  return (
    lookup(language, ['fields', up]) ??
    lookup(language, ['fields', raw]) ??
    lookup('tr', ['fields', up]) ??
    lookup('tr', ['fields', raw]) ??
    fb
  );
}
