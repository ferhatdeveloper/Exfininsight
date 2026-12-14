/**
 * Logo Mind Insight (Qlik Sense tabanlı) bilgi mimarisi aynası.
 *
 * Mind / Qlik: App → Data model → Fields → Dimensions / Measures (Master items)
 * → Sheets (dashboard) → Visualizations.
 *
 * EXFIN: AppFolder → Query/Model → Fields → MasterItem (dim/measure)
 * → SheetReport → Dashboard pin.
 *
 * Windows Logo Mind Insight binary bu Mac ortamında yok; yapı resmi
 * Qlik/Logo Mind dokümanı + repodaki LogoMind karşılaştırma notlarından
 * birebir hizalanır.
 */

export type MindFieldKind = 'dimension' | 'measure' | 'attribute';

export type MindMasterItem = {
  id: string;
  name: string;
  kind: 'dimension' | 'measure' | 'visualization';
  /** Alan / kolon adı */
  field?: string;
  /** Measure expression (SUM/COUNT/…) */
  expression?: string;
  description?: string;
  format?: 'number' | 'currency' | 'percent' | 'text' | 'date';
};

export type MindAppFolder = {
  id: string;
  name: string;
  description?: string;
  /** Mind/Qlik sheet kategorileri — LOGO ERP rapor klasörleri */
  sheets: MindSheetDef[];
};

export type MindSheetDef = {
  id: string;
  name: string;
  category: string;
  /** Bağlı query pool id veya local AI rapor id */
  queryId?: string;
  description?: string;
  masterItemIds?: string[];
  /** KPI | table | bar — dashboard pin kind */
  vizKind?: 'kpi' | 'table' | 'bar';
};

