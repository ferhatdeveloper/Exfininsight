// LOGO ERP - 160+ Standart Rapor Listesi
// Kaynak: http://docs.logo.com.tr/

export interface LOGOReport {
  id: string;
  code: string;
  name: string;
  category: string;
  subcategory?: string;
  table: string;
  description: string;
  sqlTemplate: string;
  /** API query pool parameters (firm_no, period, date_from, date_to, …) */
  parameters?: string[];
  /** Saha SQL’den yeni eklenen havuz sorgusu — UI’da Yeni ikonu */
  isNew?: boolean;
  /** Özel sheet layout (yaşlandırma / stok / kasa / finans / sales vb.) */
  sheetKind?:
    | 'aging'
    | 'inventory'
    | 'kasa'
    | 'kasa-ozet'
    | 'kasa-zaman'
    | 'kasa-iki-tarih'
    | 'finans-ozet'
    | 'finans-table'
    | 'finans-oran'
    | 'sales-region'
    | 'sales-detailed'
    | 'sales-salesman'
    | 'sales-ar-ap'
    | 'sales-region-usd'
    | 'tahsilat'
    | 'generic';
}

/** logo-063…071 saha; … logo-109 tahsilat; logo-110…126 eksik paket (A–D) */
export const NEW_POOL_REPORT_IDS = new Set([
  'logo-063',
  'logo-064',
  'logo-065',
  'logo-066',
  'logo-067',
  'logo-068',
  'logo-069',
  'logo-070',
  'logo-071',
  'logo-072',
  'logo-073',
  'logo-074',
  'logo-075',
  'logo-076',
  'logo-077',
  'logo-078',
  'logo-079',
  'logo-080',
  'logo-081',
  'logo-082',
  'logo-083',
  'logo-084',
  'logo-085',
  'logo-086',
  'logo-087',
  'logo-088',
  'logo-089',
  'logo-090',
  'logo-091',
  'logo-092',
  'logo-093',
  'logo-094',
  'logo-095',
  'logo-096',
  'logo-097',
  'logo-098',
  'logo-099',
  'logo-100',
  'logo-101',
  'logo-102',
  'logo-103',
  'logo-104',
  'logo-105',
  'logo-106',
  'logo-107',
  'logo-108',
  'logo-109',
  'logo-110',
  'logo-111',
  'logo-112',
  'logo-113',
  'logo-114',
  'logo-115',
  'logo-116',
  'logo-117',
  'logo-118',
  'logo-119',
  'logo-120',
  'logo-121',
  'logo-122',
  'logo-123',
  'logo-124',
  'logo-125',
  'logo-126',
  'logo-127',
  'logo-128',
  'logo-129',
  'logo-130',
  'logo-131',
  'logo-132',
  'logo-133',
  'logo-134',
  'logo-135',
  'logo-136',
  'logo-137',
  'logo-138',
  'logo-139',
  'logo-140',
  'logo-141',
  'logo-142',
  'logo-143',
  'logo-144',
  'logo-145',
]);

/** Operasyonel analiz paket (logo-051…062) */
export const ANALIZ_POOL_REPORT_IDS = new Set([
  'logo-051',
  'logo-052',
  'logo-053',
  'logo-054',
  'logo-055',
  'logo-056',
  'logo-057',
  'logo-058',
  'logo-059',
  'logo-060',
  'logo-061',
  'logo-062',
]);

/** Yöneticilere özel özet raporlar */
export const EXECUTIVE_POOL_REPORT_IDS = new Set([
  'logo-072',
  'logo-073',
  'logo-074',
  'logo-075',
  'logo-076',
  'logo-077',
  'logo-078',
  'logo-083',
  'logo-108',
  'logo-130',
  'logo-131',
  'logo-132',
  'logo-133',
  'logo-134',
  'logo-135',
  'logo-136',
  'logo-137',
  'logo-138',
  'logo-139',
  'logo-140',
  'logo-141',
  'logo-142',
  'logo-143',
  'logo-144',
  'logo-145',
]);

export function isNewPoolReport(id: string | undefined | null): boolean {
  if (!id) return false;
  return NEW_POOL_REPORT_IDS.has(id);
}

export function isExecutivePoolReport(id: string | undefined | null): boolean {
  if (!id) return false;
  return EXECUTIVE_POOL_REPORT_IDS.has(id);
}

export function isAnalizPoolReport(id: string | undefined | null): boolean {
  if (!id) return false;
  return ANALIZ_POOL_REPORT_IDS.has(id);
}

/** logo-040…050 — UI/kod metinlerinde yasaklı marka adını temizle */
const TPL_DISPLAY: Record<
  string,
  { code: string; name: string; subcategory?: string; description?: string }
> = {
  'logo-040': {
    code: 'L_TPL_CLIENT',
    name: 'Cari Kart (Şablon)',
    subcategory: 'Logo şablonları',
    description: 'Aktif cari kart özeti',
  },
  'logo-041': {
    code: 'L_TPL_PRODUCT',
    name: 'Ürün Kart (Şablon)',
    subcategory: 'Logo şablonları',
    description: 'Stok + birim + satış/alış fiyat',
  },
  'logo-042': {
    code: 'L_TPL_BARCODE',
    name: 'Barkod / Üretici Kod',
    subcategory: 'Logo şablonları',
    description: 'Stok kodu ve üretici/barkod alanı',
  },
  'logo-043': {
    code: 'L_TPL_ORDER_HEADER',
    name: 'Sipariş Başlık',
    subcategory: 'Logo şablonları',
    description: 'Sipariş fiş başlıkları (tarih aralığı)',
  },
  'logo-044': {
    code: 'L_TPL_ORDER_DETAIL',
    name: 'Sipariş Satır',
    subcategory: 'Logo şablonları',
    description: 'Sipariş satırları (tarih aralığı)',
  },
  'logo-045': {
    code: 'L_TPL_INVOICE_HEADER',
    name: 'Fatura Başlık',
    subcategory: 'Logo şablonları',
    description: 'Fatura başlık + cari (tarih aralığı)',
  },
  'logo-046': {
    code: 'L_TPL_INVOICE_DETAIL',
    name: 'Fatura Satır',
    subcategory: 'Logo şablonları',
    description: 'Fatura kalemleri (malzeme/hizmet)',
  },
  'logo-047': {
    code: 'L_TPL_WAYBILL_HEADER',
    name: 'İrsaliye / Stok Fiş Başlık',
    subcategory: 'Logo şablonları',
    description: 'İrsaliye / stok fiş başlık',
  },
  'logo-048': {
    code: 'L_TPL_WAYBILL_DETAIL',
    name: 'İrsaliye Satır',
    subcategory: 'Logo şablonları',
    description: 'Stok fiş satırları (malzeme)',
  },
  'logo-049': {
    code: 'L_TPL_PRCLIST',
    name: 'Fiyat Listesi',
    subcategory: 'Logo şablonları',
    description: 'Satış/alış fiyat listesi',
  },
  'logo-050': {
    code: 'L_TPL_OPEN_ORDERS',
    name: 'Açık / Bekleyen Siparişler',
    subcategory: 'Logo şablonları',
    description: 'Açık sipariş başlıkları',
  },
};

