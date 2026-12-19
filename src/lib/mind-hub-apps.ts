/**
 * Hazır analiz panelleri (eski Mind Hub app tanımları).
 * Menüde ayrı “Mind Hub” yok — Dashboard’larım / ERP gruplarına gömülü.
 *
 * Hazır paneller: Yönetici · Dönem · Cari risk · Tahsilat · Nakit · Stok & maliyet · Plasiyer · Sipariş
 */

import { LOGO_REPORTS, type LOGOReport } from '@/data/logo-reports';
import { filterKdvReportsForCountry, isKdvRelatedReport } from '@/lib/tenant-country';
import type { ErpDashboardGroup } from '@/lib/erp-dashboard-groups';

export type MindHubStreamId = 'work' | 'published' | 'logo' | 'marjan' | 'monitoring';

export type MindHubSheet = {
  id: string;
  name: string;
  subtitle?: string;
  /** Bağlı LOGO query id — yoksa overview’de placeholder */
  queryId?: string;
  /** Mind özel sheet layout */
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
};

export type MindHubApp = {
  id: string;
  name: string;
  /** Stream(s) where the card appears */
  streams: MindHubStreamId[];
  description?: string;
  accent?: 'debt' | 'finance' | 'inventory' | 'cash' | 'sales' | 'collection' | 'default';
  sheets: MindHubSheet[];
  /** Öncelik — grid sıralaması */
  priority?: number;
};

export const MIND_HUB_STREAMS: {
  id: MindHubStreamId;
  label: string;
  section: 'personal' | 'streams';
}[] = [
  { id: 'work', label: 'Work', section: 'personal' },
  { id: 'published', label: 'Published', section: 'personal' },
  { id: 'logo', label: 'LOGO', section: 'streams' },
  { id: 'marjan', label: 'MARJAN', section: 'streams' },
  { id: 'monitoring', label: 'Monitoring apps', section: 'streams' },
];

/**
 * Hazır panel tanımları — dönem özeti + yönetici ihtiyaçlarına göre.
 */
