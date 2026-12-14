/**
 * Edit Mode (DashboardBuilder) kayıtları — localStorage.
 * Gallery / Dashboard'larım bu store'u okur; PostgREST boş/offline olsa da görünür.
 */

import type { Dashboard } from '@/types/dashboard';

export const BUILDER_DASHBOARDS_KEY = 'exfin_builder_dashboards_v1';

function hydrateDashboard(raw: Partial<Dashboard> & { id: string; name: string }): Dashboard {
  const createdAt = raw.createdAt ? new Date(raw.createdAt) : new Date();
  const updatedAt = raw.updatedAt ? new Date(raw.updatedAt) : createdAt;
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description || '',
    category: (raw.category || 'custom') as Dashboard['category'],
    dataSource: (raw.dataSource || 'LOGO') as Dashboard['dataSource'],
    charts: Array.isArray(raw.charts) ? raw.charts : [],
    layouts: Array.isArray(raw.layouts) ? raw.layouts : [],
    createdAt,
    updatedAt,
    isFavorite: Boolean(raw.isFavorite),
    isTemplate: Boolean(raw.isTemplate),
    thumbnail: raw.thumbnail,
    tags: raw.tags?.length ? raw.tags : ['builder'],
  };
}

export function loadBuilderDashboards(): Dashboard[] {
  try {
    const raw = localStorage.getItem(BUILDER_DASHBOARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<Partial<Dashboard> & { id: string; name: string }>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d) => d && typeof d.id === 'string' && typeof d.name === 'string')
      .map(hydrateDashboard)
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  } catch {
    return [];
  }
}

export function saveBuilderDashboard(d: Dashboard): Dashboard {
  const hydrated = hydrateDashboard({
    ...d,
    updatedAt: d.updatedAt || new Date(),
    tags: d.tags?.includes('builder') ? d.tags : [...(d.tags || []), 'builder'],
  });
  const list = loadBuilderDashboards().filter((x) => x.id !== hydrated.id);
  list.unshift(hydrated);
  localStorage.setItem(BUILDER_DASHBOARDS_KEY, JSON.stringify(list.slice(0, 40)));
  return hydrated;
}

export function removeBuilderDashboard(id: string): void {
  const list = loadBuilderDashboards().filter((x) => x.id !== id);
  localStorage.setItem(BUILDER_DASHBOARDS_KEY, JSON.stringify(list));
}

export function getBuilderDashboard(id: string): Dashboard | undefined {
  return loadBuilderDashboards().find((d) => d.id === id);
}

/** Kullanıcı Edit Mode paneli mi? (gallery açılışında builder’a yönlendir) */
export function isBuilderDashboard(d: Pick<Dashboard, 'id' | 'tags'>): boolean {
  if (d.tags?.includes('builder')) return true;
  if (d.id.startsWith('dash-')) return true;
  return false;
}

/**
 * PostgREST / seed listesi ile yerel builder kayıtlarını birleştir.
 * Aynı id’de yerel (daha güncel charts/layouts) öncelikli.
 */
export function mergeDashboardsWithBuilder(remoteOrSeed: Dashboard[]): Dashboard[] {
  const local = loadBuilderDashboards();
  if (!local.length) return remoteOrSeed;

  const byId = new Map<string, Dashboard>();
  for (const d of remoteOrSeed) {
    byId.set(d.id, d);
  }
  for (const d of local) {
    byId.set(d.id, d);
  }
  return Array.from(byId.values()).sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  );
}
