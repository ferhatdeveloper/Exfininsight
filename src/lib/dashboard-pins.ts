/**
 * ERP Raporları → Canlı Panel pin’leri (localStorage).
 */

export type DashboardPin = {
  queryId: string;
  name: string;
  category?: string;
  description?: string;
  /** kpi | table | bar — UI ipucu */
  kind?: 'kpi' | 'table' | 'bar';
  addedAt: string;
};

const STORAGE_KEY = 'exfin_dashboard_pins';
const SEED_KEY = 'exfin_core_firm_pins_seeded_v1';
export const DASHBOARD_PINS_EVENT = 'exfin:dashboard-pins-changed';

/** Tipik firma çekirdek raporları — bir kez pin’lenir */
export const CORE_FIRM_PINS: Omit<DashboardPin, 'addedAt'>[] = [
  { queryId: 'logo-072', name: 'Yönetici dönem KPI özeti', category: 'Yönetici', kind: 'kpi' },
  { queryId: 'logo-073', name: 'Yönetici aylık satış ve kâr', category: 'Yönetici', kind: 'bar' },
  { queryId: 'logo-108', name: 'Dönem kârlılık KPI', category: 'Yönetici', kind: 'kpi' },
  { queryId: 'logo-074', name: 'Yönetici top cari satış', category: 'Yönetici', kind: 'bar' },
  { queryId: 'logo-051', name: 'En Çok Satılan Stoklar', category: 'Stok Yönetimi', kind: 'bar' },
  { queryId: 'logo-087', name: 'Borç Yaşlandırma (Mind AGING)', category: 'Cari Hesap', kind: 'table' },
  { queryId: 'logo-109', name: 'Tahsilat Raporu (Mind)', category: 'Finans', kind: 'table' },
  { queryId: 'logo-077', name: 'Yönetici açık alacak özeti', category: 'Yönetici', kind: 'table' },
  { queryId: 'logo-105', name: 'Nakit pozisyon (kasa + banka)', category: 'Kasa/Banka', kind: 'kpi' },
  { queryId: 'logo-100', name: 'Kasa Analizi (genel durum)', category: 'Finans', kind: 'table' },
  { queryId: 'logo-007', name: 'Ambar Bazlı Stok Miktarları', category: 'Stok Yönetimi', kind: 'table' },
  { queryId: 'logo-106', name: 'Stok maliyet özeti (grup)', category: 'Stok Yönetimi', kind: 'table' },
  { queryId: 'logo-009', name: 'Kritik Stok Seviyeleri', category: 'Stok Yönetimi', kind: 'table' },
  { queryId: 'logo-016', name: 'Alış Faturaları', category: 'Satın Alma', kind: 'table' },
  { queryId: 'logo-017', name: 'Tedarikçi Bazlı Alım Analizi', category: 'Satın Alma', kind: 'bar' },
  { queryId: 'logo-104', name: 'Cari risk aşımı', category: 'Cari Hesap', kind: 'table' },
  { queryId: 'logo-112', name: 'Açık sipariş durum', category: 'Sipariş', kind: 'table' },
  { queryId: 'logo-102', name: 'KDV özeti (satış / alış / iade)', category: 'Muhasebe', kind: 'table' },
];

const MAX_PINS = 24;

function readRaw(): DashboardPin[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRaw(pins: DashboardPin[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pins));
  window.dispatchEvent(new CustomEvent(DASHBOARD_PINS_EVENT, { detail: pins }));
}

export function listDashboardPins(): DashboardPin[] {
  return readRaw();
}

export function isPinned(queryId: string): boolean {
  return readRaw().some((p) => p.queryId === queryId);
}

export function addDashboardPin(
  pin: Omit<DashboardPin, 'addedAt'> & { addedAt?: string }
): DashboardPin[] {
  const pins = readRaw().filter((p) => p.queryId !== pin.queryId);
  const next: DashboardPin = {
    queryId: pin.queryId,
    name: pin.name,
    category: pin.category,
    description: pin.description,
    kind: pin.kind || 'table',
    addedAt: pin.addedAt || new Date().toISOString(),
  };
  pins.unshift(next);
  writeRaw(pins.slice(0, MAX_PINS));
  return listDashboardPins();
}

export function removeDashboardPin(queryId: string): DashboardPin[] {
  writeRaw(readRaw().filter((p) => p.queryId !== queryId));
  return listDashboardPins();
}

export function clearDashboardPins(): void {
  writeRaw([]);
}

/**
 * Tipik firma çekirdek raporlarını bir kez pin’ler (kullanıcı sildiyse tekrar zorlamaz).
 */
export function ensureCoreFirmPins(): DashboardPin[] {
  if (typeof window === 'undefined') return [];
  try {
    if (localStorage.getItem(SEED_KEY) === '1') return readRaw();
  } catch {
    /* ignore */
  }
  const cur = readRaw();
  const have = new Set(cur.map((p) => p.queryId));
  const now = new Date().toISOString();
  const add: DashboardPin[] = [];
  for (const pin of CORE_FIRM_PINS) {
    if (have.has(pin.queryId)) continue;
    add.push({ ...pin, addedAt: now });
    have.add(pin.queryId);
  }
  const next = add.length ? [...add, ...cur].slice(0, MAX_PINS) : cur;
  if (add.length) writeRaw(next);
  try {
    localStorage.setItem(SEED_KEY, '1');
  } catch {
    /* ignore */
  }
  return listDashboardPins();
}