export const MIND_HUB_APPS: MindHubApp[] = [
  {
    id: 'app-yonetici-ozet',
    name: 'Yönetici özet',
    streams: ['work', 'logo', 'marjan'],
    description: 'KPI · satış · nakit · risk',
    accent: 'sales',
    priority: 1,
    sheets: [
      {
        id: 'sheet-yon-kpi',
        name: 'Yönetici KPI',
        subtitle: 'Ciro · kâr · alacak · cari',
        queryId: 'logo-072',
      },
      {
        id: 'sheet-karlilik-kpi',
        name: 'Kârlılık KPI',
        subtitle: 'Net ciro · maliyet · brüt kâr',
        queryId: 'logo-108',
      },
      {
        id: 'sheet-aylik-satis',
        name: 'Aylık satış trendi',
        subtitle: 'Ay bazında net ciro',
        queryId: 'logo-073',
      },
      {
        id: 'sheet-donem-karsilastir',
        name: 'Dönem karşılaştırma',
        subtitle: 'Aylık satış / fatura',
        queryId: 'logo-083',
      },
      {
        id: 'sheet-top-cari',
        name: 'Top cari satış',
        subtitle: 'En yüksek ciro cariler',
        queryId: 'logo-074',
      },
      {
        id: 'sheet-acik-alacak',
        name: 'Açık alacak',
        subtitle: 'Borç bakiyeli cariler',
        queryId: 'logo-077',
      },
      {
        id: 'sheet-nakit-ozet',
        name: 'Nakit pozisyon',
        subtitle: 'Kasa + banka',
        queryId: 'logo-105',
      },
      {
        id: 'sheet-risk-ozet',
        name: 'Cari risk aşımı',
        subtitle: 'Limit / aşım',
        queryId: 'logo-104',
      },
    ],
  },
  {
    id: 'app-donem-ozet',
    name: 'Dönem paneli',
    streams: ['work', 'logo', 'marjan'],
    description: 'Mizan · bilanço · gelir · muavin · kapanış',
    accent: 'finance',
    priority: 2,
    sheets: [
      {
        id: 'sheet-finans-ozet',
        name: 'Özet',
        subtitle: 'KPI · mizan bakiyeleri',
        queryId: 'logo-079',
        sheetKind: 'finans-ozet',
      },
      {
        id: 'sheet-mizan',
        name: 'Mizan',
        subtitle: 'Hesap bakiyeleri',
        queryId: 'logo-079',
        sheetKind: 'finans-table',
      },
      {
        id: 'sheet-bilanco',
        name: 'Bilanço',
        subtitle: '1–5 sınıf özeti',
        queryId: 'logo-080',
        sheetKind: 'finans-table',
      },
      {
        id: 'sheet-gelir',
        name: 'Gelir tablosu',
        subtitle: '6–7 sınıf gelir/gider',
        queryId: 'logo-081',
        sheetKind: 'finans-table',
      },
      {
        id: 'sheet-hesap-bakiye',
        name: 'Hesap bakiyeleri',
        subtitle: 'Hesap planı + dönem',
        queryId: 'logo-082',
        sheetKind: 'finans-table',
      },
      {
        id: 'sheet-kdv-ozet',
        name: 'KDV özeti',
        subtitle: 'Satış / alış / iade matrah',
        queryId: 'logo-102',
      },
      {
        id: 'sheet-kdv-hesap',
        name: 'KDV hesapları (191/391)',
        subtitle: 'İndirilecek / hesaplanan',
        queryId: 'logo-103',
      },
      {
        id: 'sheet-kdv-satir',
        name: 'KDV satır detay',
        subtitle: 'Cari · stok · matrah',
        queryId: 'logo-127',
      },
      {
        id: 'sheet-kdv-aylik',
        name: 'KDV aylık trend',
        subtitle: 'Ay × oran × işlem',
        queryId: 'logo-128',
      },
      {
        id: 'sheet-kdv-kontrol',
        name: 'KDV beyanname kontrol',
        subtitle: 'STLINE vs 191/391',
        queryId: 'logo-129',
      },
      {
        id: 'sheet-muavin',
        name: 'Muavin özet',
        subtitle: 'Yoğun hesaplar',
        queryId: 'logo-107',
      },
      {
        id: 'sheet-muavin-detay',
        name: 'Muavin detay',
        subtitle: 'Hesap hareket satırları',
        queryId: 'logo-122',
      },
      {
        id: 'sheet-masraf-merkezi',
        name: 'Masraf merkezi / proje',
        subtitle: 'Net tutar · maliyet özet',
        queryId: 'logo-123',
      },
      {
        id: 'sheet-donem-kapanis',
        name: 'Dönem kapanış kontrol',
        subtitle: 'Mizan · cari 120/320 · nakit',
        queryId: 'logo-124',
      },
      {
        id: 'sheet-sabit-kiymet',
        name: 'Sabit kıymet (25x)',
        subtitle: 'EMUHACC 25x bakiye özeti',
        queryId: 'logo-126',
      },
      {
        id: 'sheet-cek-vade',
        name: 'Çek/senet vade',
        subtitle: 'Portföy yaşlandırma',
        queryId: 'logo-085',
      },
      {
        id: 'sheet-likidite',
        name: 'Likidite oranları',
        subtitle: 'Bilanço türev',
        queryId: 'logo-080',
        sheetKind: 'finans-oran',
      },
      {
        id: 'sheet-karlilik-oran',
        name: 'Karlılık oranları',
        subtitle: 'Gelir tablosu türev',
        queryId: 'logo-081',
        sheetKind: 'finans-oran',
      },
    ],
  },
  {
    id: 'app-cari-risk',
    name: 'Cari risk / yaşlandırma',
    streams: ['work', 'logo', 'marjan'],
    description: 'Yaşlandırma · risk aşımı · borç/alacak · açık alacak',
    accent: 'debt',
    priority: 3,
    sheets: [
      {
        id: 'sheet-aging-report',
        name: 'Aging Report',
        subtitle: 'Gün dilimleri · Branch · Salesman',
        queryId: 'logo-087',
        sheetKind: 'aging',
      },
      {
        id: 'sheet-risk-asim',
        name: 'Cari risk aşımı',
        subtitle: 'Limit · kalan · aşım',
        queryId: 'logo-104',
      },
      {
        id: 'sheet-risk-analiz',
        name: 'Cari risk analizi',
        subtitle: 'RISKLIMIT kullanım',
        queryId: 'logo-005',
      },
      {
        id: 'sheet-yaslandirma',
        name: 'Cari yaşlandırma',
        subtitle: '0-30 / 31-60 / 61-90 / 90+',
        queryId: 'logo-004',
      },
      {
        id: 'sheet-borc-alacak',
        name: 'Borç alacak (bölgeli)',
        subtitle: 'Bakiye · son tahsilat',
        queryId: 'logo-094',
        sheetKind: 'sales-ar-ap',
      },
      {
        id: 'sheet-acik-alacak',
        name: 'Açık alacak',
        subtitle: 'Borç bakiyeli cariler',
        queryId: 'logo-077',
      },
      {
        id: 'sheet-cari-bakiye',
        name: 'Cari bakiyeler',
        subtitle: 'Tüm cari bakiye listesi',
        queryId: 'logo-002',
      },
      {
        id: 'sheet-vade-plani',
        name: 'Vade planı',
        subtitle: 'Dilimler · kalan tutar',
        queryId: 'logo-114',
      },
      {
        id: 'sheet-dovizli-cari-ekstre',
        name: 'Dövizli cari ekstre',
        subtitle: 'CLFLINE · kur · CURCODE',
        queryId: 'logo-111',
      },
    ],
  },
  {
    id: 'app-nakit',
    name: 'Nakit (kasa + banka)',
    streams: ['work', 'logo', 'marjan'],
    description: 'Pozisyon · kasa · banka · çek',
    accent: 'cash',
    priority: 4,
    sheets: [
      {
        id: 'sheet-nakit-pozisyon',
        name: 'Nakit pozisyon',
        subtitle: 'Kasa + banka konsolide',
        queryId: 'logo-105',
      },
      {
        id: 'sheet-kasa-ozet',
        name: 'Kasa özet',
        subtitle: 'KPI + kasa kartları',
        queryId: 'logo-100',
        sheetKind: 'kasa-ozet',
      },
      {
        id: 'sheet-kasa-analiz',
        name: 'Kasa genel durum',
        subtitle: 'Borç · Alacak · Bakiye',
        queryId: 'logo-100',
        sheetKind: 'kasa',
      },
      {
        id: 'sheet-kasa-zaman',
        name: 'Kasa zaman analizi',
        subtitle: 'Aylık / çeyrek / hafta',
        queryId: 'logo-100',
        sheetKind: 'kasa-zaman',
      },
      {
        id: 'sheet-kasa-iki-tarih',
        name: 'Kasa iki tarih arası',
        subtitle: 'Dönem başı / içi / sonu',
        queryId: 'logo-101',
        sheetKind: 'kasa-iki-tarih',
      },
      {
        id: 'sheet-kasa-bakiye',
        name: 'Kasa bakiyeleri',
        queryId: 'logo-084',
      },
      {
        id: 'sheet-kasa-ekstre',
        name: 'Kasa ekstresi',
        queryId: 'logo-095',
      },
      {
        id: 'sheet-banka-bakiye',
        name: 'Banka bakiyeleri',
        queryId: 'logo-086',
      },
      {
        id: 'sheet-banka-durum',
        name: 'Banka durum',
        queryId: 'logo-092',
      },
      {
        id: 'sheet-banka-hareket',
        name: 'Banka hareketleri',
        queryId: 'logo-093',
      },
      {
        id: 'sheet-banka-mutabakat',
        name: 'Banka mutabakat',
        subtitle: 'Borç · alacak · net · fiş',
        queryId: 'logo-115',
      },
      {
        id: 'sheet-cek-vade',
        name: 'Çek/senet vade',
        queryId: 'logo-085',
      },
      {
        id: 'sheet-cek-portfoy-detay',
        name: 'Çek/senet portföy detay',
        subtitle: 'Satır · cari · vade günü',
        queryId: 'logo-110',
      },
    ],
  },
  {
    id: 'app-stok-maliyet',
    name: 'Stok & maliyet',
    streams: ['work', 'logo', 'marjan'],
    description: 'Envanter · maliyet · kârlılık · ambar değeri',
    accent: 'inventory',
    priority: 5,
    sheets: [
      {
        id: 'sheet-inv',
        name: 'Inventory report',
        subtitle: 'LOCATION × ton · ambar · ürün',
        queryId: 'logo-088',
        sheetKind: 'inventory',
      },
      {
        id: 'sheet-stok-maliyet',
        name: 'Stok maliyet özeti',
        subtitle: 'Grup bazında stok değeri',
        queryId: 'logo-106',
      },
      {
        id: 'sheet-stok-deger',
        name: 'Ambar stok değeri',
        subtitle: 'Ambar bazında değer',
        queryId: 'logo-078',
      },
      {
        id: 'sheet-stok-aylik',
        name: 'Stok değer aylık',
        subtitle: 'Stok değer + satış miktarı',
        queryId: 'logo-097',
      },
      {
        id: 'sheet-satis-karlilik',
        name: 'Satış detay kârlılık',
        subtitle: 'Maliyet · kâr · oran',
        queryId: 'logo-096',
        sheetKind: 'sales-detailed',
      },
      {
        id: 'sheet-karlilik-kpi',
        name: 'Dönem kârlılık KPI',
        subtitle: 'Net ciro / maliyet / brüt kâr',
        queryId: 'logo-108',
      },
      {
        id: 'sheet-stok-grup',
        name: 'Stok grup satış',
        subtitle: 'Grup net ciro',
        queryId: 'logo-075',
      },
      {
        id: 'sheet-seri-lot',
        name: 'Seri / lot stok',
        subtitle: 'Lot/seri · miktar · ambar',
        queryId: 'logo-118',
      },
      {
        id: 'sheet-konsinye',
        name: 'Konsinye / emanet',
        subtitle: 'TRCODE 12/13 · cari · stok',
        queryId: 'logo-119',
      },
      {
        id: 'sheet-iskonto-sapma',
        name: 'İskonto sapması',
        subtitle: 'Liste fiyat vs net · DISTDISC',
        queryId: 'logo-120',
      },
      {
        id: 'sheet-sayim-transfer',
        name: 'Sayım / transfer fark',
        subtitle: 'TRCODE 25 · 50/51 · ambar',
        queryId: 'logo-121',
      },
    ],
  },
  {
    id: 'app-plasiyer',
    name: 'Plasiyer / saha performans',
    streams: ['work', 'logo', 'marjan'],
    description: 'Plasiyer · bölge · hedef · ürün satış',
    accent: 'collection',
    priority: 6,
    sheets: [
      {
        id: 'sheet-pl-performans',
        name: 'Plasiyer performans',
        subtitle: 'Nokta · ürün · brüt kâr',
        queryId: 'logo-090',
        sheetKind: 'sales-salesman',
      },
      {
        id: 'sheet-pl-hedef',
        name: 'Plasiyer hedef analizi',
        subtitle: 'Gerçek / hedef başarı %',
        queryId: 'logo-099',
      },
      {
        id: 'sheet-pl-urun',
        name: 'Plasiyer ürün satış',
        subtitle: 'Ürün × plasiyer × bölge',
        queryId: 'logo-091',
      },
      {
        id: 'sheet-satis-elemani',
        name: 'Satış elemanı özet',
        subtitle: 'Yönetici plasiyer ciro',
        queryId: 'logo-076',
      },
      {
        id: 'sheet-bolgesel',
        name: 'Bölgesel satış',
        subtitle: 'Ürün × bölge net ciro',
        queryId: 'logo-089',
        sheetKind: 'sales-region',
      },
      {
        id: 'sheet-musteri-aylik',
        name: 'Müşteri aylık satış',
        queryId: 'logo-098',
      },
      {
        id: 'sheet-iade-analiz',
        name: 'Satış iade analizi',
        subtitle: 'Cari · stok · plasiyer · ay',
        queryId: 'logo-116',
      },
    ],
  },
  {
    id: 'app-uretim',
    name: 'Üretim',
    streams: ['work', 'logo', 'marjan'],
    description: 'Emir · fire / WIP',
    accent: 'inventory',
    priority: 5.5,
    sheets: [
      {
        id: 'sheet-uretim-fire',
        name: 'Üretim fire / WIP',
        subtitle: 'Plan · gerçekleşen · fire',
        queryId: 'logo-125',
      },
      {
        id: 'sheet-uretim-emir',
        name: 'Üretim emirleri',
        subtitle: 'Emir listesi',
        queryId: 'logo-021',
      },
    ],
  },
  {
    id: 'app-tahsilat-raporu',
    name: 'Tahsilat Raporu',
    streams: ['work', 'logo', 'marjan'],
    description: 'Müşteri · plasiyer · günlük tahsilat · IQD/USD',
    accent: 'collection',
    priority: 3.5,
    sheets: [
      {
        id: 'sheet-tahsilat-raporu',
        name: 'Tahsilat Raporu',
        subtitle: 'Müşteri · plasiyer · günlük · filtreler',
        queryId: 'logo-109',
        sheetKind: 'tahsilat',
      },
      {
        id: 'sheet-tahsilat-liste',
        name: 'Tahsilat listesi',
        subtitle: 'CLFLINE satır listesi',
        queryId: 'logo-060',
      },
      {
        id: 'sheet-odeme-listesi',
        name: 'Ödeme listesi',
        subtitle: 'Nakit ödeme · gönderilen havale',
        queryId: 'logo-117',
      },
    ],
  },
  {
    id: 'app-siparis',
    name: 'Sipariş',
    streams: ['work', 'logo', 'marjan'],
    description: 'Açık sipariş · sevk · fatura bağlantısı',
    accent: 'sales',
    priority: 5.5,
    sheets: [
      {
        id: 'sheet-acik-siparis',
        name: 'Açık sipariş durum',
        subtitle: 'Kalan > 0 · STATUS açık',
        queryId: 'logo-112',
      },
      {
        id: 'sheet-siparis-sevk-fatura',
        name: 'Sipariş sevk / fatura',
        subtitle: 'ORFLINE → irsaliye / fatura',
        queryId: 'logo-113',
      },
    ],
  },
];