/** Havuz / API metninden yasaklı marka adını temizle */
export function sanitizePoolReportDisplay<T extends Partial<LOGOReport>>(report: T): T {
  const id = report.id || '';
  const tpl = TPL_DISPLAY[id];
  let next: T = { ...report };
  if (tpl) {
    next = {
      ...next,
      code: tpl.code,
      name: tpl.name,
      subcategory: tpl.subcategory ?? next.subcategory,
      description: tpl.description ?? next.description,
      category: next.category || 'Sipariş',
    };
  }
  const scrub = (s: string | undefined) =>
    s
      ? s
          .replace(/\bZEUS\b/gi, '')
          .replace(/\bEryaz\s+/gi, '')
          .replace(/\s{2,}/g, ' ')
          .replace(/\s+[—\-–]\s+/g, ' — ')
          .trim()
      : s;
  next.name = scrub(next.name) as T['name'];
  next.description = scrub(next.description) as T['description'];
  next.code = scrub(next.code)?.replace(/^L_?$/i, tpl?.code || next.code || '') as T['code'];
  if (next.code && /L_ZEUS_/i.test(String(next.code))) {
    next.code = String(next.code).replace(/L_ZEUS_/gi, 'L_TPL_') as T['code'];
  }
  if (next.subcategory && /zeus/i.test(String(next.subcategory))) {
    next.subcategory = 'Logo şablonları' as T['subcategory'];
  }
  return next;
}

