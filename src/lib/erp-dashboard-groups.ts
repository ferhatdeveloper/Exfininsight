/**
 * ERP rapor kategorileri → Dashboard'larım kartları.
 * ReportBrowserAdvanced ile aynı gruplama
 * (Yönetici → Muhasebe → Analiz → Özelleştirilmiş → kategoriler).
 */

import {
  ACCOUNTING_REPORT_GROUP,
  ANALIZ_REPORT_GROUP,
  CUSTOM_REPORT_GROUP,
  EXECUTIVE_REPORT_GROUP,
  LOGO_CATEGORIES,
  LOGO_REPORTS,
  isAccountingPoolReport,
  isAnalizPoolReport,
  isExecutivePoolReport,
  isNewPoolReport,
  sanitizePoolReportDisplay,
  type LOGOReport,
} from '@/data/logo-reports';

export type ErpDashboardGroup = {
  key: string;
  name: string;
  description?: string;
  isCustom?: boolean;
  isExecutive?: boolean;
  isAnaliz?: boolean;
  isAccounting?: boolean;
  /** Eski Mind Hub app’leri — Dashboard’larım hazır paneller */
  isPrepared?: boolean;
  /** Mind Hub app id — overview sheet listesi için */
  preparedAppId?: string;
  accent?: 'debt' | 'finance' | 'inventory' | 'cash' | 'sales' | 'collection' | 'default';
  reports: LOGOReport[];
};

export function mergeLogoReports(poolReports: LOGOReport[]): LOGOReport[] {
  const byId = new Map<string, LOGOReport>();
  for (const r of LOGO_REPORTS) byId.set(r.id, sanitizePoolReportDisplay(r));
  for (const r of poolReports) {
    const prev = byId.get(r.id);
    const merged = sanitizePoolReportDisplay(prev ? { ...prev, ...r } : r);
    merged.isNew = merged.isNew === true || isNewPoolReport(merged.id);
    byId.set(r.id, merged);
  }
  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

function isSpecialPoolReport(r: LOGOReport): boolean {
  return (
    isExecutivePoolReport(r.id) ||
    isAnalizPoolReport(r.id) ||
    isAccountingPoolReport(r.id) ||
    r.category === 'Yönetici'
  );
}

export function buildErpDashboardGroups(reports: LOGOReport[]): ErpDashboardGroup[] {
  const executiveReports = reports.filter(
    (r) => isExecutivePoolReport(r.id) || r.category === 'Yönetici',
  );
  const accountingReports = reports.filter(
    (r) =>
      isAccountingPoolReport(r.id) ||
      (r.category === 'Muhasebe' && !isExecutivePoolReport(r.id)),
  );
  const analizReports = reports.filter((r) => isAnalizPoolReport(r.id));
  const customReports = reports.filter(
    (r) =>
      (r.isNew || isNewPoolReport(r.id)) &&
      !isExecutivePoolReport(r.id) &&
      !isAnalizPoolReport(r.id) &&
      !isAccountingPoolReport(r.id) &&
      r.category !== 'Yönetici' &&
      r.category !== 'Muhasebe',
  );
  const byCat = new Map<string, LOGOReport[]>();
  for (const r of reports) {
    if (isSpecialPoolReport(r) || isAnalizPoolReport(r.id) || isAccountingPoolReport(r.id)) {
      continue;
    }
    if (r.category === 'Muhasebe') continue;
    const cat = (r.category || 'Diğer').trim() || 'Diğer';
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat)!.push(r);
  }

  const groups: ErpDashboardGroup[] = [
    {
      key: EXECUTIVE_REPORT_GROUP.id,
      name: EXECUTIVE_REPORT_GROUP.name,
      description: EXECUTIVE_REPORT_GROUP.description,
      reports: executiveReports,
      isExecutive: true,
    },
    {
      key: ACCOUNTING_REPORT_GROUP.id,
      name: ACCOUNTING_REPORT_GROUP.name,
      description: ACCOUNTING_REPORT_GROUP.description,
      reports: accountingReports,
      isAccounting: true,
    },
    {
      key: ANALIZ_REPORT_GROUP.id,
      name: ANALIZ_REPORT_GROUP.name,
      description: ANALIZ_REPORT_GROUP.description,
      reports: analizReports,
      isAnaliz: true,
    },
    {
      key: CUSTOM_REPORT_GROUP.id,
      name: CUSTOM_REPORT_GROUP.name,
      description: CUSTOM_REPORT_GROUP.description,
      reports: customReports,
      isCustom: true,
    },
  ];

  const preferred = LOGO_CATEGORIES.map((c) => c.name);
  const seen = new Set<string>(['Yönetici', 'Muhasebe']);
  for (const name of preferred) {
    if (name === 'Yönetici' || name === 'Muhasebe') continue;
    const list = byCat.get(name);
    if (!list?.length) continue;
    seen.add(name);
    const meta = LOGO_CATEGORIES.find((c) => c.name === name);
    groups.push({
      key: name,
      name,
      description: meta?.subcategories?.slice(0, 3).join(' · '),
      reports: list,
    });
  }
  for (const [name, list] of Array.from(byCat.entries()).sort((a, b) =>
    a[0].localeCompare(b[0], 'tr'),
  )) {
    if (seen.has(name) || !list.length) continue;
    groups.push({ key: name, name, reports: list });
  }
  return groups;
}

/** Galeride gösterilecek gruplar — özel paketler boş olsa da kart çıkar. */
export function erpGroupsForGallery(groups: ErpDashboardGroup[]): ErpDashboardGroup[] {
  return groups.filter(
    (g) =>
      g.isCustom ||
      g.isExecutive ||
      g.isAnaliz ||
      g.isAccounting ||
      g.reports.length > 0,
  );
}