/** Ülke kapısına göre sheet’leri süzülmüş app kopyası */
export function visibleMindApp(app: MindHubApp): MindHubApp {
  return {
    ...app,
    sheets: filterKdvReportsForCountry(
      app.sheets.filter((s) => !isKdvRelatedReport({ id: s.id, name: s.name, queryId: s.queryId, subtitle: s.subtitle })),
    ),
  };
}

export function visibleMindHubApps(apps: MindHubApp[] = MIND_HUB_APPS): MindHubApp[] {
  return apps
    .map(visibleMindApp)
    .filter((a) => a.sheets.length > 0)
    .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99) || a.name.localeCompare(b.name, 'tr'));
}

export function mindAppsForStream(stream: MindHubStreamId): MindHubApp[] {
  return visibleMindHubApps(MIND_HUB_APPS.filter((a) => a.streams.includes(stream)));
}

/** Hazır app → canlı OperationalDashboard preset id */
export const PREPARED_APP_LIVE_PRESET: Record<string, string> = {
  'app-yonetici-ozet': 'preset-yonetici-ozet',
  'app-donem-ozet': 'preset-donem-ozet',
  'app-cari-risk': 'preset-cari-risk',
  'app-nakit': 'preset-nakit',
  'app-stok-maliyet': 'preset-stok-maliyet',
  'app-plasiyer': 'preset-plasiyer',
  'app-tahsilat-raporu': 'preset-tahsilat',
};

