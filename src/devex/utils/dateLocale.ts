export type DateInput = string | number | Date | null | undefined;

export function formatReportDateCell(value: DateInput): string {
  if (value == null || value === '') return '—';
  try {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('tr-TR');
  } catch {
    return String(value);
  }
}
