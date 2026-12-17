/**
 * Rapor görünürlük filtresi — admin tüm raporlar; diğerleri kategori + ID ACL.
 * Ülke=Türkiye değilse KDV/VAT paket raporları gizlenir (varsayılan Irak).
 */

import type { ReportPermissions } from '@/lib/auth-client';
import { authClient } from '@/lib/auth-client';
import {
  filterKdvReportsForCountry,
  isKdvRelatedReport,
  isKdvVisible,
} from '@/lib/tenant-country';

const ADMIN_ROLES = new Set(['platform_superadmin', 'tenant_admin', 'admin', 'exfin_admin']);

export type ReportAccessItem = {
  id?: string;
  code?: string;
  category?: string;
  name?: string;
  description?: string;
  subcategory?: string;
  queryId?: string;
  title?: string;
  subtitle?: string;
};

export function isReportAdmin(role?: string | null): boolean {
  if (role && ADMIN_ROLES.has(role)) return true;
  // Logo Hub: klasik ADMIN hesabı (role henüz yükseltilmemiş eski oturum)
  try {
    const u = authClient.getUser();
    if (u?.source === 'logo_hub' && String(u.logo_usercode || u.id || '').toUpperCase() === 'ADMIN') {
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

export function getCachedReportPermissions(): ReportPermissions {
  const user = authClient.getUser();
  if (!user) {
    return { allowed_categories: [], allowed_report_ids: [], all_reports: false };
  }
  if (isReportAdmin(user.role) || user.report_permissions?.all_reports) {
    return { allowed_categories: [], allowed_report_ids: [], all_reports: true };
  }
  return (
    user.report_permissions || {
      allowed_categories: [],
      allowed_report_ids: [],
      all_reports: false,
    }
  );
}

export function canAccessReport(
  report: ReportAccessItem,
  perms?: ReportPermissions | null,
): boolean {
  if (!isKdvVisible() && isKdvRelatedReport(report)) return false;

  const p = perms ?? getCachedReportPermissions();
  if (p.all_reports) return true;
  const id = String(report.id || report.queryId || '');
  const code = String(report.code || '');
  const cat = String(report.category || '').trim();
  const ids = new Set((p.allowed_report_ids || []).map(String));
  const cats = new Set((p.allowed_categories || []).map((c) => c.trim().toLowerCase()));
  if (id && ids.has(id)) return true;
  if (code && ids.has(code)) return true;
  if (cat && cats.has(cat.toLowerCase())) return true;
  return false;
}

export function filterReportsByPermissions<T extends ReportAccessItem>(
  reports: T[],
  perms?: ReportPermissions | null,
): T[] {
  const p = perms ?? getCachedReportPermissions();
  const acl = p.all_reports ? reports : reports.filter((r) => canAccessReport(r, p));
  // canAccessReport zaten KDV kapısını uygular; çift filtre güvenli
  return filterKdvReportsForCountry(acl);
}
