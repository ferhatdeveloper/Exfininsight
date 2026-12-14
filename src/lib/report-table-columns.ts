/**
 * Rapor satırlarından DevEx ReportColumnTable kolonları —
 * tip (para/sayı/tarih/metin), Türkçe başlık, genişlik, dip toplam.
 */

export type ReportTableCol = {
  key: string;
  header: string;
  type: 'text' | 'number' | 'date' | 'currency';
  align: 'left' | 'right' | 'center';
  size?: number;
  minSize?: number;
  maxSize?: number;
  footerSum?: boolean;
  defaultVisible?: boolean;
};

const MONEY_RE =
  /(tutar|ciro|bakiye|borc|borç|alacak|kar|kâr|deger|değer|net|maliyet|fiyat|price|amount|total|toplam|hedef|masraf|indirim|tahsilat|ödeme|odeme)/i;

const QTY_RE = /(miktar|adet|qty|quantity|onhand|stok(?!_)|cesidi|çeşidi|nokta|urun(?!_))/i;
/** Satır/adet sayacı — dip toplamda toplanmaz (yanlış 427K gibi şişer) */
const COUNT_RE = /(satir_sayisi|satır_sayisi|row_count|kayit_sayisi|kayıt_sayisi|fatura_adedi|fatura_sayisi|_count$|^count_)/i;

const RATIO_RE = /(oran|pct|percent|basari|başarı|%|rate)/i;

const DATE_RE = /(tarih|date|gun|gün)/i;

const SKIP_RE = /^(id|ref|logicalref|rn|row|_)/i;

/** Bilinen kolon → Türkçe başlık */
const LABEL_MAP: Record<string, string> = {
  PLASIYER: 'Plasiyer',
  PLASIYER_KODU: 'Plasiyer kodu',
  SATIS_ELEMANI: 'Satış elemanı',
  SATIS_ELEMANI_KODU: 'Satış elemanı kodu',
  STOK_KODU: 'Stok kodu',
  STOK_ADI: 'Stok adı',
  MALZEME_ADI: 'Malzeme',
  CARI_KODU: 'Cari kodu',
  CARI_ADI: 'Cari adı',
  BOLGE: 'Bölge',
  MARKA: 'Marka',
  AMBAR_ADI: 'Ambar',
  NET_CIRO: 'Net ciro',
  NET_MIKTAR: 'Net miktar',
  BRUT_KAR: 'Brüt kâr',
  FARKLI_NOKTA: 'Farklı nokta',
  FARKLI_URUN: 'Farklı ürün',
  TUTAR_HEDEFI: 'Tutar hedefi',
  GERCEK_MIKTAR: 'Gerçek miktar',
  GERCEK_TUTAR: 'Gerçek tutar',
  GERCEK_INDIRIM: 'Gerçek indirim',
  GERCEK_MASRAF: 'Gerçek masraf',
  BASARI_ORANI: 'Başarı oranı',
  KASA_ADI: 'Kasa adı',
  KASA_KODU: 'Kasa kodu',
  HAREKET_TURU: 'Hareket türü',
  ISLEM_TURU: 'İşlem türü',
  BORC: 'Borç',
  ALACAK: 'Alacak',
  BAKIYE: 'Bakiye',
  HESAP_KODU: 'Hesap kodu',
  HESAP_ADI: 'Hesap adı',
  SATIR_SAYISI: 'Satır sayısı',
  TARIH: 'Tarih',
  YIL: 'Yıl',
  AY: 'Ay',
  AY_ADI: 'Ay',
  AY_YIL: 'Ay / yıl',
  CEYREK: 'Çeyrek',
  CEYREK_ETIKET: 'Çeyrek',
  HAFTA: 'Hafta',
  DOVIZ: 'Döviz',
  DONEM_BASI_BAKIYE: 'Dönem başı',
  DONEM_ICI_BORC: 'Dönem içi borç',
  DONEM_ICI_ALACAK: 'Dönem içi alacak',
  DONEM_ICI_BAKIYE: 'Dönem içi bakiye',
  DONEM_SONU_BAKIYE: 'Dönem sonu',
  TOPLAM_SATIS: 'Toplam satış',
  KAR: 'Kâr',
  KAR_ORANI: 'Kâr oranı',
  CIKIS_MIKTARI: 'Çıkış miktarı',
  CIKIS_MALIYETI: 'Çıkış maliyeti',
  CIKIS_MAL_TUTARI: 'Çıkış tutarı',
  BIRIM_FIYAT: 'Birim fiyat',
  ACIKLAMA: 'Açıklama',
  CARI: 'Cari',
  BRANCH: 'Şube',
  SALESMAN: 'Plasiyer',
  CUSTOMER: 'Müşteri',
  CUSTOMER_CODE: 'Müşteri kodu',
  CREDIT_LIMIT: 'Kredi limiti',
  TOTAL_BALANCE: 'Toplam bakiye',
};

