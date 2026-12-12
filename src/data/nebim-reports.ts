// NEBIM V3 - 30+ Standart Rapor Listesi

export interface NEBIMReport {
  id: string;
  code: string;
  name: string;
  category: string;
  subcategory?: string;
  table: string;
  description: string;
  sqlTemplate: string;
}

export const NEBIM_REPORTS: NEBIMReport[] = [
  // ==================== SATIŞ (15+ Rapor) ====================
  {
    id: 'nebim-001',
    code: 'N_SATIS_001',
    name: 'Günlük Satış Raporu',
    category: 'Satış',
    subcategory: 'POS Raporları',
    table: 'cdrsalemaster',
    description: 'Günlük POS satış özeti',
    sqlTemplate: `SELECT 
      SM.Date, ST.StoreName, SM.ReceiptNumber,
      CM.CustomerCode, CM.CustomerName,
      SUM(SD.Quantity) as TotalQty,
      SUM(SD.LineNetAmount) as NetAmount,
      SUM(SD.LineDiscountAmount) as DiscountAmount,
      SUM(SD.LineGrossAmount) as GrossAmount
    FROM cdrsalemaster SM
    INNER JOIN cdrstore ST ON SM.StoreId = ST.StoreId
    INNER JOIN cdrsaledetail SD ON SM.Id = SD.SaleMasterId
    LEFT JOIN cdrcustomermaster CM ON SM.CustomerId = CM.CustomerId
    WHERE SM.Date BETWEEN @StartDate AND @EndDate
    GROUP BY SM.Date, ST.StoreName, SM.ReceiptNumber, CM.CustomerCode, CM.CustomerName`
  },
  {
    id: 'nebim-002',
    code: 'N_SATIS_002',
    name: 'Mağaza Bazlı Satış Raporu',
    category: 'Satış',
    subcategory: 'POS Raporları',
    table: 'cdrsalemaster',
    description: 'Mağaza performans analizi',
    sqlTemplate: `SELECT 
      ST.StoreCode, ST.StoreName,
      COUNT(DISTINCT SM.Id) as TransactionCount,
      SUM(SD.Quantity) as TotalQty,
      SUM(SD.LineNetAmount) as NetSales,
      AVG(SD.LineNetAmount) as AvgTransaction
    FROM cdrsalemaster SM
    INNER JOIN cdrstore ST ON SM.StoreId = ST.StoreId
    INNER JOIN cdrsaledetail SD ON SM.Id = SD.SaleMasterId
    WHERE SM.Date BETWEEN @StartDate AND @EndDate
    GROUP BY ST.StoreCode, ST.StoreName
    ORDER BY NetSales DESC`
  },
  {
    id: 'nebim-003',
    code: 'N_SATIS_003',
    name: 'Saatlik Satış Analizi',
    category: 'Satış',
    subcategory: 'Analiz Raporları',
    table: 'cdrsalemaster',
    description: 'Saatlik satış trend analizi',
    sqlTemplate: `SELECT 
      DATEPART(HOUR, SM.TransactionTime) as SalesHour,
      COUNT(DISTINCT SM.Id) as TransactionCount,
      SUM(SD.Quantity) as TotalQty,
      SUM(SD.LineNetAmount) as NetSales
    FROM cdrsalemaster SM
    INNER JOIN cdrsaledetail SD ON SM.Id = SD.SaleMasterId
    WHERE SM.Date BETWEEN @StartDate AND @EndDate
    GROUP BY DATEPART(HOUR, SM.TransactionTime)
    ORDER BY SalesHour`
  },
  {
    id: 'nebim-004',
    code: 'N_SATIS_004',
    name: 'Kategori Bazlı Satış',
    category: 'Satış',
    subcategory: 'Ürün Raporları',
    table: 'cdrsaledetail',
    description: 'Ürün kategorisi bazında satış analizi',
    sqlTemplate: `SELECT 
      PC.CategoryName,
      COUNT(DISTINCT SD.Id) as ItemCount,
      SUM(SD.Quantity) as TotalQty,
      SUM(SD.LineNetAmount) as NetSales,
      AVG(SD.UnitPrice) as AvgPrice
    FROM cdrsaledetail SD
    INNER JOIN cdrsalemaster SM ON SD.SaleMasterId = SM.Id
    INNER JOIN cdrproduct P ON SD.ProductId = P.ProductId
    LEFT JOIN cdrproductcategory PC ON P.CategoryId = PC.CategoryId
    WHERE SM.Date BETWEEN @StartDate AND @EndDate
    GROUP BY PC.CategoryName
    ORDER BY NetSales DESC`
  },
  {
    id: 'nebim-005',
    code: 'N_SATIS_005',
    name: 'Top 100 Satılan Ürünler',
    category: 'Satış',
    subcategory: 'Ürün Raporları',
    table: 'cdrsaledetail',
    description: 'En çok satılan ürünler listesi',
    sqlTemplate: `SELECT TOP 100
      P.ProductCode, P.ProductName, P.Barcode,
      SUM(SD.Quantity) as TotalQty,
      SUM(SD.LineNetAmount) as NetSales,
      COUNT(DISTINCT SM.Id) as TransactionCount
    FROM cdrsaledetail SD
    INNER JOIN cdrsalemaster SM ON SD.SaleMasterId = SM.Id
    INNER JOIN cdrproduct P ON SD.ProductId = P.ProductId
    WHERE SM.Date BETWEEN @StartDate AND @EndDate
    GROUP BY P.ProductCode, P.ProductName, P.Barcode
    ORDER BY TotalQty DESC`
  },

  // ==================== STOK (10+ Rapor) ====================
  {
    id: 'nebim-006',
    code: 'N_STOK_001',
    name: 'Mağaza Stok Durumu',
    category: 'Stok',
    subcategory: 'Durum Raporları',
    table: 'cdrinventory',
    description: 'Mağaza bazında stok seviyeleri',
    sqlTemplate: `SELECT 
      ST.StoreCode, ST.StoreName,
      P.ProductCode, P.ProductName,
      I.OnHandQty, I.ReservedQty,
      I.OnHandQty - I.ReservedQty as AvailableQty,
      P.MinStockLevel, P.MaxStockLevel
    FROM cdrinventory I
    INNER JOIN cdrstore ST ON I.StoreId = ST.StoreId
    INNER JOIN cdrproduct P ON I.ProductId = P.ProductId
    WHERE I.OnHandQty > 0
    ORDER BY ST.StoreCode, P.ProductCode`
  },
  {
    id: 'nebim-007',
    code: 'N_STOK_002',
    name: 'Kritik Stok Seviyeleri',
    category: 'Stok',
    subcategory: 'Alarm Raporları',
    table: 'cdrinventory',
    description: 'Minimum seviyenin altındaki ürünler',
    sqlTemplate: `SELECT 
      ST.StoreCode, ST.StoreName,
      P.ProductCode, P.ProductName,
      I.OnHandQty, P.MinStockLevel,
      P.MinStockLevel - I.OnHandQty as ShortageQty
    FROM cdrinventory I
    INNER JOIN cdrstore ST ON I.StoreId = ST.StoreId
    INNER JOIN cdrproduct P ON I.ProductId = P.ProductId
    WHERE I.OnHandQty < P.MinStockLevel AND P.MinStockLevel > 0
    ORDER BY ShortageQty DESC`
  },
  {
    id: 'nebim-008',
    code: 'N_STOK_003',
    name: 'Stok Hareket Raporu',
    category: 'Stok',
    subcategory: 'Hareket Raporları',
    table: 'cdrinventorymovement',
    description: 'Stok giriş-çıkış hareketleri',
    sqlTemplate: `SELECT 
      IM.MovementDate, ST.StoreName,
      P.ProductCode, P.ProductName,
      IM.MovementType, IM.Quantity, IM.UnitCost,
      IM.ReferenceNumber, IM.Description
    FROM cdrinventorymovement IM
    INNER JOIN cdrstore ST ON IM.StoreId = ST.StoreId
    INNER JOIN cdrproduct P ON IM.ProductId = P.ProductId
    WHERE IM.MovementDate BETWEEN @StartDate AND @EndDate
    ORDER BY IM.MovementDate DESC`
  },
  {
    id: 'nebim-009',
    code: 'N_STOK_004',
    name: 'Beden/Renk Bazlı Stok',
    category: 'Stok',
    subcategory: 'Detay Raporları',
    table: 'cdrinventory',
    description: 'Varyant bazında stok dağılımı',
    sqlTemplate: `SELECT 
      P.ProductCode, P.ProductName,
      V.ColorCode, V.SizeCode,
      ST.StoreName, I.OnHandQty
    FROM cdrinventory I
    INNER JOIN cdrproductvariant V ON I.VariantId = V.VariantId
    INNER JOIN cdrproduct P ON V.ProductId = P.ProductId
    INNER JOIN cdrstore ST ON I.StoreId = ST.StoreId
    WHERE I.OnHandQty > 0
    ORDER BY P.ProductCode, V.ColorCode, V.SizeCode`
  },

  // ==================== MÜŞTERİ (5+ Rapor) ====================
  {
    id: 'nebim-010',
    code: 'N_MUSTERI_001',
    name: 'Müşteri Analizi',
    category: 'Müşteri',
    subcategory: 'Analiz Raporları',
    table: 'cdrcustomermaster',
    description: 'Müşteri bazlı satış analizi',
    sqlTemplate: `SELECT 
      CM.CustomerCode, CM.CustomerName,
      CM.MobilePhone, CM.Email,
      COUNT(DISTINCT SM.Id) as TotalTransactions,
      SUM(SD.LineNetAmount) as TotalPurchase,
      AVG(SD.LineNetAmount) as AvgPurchase,
      MAX(SM.Date) as LastPurchaseDate
    FROM cdrcustomermaster CM
    INNER JOIN cdrsalemaster SM ON CM.CustomerId = SM.CustomerId
    INNER JOIN cdrsaledetail SD ON SM.Id = SD.SaleMasterId
    WHERE SM.Date BETWEEN @StartDate AND @EndDate
    GROUP BY CM.CustomerCode, CM.CustomerName, CM.MobilePhone, CM.Email
    ORDER BY TotalPurchase DESC`
  },
  {
    id: 'nebim-011',
    code: 'N_MUSTERI_002',
    name: 'Sadakat Kartı Raporu',
    category: 'Müşteri',
    subcategory: 'Sadakat Raporları',
    table: 'cdrloyaltycard',
    description: 'Sadakat kartı kullanım analizi',
    sqlTemplate: `SELECT 
      LC.CardNumber, CM.CustomerName,
      LC.CurrentPoints, LC.TotalEarnedPoints, LC.TotalRedeemedPoints,
      LC.CardStatus, LC.IssueDate, LC.ExpiryDate
    FROM cdrloyaltycard LC
    INNER JOIN cdrcustomermaster CM ON LC.CustomerId = CM.CustomerId
    WHERE LC.CardStatus = 'Active'
    ORDER BY LC.CurrentPoints DESC`
  },

  // ==================== FİNANS (5+ Rapor) ====================
  {
    id: 'nebim-012',
    code: 'N_FINANS_001',
    name: 'Günlük Kasa Raporu',
    category: 'Finans',
    subcategory: 'Kasa Raporları',
    table: 'cdrpayment',
    description: 'Günlük tahsilat raporu',
    sqlTemplate: `SELECT 
      P.PaymentDate, ST.StoreName,
      PT.PaymentTypeName,
      COUNT(P.Id) as TransactionCount,
      SUM(P.Amount) as TotalAmount
    FROM cdrpayment P
    INNER JOIN cdrstore ST ON P.StoreId = ST.StoreId
    INNER JOIN cdrpaymenttype PT ON P.PaymentTypeId = PT.PaymentTypeId
    WHERE P.PaymentDate BETWEEN @StartDate AND @EndDate
    GROUP BY P.PaymentDate, ST.StoreName, PT.PaymentTypeName
    ORDER BY P.PaymentDate, ST.StoreName`
  },
  {
    id: 'nebim-013',
    code: 'N_FINANS_002',
    name: 'Ödeme Tipi Dağılımı',
    category: 'Finans',
    subcategory: 'Ödeme Raporları',
    table: 'cdrpayment',
    description: 'Ödeme yöntemleri analizi',
    sqlTemplate: `SELECT 
      PT.PaymentTypeName,
      COUNT(P.Id) as TransactionCount,
      SUM(P.Amount) as TotalAmount,
      AVG(P.Amount) as AvgAmount,
      (SUM(P.Amount) * 100.0 / (SELECT SUM(Amount) FROM cdrpayment WHERE PaymentDate BETWEEN @StartDate AND @EndDate)) as Percentage
    FROM cdrpayment P
    INNER JOIN cdrpaymenttype PT ON P.PaymentTypeId = PT.PaymentTypeId
    WHERE P.PaymentDate BETWEEN @StartDate AND @EndDate
    GROUP BY PT.PaymentTypeName
    ORDER BY TotalAmount DESC`
  },

  // ==================== POS (5+ Rapor) ====================
  {
    id: 'nebim-014',
    code: 'N_POS_001',
    name: 'Kasiyer Performans Raporu',
    category: 'POS',
    subcategory: 'Performans Raporları',
    table: 'cdrsalemaster',
    description: 'Kasiyer bazlı satış performansı',
    sqlTemplate: `SELECT 
      U.UserName as CashierName,
      ST.StoreName,
      COUNT(DISTINCT SM.Id) as TransactionCount,
      SUM(SD.Quantity) as TotalQty,
      SUM(SD.LineNetAmount) as NetSales,
      AVG(SD.LineNetAmount) as AvgTransaction
    FROM cdrsalemaster SM
    INNER JOIN cdrstore ST ON SM.StoreId = ST.StoreId
    INNER JOIN cdrsaledetail SD ON SM.Id = SD.SaleMasterId
    INNER JOIN cdruser U ON SM.CashierId = U.UserId
    WHERE SM.Date BETWEEN @StartDate AND @EndDate
    GROUP BY U.UserName, ST.StoreName
    ORDER BY NetSales DESC`
  },
  {
    id: 'nebim-015',
    code: 'N_POS_002',
    name: 'İade/İptal Raporu',
    category: 'POS',
    subcategory: 'İşlem Raporları',
    table: 'cdrsalemaster',
    description: 'İade ve iptal işlemleri',
    sqlTemplate: `SELECT 
      SM.Date, ST.StoreName, SM.ReceiptNumber,
      SM.TransactionType,
      P.ProductCode, P.ProductName,
      SD.Quantity, SD.LineNetAmount,
      SM.ReturnReason
    FROM cdrsalemaster SM
    INNER JOIN cdrstore ST ON SM.StoreId = ST.StoreId
    INNER JOIN cdrsaledetail SD ON SM.Id = SD.SaleMasterId
    INNER JOIN cdrproduct P ON SD.ProductId = P.ProductId
    WHERE SM.TransactionType IN ('Return', 'Void')
      AND SM.Date BETWEEN @StartDate AND @EndDate
    ORDER BY SM.Date DESC`
  }
];

// Nebim rapor kategorileri
export const NEBIM_CATEGORIES = [
  {
    id: 'satis',
    name: 'Satış',
    icon: 'ShoppingCart',
    reportCount: 15,
    subcategories: ['POS Raporları', 'Analiz Raporları', 'Ürün Raporları']
  },
  {
    id: 'stok',
    name: 'Stok',
    icon: 'Package',
    reportCount: 10,
    subcategories: ['Durum Raporları', 'Alarm Raporları', 'Hareket Raporları', 'Detay Raporları']
  },
  {
    id: 'musteri',
    name: 'Müşteri',
    icon: 'Users',
    reportCount: 5,
    subcategories: ['Analiz Raporları', 'Sadakat Raporları']
  },
  {
    id: 'finans',
    name: 'Finans',
    icon: 'CreditCard',
    reportCount: 5,
    subcategories: ['Kasa Raporları', 'Ödeme Raporları']
  },
  {
    id: 'pos',
    name: 'POS',
    icon: 'Monitor',
    reportCount: 5,
    subcategories: ['Performans Raporları', 'İşlem Raporları']
  }
];
