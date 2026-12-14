-- Seed from src/data/logo-reports.ts
INSERT INTO logo_query_catalog (id, code, name, category, subcategory, table_name, description_tr, sql_template, parameters) VALUES
  ('logo-001', 'L_CARI_001', 'Cari Hesap Listesi', 'Cari Hesap', 'Temel Raporlar', 'LG_CLCARD', 'Tüm cari hesapların listesi', 'SELECT 
      LOGICALREF, CODE, DEFINITION_, ADDR1, ADDR2, CITY, COUNTRY,
      TCKNO, TAXNR, TAXOFFICE, TEL1, TEL2, EMAIL
    FROM LG_{FirmNo}_CLCARD
    WHERE ACTIVE = 0', '["firm_no","period"]'::jsonb),
  ('logo-002', 'L_CARI_002', 'Cari Hesap Bakiyeleri', 'Cari Hesap', 'Bakiye Raporları', 'LG_CLCARD', 'Cari hesapların borç/alacak bakiyeleri', 'SELECT 
      C.CODE, C.DEFINITION_, 
      SUM(CASE WHEN CL.SIGN = 0 THEN CL.DEBIT ELSE 0 END) as TOPLAM_BORC,
      SUM(CASE WHEN CL.SIGN = 1 THEN CL.CREDIT ELSE 0 END) as TOPLAM_ALACAK,
      SUM(CL.DEBIT - CL.CREDIT) as BAKIYE
    FROM LG_{FirmNo}_CLCARD C
    LEFT JOIN LG_{FirmNo}_{Period}_CLFLINE CL ON C.LOGICALREF = CL.CLIENTREF
    GROUP BY C.CODE, C.DEFINITION_', '["firm_no","period"]'::jsonb),
  ('logo-003', 'L_CARI_003', 'Cari Hesap Hareketleri', 'Cari Hesap', 'Hareket Raporları', 'LG_CLFLINE', 'Cari hesap detaylı hareketleri', 'SELECT 
      CL.DATE_, C.CODE, C.DEFINITION_,
      CL.LINEEXP, CL.DEBIT, CL.CREDIT, CL.REPORTRATE,
      CL.TRCODE, CL.DOCODE
    FROM LG_{FirmNo}_{Period}_CLFLINE CL
    INNER JOIN LG_{FirmNo}_CLCARD C ON CL.CLIENTREF = C.LOGICALREF
    WHERE CL.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY CL.DATE_', '["firm_no","period"]'::jsonb),
  ('logo-004', 'L_CARI_004', 'Cari Yaşlandırma Raporu', 'Cari Hesap', 'Analiz Raporları', 'LG_CLFLINE', 'Vade bazlı cari yaşlandırma analizi', 'SELECT 
      C.CODE, C.DEFINITION_,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) <= 30 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_0_30,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) BETWEEN 31 AND 60 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_31_60,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) BETWEEN 61 AND 90 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_61_90,
      SUM(CASE WHEN DATEDIFF(DAY, CL.DATE_, GETDATE()) > 90 THEN CL.DEBIT - CL.CREDIT ELSE 0 END) as DONEM_90_UZERI
    FROM LG_{FirmNo}_CLCARD C
    LEFT JOIN LG_{FirmNo}_{Period}_CLFLINE CL ON C.LOGICALREF = CL.CLIENTREF
    GROUP BY C.CODE, C.DEFINITION_', '["firm_no","period"]'::jsonb),
  ('logo-005', 'L_CARI_005', 'Cari Risk Analizi', 'Cari Hesap', 'Analiz Raporları', 'LG_CLCARD', 'Cari hesap risk limitleri ve kullanım oranları', 'SELECT 
      CODE, DEFINITION_, RISKLIMIT,
      (SELECT SUM(DEBIT - CREDIT) FROM LG_{FirmNo}_{Period}_CLFLINE WHERE CLIENTREF = C.LOGICALREF) as BAKIYE,
      RISKLIMIT - (SELECT SUM(DEBIT - CREDIT) FROM LG_{FirmNo}_{Period}_CLFLINE WHERE CLIENTREF = C.LOGICALREF) as KALAN_LIMIT
    FROM LG_{FirmNo}_CLCARD C
    WHERE RISKLIMIT > 0', '["firm_no","period"]'::jsonb),
  ('logo-006', 'L_STOK_001', 'Stok Kartları Listesi', 'Stok Yönetimi', 'Temel Raporlar', 'LG_ITEMS', 'Tüm stok kartlarının listesi', 'SELECT 
      CODE, NAME, SPECODE, SPECODE2, STGRPCODE,
      UNITSETREF, PURCHUNITSETREF, SALESUNITSETREF,
      VAT, PRODUCERCODE, GTIPCODE, ACTIVE
    FROM LG_{FirmNo}_ITEMS
    WHERE CARDTYPE IN (1, 2, 3, 4, 10, 11, 12, 13)', '["firm_no","period"]'::jsonb),
  ('logo-007', 'L_STOK_002', 'Ambar Bazlı Stok Miktarları', 'Stok Yönetimi', 'Miktar Raporları', 'LV_STINVTOT', 'Ambar bazında stok miktarları', 'SELECT 
      I.CODE as STOK_KODU, I.NAME as STOK_ADI,
      W.NR as AMBAR_NO, W.NAME as AMBAR_ADI,
      S.ONHAND as ELDEKI_MIKTAR,
      S.RESERVED as REZERVE,
      S.ONHAND - S.RESERVED as KULLANILABILIR
    FROM LV_{FirmNo}_{Period}_STINVTOT S
    INNER JOIN LG_{FirmNo}_ITEMS I ON S.STOCKREF = I.LOGICALREF
    INNER JOIN L_CAPIWHOUSE W ON S.INVENNO = W.NR AND W.FIRMNR = {FirmNo}
    WHERE S.ONHAND > 0', '["firm_no","period"]'::jsonb),
  ('logo-008', 'L_STOK_003', 'Stok Giriş-Çıkış Hareketleri', 'Stok Yönetimi', 'Hareket Raporları', 'LG_STLINE', 'Detaylı stok giriş-çıkış hareketleri', 'SELECT 
      ST.DATE_, I.CODE, I.NAME,
      ST.TRCODE, ST.IOCODE,
      CASE WHEN ST.IOCODE = 1 THEN ST.AMOUNT ELSE 0 END as GIRIS,
      CASE WHEN ST.IOCODE = 2 THEN ST.AMOUNT ELSE 0 END as CIKIS,
      ST.PRICE, ST.TOTAL, ST.LINEEXP
    FROM LG_{FirmNo}_{Period}_STLINE ST
    INNER JOIN LG_{FirmNo}_ITEMS I ON ST.STOCKREF = I.LOGICALREF
    WHERE ST.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY ST.DATE_', '["firm_no","period"]'::jsonb),
  ('logo-009', 'L_STOK_004', 'Kritik Stok Seviyeleri', 'Stok Yönetimi', 'Analiz Raporları', 'LV_STINVTOT', 'Minimum seviyenin altındaki stoklar', 'SELECT 
      I.CODE, I.NAME,
      S.ONHAND as ELDEKI,
      I.MINLEVEL as MINIMUM_SEVIYE,
      I.MINLEVEL - S.ONHAND as EKSIK_MIKTAR
    FROM LV_{FirmNo}_{Period}_STINVTOT S
    INNER JOIN LG_{FirmNo}_ITEMS I ON S.STOCKREF = I.LOGICALREF
    WHERE S.ONHAND < I.MINLEVEL AND I.MINLEVEL > 0', '["firm_no","period"]'::jsonb),
  ('logo-010', 'L_STOK_005', 'Stok Devir Hızı', 'Stok Yönetimi', 'Analiz Raporları', 'LG_STLINE', 'Stok devir hızı analizi', 'SELECT 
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
    GROUP BY I.CODE, I.NAME', '["firm_no","period"]'::jsonb),
  ('logo-011', 'L_SATIS_001', 'Satış Faturaları', 'Satış', 'Fatura Raporları', 'LG_INVOICE', 'Satış faturalarının listesi', 'SELECT 
      I.FICHENO, I.DATE_, I.TIME_, C.DEFINITION_ as CARI_ADI,
      I.GENEXP1, I.NETTOTAL, I.GROSSTOTAL, I.DISTDISC, I.DISTEXP
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (7, 8, 9) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY I.DATE_ DESC', '["firm_no","period"]'::jsonb),
  ('logo-012', 'L_SATIS_002', 'Satış Fatura Detayları', 'Satış', 'Fatura Raporları', 'LG_STLINE', 'Satış fatura kalemlerinin detayları', 'SELECT 
      ST.DATE_, ST.FICHENO, C.DEFINITION_ as CARI_ADI,
      I.CODE as STOK_KODU, I.NAME as STOK_ADI,
      ST.AMOUNT, ST.PRICE, ST.TOTAL, ST.VAT, ST.VATMATRAH
    FROM LG_{FirmNo}_{Period}_STLINE ST
    INNER JOIN LG_{FirmNo}_ITEMS I ON ST.STOCKREF = I.LOGICALREF
    INNER JOIN LG_{FirmNo}_CLCARD C ON ST.CLIENTREF = C.LOGICALREF
    WHERE ST.TRCODE IN (7, 8) AND ST.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY ST.DATE_', '["firm_no","period"]'::jsonb),
  ('logo-013', 'L_SATIS_003', 'Cari Bazlı Satış Analizi', 'Satış', 'Analiz Raporları', 'LG_INVOICE', 'Cari hesap bazında satış analizleri', 'SELECT 
      C.CODE, C.DEFINITION_,
      COUNT(I.LOGICALREF) as FATURA_ADEDI,
      SUM(I.NETTOTAL) as TOPLAM_SATIS,
      AVG(I.NETTOTAL) as ORTALAMA_FATURA
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (7, 8, 9) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY C.CODE, C.DEFINITION_
    ORDER BY TOPLAM_SATIS DESC', '["firm_no","period"]'::jsonb),
  ('logo-014', 'L_SATIS_004', 'Ürün Bazlı Satış Analizi', 'Satış', 'Analiz Raporları', 'LG_STLINE', 'Ürün bazında satış analizleri', 'SELECT 
      I.CODE, I.NAME,
      SUM(ST.AMOUNT) as TOPLAM_MIKTAR,
      SUM(ST.TOTAL) as TOPLAM_TUTAR,
      AVG(ST.PRICE) as ORTALAMA_FIYAT,
      COUNT(DISTINCT ST.CLIENTREF) as MUSTERI_SAYISI
    FROM LG_{FirmNo}_{Period}_STLINE ST
    INNER JOIN LG_{FirmNo}_ITEMS I ON ST.STOCKREF = I.LOGICALREF
    WHERE ST.TRCODE IN (7, 8) AND ST.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY I.CODE, I.NAME
    ORDER BY TOPLAM_TUTAR DESC', '["firm_no","period"]'::jsonb),
  ('logo-015', 'L_SATIS_005', 'Aylık Satış Trendi', 'Satış', 'Trend Raporları', 'LG_INVOICE', 'Aylık satış trend analizi', 'SELECT 
      YEAR(DATE_) as YIL,
      MONTH(DATE_) as AY,
      COUNT(LOGICALREF) as FATURA_ADEDI,
      SUM(NETTOTAL) as TOPLAM_SATIS,
      AVG(NETTOTAL) as ORTALAMA_FATURA
    FROM LG_{FirmNo}_{Period}_INVOICE
    WHERE TRCODE IN (7, 8, 9) AND DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY YEAR(DATE_), MONTH(DATE_)
    ORDER BY YIL, AY', '["firm_no","period"]'::jsonb),
  ('logo-016', 'L_ALIM_001', 'Alış Faturaları', 'Satın Alma', 'Fatura Raporları', 'LG_INVOICE', 'Alış faturalarının listesi', 'SELECT 
      I.FICHENO, I.DATE_, C.DEFINITION_ as TEDARIKCI,
      I.GENEXP1, I.NETTOTAL, I.GROSSTOTAL
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (1, 2, 3) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY I.DATE_ DESC', '["firm_no","period"]'::jsonb),
  ('logo-017', 'L_ALIM_002', 'Tedarikçi Bazlı Alım Analizi', 'Satın Alma', 'Analiz Raporları', 'LG_INVOICE', 'Tedarikçi bazında alım analizleri', 'SELECT 
      C.CODE, C.DEFINITION_,
      COUNT(I.LOGICALREF) as FATURA_ADEDI,
      SUM(I.NETTOTAL) as TOPLAM_ALIM,
      AVG(I.NETTOTAL) as ORTALAMA_FATURA
    FROM LG_{FirmNo}_{Period}_INVOICE I
    INNER JOIN LG_{FirmNo}_CLCARD C ON I.CLIENTREF = C.LOGICALREF
    WHERE I.TRCODE IN (1, 2, 3) AND I.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    GROUP BY C.CODE, C.DEFINITION_
    ORDER BY TOPLAM_ALIM DESC', '["firm_no","period"]'::jsonb),
  ('logo-018', 'L_KASA_001', 'Kasa Hareketleri', 'Kasa/Banka', 'Kasa Raporları', 'LG_CSROLL', 'Kasa giriş-çıkış hareketleri', 'SELECT 
      CS.DATE_, CS.FICHENO, C.DEFINITION_ as CARI,
      CS.LINEEXP, CS.DEBIT, CS.CREDIT
    FROM LG_{FirmNo}_{Period}_CSROLL CS
    LEFT JOIN LG_{FirmNo}_CLCARD C ON CS.CLIENTREF = C.LOGICALREF
    WHERE CS.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY CS.DATE_', '["firm_no","period"]'::jsonb),
  ('logo-019', 'L_BANKA_001', 'Banka Hareketleri', 'Kasa/Banka', 'Banka Raporları', 'LG_BNFLINE', 'Banka hesap hareketleri', 'SELECT 
      BN.DATE_, BN.FICHENO, BA.DEFINITION_ as BANKA,
      C.DEFINITION_ as CARI, BN.LINEEXP,
      BN.DEBIT, BN.CREDIT
    FROM LG_{FirmNo}_{Period}_BNFLINE BN
    INNER JOIN LG_{FirmNo}_BNCARD BA ON BN.BANKACCREF = BA.LOGICALREF
    LEFT JOIN LG_{FirmNo}_CLCARD C ON BN.CLIENTREF = C.LOGICALREF
    WHERE BN.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY BN.DATE_', '["firm_no","period"]'::jsonb),
  ('logo-020', 'L_KASA_002', 'Kasa/Banka Bakiyeleri', 'Kasa/Banka', 'Bakiye Raporları', 'LG_BANKACC', 'Banka hesap bakiyeleri (CURRENCY→L_CURRENCYLIST)', 'SELECT BACC.CODE, BACC.DEFINITION_, ISNULL(NULLIF(LTRIM(RTRIM(CL.CURCODE)), N''''), CASE WHEN ISNULL(BACC.CURRENCY, 0) = 0 THEN N''IQD'' ELSE CAST(BACC.CURRENCY AS NVARCHAR(10)) END) AS DOVIZ, ISNULL(SUM(CASE WHEN BNL.SIGN = 0 THEN ISNULL(BNL.AMOUNT, 0) ELSE -ISNULL(BNL.AMOUNT, 0) END), 0) AS BAKIYE FROM LG_{FirmNo}_BANKACC BACC WITH (NOLOCK) LEFT JOIN L_CURRENCYLIST CL WITH (NOLOCK) ON CL.CURTYPE = BACC.CURRENCY AND CL.FIRMNR = CAST(''{FirmNo}'' AS INT) LEFT JOIN LG_{FirmNo}_{Period}_BNFLINE BNL WITH (NOLOCK) ON BNL.BNACCREF = BACC.LOGICALREF GROUP BY BACC.CODE, BACC.DEFINITION_, BACC.CURRENCY, CL.CURCODE ORDER BY BACC.CODE', '["firm_no","period"]'::jsonb),
  ('logo-021', 'L_URETIM_001', 'Üretim Emirleri', 'Üretim', 'Emir Raporları', 'LG_WORKORD', 'Üretim emirlerinin listesi', 'SELECT 
      WO.FICHENO, WO.DATE_, I.CODE, I.NAME,
      WO.PLNAMOUNT, WO.ACTAMOUNT, WO.WOSTATUS
    FROM LG_{FirmNo}_{Period}_WORKORD WO
    INNER JOIN LG_{FirmNo}_ITEMS I ON WO.ITEMREF = I.LOGICALREF
    WHERE WO.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi
    ORDER BY WO.DATE_ DESC', '["firm_no","period"]'::jsonb),
  -- Genişletme: ugurozpinar/Logo Tablo Açıklamaları (havuz + MSSQL; Object yok)
  ('logo-022', 'L_CARI_006', 'Cari Fiş Listesi', 'Cari Hesap', 'Fiş Raporları', 'LG_CLFICHE', 'Cari hesap fişleri — ugurozpinar/Logo CLFICHE', 'SELECT TOP 5000 F.LOGICALREF, F.FICHENO, F.DATE_, F.TRCODE, F.GENEXP1, C.CODE AS CARI_KODU, C.DEFINITION_ AS CARI_ADI, F.DEBIT, F.CREDIT FROM LG_{FirmNo}_{Period}_CLFICHE F WITH (NOLOCK) LEFT JOIN LG_{FirmNo}_CLCARD C WITH (NOLOCK) ON F.CLIENTREF = C.LOGICALREF WHERE F.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi ORDER BY F.DATE_ DESC', '["firm_no","period","date_from","date_to"]'::jsonb),
  ('logo-023', 'L_STOK_006', 'Stok Fişleri', 'Stok Yönetimi', 'Fiş Raporları', 'LG_STFICHE', 'Stok fiş başlıkları — ugurozpinar/Logo STFICHE', 'SELECT TOP 5000 F.LOGICALREF, F.FICHENO, F.DATE_, F.TRCODE, F.IOCODE, F.GENEXP1 FROM LG_{FirmNo}_{Period}_STFICHE F WITH (NOLOCK) WHERE F.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi ORDER BY F.DATE_ DESC', '["firm_no","period","date_from","date_to"]'::jsonb),
  ('logo-024', 'L_SIP_001', 'Sipariş Fişleri', 'Sipariş', 'Temel Raporlar', 'LG_ORFICHE', 'Sipariş fişleri — ugurozpinar/Logo ORFICHE', 'SELECT TOP 5000 O.LOGICALREF, O.FICHENO, O.DATE_, O.TRCODE, C.CODE AS CARI_KODU, C.DEFINITION_ AS CARI_ADI, O.GENEXP1, O.NETTOTAL FROM LG_{FirmNo}_{Period}_ORFICHE O WITH (NOLOCK) LEFT JOIN LG_{FirmNo}_CLCARD C WITH (NOLOCK) ON O.CLIENTREF = C.LOGICALREF WHERE O.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi ORDER BY O.DATE_ DESC', '["firm_no","period","date_from","date_to"]'::jsonb),
  ('logo-025', 'L_SIP_002', 'Sipariş Satırları', 'Sipariş', 'Hareket Raporları', 'LG_ORFLINE', 'Sipariş satırları — ugurozpinar/Logo ORFLINE', 'SELECT OL.DATE_, O.FICHENO, I.CODE AS STOK_KODU, I.NAME AS STOK_ADI, OL.AMOUNT, OL.PRICE, OL.TOTAL, OL.SHIPPEDAMOUNT FROM LG_{FirmNo}_{Period}_ORFLINE OL WITH (NOLOCK) INNER JOIN LG_{FirmNo}_{Period}_ORFICHE O WITH (NOLOCK) ON OL.ORDFICHEREF = O.LOGICALREF LEFT JOIN LG_{FirmNo}_ITEMS I WITH (NOLOCK) ON OL.STOCKREF = I.LOGICALREF WHERE OL.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi ORDER BY OL.DATE_', '["firm_no","period","date_from","date_to"]'::jsonb),
  ('logo-026', 'L_KASA_003', 'Kasa Kartları', 'Kasa/Banka', 'Temel Raporlar', 'LG_KSCARD', 'Kasa tanımları — ugurozpinar/Logo KSCARD', 'SELECT LOGICALREF, CODE, DEFINITION_, SPECODE, ACTIVE FROM LG_{FirmNo}_KSCARD WITH (NOLOCK) ORDER BY CODE', '["firm_no"]'::jsonb),
  ('logo-027', 'L_BANKA_003', 'Banka Hesap Kartları', 'Kasa/Banka', 'Temel Raporlar', 'LG_BANKACC', 'Banka hesapları — CURRENCY→L_CURRENCYLIST', 'SELECT LOGICALREF, CODE, DEFINITION_, ISNULL((SELECT TOP 1 CURCODE FROM L_CURRENCYLIST WITH (NOLOCK) WHERE CURTYPE = BACC.CURRENCY AND FIRMNR = CAST(''{FirmNo}'' AS INT)), CASE WHEN ISNULL(CURRENCY, 0) = 0 THEN N''IQD'' ELSE CAST(CURRENCY AS NVARCHAR(10)) END) AS DOVIZ, BANKREF, ACTIVE FROM LG_{FirmNo}_BANKACC BACC WITH (NOLOCK) ORDER BY CODE', '["firm_no"]'::jsonb),
  ('logo-028', 'L_CEK_001', 'Çek/Senet Portföy', 'Kasa/Banka', 'Çek/Senet', 'LG_CSCARD', 'Portföy çek/senet — ugurozpinar/Logo CSCARD / cekler.sql', 'SELECT TOP 5000 C.LOGICALREF, C.DOC, C.BANKNAME, C.NEWSERINO, C.AMOUNT, C.DUEDATE, C.CURRSTAT, C.OWING FROM LG_{FirmNo}_{Period}_CSCARD C WITH (NOLOCK) WHERE C.CURRSTAT IN (1,2,3,4) ORDER BY C.DUEDATE', '["firm_no","period"]'::jsonb),
  ('logo-029', 'L_MUH_001', 'Muhasebe Fişleri', 'Muhasebe', 'Fiş Raporları', 'LG_EMFICHE', 'Muhasebe fişleri — ugurozpinar/Logo EMFICHE', 'SELECT TOP 5000 F.LOGICALREF, F.FICHENO, F.DATE_, F.TRCODE, F.SPECODE, F.GENEXP1 FROM LG_{FirmNo}_{Period}_EMFICHE F WITH (NOLOCK) WHERE F.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi ORDER BY F.DATE_ DESC', '["firm_no","period","date_from","date_to"]'::jsonb),
  ('logo-030', 'L_MUH_002', 'Muhasebe Hareketleri', 'Muhasebe', 'Hareket Raporları', 'LG_EMFLINE', 'Muhasebe satırları — ugurozpinar/Logo EMFLINE', 'SELECT E.DATE_, A.CODE AS HESAP_KODU, A.DEFINITION_ AS HESAP_ADI, E.LINEEXP, E.DEBIT, E.CREDIT, E.TRCODE FROM LG_{FirmNo}_{Period}_EMFLINE E WITH (NOLOCK) LEFT JOIN LG_{FirmNo}_EMUHACC A WITH (NOLOCK) ON E.ACCOUNTREF = A.LOGICALREF WHERE E.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi ORDER BY E.DATE_', '["firm_no","period","date_from","date_to"]'::jsonb),
  ('logo-031', 'L_MUH_003', 'Muhasebe Hesap Planı', 'Muhasebe', 'Temel Raporlar', 'LG_EMUHACC', 'Hesap planı — ugurozpinar/Logo EMUHACC', 'SELECT TOP 5000 LOGICALREF, CODE, DEFINITION_, SPECODE, ACTIVE FROM LG_{FirmNo}_EMUHACC WITH (NOLOCK) ORDER BY CODE', '["firm_no"]'::jsonb),
  ('logo-032', 'L_FIN_001', 'Ödeme/Tahsilat Hareketleri', 'Finans', 'Hareket Raporları', 'LG_PAYTRANS', 'Ödeme/tahsilat — ugurozpinar/Logo PAYTRANS', 'SELECT TOP 5000 P.DATE_, P.FICHENO, P.TRCODE, C.CODE AS CARI_KODU, C.DEFINITION_ AS CARI_ADI, P.TOTAL, P.PAID, P.LINEEXP FROM LG_{FirmNo}_{Period}_PAYTRANS P WITH (NOLOCK) LEFT JOIN LG_{FirmNo}_CLCARD C WITH (NOLOCK) ON P.CLIENTREF = C.LOGICALREF WHERE P.DATE_ BETWEEN @BaslangicTarihi AND @BitisTarihi ORDER BY P.DATE_ DESC', '["firm_no","period","date_from","date_to"]'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  sql_template = EXCLUDED.sql_template,
  description_tr = EXCLUDED.description_tr,
  updated_at = NOW();
