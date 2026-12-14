/**
 * Dashboard alanı menü anahtarları — topbar + DashboardManager ortak kaynak.
 */

export type DashboardMenuKey = 'live-ops' | 'my-dashboards' | 'reports';

export const DASHBOARD_MENU_ITEMS: {
  value: DashboardMenuKey;
  label: string;
}[] = [
  { value: 'live-ops', label: 'Canlı Panel' },
  { value: 'my-dashboards', label: "Dashboard'larım" },
  { value: 'reports', label: 'ERP Raporları' },
];

export const DEFAULT_DASHBOARD_MENU: DashboardMenuKey = 'my-dashboards';

export function isDashboardMenuKey(value: string | null | undefined): value is DashboardMenuKey {
  return value === 'live-ops' || value === 'my-dashboards' || value === 'reports';
}

export function parseDashboardMenu(search: string): DashboardMenuKey {
  const params = new URLSearchParams(search);
  const menu = params.get('menu');
  // Eski Mind Hub URL’leri Dashboard’larım’a düşer
  if (menu === 'mind-hub') return 'my-dashboards';
  return isDashboardMenuKey(menu) ? menu : DEFAULT_DASHBOARD_MENU;
}

export function dashboardMenuPath(menu: DashboardMenuKey): string {
  return `/dashboards?menu=${menu}`;
}

export function dashboardMenuLabel(menu: DashboardMenuKey): string {
  return DASHBOARD_MENU_ITEMS.find((i) => i.value === menu)?.label ?? menu;
}