/** Eski app id → yeni (localStorage / URL) */
const APP_ID_ALIASES: Record<string, string> = {
  'app-mali-musavir': 'app-donem-ozet',
};

export function resolveMindAppId(appId: string): string {
  return APP_ID_ALIASES[appId] || appId;
}

export function livePresetForApp(appId: string): string | undefined {
  const resolved = resolveMindAppId(appId);
  return PREPARED_APP_LIVE_PRESET[resolved] || PREPARED_APP_LIVE_PRESET[appId];
}

export function findMindApp(appId: string): MindHubApp | undefined {
  const resolved = resolveMindAppId(appId);
  const raw = MIND_HUB_APPS.find((a) => a.id === resolved);
  return raw ? visibleMindApp(raw) : undefined;
}

export function findMindSheet(
  appId: string,
  sheetId: string,
): { app: MindHubApp; sheet: MindHubSheet } | undefined {
  const app = findMindApp(appId);
  if (!app) return undefined;
  const sheet = app.sheets.find((s) => s.id === sheetId);
  if (!sheet) return undefined;
  if (isKdvRelatedReport({ id: sheet.id, name: sheet.name, queryId: sheet.queryId, subtitle: sheet.subtitle })) {
    return undefined;
  }
  return { app, sheet };
}

/** Aging raporu query id — ReportViewer özel sheet */
export const MIND_AGING_QUERY_ID = 'logo-087';
/** Inventory Mind sheet */
export const MIND_INVENTORY_QUERY_ID = 'logo-088';
/** Tahsilat Raporu Mind sheet */
export const MIND_TAHSILAT_QUERY_ID = 'logo-109';
/** Kasa Analizi (Qlik genel durum / zaman) */
export const MIND_KASA_ANALIZ_QUERY_ID = 'logo-100';
/** Kasa iki tarih arası */
export const MIND_KASA_IKI_TARIH_QUERY_ID = 'logo-101';

