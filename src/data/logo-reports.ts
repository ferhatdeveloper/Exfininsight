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
    description: 'Cari hesap risk limitleri ve kullanım oranları',
    sqlTemplate: `SELECT 
      CODE, DEFINITION_, RISKLIMIT,
      (SELECT SUM(DEBIT - CREDIT) FROM LG_{FirmNo}_{Period}_CLFLINE WHERE CLIENTREF = C.LOGICALREF) as BAKIYE,
      RISKLIMIT - (SELECT SUM(DEBIT - CREDIT) FROM LG_{FirmNo}_{Period}_CLFLINE WHERE CLIENTREF = C.LOGICALREF) as KALAN_LIMIT
    FROM LG_{FirmNo}_{Period}_CLCARD C
    WHERE RISKLIMIT > 0`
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
      CODE, DEFINITION_, CURRCODE,
      (SELECT SUM(DEBIT - CREDIT) FROM LG_{FirmNo}_{Period}_BNFLINE WHERE BANKACCREF = B.LOGICALREF) as BAKIYE
    FROM LG_{FirmNo}_{Period}_BNCARD B
    ORDER BY CODE`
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

  // Daha fazla rapor eklenecek... (Toplam 160+)
];

// Rapor kategorilerini grupla
export const LOGO_CATEGORIES = [
  {
    id: 'cari',
    name: 'Cari Hesap',
    icon: 'Users',
    reportCount: 30,
    subcategories: ['Temel Raporlar', 'Bakiye Raporları', 'Hareket Raporları', 'Analiz Raporları']
  },
  {
    id: 'stok',
    name: 'Stok Yönetimi',
    icon: 'Package',
    reportCount: 40,
    subcategories: ['Temel Raporlar', 'Miktar Raporları', 'Hareket Raporları', 'Analiz Raporları']
  },
  {
    id: 'satis',
    name: 'Satış',
    icon: 'ShoppingCart',
    reportCount: 30,
    subcategories: ['Fatura Raporları', 'Analiz Raporları', 'Trend Raporları']
  },
  {
    id: 'alim',
    name: 'Satın Alma',
    icon: 'ShoppingBag',
    reportCount: 20,
    subcategories: ['Fatura Raporları', 'Analiz Raporları']
  },
  {
    id: 'kasa',
    name: 'Kasa/Banka',
    icon: 'Wallet',
    reportCount: 20,
    subcategories: ['Kasa Raporları', 'Banka Raporları', 'Bakiye Raporları']
  },
  {
    id: 'uretim',
    name: 'Üretim',
    icon: 'Factory',
    reportCount: 15,
    subcategories: ['Emir Raporları', 'Reçete Raporları']
  },
  {
    id: 'finans',
    name: 'Finans',
    icon: 'TrendingUp',
    reportCount: 5,
    subcategories: ['Genel Raporlar']
  }
];
