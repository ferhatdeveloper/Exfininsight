/**
 * Hazır / kayıtlı panel favorileri (localStorage).
 * key: `app:<mindAppId>` | `dash:<dashboardId>` | `sheet:<appId>/<sheetId>`
 */

export type PanelFavoriteKind = 'app' | 'dash' | 'sheet';

export type PanelFavorite = {
  key: string;
  kind: PanelFavoriteKind;
  id: string;
  name: string;
  description?: string;
  accent?: string;
  /** sheet → bağlı hazır panel (app) id */
  parentId?: string;
  addedAt: string;
};

const STORAGE_KEY = 'exfin_panel_favorites_v1';
export const PANEL_FAVORITES_EVENT = 'exfin:panel-favorites-changed';

/** Eski hazır-panel id → yeni (favori key migration) */
const FAVORITE_APP_ID_ALIASES: Record<string, string> = {
  'app-mali-musavir': 'app-donem-ozet',
};

const FAVORITE_NAME_ALIASES: Record<string, string> = {
  'Mali müşavir dönem': 'Dönem paneli',
  'Mali Müşavir dönem': 'Dönem paneli',
  'mali müşavir dönem': 'Dönem paneli',
};

export function appFavoriteKey(appId: string): string {
  return `app:${appId}`;
}

export function dashFavoriteKey(dashboardId: string): string {
  return `dash:${dashboardId}`;
}

export function sheetFavoriteKey(appId: string, sheetId: string): string {
  return `sheet:${appId}/${sheetId}`;
}

function migrateFavoriteItem(f: PanelFavorite): PanelFavorite {
  let next = { ...f };
  const oldAppId =
    next.kind === 'app'
      ? next.id
      : next.kind === 'sheet'
        ? next.parentId
        : undefined;
  const newAppId = oldAppId ? FAVORITE_APP_ID_ALIASES[oldAppId] : undefined;
  if (newAppId && oldAppId) {
    if (next.kind === 'app') {
      next = {
        ...next,
        id: newAppId,
        key: appFavoriteKey(newAppId),
        name: FAVORITE_NAME_ALIASES[next.name] || next.name,
      };
    } else if (next.kind === 'sheet') {
      next = {
        ...next,
        parentId: newAppId,
        key: sheetFavoriteKey(newAppId, next.id),
      };
    }
  } else if (FAVORITE_NAME_ALIASES[next.name]) {
    next = { ...next, name: FAVORITE_NAME_ALIASES[next.name] };
  }
  return next;
}

function migrateFavorites(items: PanelFavorite[]): {
  items: PanelFavorite[];
  changed: boolean;
} {
  const seen = new Set<string>();
  const out: PanelFavorite[] = [];
  let changed = false;
  for (const item of items) {
    const migrated = migrateFavoriteItem(item);
    if (
      migrated.key !== item.key ||
      migrated.id !== item.id ||
      migrated.parentId !== item.parentId ||
      migrated.name !== item.name
    ) {
      changed = true;
    }
    if (seen.has(migrated.key)) {
      changed = true;
      continue;
    }
    seen.add(migrated.key);
    out.push(migrated);
  }
  return { items: out, changed };
}

function readRaw(): PanelFavorite[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const { items, changed } = migrateFavorites(parsed as PanelFavorite[]);
    if (changed) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    }
    return items;
  } catch {
    return [];
  }
}

function writeRaw(items: PanelFavorite[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(PANEL_FAVORITES_EVENT, { detail: items }));
}

export function listPanelFavorites(): PanelFavorite[] {
  return readRaw();
}

export function isPanelFavorite(key: string): boolean {
  return readRaw().some((f) => f.key === key);
}

function resolveKey(
  item: Omit<PanelFavorite, 'addedAt' | 'key'> & { key?: string },
): string {
  if (item.key) return item.key;
  if (item.kind === 'app') return appFavoriteKey(item.id);
  if (item.kind === 'dash') return dashFavoriteKey(item.id);
  return sheetFavoriteKey(item.parentId || '', item.id);
}

export function togglePanelFavorite(
  item: Omit<PanelFavorite, 'addedAt' | 'key'> & { key?: string },
): PanelFavorite[] {
  const key = resolveKey(item);
  const cur = readRaw();
  if (cur.some((f) => f.key === key)) {
    writeRaw(cur.filter((f) => f.key !== key));
  } else {
    const next: PanelFavorite = {
      key,
      kind: item.kind,
      id: item.id,
      name: item.name,
      description: item.description,
      accent: item.accent,
      parentId: item.parentId,
      addedAt: new Date().toISOString(),
    };
    writeRaw([next, ...cur].slice(0, 40));
  }
  return listPanelFavorites();
}

export function removePanelFavorite(key: string): PanelFavorite[] {
  writeRaw(readRaw().filter((f) => f.key !== key));
  return listPanelFavorites();
}

/** Eksik favorileri ekler (dashboard isFavorite senkronu) */
export function ensurePanelFavorites(items: Omit<PanelFavorite, 'addedAt'>[]): PanelFavorite[] {
  const cur = readRaw();
  const keys = new Set(cur.map((f) => f.key));
  const add: PanelFavorite[] = [];
  for (const item of items) {
    if (keys.has(item.key)) continue;
    add.push({ ...item, addedAt: new Date().toISOString() });
    keys.add(item.key);
  }
  if (!add.length) return cur;
  writeRaw([...add, ...cur].slice(0, 40));
  return listPanelFavorites();
}