/** Mind Insight tipik LOGO klasör/katalog yapısı */
export const MIND_APP_FOLDERS: MindAppFolder[] = [
  {
    id: 'mind-yonetici',
    name: 'Yönetici',
    description: 'KPI, trend, top cari/stok, alacak, dönem karşılaştırma',
    sheets: [
      {
        id: 'sheet-yon-kpi',
        name: 'Dönem KPI özeti',
        category: 'Yönetici',
        queryId: 'logo-072',
        vizKind: 'kpi',
        masterItemIds: ['meas-ciro', 'meas-bakiye'],
      },
      {
        id: 'sheet-yon-aylik',
        name: 'Aylık satış ve kâr',
        category: 'Yönetici',
        queryId: 'logo-073',
        vizKind: 'bar',
        masterItemIds: ['dim-tarih', 'meas-ciro'],
      },
      {
        id: 'sheet-yon-donem',
        name: 'Dönem karşılaştırma',
        category: 'Yönetici',
        queryId: 'logo-083',
        vizKind: 'bar',
        masterItemIds: ['dim-tarih', 'meas-ciro'],
      },
      {
        id: 'sheet-yon-alacak',
        name: 'Açık alacak özeti',
        category: 'Yönetici',
        queryId: 'logo-077',
        vizKind: 'table',
        masterItemIds: ['dim-cari-kod', 'meas-bakiye'],
      },
    ],
  },
  {
    id: 'mind-muhasebe',
    name: 'Muhasebe',
    description: 'Mizan, bilanço, gelir tablosu, hesap planı, fişler',
    sheets: [
      {
        id: 'sheet-muh-mizan',
        name: 'Mizan',
        category: 'Muhasebe',
        queryId: 'logo-079',
        vizKind: 'table',
        masterItemIds: ['dim-hesap-kod', 'meas-borc', 'meas-alacak', 'meas-bakiye'],
      },
      {
        id: 'sheet-muh-bilanco',
        name: 'Bilanço özeti',
        category: 'Muhasebe',
        queryId: 'logo-080',
        vizKind: 'bar',
        masterItemIds: ['meas-borc', 'meas-alacak', 'meas-bakiye'],
      },
      {
        id: 'sheet-muh-gelir',
        name: 'Gelir tablosu',
        category: 'Muhasebe',
        queryId: 'logo-081',
        vizKind: 'bar',
        masterItemIds: ['meas-borc', 'meas-alacak'],
      },
      {
        id: 'sheet-muh-hesap',
        name: 'Hesap bakiyeleri',
        category: 'Muhasebe',
        queryId: 'logo-082',
        vizKind: 'table',
        masterItemIds: ['dim-hesap-kod', 'meas-bakiye'],
      },
      {
        id: 'sheet-muh-fis',
        name: 'Muhasebe fişleri',
        category: 'Muhasebe',
        queryId: 'logo-029',
        vizKind: 'table',
        masterItemIds: ['dim-tarih'],
      },
      {
        id: 'sheet-muh-hareket',
        name: 'Muhasebe hareketleri',
        category: 'Muhasebe',
        queryId: 'logo-030',
        vizKind: 'table',
        masterItemIds: ['dim-tarih', 'dim-hesap-kod', 'meas-borc', 'meas-alacak'],
      },
    ],
  },
  {
    id: 'mind-cari',
    name: 'Cari Hesap',
    description: 'Cari kart, bakiye, hareket — Mind cari sheets',
    sheets: [
      {
        id: 'sheet-cari-liste',
        name: 'Cari Hesap Listesi',
        category: 'Cari Hesap',
        queryId: 'logo-001',
        vizKind: 'table',
        masterItemIds: ['dim-cari-kod', 'dim-cari-unvan', 'meas-bakiye'],
      },
      {
        id: 'sheet-cari-bakiye',
        name: 'Cari Bakiyeler',
        category: 'Cari Hesap',
        queryId: 'logo-002',
        vizKind: 'kpi',
        masterItemIds: ['dim-cari-kod', 'meas-borc', 'meas-alacak', 'meas-bakiye'],
      },
      {
        id: 'sheet-cari-hareket',
        name: 'Cari Hareketler',
        category: 'Cari Hesap',
        queryId: 'logo-003',
        vizKind: 'table',
        masterItemIds: ['dim-tarih', 'dim-cari-kod', 'meas-borc', 'meas-alacak'],
      },
      {
        id: 'sheet-cari-yaslandirma',
        name: 'Borç Yaşlandırma (Mind AGING)',
        category: 'Cari Hesap',
        queryId: 'logo-087',
        vizKind: 'table',
        masterItemIds: ['dim-cari-kod', 'meas-bakiye'],
      },
    ],
  },
  {
    id: 'mind-stok',
    name: 'Stok / Malzeme',
    description: 'Stok kartı, envanter, hareket, değer',
    sheets: [
      {
        id: 'sheet-stok-liste',
        name: 'Stok Listesi',
        category: 'Stok',
        queryId: 'logo-006',
        vizKind: 'table',
        masterItemIds: ['dim-malzeme-kod', 'dim-malzeme-ad', 'meas-stok'],
      },
      {
        id: 'sheet-stok-deger',
        name: 'Ambar stok değer',
        category: 'Stok',
        queryId: 'logo-088',
        vizKind: 'table',
        masterItemIds: ['dim-malzeme-kod', 'meas-stok'],
      },
    ],
  },
  {
    id: 'mind-satis',
    name: 'Satış',
    description: 'Fatura, ciro, dönem özeti, analiz',
    sheets: [
      {
        id: 'sheet-satis-ozet',
        name: 'Aylık satış trendi',
        category: 'Satış',
        queryId: 'logo-015',
        vizKind: 'bar',
        masterItemIds: ['dim-tarih', 'meas-ciro'],
      },
      {
        id: 'sheet-satis-genel',
        name: 'Genel analiz (alış/satış)',
        category: 'Satış',
        queryId: 'logo-059',
        vizKind: 'bar',
        masterItemIds: ['dim-tarih', 'meas-ciro'],
      },
      {
        id: 'sheet-top-stok',
        name: 'En çok satılan stoklar',
        category: 'Satış',
        queryId: 'logo-051',
        vizKind: 'bar',
        masterItemIds: ['dim-malzeme-kod', 'meas-ciro'],
      },
    ],
  },
  {
    id: 'mind-finans',
    name: 'Finans / Kasa-Banka',
    description: 'Kasa, banka, çek/senet, tahsilat',
    sheets: [
      {
        id: 'sheet-kasa-analiz',
        name: 'Kasa Analizi (genel durum)',
        category: 'Kasa/Banka',
        queryId: 'logo-100',
        vizKind: 'kpi',
        masterItemIds: ['meas-bakiye'],
      },
      {
        id: 'sheet-kasa-zaman',
        name: 'Zaman Analizi',
        category: 'Kasa/Banka',
        queryId: 'logo-100',
        vizKind: 'bar',
        masterItemIds: ['meas-bakiye'],
      },
      {
        id: 'sheet-kasa-iki-tarih',
        name: 'İki Tarih Arası Genel Durum',
        category: 'Kasa/Banka',
        queryId: 'logo-101',
        vizKind: 'kpi',
        masterItemIds: ['meas-bakiye'],
      },
      {
        id: 'sheet-kasa-bakiye',
        name: 'Kasa bakiyeleri',
        category: 'Kasa/Banka',
        queryId: 'logo-084',
        vizKind: 'kpi',
        masterItemIds: ['meas-bakiye'],
      },
      {
        id: 'sheet-banka-bakiye',
        name: 'Banka bakiyeleri',
        category: 'Kasa/Banka',
        queryId: 'logo-086',
        vizKind: 'kpi',
        masterItemIds: ['meas-bakiye'],
      },
      {
        id: 'sheet-cek-vade',
        name: 'Çek/senet vade',
        category: 'Kasa/Banka',
        queryId: 'logo-085',
        vizKind: 'table',
        masterItemIds: ['meas-bakiye'],
      },
    ],
  },
  {
    id: 'mind-ai',
    name: 'AI Raporlar',
    description: 'Doğal dil ile üretilen raporlar (Mind Insight Advisor benzeri)',
    sheets: [],
  },
];