export const LOGO_REPORTS: LOGOReport[] = [
  // ==================== CARİ HESAP (30+ Rapor) ====================
  {
    id: 'logo-001',
    code: 'L_CARI_001',
    name: 'Cari Hesap Listesi',
    category: 'Cari Hesap',
    subcategory: 'Temel Raporlar',
    table: 'LG_CLCARD',
    description: 'Tüm cari hesapların listesi',
    sqlTemplate: `SELECT 
      LOGICALREF, CODE, DEFINITION_, ADDR1, ADDR2, CITY, COUNTRY,
      TCKNO, TAXNR, TAXOFFICE, TEL1, TEL2, EMAIL
    FROM LG_{FirmNo}_{Period}_CLCARD
    WHERE ACTIVE = 0`
  },
  {
    id: 'logo-002',
    code: 'L_CARI_002',
    name: 'Cari Hesap Bakiyeleri',
    category: 'Cari Hesap',
    subcategory: 'Bakiye Raporları',
    table: 'LG_CLCARD',
    description: 'Cari hesapların borç/alacak bakiyeleri',
    sqlTemplate: `SELECT 
      C.CODE, C.DEFINITION_, 
      SUM(CASE WHEN CL.SIGN = 0 THEN CL.DEBIT ELSE 0 END) as TOPLAM_BORC,
      SUM(CASE WHEN CL.SIGN = 1 THEN CL.CREDIT ELSE 0 END) as TOPLAM_ALACAK,
      SUM(CL.DEBIT - CL.CREDIT) as BAKIYE
    FROM LG_{FirmNo}_{Period}_CLCARD C
    LEFT JOIN LG_{FirmNo}_{Period}_CLFLINE CL ON C.LOGICALREF = CL.CLIENTREF
    GROUP BY C.CODE, C.DEFINITION_`
  },
  {
    id: 'logo-003',
    code: 'L_CARI_003',
    name: 'Cari Hesap Hareketleri',
    category: 'Cari Hesap',
    subcategory: 'Hareket Raporları',
    table: 'LG_CLFLINE',
    description: 'Cari hesap detaylı hareketleri',
    sqlTemplate: `SELECT 
      CL.DATE_, C.CODE, C.DEFINITION_,
      CL.LINEEXP, CL.DEBIT, CL.CREDIT, CL.REPORTRATE,
      CL.TRCODE, CL.DOCODE
    FROM LG_{FirmNo}_{Period}_CLFLINE CL
    INNER JOIN LG_{FirmNo}_{Period}_CLCARD C ON CL.CLIENTREF = C.LOGICALREF
    WHERE CL.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY CL.DATE_`
  },
  {
    id: 'logo-004',
    code: 'L_CARI_004',
    name: 'Cari Yaşlandırma Raporu',
    category: 'Cari Hesap',
    subcategory: 'Analiz Raporları',
    table: 'LG_CLFLINE',
    description: 'Vade bazlı cari yaşlandırma analizi',
    sqlTemplate: `SELECT 
      C.CODE, C.DEFINITION_,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) <= 30 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_0_30,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) BETWEEN 31 AND 60 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_31_60,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) BETWEEN 61 AND 90 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_61_90,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) > 90 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_90_UZERI
    FROM LG_{FirmNo}_{Period}_CLCARD C
    LEFT JOIN LG_{FirmNo}_{Period}_CLFLINE CL ON C.LOGICALREF = CL.CLIENTREF
    GROUP BY C.CODE, C.DEFINITION_`
  },
  {
    id: 'logo-005',
    code: 'L_CARI_005',
    name: 'Cari Risk Analizi',
    category: 'Cari Hesap',
    subcategory: 'Analiz Raporları',
    table: 'LG_CLCARD',
    description: 'Cari hesap risk limitleri (DBSLIMIT1) ve kullanım oranları',
    sqlTemplate: `SELECT 
      CODE, DEFINITION_, DBSLIMIT1 AS RISK_LIMITI,
      (SELECT SUM(CASE WHEN SIGN=0 THEN AMOUNT ELSE -AMOUNT END) FROM LG_{FirmNo}_{Period}_CLFLINE WHERE CLIENTREF = C.LOGICALREF) as BAKIYE,
      DBSLIMIT1 - (SELECT SUM(CASE WHEN SIGN=0 THEN AMOUNT ELSE -AMOUNT END) FROM LG_{FirmNo}_{Period}_CLFLINE WHERE CLIENTREF = C.LOGICALREF) as KALAN_LIMIT
    FROM LG_{FirmNo}_CLCARD C
    WHERE DBSLIMIT1 > 0`
  },

  // ==================== STOK YÖNETİMİ (40+ Rapor) ====================
  {
    id: 'logo-006',
    code: 'L_STOK_001',
    name: 'Stok Kartları Listesi',
    category: 'Stok Yönetimi',
    subcategory: 'Temel Raporlar',
    table: 'LG_ITEMS',
    description: 'Tüm stok kartlarının listesi',
    sqlTemplate: `SELECT 
      CODE, NAME, SPECODE, SPECODE2, STGRPCODE,
      UNITSETREF, PURCHUNITSETREF, SALESUNITSETREF,
      VAT, PRODUCERCODE, GTIPCODE, ACTIVE
    FROM LG_{FirmNo}_ITEMS
    WHERE CARDTYPE IN (1, 2, 3, 4, 10, 11, 12, 13)`
  },
  {
    id: 'logo-007',
    code: 'L_STOK_002',
    name: 'Ambar Bazlı Stok Miktarları',
    category: 'Stok Yönetimi',
    subcategory: 'Miktar Raporları',
    table: 'LV_STINVTOT',
    description: 'Ambar bazında stok miktarları',
    sqlTemplate: `SELECT 
      I.CODE as STOK_KODU, I.NAME as STOK_ADI,
      W.NR as AMBAR_NO, W.NAME as AMBAR_ADI,
      S.ONHAND as ELDEKI_MIKTAR,
      S.RESERVED as REZERVE,
      S.ONHAND - S.RESERVED as KULLANILABILIR
    FROM LV_{FirmNo}_{Period}_STINVTOT S
    INNER JOIN LG_{FirmNo}_ITEMS I ON S.STOCKREF = I.LOGICALREF
    INNER JOIN L_CAPIWHOUSE W ON S.INVENNO = W.NR AND W.FIRMNR = {FirmNo}
    WHERE S.ONHAND > 0`
  },
  {
    id: 'logo-008',
    code: 'L_STOK_003',
    name: 'Stok Giriş-Çıkış Hareketleri',
    category: 'Stok Yönetimi',
    subcategory: 'Hareket Raporları',
    table: 'LG_STLINE',
    description: 'Detaylı stok giriş-çıkış hareketleri',
    sqlTemplate: `SELECT 
      ST.DATE_, I.CODE, I.NAME,
      ST.TRCODE, ST.IOCODE,
      CASE WHEN ST.IOCODE = 1 THEN ST.AMOUNT ELSE 0 END as GIRIS,
      CASE WHEN ST.IOCODE = 2 THEN ST.AMOUNT ELSE 0 END as CIKIS,
      ST.PRICE, ST.TOTAL, ST.LINEEXP
    FROM LG_{FirmNo}_{Period}_STLINE ST
    INNER JOIN LG_{FirmNo}_ITEMS I ON ST.STOCKREF = I.LOGICALREF
    WHERE ST.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY ST.DATE_`
  },
  {
    id: 'logo-009',
    code: 'L_STOK_004',
    name: 'Kritik Stok Seviyeleri',
    category: 'Stok Yönetimi',
    subcategory: 'Analiz Raporları',
    table: 'LV_STINVTOT',
    description: 'Minimum seviyenin altındaki stoklar',
    sqlTemplate: `SELECT 
      I.CODE, I.NAME,
      S.ONHAND as ELDEKI,
      I.MINLEVEL as MINIMUM_SEVIYE,
      I.MINLEVEL - S.ONHAND as EKSIK_MIKTAR
    FROM LV_{FirmNo}_{Period}_STINVTOT S
    INNER JOIN LG_{FirmNo}_ITEMS I ON S.STOCKREF = I.LOGICALREF
    WHERE S.ONHAND < I.MINLEVEL AND I.MINLEVEL > 0`
  },
  {
    id: 'logo-010',
    code: 'L_STOK_005',
    name: 'Stok Devir Hızı',
    category: 'Stok Yönetimi',
    subcategory: 'Analiz Raporları',
    table: 'LG_STLINE',
    description: 'Stok devir hızı analizi',
    sqlTemplate: `SELECT 
      I.CODE, I.NAME,
      SUM(CASE WHEN ST.IOCODE = 2 THEN ST.AMOUNT ELSE 0 END) as TOPLAM_CIKIS,
      AVG(S.ONHAND) as ORTALAMA_STOK,
      CASE WHEN AVG(S.ONHAND) > 0 
        THEN SUM(CASE WHEN ST.IOCODE = 2 THEN ST.AMOUNT ELSE 0 END) / AVG(S.ONHAND)
        ELSE 0 END as DEVIR_HIZI
    FROM LG_{FirmNo}_ITEMS I
    LEFT JOIN LG_{FirmNo}_{Period}_STLINE ST ON I.LOGICALREF = ST.STOCKREF
    LEFT JOIN LV_{FirmNo}_{Period}_STINVTOT S ON I.LOGICALREF = S.STOCKREF
    WHERE ST.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY I.CODE, I.NAME`
  },

  // ==================== SATIŞ (30+ Rapor) ====================
  {
    id: 'logo-011',
    code: 'L_SATIS_001',
    name: 'Satış Faturaları',
    category: 'Satış',
    subcategory: 'Fatura Raporları',
    table: 'LG_INVOICE',
    description: 'Satış faturalarının listesi',
    sqlTemplate: `SELECT 
      I.FICHENO, I.DATE_, I.TIME_, C.DEFINITION_ as CARI_ADI,
      I.GENEXP1, I.NETTOTAL, I.GROSSTOTAL, I.DISTDISC, I.DISTEXP
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_{Period}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (7, 8, 9) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY I.DATE_ DESC`
  },
  {
    id: 'logo-012',
    code: 'L_SATIS_002',
    name: 'Satış Fatura Detayları',
    category: 'Satış',
    subcategory: 'Fatura Raporları',
    table: 'LG_STLINE',
    description: 'Satış fatura kalemlerinin detayları',
    sqlTemplate: `SELECT 
      ST.DATE_, ST.FICHENO, C.DEFINITION_ as CARI_ADI,
      I.CODE as STOK_KODU, I.NAME as STOK_ADI,
      ST.AMOUNT, ST.PRICE, ST.TOTAL, ST.VAT, ST.VATMATRAH
    FROM LG_{FirmNo}_{Period}_STLINE ST
    INNER JOIN LG_{FirmNo}_ITEMS I ON ST.STOCKREF = I.LOGICALREF
    INNER JOIN LG_{FirmNo}_{Period}_CLCARD C ON ST.CLIENTREF = C.LOGICALREF
    WHERE ST.TRCODE IN (7, 8) AND ST.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY ST.DATE_`
  },
  {
    id: 'logo-013',
    code: 'L_SATIS_003',
    name: 'Cari Bazlı Satış Analizi',
    category: 'Satış',
    subcategory: 'Analiz Raporları',
    table: 'LG_INVOICE',
    description: 'Cari hesap bazında satış analizleri',
    sqlTemplate: `SELECT 
      C.CODE, C.DEFINITION_,
      COUNT(I.LOGICALREF) as FATURA_ADEDI,
      SUM(I.NETTOTAL) as TOPLAM_SATIS,
      AVG(I.NETTOTAL) as ORTALAMA_FATURA
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_{Period}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (7, 8, 9) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY C.CODE, C.DEFINITION_
    ORDER BY TOPLAM_SATIS DESC`
  },
  {
    id: 'logo-014',
    code: 'L_SATIS_004',
    name: 'Ürün Bazlı Satış Analizi',
    category: 'Satış',
    subcategory: 'Analiz Raporları',
    table: 'LG_STLINE',
    description: 'Ürün bazında satış analizleri',
    sqlTemplate: `SELECT 
      I.CODE, I.NAME,
      SUM(ST.AMOUNT) as TOPLAM_MIKTAR,
      SUM(ST.TOTAL) as TOPLAM_TUTAR,
      AVG(ST.PRICE) as ORTALAMA_FIYAT,
      COUNT(DISTINCT ST.CLIENTREF) as MUSTERI_SAYISI
    FROM LG_{FirmNo}_{Period}_STLINE ST
    INNER JOIN LG_{FirmNo}_ITEMS I ON ST.STOCKREF = I.LOGICALREF
    WHERE ST.TRCODE IN (7, 8) AND ST.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY I.CODE, I.NAME
    ORDER BY TOPLAM_TUTAR DESC`
  },
  {
    id: 'logo-015',
    code: 'L_SATIS_005',
    name: 'Aylık Satış Trendi',
    category: 'Satış',
    subcategory: 'Trend Raporları',
    table: 'LG_INVOICE',
    description: 'Aylık satış trend analizi',
    sqlTemplate: `SELECT 
      YEAR(DATE_) as YIL,
      MONTH(DATE_) as AY,
      COUNT(LOGICALREF) as FATURA_ADEDI,
      SUM(NETTOTAL) as TOPLAM_SATIS,
      AVG(NETTOTAL) as ORTALAMA_FATURA
    FROM LG_{FirmNo}_{Period}_INVOICE
    WHERE TRCODE IN (7, 8, 9) AND DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY YEAR(DATE_), MONTH(DATE_)
    ORDER BY YIL, AY`
  },

  // ==================== SATIN ALMA (20+ Rapor) ====================
  {
    id: 'logo-016',
    code: 'L_ALIM_001',
    name: 'Alış Faturaları',
    category: 'Satın Alma',
    subcategory: 'Fatura Raporları',
    table: 'LG_INVOICE',
    description: 'Alış faturalarının listesi',
    sqlTemplate: `SELECT 
      I.FICHENO, I.DATE_, C.DEFINITION_ as TEDARIKCI,
      I.GENEXP1, I.NETTOTAL, I.GROSSTOTAL
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_{Period}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (1, 2, 3) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY I.DATE_ DESC`
  },
  {
    id: 'logo-017',
    code: 'L_ALIM_002',
    name: 'Tedarikçi Bazlı Alım Analizi',
    category: 'Satın Alma',
    subcategory: 'Analiz Raporları',
    table: 'LG_INVOICE',
    description: 'Tedarikçi bazında alım analizleri',
    sqlTemplate: `SELECT 
      C.CODE, C.DEFINITION_,
      COUNT(I.LOGICALREF) as FATURA_ADEDI,
      SUM(I.NETTOTAL) as TOPLAM_ALIM,
      AVG(I.NETTOTAL) as ORTALAMA_FATURA
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_{Period}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (1, 2, 3) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY C.CODE, C.DEFINITION_
    ORDER BY TOPLAM_ALIM DESC`
  },

  // ==================== KASA/BANKA (20+ Rapor) ====================
  {
    id: 'logo-018',
    code: 'L_KASA_001',
    name: 'Kasa Hareketleri',
    category: 'Kasa/Banka',
    subcategory: 'Kasa Raporları',
    table: 'LG_CSROLL',
    description: 'Kasa giriş-çıkış hareketleri',
    sqlTemplate: `SELECT 
      CS.DATE_, CS.FICHENO, C.DEFINITION_ as CARI,
      CS.LINEEXP, CS.DEBIT, CS.CREDIT
    FROM LG_{FirmNo}_{Period}_CSROLL CS
    LEFT JOIN LG_{FirmNo}_{Period}_CLCARD C ON CS.CLIENTREF = C.LOGICALREF
    WHERE CS.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY CS.DATE_`
  },
  {
    id: 'logo-019',
    code: 'L_BANKA_001',
    name: 'Banka Hareketleri',
    category: 'Kasa/Banka',
    subcategory: 'Banka Raporları',
    table: 'LG_BNFLINE',
    description: 'Banka hesap hareketleri',
    sqlTemplate: `SELECT 
      BN.DATE_, BN.FICHENO, BA.DEFINITION_ as BANKA,
      C.DEFINITION_ as CARI, BN.LINEEXP,
      BN.DEBIT, BN.CREDIT
    FROM LG_{FirmNo}_{Period}_BNFLINE BN
    INNER JOIN LG_{FirmNo}_{Period}_BNCARD BA ON BN.BANKACCREF = BA.LOGICALREF
    LEFT JOIN LG_{FirmNo}_{Period}_CLCARD C ON BN.CLIENTREF = C.LOGICALREF
    WHERE BN.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY BN.DATE_`
  },
  {
    id: 'logo-020',
    code: 'L_KASA_002',
    name: 'Kasa/Banka Bakiyeleri',
    category: 'Kasa/Banka',
    subcategory: 'Bakiye Raporları',
    table: 'LG_BNCARD',
    description: 'Kasa ve banka hesap bakiyeleri',
    sqlTemplate: `SELECT
      BACC.CODE,
      BACC.DEFINITION_,
      ISNULL(NULLIF(LTRIM(RTRIM(CL.CURCODE)), N''),
        CASE WHEN ISNULL(BACC.CURRENCY, 0) = 0 THEN N'IQD' ELSE CAST(BACC.CURRENCY AS NVARCHAR(10)) END
      ) AS DOVIZ,
      ISNULL(SUM(
        CASE WHEN BNL.SIGN = 0 THEN ISNULL(BNL.AMOUNT, 0) ELSE -ISNULL(BNL.AMOUNT, 0) END
      ), 0) AS BAKIYE
    FROM LG_{FirmNo}_BANKACC BACC WITH (NOLOCK)
    LEFT JOIN L_CURRENCYLIST CL WITH (NOLOCK)
      ON CL.CURTYPE = BACC.CURRENCY AND CL.FIRMNR = CAST('{FirmNo}' AS INT)
    LEFT JOIN LG_{FirmNo}_{Period}_BNFLINE BNL WITH (NOLOCK) ON BNL.BNACCREF = BACC.LOGICALREF
    GROUP BY BACC.CODE, BACC.DEFINITION_, BACC.CURRENCY, CL.CURCODE
    ORDER BY BACC.CODE`
  },

  // ==================== ÜRETİM (15+ Rapor) ====================
  {
    id: 'logo-021',
    code: 'L_URETIM_001',
    name: 'Üretim Emirleri',
    category: 'Üretim',
    subcategory: 'Emir Raporları',
    table: 'LG_WORKORD',
    description: 'Üretim emirlerinin listesi',
    sqlTemplate: `SELECT 
      WO.FICHENO, WO.DATE_, I.CODE, I.NAME,
      WO.PLNAMOUNT, WO.ACTAMOUNT, WO.WOSTATUS
    FROM LG_{FirmNo}_{Period}_WORKORD WO
    INNER JOIN LG_{FirmNo}_ITEMS I ON WO.ITEMREF = I.LOGICALREF
    WHERE WO.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY WO.DATE_ DESC`
  },

  // ==================== ANALİZ (logo-051…062) ====================
  {
    id: 'logo-051',
    code: 'L_ANL_TOP_SATIS_STOK',
    name: 'En Çok Satılan Stoklar',
    category: 'Stok Yönetimi',
    subcategory: 'Analiz',
    table: 'LG_STLINE',
    description: 'EncokSatilanStok — dönem satış miktar/tutar sıralaması',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-052',
    code: 'L_ANL_TOP_ALIS_STOK',
    name: 'En Çok Alınan Stoklar',
    category: 'Stok Yönetimi',
    subcategory: 'Analiz',
    table: 'LG_STLINE',
    description: 'EncokAlinanStok — dönem alış miktar/tutar sıralaması',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-053',
    code: 'L_ANL_TOP_SATIS_CARI',
    name: 'En Çok Satış Yapılan Cariler',
    category: 'Satış',
    subcategory: 'Analiz',
    table: 'LG_INVOICE',
    description: 'EncokSatisYapilanCari — cari bazlı satış toplamı',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-054',
    code: 'L_ANL_TOP_ALIM_CARI',
    name: 'En Çok Alım Yapılan Cariler',
    category: 'Satın Alma',
    subcategory: 'Analiz',
    table: 'LG_INVOICE',
    description: 'EncokAlimYapilanCari — tedarikçi bazlı alış toplamı',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-055',
    code: 'L_ANL_HAREKETSIZ_CARI',
    name: 'Hareket Görmeyen Cariler',
    category: 'Cari Hesap',
    subcategory: 'Analiz',
    table: 'LG_CLCARD',
    description: 'HareketGormeyenCariler — tarih aralığında CLFLINE olmayan aktif cariler',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-056',
    code: 'L_ANL_HAREKETSIZ_STOK',
    name: 'Hareket Görmeyen Stoklar',
    category: 'Stok Yönetimi',
    subcategory: 'Analiz',
    table: 'LG_ITEMS',
    description: 'HareketGormeyenStoklar — tarih aralığında STLINE olmayan aktif stoklar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-057',
    code: 'L_ANL_HIZMET_FATURA',
    name: 'Hizmet Fatura Listesi',
    category: 'Satış',
    subcategory: 'Analiz',
    table: 'LG_STLINE',
    description: 'HizmetFaturaListesi — LINETYPE=4 hizmet satırlı faturalar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-058',
    code: 'L_ANL_STOKLU_CARI_EKSTRE',
    name: 'Stoklu Cari Ekstre',
    category: 'Cari Hesap',
    subcategory: 'Analiz',
    table: 'LG_CLFLINE',
    description: 'StokluCariExtre — cari hareket + bağlı stok satırı (varsa)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-059',
    code: 'L_ANL_GENEL_ANALIZ',
    name: 'Genel Analiz (Aylık Alış/Satış)',
    category: 'Satış',
    subcategory: 'Analiz',
    table: 'LG_INVOICE',
    description: 'GenelAnaliz — ay bazlı alış/satış/iade net toplamları (XML etiketleri)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-060',
    code: 'L_ANL_TAHSILAT_LISTE',
    name: 'Tahsilat Listesi',
    category: 'Finans',
    subcategory: 'Analiz',
    table: 'LG_CLFLINE',
    description: 'CLFLINE tahsilat — cari · plasiyer · lokasyon · IQD/USD',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-061',
    code: 'L_ANL_SATICI_GUNLUK',
    name: 'Satıcı Günlük Satış Raporu',
    category: 'Satış',
    subcategory: 'Analiz',
    table: 'LG_INVOICE',
    description: 'SaticiGunlukRapor — satıcı bazlı günlük fatura özeti',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },
  {
    id: 'logo-062',
    code: 'L_ANL_FIS_MALIYET',
    name: 'Fiş Maliyet Özeti',
    category: 'Stok Yönetimi',
    subcategory: 'Analiz',
    table: 'LG_STLINE',
    description: 'FisMaliyet — stok fiş/satır maliyet (PRICE*AMOUNT) özeti; tam maliyet motoru değil',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
  },

  // ==================== YENİ SAHA RAPORLARI (logo-063…071) ====================
  {
    id: 'logo-063',
    code: 'L_SAT_AYLIK_CARI',
    name: 'Cari Bazlı Aylık Satış Satırları',
    category: 'Satış',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Cari, stok, satış elemanı ve ay bazında satış/iade satırları',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-064',
    code: 'L_SAT_AYLIK_KAR',
    name: 'Aylık Satış Ve Kâr Satırları',
    category: 'Satış',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Satış/iade satırlarında net tutar, maliyet ve kâr',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-065',
    code: 'L_ALINAN_HIZMET_DETAY',
    name: 'Alınan Hizmet Fatura Detayı',
    category: 'Satın Alma',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Alınan hizmet fatura satırları — cari, proje, muhasebe, ambar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-066',
    code: 'L_AMBAR_STOK_DEGER',
    name: 'Ambar Stok Miktar Ve Değer',
    category: 'Stok Yönetimi',
    subcategory: 'Yeni',
    table: 'LV_STINVTOT',
    description: 'Ambar bazında eldeki miktar, ortalama ve toplam değer',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-067',
    code: 'L_SAT_CARI_HAREKET',
    name: 'Cari Bazlı Satış Hareketleri',
    category: 'Satış',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Cari + stok + ambar + satış elemanı bazında satış özeti',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-068',
    code: 'L_AMBAR_TRANSFER',
    name: 'Ambarlar Arası Transfer Hareketleri',
    category: 'Stok Yönetimi',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Ambar transfer fişleri — çıkış/giriş ambar ve miktar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-069',
    code: 'L_SATIS_ELEMANI_TAHSILAT',
    name: 'Satış Elemanı Tahsilat Durumu',
    category: 'Satış',
    subcategory: 'Yeni',
    table: 'LG_CLFLINE',
    description: 'Satış elemanı bazında son fatura, son tahsilat ve toplam borç',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-070',
    code: 'L_CARI_SON_DURUM',
    name: 'Cari Son Durum Özeti',
    category: 'Cari Hesap',
    subcategory: 'Yeni',
    table: 'LG_CLFLINE',
    description: 'Son hareket, son satış faturası, son tahsilat ve dönem bakiyesi',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-071',
    code: 'L_CARI_MUHASEBE_BAKIYE',
    name: 'Cari Ve Muhasebe Bakiye Karşılaştırması',
    category: 'Muhasebe',
    subcategory: 'Yeni',
    table: 'LG_CLCARD',
    description: 'Cari borç/alacak ile bağlı muhasebe hesabı bakiyesini karşılaştırır',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  // ==================== YÖNETİCİLERE ÖZEL (logo-072…078) ====================
  {
    id: 'logo-072',
    code: 'L_YON_KPI_OZET',
    name: 'Yönetici Dönem KPI Özeti',
    category: 'Yönetici',
    subcategory: 'Özet',
    table: 'LG_STLINE',
    description: 'Satış, iade, net ciro, tahmini kâr ve açık alacak — tek satır özet',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-073',
    code: 'L_YON_AYLIK_SATIS',
    name: 'Yönetici Aylık Satış Ve Kâr',
    category: 'Yönetici',
    subcategory: 'Trend',
    table: 'LG_STLINE',
    description: 'Ay bazında net ciro, iade ve tahmini kâr',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-074',
    code: 'L_YON_TOP_CARI',
    name: 'Yönetici Top Cari Satış',
    category: 'Yönetici',
    subcategory: 'Satış',
    table: 'LG_STLINE',
    description: 'Net ciroya göre en yüksek 50 cari',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-075',
    code: 'L_YON_TOP_STOK_GRUP',
    name: 'Yönetici Stok Grup Satış',
    category: 'Yönetici',
    subcategory: 'Satış',
    table: 'LG_STLINE',
    description: 'Stok grubu bazında net ciro ve kâr',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-076',
    code: 'L_YON_SATIS_ELEMANI',
    name: 'Yönetici Satış Elemanı Performans',
    category: 'Yönetici',
    subcategory: 'Satış',
    table: 'LG_STLINE',
    description: 'Satış elemanı bazında net ciro, iade ve fatura adedi',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-077',
    code: 'L_YON_ALACAK_OZET',
    name: 'Yönetici Açık Alacak Özeti',
    category: 'Yönetici',
    subcategory: 'Finans',
    table: 'LG_CLFLINE',
    description: 'Pozitif bakiyeli cariler — en yüksek alacaklar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-078',
    code: 'L_YON_STOK_DEGER',
    name: 'Yönetici Ambar Stok Değeri',
    category: 'Yönetici',
    subcategory: 'Stok',
    table: 'LV_STINVTOT',
    description: 'Ambar bazında eldeki miktar ve stok değeri',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },

  // ==================== MUHASEBE STANDART (logo-079…086) ====================
  {
    id: 'logo-079',
    code: 'L_MUH_MIZAN',
    name: 'Mizan (Hesap Bakiyeleri)',
    category: 'Muhasebe',
    subcategory: 'Mizan',
    table: 'LG_EMFLINE',
    description: 'Hesap kodu bazında borç/alacak ve bakiye (EMFLINE DEBIT/CREDIT)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-080',
    code: 'L_MUH_BILANCO',
    name: 'Bilanço Özeti (Hesap Sınıfı)',
    category: 'Muhasebe',
    subcategory: 'Finansal Tablolar',
    table: 'LG_EMFLINE',
    description: '1–5 sınıf hesaplar — varlık / kaynak özeti',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-081',
    code: 'L_MUH_GELIR_TABLOSU',
    name: 'Gelir Tablosu Özeti',
    category: 'Muhasebe',
    subcategory: 'Finansal Tablolar',
    table: 'LG_EMFLINE',
    description: '6–7 sınıf gelir/gider hesap özeti',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-082',
    code: 'L_MUH_HESAP_BAKIYE',
    name: 'Muhasebe Hesap Bakiyeleri',
    category: 'Muhasebe',
    subcategory: 'Standart',
    table: 'LG_EMUHACC',
    description: 'Hesap planı + dönem borç/alacak/bakiye',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-083',
    code: 'L_YON_DONEM_KARSILASTIR',
    name: 'Dönem Karşılaştırma (Aylık Satış)',
    category: 'Yönetici',
    subcategory: 'Trend',
    table: 'LG_STLINE',
    description: 'Ay bazında net ciro — dönem karşılaştırma',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-084',
    code: 'L_KASA_BAKIYE',
    name: 'Kasa Bakiyeleri',
    category: 'Kasa/Banka',
    subcategory: 'Kasa Raporları',
    table: 'LG_KSLINES',
    description: 'Kasa kartı bazında SIGN/AMOUNT bakiyesi',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-085',
    code: 'L_CEK_VADE',
    name: 'Çek/Senet Vade Yaşlandırma',
    category: 'Kasa/Banka',
    subcategory: 'Çek/Senet',
    table: 'LG_CSCARD',
    description: 'Portföy çek/senet — vade dilimleri',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-086',
    code: 'L_BANKA_BAKIYE_SIGN',
    name: 'Banka Bakiyeleri (SIGN/AMOUNT)',
    category: 'Kasa/Banka',
    subcategory: 'Banka Raporları',
    table: 'LG_BNFLINE',
    description: 'Banka hesap bakiyeleri — BNFLINE SIGN/AMOUNT şeması',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-087',
    code: 'L_MIND_AGING',
    name: 'Borç Yaşlandırma (Mind Aging)',
    category: 'Cari Hesap',
    subcategory: 'Mind Insight',
    table: 'LG_CLFLINE',
    description:
      'Mind Aging Report — Customer/Branch/Salesman + TODAY…31-45 gün bucket’ları (IQD)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-088',
    code: 'L_MIND_INVENTORY',
    name: 'Inventory Report (Mind)',
    category: 'Malzeme Yönetimi',
    subcategory: 'Mind Insight',
    table: 'LV_STINVTOT',
    description:
      'Mind INVENTORY — LOCATION × ton, ambar özet, ürün pivot (SPECODE2/3/5); TON≈ONHAND/1000',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },

  // ==================== SAHA EXCEL (logo-089…099) ====================
  {
    id: 'logo-089',
    code: 'L_SAH_BOLGESEL_SATIS',
    name: 'Bölgesel Satış (Ürün × Bölge)',
    category: 'Satış',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Ürün bazında bölge net ciro — Merkez / Duhok / Zakho',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-090',
    code: 'L_SAH_PLASIYER_PERFORMANS',
    name: 'Plasiyer Performans (Nokta / Ürün / Kâr)',
    category: 'Plasiyer',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Plasiyer — farklı nokta, farklı ürün, brüt kâr',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-091',
    code: 'L_SAH_PLASIYER_URUN_SATIS',
    name: 'Plasiyer Ürün Satış',
    category: 'Plasiyer',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Ürün × plasiyer × bölge net ciro',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-092',
    code: 'L_SAH_BANKA_DURUM',
    name: 'Banka Durum (Şube / Döviz)',
    category: 'Finans',
    subcategory: 'Yeni',
    table: 'LG_BANKACC',
    description: 'Banka hesap bakiyeleri — şube, hesap türü, döviz',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-093',
    code: 'L_SAH_BANKA_HAREKET',
    name: 'Banka Hareket Dökümü',
    category: 'Finans',
    subcategory: 'Yeni',
    table: 'LG_BNFLINE',
    description: 'Banka işlem satırları — tarih, tür, hesap, tutar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-094',
    code: 'L_SAH_BORC_ALACAK',
    name: 'Borç Alacak (Bölgeli)',
    category: 'Finans',
    subcategory: 'Yeni',
    table: 'LG_CLFLINE',
    description: 'Cari borç/alacak, bölge, son tahsilat',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-095',
    code: 'L_SAH_KASA_EKSTRE',
    name: 'Kasa Ekstresi (Satıcılı)',
    category: 'Finans',
    subcategory: 'Yeni',
    table: 'LG_KSLINES',
    description: 'Kasa hareketleri — yetki kodu, tahsilat/ödeme',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-096',
    code: 'L_SAH_SATIS_KARLILIK',
    name: 'Satış Detay Kârlılık',
    category: 'Satış',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Ürün × cari × ambar × plasiyer — maliyet, kâr, oran',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-097',
    code: 'L_SAH_STOK_AYLIK',
    name: 'Stok Değer Ve Aylık Satış',
    category: 'Stok Yönetimi',
    subcategory: 'Yeni',
    table: 'LV_STINVTOT',
    description: 'Ambar stok değeri + Ocak–Aralık satış miktarları',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-098',
    code: 'L_SAH_MUSTERI_AYLIK',
    name: 'Müşteri Bazında Aylık Satışlar',
    category: 'Satış',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Cari aylık satış pivotu + borç bakiyesi',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-099',
    code: 'L_SAH_PLASIYER_HEDEF',
    name: 'Plasiyer Hedef Analizi',
    category: 'Plasiyer',
    subcategory: 'Yeni',
    table: 'LG_STLINE',
    description: 'Gerçek tutar/miktar; hedef SPECODE sayısal ise başarı %',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-100',
    code: 'L_SAH_KASA_ANALIZ',
    name: 'Kasa Analizi (Genel Durum)',
    category: 'Finans',
    subcategory: 'Yeni',
    table: 'LG_KSLINES',
    description: 'Qlik Kasa Analizi — kasa/hareket/yıl-ay; Borç · Alacak · Bakiye',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-101',
    code: 'L_SAH_KASA_IKI_TARIH',
    name: 'Kasa İki Tarih Arası Genel Durum',
    category: 'Finans',
    subcategory: 'Yeni',
    table: 'LG_KSLINES',
    description: 'Dönem başı / dönem içi / dönem sonu bakiye — kasa kartları',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },

  // ==================== DÖNEM SONU (logo-102…108) ====================
  {
    id: 'logo-102',
    code: 'L_DO_KDV_OZET',
    name: 'KDV Özeti (Satış / Alış / İade)',
    category: 'Muhasebe',
    subcategory: 'Vergi',
    table: 'LG_STLINE',
    description: 'Dönem satış ve alış KDV matrahı / tutarı — beyanname ön hazırlık',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-103',
    code: 'L_DO_KDV_HESAP',
    name: 'KDV Hesap Bakiyeleri (191 / 391)',
    category: 'Muhasebe',
    subcategory: 'Vergi',
    table: 'LG_EMFLINE',
    description: 'İndirilecek / hesaplanan KDV hesapları — dönem borç/alacak/bakiye',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-104',
    code: 'L_DO_CARI_RISK_ASIM',
    name: 'Cari Risk Aşımı',
    category: 'Cari Hesap',
    subcategory: 'Risk',
    table: 'LG_CLCARD',
    description: 'DBSLIMIT1 dolu cariler — bakiye, kalan limit, aşım tutarı',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-105',
    code: 'L_DO_NAKIT_POZISYON',
    name: 'Nakit Pozisyon (Kasa + Banka)',
    category: 'Kasa/Banka',
    subcategory: 'Nakit',
    table: 'LG_KSLINES',
    description: 'Kasa ve banka bakiyeleri tek listede — nakit pozisyon özeti',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-106',
    code: 'L_DO_STOK_MALIYET',
    name: 'Stok Maliyet Özeti (Grup)',
    category: 'Stok Yönetimi',
    subcategory: 'Maliyet',
    table: 'LV_STINVTOT',
    description: 'Stok grubu bazında eldeki miktar, ortalama değer ve stok değeri',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-107',
    code: 'L_DO_MUAVIN_OZET',
    name: 'Muavin Özet (Yoğun Hesaplar)',
    category: 'Muhasebe',
    subcategory: 'Mizan',
    table: 'LG_EMFLINE',
    description: 'Dönemde en yoğun hareket gören muhasebe hesapları — dönem sonu kontrol',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-108',
    code: 'L_DO_KARLILIK_KPI',
    name: 'Dönem Kârlılık KPI',
    category: 'Yönetici',
    subcategory: 'Özet',
    table: 'LG_STLINE',
    description: 'Net ciro, çıkış maliyeti, brüt kâr ve kâr oranı — tek satır KPI',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },

  // ==================== Tahsilat Raporu (logo-109) ====================
  {
    id: 'logo-109',
    code: 'L_MIND_TAHSILAT',
    name: 'Tahsilat Raporu (Mind)',
    category: 'Finans',
    subcategory: 'Mind Insight',
    table: 'LG_CLFLINE',
    description: 'Mind Tahsilat Raporu — müşteri / plasiyer+lokasyon / günlük; IQD+USD',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
    sheetKind: 'tahsilat',
  },

  // ==================== EKSİK RAPORLAR BLOK B (logo-114…117) ====================
  {
    id: 'logo-114',
    code: 'L_VADE_PLANI',
    name: 'Vade Planı (Alacak Dilimleri)',
    category: 'Finans',
    subcategory: 'Eksik Rapor',
    table: 'LG_PAYTRANS',
    description: 'Açık vade satırları — cari, vade, kalan, dilim; borç bakiyeli cariler',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-115',
    code: 'L_BANKA_MUTABAKAT',
    name: 'Banka Mutabakat Özeti',
    category: 'Kasa/Banka',
    subcategory: 'Eksik Rapor',
    table: 'LG_BNFLINE',
    description: 'Banka hesap bazında tarih aralığı borç/alacak/net ve fiş sayısı',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-116',
    code: 'L_IADE_ANALIZ',
    name: 'Satış İade Analizi',
    category: 'Satış',
    subcategory: 'Eksik Rapor',
    table: 'LG_STLINE',
    description: 'Satış iade TRCODE 2/3 — cari, stok, plasiyer, ay; miktar/tutar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-117',
    code: 'L_ODEME_LISTESI',
    name: 'Ödeme Listesi',
    category: 'Finans',
    subcategory: 'Eksik Rapor',
    table: 'LG_CLFLINE',
    description: 'Cari ödemeler TRCODE 2/21 — cari, tutar, tarih, döviz',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },

  // ==================== EKSİK RAPORLAR BLOK A (logo-110…113) ====================
  {
    id: 'logo-110',
    code: 'L_CEK_PORTFOY_DETAY',
    name: 'Çek/Senet Portföy Detay',
    category: 'Kasa/Banka',
    subcategory: 'Çek/Senet',
    table: 'LG_CSCARD',
    description:
      'Portföy çek/senet satır listesi — cari, vade günü, Türkçe durum (logo-085 özetinden detaylı)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period'],
    isNew: true,
  },
  {
    id: 'logo-111',
    code: 'L_DOVIZLI_CARI_EKSTRE',
    name: 'Dövizli Cari Ekstre',
    category: 'Cari Hesap',
    subcategory: 'Hareket Raporları',
    table: 'LG_CLFLINE',
    description: 'CLFLINE + CLCARD dövizli ekstre — SIGN/AMOUNT, kur, TRNET, CURCODE',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-112',
    code: 'L_ACIK_SIPARIS_DURUM',
    name: 'Açık Sipariş Durum',
    category: 'Sipariş',
    subcategory: 'Sipariş Raporları',
    table: 'LG_ORFLINE',
    description: 'Açık sipariş satırları — miktar, sevk, kalan; STATUS açık ve kalan > 0',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-113',
    code: 'L_SIPARIS_SEVK_FATURA',
    name: 'Sipariş Sevk / Fatura Bağlantısı',
    category: 'Sipariş',
    subcategory: 'Sipariş Raporları',
    table: 'LG_ORFLINE',
    description: 'Sipariş → irsaliye / fatura özet satırları (ORFLINE→STLINE→STFICHE/INVOICE)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },

  // ==================== EKSİK RAPORLAR BLOK C (logo-118…121) ====================
  {
    id: 'logo-118',
    code: 'L_SERI_LOT_STOK',
    name: 'Seri / Lot Stok Takibi',
    category: 'Stok Yönetimi',
    subcategory: 'Eksik raporlar',
    table: 'LG_STLINE',
    description: 'Seri/lot hareketleri — SLTRANS yoksa STLINE.SPECODE best-effort',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-119',
    code: 'L_KONSINYE_STOK',
    name: 'Konsinye / Emanet Stok',
    category: 'Stok Yönetimi',
    subcategory: 'Eksik raporlar',
    table: 'LG_STLINE',
    description: 'Konsinye/emanet fişleri (TRCODE 12/13) — cari, stok, miktar, tutar',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-120',
    code: 'L_ISKONTO_SAPMA',
    name: 'Satış İskonto Sapması',
    category: 'Satış',
    subcategory: 'Eksik raporlar',
    table: 'LG_STLINE',
    description: 'Satış (7/8) — liste PRICE vs LINENET, DISTDISC, iskonto %',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-121',
    code: 'L_SAYIM_TRANSFER_FARK',
    name: 'Sayım Ve Ambar Transfer Farkı',
    category: 'Stok Yönetimi',
    subcategory: 'Eksik raporlar',
    table: 'LG_STLINE',
    description: 'Ambar transfer (25) + sayım (50/51); ambar adları L_CAPIWHOUSE',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },

  // ==================== EKSİK RAPORLAR BLOK D (logo-122…126) ====================
  {
    id: 'logo-122',
    code: 'L_MUAVIN_DETAY',
    name: 'Muavin Detay (Hesap Hareketleri)',
    category: 'Muhasebe',
    subcategory: 'Mizan',
    table: 'LG_EMFLINE',
    description: 'EMFLINE+EMUHACC muavin satırları — hesap, tarih, fiş, DEBIT/CREDIT, LINEEXP, cari',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-123',
    code: 'L_MASRAF_MERKEZI_KAR',
    name: 'Masraf Merkezi / Proje Özet',
    category: 'Muhasebe',
    subcategory: 'Masraf Merkezi',
    table: 'LG_STLINE',
    description: 'Masraf merkezi + proje bazında net tutar ve maliyet özeti (GROUP BY)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-124',
    code: 'L_DONEM_KAPANIS_KONTROL',
    name: 'Dönem Kapanış Kontrol',
    category: 'Muhasebe',
    subcategory: 'Dönem Sonu',
    table: 'LG_EMFLINE',
    description: 'Mizan borç=alacak · cari vs 120/320 · nakit kasa+banka — KDV yok',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-125',
    code: 'L_URETIM_FIRE_WIP',
    name: 'Üretim Fire / WIP',
    category: 'Üretim',
    subcategory: 'Emir Raporları',
    table: 'LG_WORKORD',
    description: 'Üretim emri plan/gerçek miktar ve fire (PLN-ACT)',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-126',
    code: 'L_SABIT_KIYMET',
    name: 'Sabit Kıymet / 25x Hesap Özeti',
    category: 'Muhasebe',
    subcategory: 'Sabit Kıymet',
    table: 'LG_EMUHACC',
    description: 'DEMIRBAS/FAREG yok — EMUHACC 25x hesap bakiyeleri özeti',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },

  // ==================== KDV EK PAKET (logo-127…129) ====================
  {
    id: 'logo-127',
    code: 'L_KDV_SATIR_DETAY',
    name: 'KDV Satır Detay',
    category: 'Muhasebe',
    subcategory: 'Vergi',
    table: 'LG_STLINE',
    description: 'Fatura/stok satırı KDV matrahı ve tutarı — cari · stok · oran',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-128',
    code: 'L_KDV_AYLIK_TREND',
    name: 'KDV Aylık Trend',
    category: 'Muhasebe',
    subcategory: 'Vergi',
    table: 'LG_STLINE',
    description: 'Ay × işlem grubu × KDV oranı — matrah ve KDV tutarı',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-129',
    code: 'L_KDV_BEYAN_KONTROL',
    name: 'KDV Beyanname Kontrol',
    category: 'Muhasebe',
    subcategory: 'Vergi',
    table: 'LG_EMFLINE',
    description: 'STLINE KDV vs EMFLINE 191/391 — dönem kontrol satırları',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-130',
    code: 'L_CMD_PULSE',
    name: 'Komuta Merkezi Nabız',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Tek satırda net ciro · brüt kâr · açık alacak · stok değeri · aktif cari',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-131',
    code: 'L_CMD_DAILY_PULSE',
    name: 'Günlük Satış Nabzı',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Gün gün net ciro · fatura · aktif cari — canlı trend',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-132',
    code: 'L_CMD_PARETO',
    name: 'Cari Pareto 80/20',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Kümülatif ciro payı — çekirdek %80 vs uzun kuyruk',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-133',
    code: 'L_CMD_RISK_RADAR',
    name: 'Alacak Risk Radarı',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_CLFLINE',
    description: 'Yaşlandırma kovaları + risk skoru — tahsilat ateş hattı',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-134',
    code: 'L_CMD_MARGIN_MATRIX',
    name: 'Ürün Kâr Matrisi',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Yıldız · niş kâr · hacim tuzağı · zarar ürünler',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-135',
    code: 'L_CMD_SALES_LEAGUE',
    name: 'Satış Ligi Tablosu',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Plasiyer ligi — ciro · kâr · nokta · ortalama fatura',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-136',
    code: 'L_CMD_DEAD_STOCK',
    name: 'Ölü Stok Sermaye Tuzağı',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LV_STINVTOT',
    description: 'Yüksek stok değeri + dönemde satış yok — bağlı sermaye',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-137',
    code: 'L_CMD_CASH_VELOCITY',
    name: 'Tahsilat Hızı Vs Satış',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_CLFLINE',
    description: 'Aylık net satış vs tahsilat — nakit dönüşüm sinyali',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-138',
    code: 'L_CMD_WEEKDAY',
    name: 'Haftanın Güç Günleri',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Haftanın hangi günü ciro patlıyor',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-139',
    code: 'L_CMD_BRAND_WAR',
    name: 'Marka Savaş Alanı',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Marka ciro · kâr · pay haritası',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-140',
    code: 'L_CMD_HALF_WAR',
    name: 'Dönem Yarı Savaş Odası',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'İlk yarı vs ikinci yarı ivme',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-141',
    code: 'L_CMD_CITY_POWER',
    name: 'Şehir Güç Haritası',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Şehir bazlı ciro ve nokta gücü',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-142',
    code: 'L_CMD_INVOICE_BUCKETS',
    name: 'Fatura Büyüklük Dağılımı',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Mikro→Jumbo fatura kovaları',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-143',
    code: 'L_CMD_SILENT_CHURN',
    name: 'Sessiz Müşteri Kaybı',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'İlk yarı aktif, ikinci yarı suskun',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-144',
    code: 'L_CMD_MOM_GROWTH',
    name: 'Aylık İvme Motoru',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: 'Ay ay büyüme % panosu',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
  {
    id: 'logo-145',
    code: 'L_CMD_HEALTH_SCORE',
    name: 'Firma Sağlık Skoru',
    category: 'Yönetici',
    subcategory: 'Command',
    table: 'LG_STLINE',
    description: '0–100 bileşik sağlık skoru',
    sqlTemplate: '',
    parameters: ['firm_no', 'period', 'date_from', 'date_to'],
    isNew: true,
  },
];

/** Özelleştirilmiş (saha) rapor grubu — UI’da üstte */
export const CUSTOM_REPORT_GROUP = {
  id: '__ozellestirilmis__',
  name: 'Özelleştirilmiş Raporlar',
  icon: 'BadgePlus',
  description: 'Saha SQL’den eklenen özel raporlar',
} as const;

/** Yöneticilere özel özet paket — Dashboard / ERP kartlarında ayrı */
export const EXECUTIVE_REPORT_GROUP = {
  id: '__yonetici__',
  name: 'Yöneticilere Özel Raporlar',
  icon: 'TrendingUp',
  description:
    'Komuta merkezi · sağlık skoru · Pareto · risk · marka savaşı · churn · şehir gücü · ivme',
} as const;

/** Operasyonel analiz paket — ayrı kategori kartı */
export const ANALIZ_REPORT_GROUP = {
  id: '__analiz__',
  name: 'Analiz Raporları',
  icon: 'BarChart3',
  description: 'En çok satılan, hareketsiz cari/stok, tahsilat, genel analiz (12 sorgu)',
} as const;

/** Muhasebe standart paket — mizan, bilanço, gelir tablosu vb. */
export const ACCOUNTING_REPORT_GROUP = {
  id: '__muhasebe_std__',
  name: 'Muhasebe Standart Raporları',
  icon: 'BookOpen',
  description: 'Mizan, bilanço, gelir tablosu, hesap bakiyesi, dönem karşılaştırma, kasa/çek',
} as const;

export const ACCOUNTING_POOL_REPORT_IDS = new Set([
  'logo-079',
  'logo-080',
  'logo-081',
  'logo-082',
  'logo-084',
  'logo-085',
  'logo-086',
  'logo-102',
  'logo-103',
  'logo-107',
  'logo-122',
  'logo-124',
  'logo-126',
  'logo-127',
  'logo-128',
  'logo-129',
]);

export function isAccountingPoolReport(id: string | undefined | null): boolean {
  if (!id) return false;
  return ACCOUNTING_POOL_REPORT_IDS.has(id);
}

// Rapor kategorilerini grupla (kart / drill-down sırası)
export const LOGO_CATEGORIES = [
  {
    id: 'yonetici',
    name: 'Yönetici',
    icon: 'TrendingUp',
    reportCount: 7,
    subcategories: ['Özet', 'Trend', 'Satış', 'Finans', 'Stok'],
  },
  {
    id: 'cari',
    name: 'Cari Hesap',
    icon: 'Users',
    reportCount: 30,
    subcategories: ['Temel Raporlar', 'Bakiye Raporları', 'Hareket Raporları', 'Analiz Raporları'],
  },
  {
    id: 'stok',
    name: 'Stok Yönetimi',
    icon: 'Package',
    reportCount: 40,
    subcategories: ['Temel Raporlar', 'Miktar Raporları', 'Hareket Raporları', 'Analiz Raporları'],
  },
  {
    id: 'satis',
    name: 'Satış',
    icon: 'ShoppingCart',
    reportCount: 30,
    subcategories: ['Fatura Raporları', 'Analiz Raporları', 'Trend Raporları', 'Yeni'],
  },
  {
    id: 'alim',
    name: 'Satın Alma',
    icon: 'ShoppingBag',
    reportCount: 20,
    subcategories: ['Fatura Raporları', 'Analiz Raporları', 'Yeni'],
  },
  {
    id: 'kasa',
    name: 'Kasa/Banka',
    icon: 'Wallet',
    reportCount: 20,
    subcategories: ['Kasa Raporları', 'Banka Raporları', 'Bakiye Raporları'],
  },
  {
    id: 'muhasebe',
    name: 'Muhasebe',
    icon: 'BookOpen',
    reportCount: 20,
    subcategories: ['Standart', 'Mizan', 'Finansal Tablolar', 'Mutabakat', 'Yeni'],
  },
  {
    id: 'uretim',
    name: 'Üretim',
    icon: 'Factory',
    reportCount: 15,
    subcategories: ['Emir Raporları', 'Reçete Raporları'],
  },
  {
    id: 'finans',
    name: 'Finans',
    icon: 'TrendingUp',
    reportCount: 5,
    subcategories: ['Genel Raporlar', 'Yeni'],
  },
  {
    id: 'plasiyer',
    name: 'Plasiyer',
    icon: 'Users',
    reportCount: 3,
    subcategories: ['Yeni'],
  },
  {
    id: 'siparis',
    name: 'Sipariş',
    icon: 'ClipboardList',
    reportCount: 10,
    subcategories: ['Sipariş Raporları'],
  },
];