export type KasaSheetKind = 'kasa' | 'kasa-ozet' | 'kasa-zaman' | 'kasa-iki-tarih';

export function isMindAgingQuery(queryId: string | undefined | null): boolean {
  return queryId === MIND_AGING_QUERY_ID;
}

export function isMindInventoryQuery(queryId: string | undefined | null): boolean {
  return queryId === MIND_INVENTORY_QUERY_ID;
}

export function isMindTahsilatQuery(queryId: string | undefined | null): boolean {
  return queryId === MIND_TAHSILAT_QUERY_ID;
}

export function isMindKasaAnalizQuery(queryId: string | undefined | null): boolean {
  return queryId === MIND_KASA_ANALIZ_QUERY_ID;
}

export function isMindKasaIkiTarihQuery(queryId: string | undefined | null): boolean {
  return queryId === MIND_KASA_IKI_TARIH_QUERY_ID;
}

export function resolveKasaSheetKind(
  queryId: string | undefined | null,
  sheetKind?: string | null,
): KasaSheetKind | null {
  if (sheetKind === 'kasa' || sheetKind === 'kasa-ozet' || sheetKind === 'kasa-zaman') {
    return sheetKind;
  }
  if (sheetKind === 'kasa-iki-tarih' || isMindKasaIkiTarihQuery(queryId)) {
    return 'kasa-iki-tarih';
  }
  if (isMindKasaAnalizQuery(queryId)) return 'kasa';
  return null;
}

