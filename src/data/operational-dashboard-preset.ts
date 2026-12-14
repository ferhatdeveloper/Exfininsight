/**
 * Hazır operasyonel dashboard — API query pool’dan canlı veri.
 * Yalnızca doğrulanmış sorgular (001/002 firmalarında HTTP 200).
 * Kullanma: logo-001 TEL, logo-002 DEBIT/CREDIT, logo-011/015/051/053/059 satış hataları,
 * logo-007 ambar (5k+ satır → proxy timeout).
 */

export type OperationalWidgetKind = 'kpi' | 'bar' | 'line' | 'table';

export interface OperationalWidgetDef {
  id: string;
  title: string;
  kind: OperationalWidgetKind;
  queryId: string;
  needsDates?: boolean;
  valueField?: string | 'count';
  labelField?: string;
  metricField?: string;
  columns?: string[];
  limit?: number;
  aggregate?: 'sumByLabel' | 'countByLabel';
  color?: string;
  description?: string;
}

export interface OperationalDashboardPreset {
  id: string;
  name: string;
  description: string;
  category: string;
  engine: 'insight';
  widgets: OperationalWidgetDef[];
}

export const operationalDashboardPreset: OperationalDashboardPreset = {
  id: 'preset-ops-live',
  name: 'Operasyonel Özet (Canlı)',
  description:
    'Cari, stok ve hesap planı — API havuzundan gerçek MSSQL. Şirket/dönem seçimine göre yenilenir. Grafana gerekmez.',
  category: 'Operasyon',
  engine: 'insight',
  widgets: [
    {
      id: 'kpi-cari',
      title: 'Cari kart (örnek)',
      kind: 'kpi',
      queryId: 'ornek_cariler',
      valueField: 'count',
      color: '#0f766e',
      description: 'ornek_cariler',
    },
    {
      id: 'kpi-stok',
      title: 'Stok kartı',
      kind: 'kpi',
      queryId: 'logo-006',
      valueField: 'count',
      color: '#1d4ed8',
      description: 'logo-006',
    },
    {
      id: 'kpi-hesap',
      title: 'Hesap planı',
      kind: 'kpi',
      queryId: 'logo-031',
      valueField: 'count',
      color: '#0369a1',
      description: 'logo-031',
    },
    {
      id: 'kpi-cari-liste',
      title: 'Cari hesap listesi',
      kind: 'kpi',
      queryId: 'logo-001',
      valueField: 'count',
      color: '#0e7490',
      description: 'logo-001',
    },
    {
      id: 'chart-stok-grup',
      title: 'Stok grup dağılımı',
      kind: 'bar',
      queryId: 'logo-006',
      labelField: 'STGRPCODE',
      aggregate: 'countByLabel',
      limit: 8,
      color: '#1e3a8a',
      description: 'logo-006 · grup başına kart',
    },
    {
      id: 'chart-stok-spec',
      title: 'Stok özel kod (SPECODE2)',
      kind: 'bar',
      queryId: 'logo-006',
      labelField: 'SPECODE2',
      aggregate: 'countByLabel',
      limit: 8,
      color: '#06b6d4',
      description: 'logo-006',
    },
    {
      id: 'table-cari',
      title: 'Cari listesi',
      kind: 'table',
      queryId: 'ornek_cariler',
      columns: ['CODE', 'DEFINITION_'],
      limit: 15,
      description: 'ornek_cariler',
    },
    {
      id: 'table-stok',
      title: 'Stok kartları',
      kind: 'table',
      queryId: 'logo-006',
      columns: ['CODE', 'NAME', 'STGRPCODE', 'SPECODE2'],
      limit: 15,
      description: 'logo-006',
    },
    {
      id: 'table-hesap',
      title: 'Hesap planı (örnek)',
      kind: 'table',
      queryId: 'logo-031',
      columns: ['CODE', 'DEFINITION_', 'SPECODE', 'ACTIVE'],
      limit: 12,
      description: 'logo-031',
    },
    {
      id: 'table-hareketsiz-stok',
      title: 'Hareket görmeyen stoklar',
      kind: 'table',
      queryId: 'logo-056',
      needsDates: true,
      columns: ['CODE', 'NAME', 'STGRPCODE'],
      limit: 12,
      description: 'logo-056 · tarih aralığı',
    },
    {
      id: 'chart-bilanco',
      title: 'Bilanço özeti (sınıf)',
      kind: 'bar',
      queryId: 'logo-080',
      needsDates: true,
      labelField: 'SINIF_ADI',
      metricField: 'BAKIYE',
      limit: 5,
      color: '#0f766e',
      description: 'logo-080 · muhasebe',
    },
    {
      id: 'table-mizan',
      title: 'Mizan (örnek)',
      kind: 'table',
      queryId: 'logo-079',
      needsDates: true,
      columns: ['HESAP_KODU', 'HESAP_ADI', 'BORC', 'ALACAK', 'BAKIYE'],
      limit: 12,
      description: 'logo-079 · muhasebe',
    },
    {
      id: 'kpi-kasa',
      title: 'Kasa bakiyeleri',
      kind: 'kpi',
      queryId: 'logo-084',
      valueField: 'count',
      color: '#047857',
      description: 'logo-084',
    },
  ],
};

export const operationalTemplateMeta = {
  id: operationalDashboardPreset.id,
  name: operationalDashboardPreset.name,
  description: operationalDashboardPreset.description,
  category: operationalDashboardPreset.category,
  thumbnail: '',
  dataSource: 'LOGO' as const,
  live: true as const,
};
