/**
 * Rapor / dashboard widget grid layout — localStorage kalıcılığı.
 * react-grid-layout LayoutItem uyumlu.
 */

export type ReportGridItem = {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
  static?: boolean;
};

const STORAGE_PREFIX = 'exfin_report_grid_v1:';

export function loadReportGridLayout(
  storageKey: string,
  defaults: ReportGridItem[],
): ReportGridItem[] {
  if (typeof window === 'undefined' || !storageKey) return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + storageKey);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as ReportGridItem[];
    if (!Array.isArray(parsed) || !parsed.length) return defaults;
    const byId = new Map(parsed.map((item) => [item.i, item]));
    // Varsayılan id’leri koru; eksik panelleri ekle; fazla id’leri at
    const merged: ReportGridItem[] = defaults.map((d) => {
      const saved = byId.get(d.i);
      if (!saved) return d;
      // Yeni min yükseklik / genişlik varsayılanları eski kayıtları ezer (KPI kesilmesin)
      const minW = d.minW ?? saved.minW;
      const minH = d.minH ?? saved.minH;
      const maxW = d.maxW ?? saved.maxW;
      const maxH = d.maxH ?? saved.maxH;
      const h = Math.max(saved.h ?? d.h, minH ?? 1);
      const w = Math.max(saved.w ?? d.w, minW ?? 1);
      return {
        ...d,
        ...saved,
        i: d.i,
        w,
        h,
        minW,
        minH,
        maxW,
        maxH,
      };
    });
    return merged;
  } catch {
    return defaults;
  }
}

export function saveReportGridLayout(storageKey: string, layout: ReportGridItem[]): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    const slim = layout.map(({ i, x, y, w, h, minW, minH, maxW, maxH, static: st }) => ({
      i,
      x,
      y,
      w,
      h,
      ...(minW != null ? { minW } : {}),
      ...(minH != null ? { minH } : {}),
      ...(maxW != null ? { maxW } : {}),
      ...(maxH != null ? { maxH } : {}),
      ...(st ? { static: true } : {}),
    }));
    localStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify(slim));
  } catch {
    /* quota / private mode */
  }
}

export function resetReportGridLayout(storageKey: string): void {
  if (typeof window === 'undefined' || !storageKey) return;
  try {
    localStorage.removeItem(STORAGE_PREFIX + storageKey);
  } catch {
    /* ignore */
  }
}