export function reportColumnLabel(key: string, overrides?: Record<string, string>): string {
  if (overrides?.[key]) return overrides[key];
  if (LABEL_MAP[key]) return LABEL_MAP[key];
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

function inferType(key: string, sample: unknown[]): ReportTableCol['type'] {
  if (DATE_RE.test(key) && !MONEY_RE.test(key)) return 'date';
  // Yıl / ay / hafta / çeyrek → sayı (para değil)
  if (/^(yil|yıl|ay|hafta|ceyrek|çeyrek)$/i.test(key) || key === 'CEYREK') return 'number';
  if (RATIO_RE.test(key)) return 'number';
  if (MONEY_RE.test(key)) return 'currency';
  if (QTY_RE.test(key)) return 'number';

  let numeric = 0;
  let dateish = 0;
  let checked = 0;
  for (const v of sample) {
    if (v == null || v === '') continue;
    checked++;
    if (v instanceof Date) {
      dateish++;
      continue;
    }
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) {
      dateish++;
      continue;
    }
    if (typeof v === 'number' || (typeof v === 'string' && /^-?\d/.test(v.replace(/\s/g, '')))) {
      numeric++;
    }
  }
  if (checked && dateish / checked >= 0.6) return 'date';
  if (checked && numeric / checked >= 0.75) {
    // Küçük tamsayı kodları (ay 1–12) para değil
    return 'number';
  }
  return 'text';
}

function colSize(type: ReportTableCol['type'], key: string): { size: number; minSize: number; maxSize?: number } {
  if (type === 'date') return { size: 110, minSize: 96, maxSize: 140 };
  if (type === 'currency') return { size: 128, minSize: 100, maxSize: 180 };
  if (type === 'number') {
    if (/^(yil|ay|hafta|ceyrek)/i.test(key)) return { size: 72, minSize: 56, maxSize: 96 };
    return { size: 110, minSize: 80, maxSize: 140 };
  }
  // Uzun metin: stok adı, açıklama, cari
  if (/(adi|adı|name|aciklama|açıklama|unvan)/i.test(key)) {
    return { size: 220, minSize: 140, maxSize: 420 };
  }
  if (/(kodu|code)$/i.test(key)) return { size: 120, minSize: 90, maxSize: 180 };
  return { size: 140, minSize: 100, maxSize: 280 };
}

/**
 * Satır dizisinden ReportColumnTable kolon tanımları.
 * `visibility` false olanlar atlanır; sıra `preferredOrder` ile başlar.
 */
export function buildReportTableColumns(
  rows: Record<string, unknown>[],
  opts?: {
    keys?: string[];
    visibility?: Record<string, boolean>;
    preferredOrder?: string[];
    maxVisible?: number;
    labelOverrides?: Record<string, string>;
    /** Görünürlük false olanları tamamen atlamak yerine defaultVisible=false bırak */
    keepHiddenKeys?: boolean;
  },
): ReportTableCol[] {
  if (!rows.length && !opts?.keys?.length) return [];

  const allKeys = (opts?.keys?.length ? opts.keys : Object.keys(rows[0] || {})).filter(
    (k) => !SKIP_RE.test(k),
  );

  const preferred = opts?.preferredOrder || [];
  const ordered = [
    ...preferred.filter((k) => allKeys.includes(k)),
    ...allKeys.filter((k) => !preferred.includes(k)),
  ];

  const sampleRows = rows.slice(0, 40);
  const cols: ReportTableCol[] = [];

  for (const key of ordered) {
    const hidden = opts?.visibility && opts.visibility[key] === false;
    if (hidden && !opts?.keepHiddenKeys) continue;
    const sample = sampleRows.map((r) => r[key]);
    const type = inferType(key, sample);
    const sizes = colSize(type, key);
    const isCount = COUNT_RE.test(key) || /sayisi$|sayısı$/i.test(key);
    const footerSum =
      !isCount &&
      (type === 'currency' ||
        (type === 'number' && MONEY_RE.test(key)) ||
        (type === 'number' && QTY_RE.test(key)));
    cols.push({
      key,
      header: reportColumnLabel(key, opts?.labelOverrides),
      type: isCount ? 'number' : type,
      align: type === 'text' || type === 'date' ? 'left' : 'right',
      ...sizes,
      footerSum,
      defaultVisible: !hidden,
    });
  }

  // Çok kolonlu raporlarda ilk N görünür (yüksek tut — menüden gizlenebilir)
  const maxVis = opts?.maxVisible ?? 32;
  if (cols.length > maxVis) {
    return cols.map((c, i) => ({
      ...c,
      defaultVisible: i < maxVis,
    }));
  }
  return cols;
}
