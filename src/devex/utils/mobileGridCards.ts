/**
 * Mobil rapor kartları — kolon önceliği ve alan limiti.
 * Önemli kimlik alanları önde; sayı/para sonda ve sağa hizalı.
 */

export type MobileCardFieldMeta = {
  type?: string;
  filterKind?: string;
  align?: 'left' | 'right' | 'center';
  format?: string;
};

const TITLE_RE = /(adi|adı|name|unvan|ünvan|title|aciklama|açıklama|customer|cari(?!_kod)|stok(?!_kod)|malzeme|kasa(?!_kod)|hesap(?!_kod))/i;
const CODE_RE = /(kodu|code|barcode|barkod)$/i;
const DATE_RE = /(tarih|date|gun|gün)/i;

/** Düşük skor = daha önde (kart başlığı / üst satırlar). */
export function mobileCardFieldRank(columnId: string, meta?: MobileCardFieldMeta): number {
  const id = String(columnId || '');
  if (TITLE_RE.test(id)) return 0;
  if (CODE_RE.test(id)) return 1;
  if (DATE_RE.test(id) || meta?.type === 'date' || meta?.filterKind === 'date') return 2;
  if (meta?.type === 'currency' || meta?.format === 'currency') return 10;
  if (meta?.type === 'number' || meta?.filterKind === 'number' || meta?.align === 'right') return 9;
  return 5;
}

export function isMobileNumericField(meta?: MobileCardFieldMeta): boolean {
  if (!meta) return false;
  return (
    meta.type === 'number' ||
    meta.type === 'currency' ||
    meta.filterKind === 'number' ||
    meta.format === 'currency' ||
    meta.format === 'number' ||
    meta.align === 'right'
  );
}

/** Kartta ilk N alan; geri kalanı “daha fazla” ile. */
export const MOBILE_CARD_VISIBLE_FIELDS = 6;