const CORE_SHEET_SEED_KEY = 'exfin_core_sheet_favorites_seeded_v1';

/** Tipik firma çekirdek sheet’leri — hazır panel favori şeridi */
export const CORE_FIRM_SHEET_FAVORITES: Omit<PanelFavorite, 'addedAt'>[] = [
  {
    key: sheetFavoriteKey('app-yonetici-ozet', 'sheet-yon-kpi'),
    kind: 'sheet',
    id: 'sheet-yon-kpi',
    parentId: 'app-yonetici-ozet',
    name: 'Yönetici KPI',
    accent: 'sales',
  },
  {
    key: sheetFavoriteKey('app-yonetici-ozet', 'sheet-aylik-satis'),
    kind: 'sheet',
    id: 'sheet-aylik-satis',
    parentId: 'app-yonetici-ozet',
    name: 'Aylık satış trendi',
    accent: 'sales',
  },
  {
    key: sheetFavoriteKey('app-yonetici-ozet', 'sheet-karlilik-kpi'),
    kind: 'sheet',
    id: 'sheet-karlilik-kpi',
    parentId: 'app-yonetici-ozet',
    name: 'Kârlılık KPI',
    accent: 'sales',
  },
  {
    key: sheetFavoriteKey('app-yonetici-ozet', 'sheet-top-cari'),
    kind: 'sheet',
    id: 'sheet-top-cari',
    parentId: 'app-yonetici-ozet',
    name: 'Top cari satış',
    accent: 'sales',
  },
  {
    key: sheetFavoriteKey('app-cari-risk', 'sheet-aging-report'),
    kind: 'sheet',
    id: 'sheet-aging-report',
    parentId: 'app-cari-risk',
    name: 'AGING REPORT',
    accent: 'debt',
  },
  {
    key: sheetFavoriteKey('app-tahsilat-raporu', 'sheet-tahsilat-raporu'),
    kind: 'sheet',
    id: 'sheet-tahsilat-raporu',
    parentId: 'app-tahsilat-raporu',
    name: 'TAHSİLAT RAPORU',
    accent: 'collection',
  },
  {
    key: sheetFavoriteKey('app-yonetici-ozet', 'sheet-acik-alacak'),
    kind: 'sheet',
    id: 'sheet-acik-alacak',
    parentId: 'app-yonetici-ozet',
    name: 'Açık alacak',
    accent: 'sales',
  },
  {
    key: sheetFavoriteKey('app-nakit', 'sheet-nakit-pozisyon'),
    kind: 'sheet',
    id: 'sheet-nakit-pozisyon',
    parentId: 'app-nakit',
    name: 'Nakit pozisyon',
    accent: 'cash',
  },
  {
    key: sheetFavoriteKey('app-nakit', 'sheet-kasa-ozet'),
    kind: 'sheet',
    id: 'sheet-kasa-ozet',
    parentId: 'app-nakit',
    name: 'Kasa özet',
    accent: 'cash',
  },
  {
    key: sheetFavoriteKey('app-stok-maliyet', 'sheet-stok-maliyet'),
    kind: 'sheet',
    id: 'sheet-stok-maliyet',
    parentId: 'app-stok-maliyet',
    name: 'Stok maliyet özeti',
    accent: 'inventory',
  },
  {
    key: sheetFavoriteKey('app-cari-risk', 'sheet-risk-asim'),
    kind: 'sheet',
    id: 'sheet-risk-asim',
    parentId: 'app-cari-risk',
    name: 'Cari risk aşımı',
    accent: 'debt',
  },
  {
    key: sheetFavoriteKey('app-siparis', 'sheet-acik-siparis'),
    kind: 'sheet',
    id: 'sheet-acik-siparis',
    parentId: 'app-siparis',
    name: 'Açık sipariş durum',
    accent: 'sales',
  },
  {
    key: sheetFavoriteKey('app-donem-ozet', 'sheet-kdv-ozet'),
    kind: 'sheet',
    id: 'sheet-kdv-ozet',
    parentId: 'app-donem-ozet',
    name: 'KDV özeti',
    accent: 'finance',
  },
  {
    key: appFavoriteKey('app-yonetici-ozet'),
    kind: 'app',
    id: 'app-yonetici-ozet',
    name: 'Yönetici özet',
    description: 'KPI · satış · nakit · risk',
    accent: 'sales',
  },
];

/** Bir kez: çekirdek sheet + yönetici app favorileri */
export function ensureCoreFirmSheetFavorites(): PanelFavorite[] {
  if (typeof window === 'undefined') return [];
  try {
    if (localStorage.getItem(CORE_SHEET_SEED_KEY) === '1') return readRaw();
  } catch {
    /* ignore */
  }
  const next = ensurePanelFavorites(CORE_FIRM_SHEET_FAVORITES);
  try {
    localStorage.setItem(CORE_SHEET_SEED_KEY, '1');
  } catch {
    /* ignore */
  }
  return next;
}
