/** RetailEX reportDatePresets — yerel takvim sadeleştirilmiş. */

export type ReportDatePreset = 'today' | 'week' | 'month' | 'lastMonth' | 'custom';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function localDateKey(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function monthRange(anchor: Date): { start: string; end: string } {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return { start: localDateKey(start), end: localDateKey(end) };
}

function weekRange(now: Date): { start: string; end: string } {
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const start = new Date(now);
  start.setDate(now.getDate() + diffToMon);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: localDateKey(start), end: localDateKey(end) };
}

export function resolveReportDateRange(
  preset: ReportDatePreset,
  monthOffset = 0,
  customFrom?: string,
  customTo?: string,
): { from: string; to: string } {
  const today = localDateKey();
  const now = new Date();

  if (preset === 'today') return { from: today, to: today };

  if (preset === 'week') {
    const { start, end } = weekRange(now);
    return { from: start, to: end > today ? today : end };
  }

  if (preset === 'lastMonth') {
    const anchor = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return monthRange(anchor);
  }

  if (preset === 'month') {
    const anchor = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const { start, end } = monthRange(anchor);
    if (monthOffset === 0) return { from: start, to: today };
    return { from: start, to: end };
  }

  const from = (customFrom || today).trim();
  const to = (customTo || today).trim();
  if (from > to) return { from: to, to: from };
  return { from, to };
}
