/**
 * Dashboard alanı menü anahtarları — topbar + DashboardManager ortak kaynak.
 */

export type DashboardMenuKey = 'live-ops' | 'my-dashboards' | 'reports';

export const DASHBOARD_MENU_ITEMS: {
  value: DashboardMenuKey;
  labelKey: string;
}[] = [
  { value: 'live-ops', labelKey: 'nav.liveOps' },
  { value: 'my-dashboards', labelKey: 'nav.myDashboards' },
  { value: 'reports', labelKey: 'nav.erpReports' },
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

export function dashboardMenuLabel(
  menu: DashboardMenuKey,
  t: (key: string) => string
): string {
  const item = DASHBOARD_MENU_ITEMS.find((i) => i.value === menu);
  return item ? t(item.labelKey) : menu;
}