export const MIND_MASTER_ITEMS: MindMasterItem[] = [
  { id: 'dim-cari-kod', name: 'Cari Kodu', kind: 'dimension', field: 'CODE', format: 'text' },
  { id: 'dim-cari-unvan', name: 'Cari Ünvan', kind: 'dimension', field: 'DEFINITION_', format: 'text' },
  { id: 'dim-malzeme-kod', name: 'Malzeme Kodu', kind: 'dimension', field: 'CODE', format: 'text' },
  { id: 'dim-malzeme-ad', name: 'Malzeme Adı', kind: 'dimension', field: 'NAME', format: 'text' },
  { id: 'dim-hesap-kod', name: 'Hesap Kodu', kind: 'dimension', field: 'HESAP_KODU', format: 'text' },
  { id: 'dim-tarih', name: 'Tarih', kind: 'dimension', field: 'DATE_', format: 'date' },
  { id: 'meas-borc', name: 'Borç', kind: 'measure', field: 'DEBIT', expression: 'SUM(DEBIT)', format: 'currency' },
  { id: 'meas-alacak', name: 'Alacak', kind: 'measure', field: 'CREDIT', expression: 'SUM(CREDIT)', format: 'currency' },
  { id: 'meas-bakiye', name: 'Bakiye', kind: 'measure', field: 'BAKIYE', expression: 'SUM(DEBIT-CREDIT)', format: 'currency' },
  { id: 'meas-stok', name: 'Stok Miktarı', kind: 'measure', field: 'ONHAND', expression: 'SUM(ONHAND)', format: 'number' },
  { id: 'meas-ciro', name: 'Ciro', kind: 'measure', field: 'NETTOTAL', expression: 'SUM(NETTOTAL)', format: 'currency' },
];

export function inferMasterItemsFromColumns(columns: string[]): MindMasterItem[] {
  const moneyRe = /(amount|tutar|debit|credit|borc|alacak|bakiye|balance|total|toplam|price|fiyat|ciro|revenue)/i;
  const dateRe = /(date|tarih|_at$)/i;
  return columns.map((col) => {
    const id = `auto-${col}`;
    if (dateRe.test(col)) {
      return { id, name: col, kind: 'dimension' as const, field: col, format: 'date' as const };
    }
    if (moneyRe.test(col)) {
      return {
        id,
        name: col,
        kind: 'measure' as const,
        field: col,
        expression: `SUM([${col}])`,
        format: 'currency' as const,
      };
    }
    return { id, name: col, kind: 'dimension' as const, field: col, format: 'text' as const };
  });
}
