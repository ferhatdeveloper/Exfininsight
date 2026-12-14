/** RetailEX displayItemCode — sadeleştirilmiş (SQL yok). */
export function displayItemCode(...vals: unknown[]): string {
  for (const v of vals) {
    if (v == null) continue;
    const s = String(v).trim();
    if (!s || s === '—') continue;
    return s;
  }
  return '—';
}