export type InsightSheetKind =
  | 'finans-ozet'
  | 'finans-table'
  | 'finans-oran'
  | 'sales-region'
  | 'sales-detailed'
  | 'sales-salesman'
  | 'sales-ar-ap'
  | 'sales-region-usd';

const INSIGHT_SHEET_KINDS = new Set<string>([
  'finans-ozet',
  'finans-table',
  'finans-oran',
  'sales-region',
  'sales-detailed',
  'sales-salesman',
  'sales-ar-ap',
  'sales-region-usd',
]);

export function resolveInsightSheetKind(
  sheetKind?: string | null,
): InsightSheetKind | null {
  if (sheetKind && INSIGHT_SHEET_KINDS.has(sheetKind)) {
    return sheetKind as InsightSheetKind;
  }
  return null;
}

/** App → ERP dashboard grubu (sheetKind korunur; KDV ülke kapısı) */
export function buildPreparedDashboardGroups(): ErpDashboardGroup[] {
  return visibleMindHubApps()
    .map((app) => {
      const reports: LOGOReport[] = app.sheets
        .filter((s) => Boolean(s.queryId))
        .map((s) => {
          const qid = s.queryId as string;
          const base = LOGO_REPORTS.find((r) => r.id === qid);
          return {
            id: qid,
            code: base?.code || qid,
            name: s.name,
            category: base?.category || 'Analiz',
            subcategory: app.name,
            table: base?.table || '',
            description: s.subtitle || app.description || s.name,
            sqlTemplate: base?.sqlTemplate || '',
            parameters: base?.parameters || ['firm_no', 'period', 'date_from', 'date_to'],
            isNew: base?.isNew,
            sheetKind: s.sheetKind,
          };
        });
      return {
        key: `prepared-${app.id}`,
        name: app.name,
        description: app.description,
        isPrepared: true,
        preparedAppId: app.id,
        accent: app.accent || 'default',
        reports,
      };
    })
    .filter((g) => g.reports.length > 0);
}
