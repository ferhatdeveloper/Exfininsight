/**
 * RetailEX gridExcelExport public API (aynı imza).
 * DevExDataGrid: exportDataGridToExcel(rows, columns, fileName, options)
 */
import type { ColumnDef } from '@tanstack/react-table';
import * as XLSX from 'xlsx';
import { formatNumber } from './formatNumber';
import { coerceReportNumber, isReportMoneyColumnId, isReportSumColumnId } from './reportGridChrome';
import { formatReportDateCell } from './dateLocale';

const SYNTHETIC_ROW_KIND = '__devexRowKind';

export type GridExportFooterSum<T> = {
  columnId: string;
  getValue: (row: T) => number;
};

export type GridExportOptions<T> = {
  footerSumColumns?: GridExportFooterSum<T>[];
  footerLabel?: string;
  visibleColumnIds?: string[];
};

function columnIdOf<T>(col: ColumnDef<T, unknown>): string {
  if (col.id) return String(col.id);
  if ('accessorKey' in col && col.accessorKey != null) return String(col.accessorKey);
  return '';
}

function headerLabel<T>(col: ColumnDef<T, unknown>): string {
  const h = col.header;
  if (typeof h === 'string' && h.trim()) return h.trim();
  return columnIdOf(col);
}

function readExportValue<T>(col: ColumnDef<T, unknown>, row: T, rowIdx: number): unknown {
  if ('accessorKey' in col && col.accessorKey) {
    return (row as Record<string, unknown>)[String(col.accessorKey)];
  }
  if ('accessorFn' in col && typeof col.accessorFn === 'function') {
    try {
      return col.accessorFn(row, rowIdx);
    } catch {
      return '';
    }
  }
  return (row as Record<string, unknown>)[columnIdOf(col)];
}

function isSyntheticGroupRow(row: unknown): boolean {
  if (!row || typeof row !== 'object') return false;
  const kind = (row as Record<string, unknown>)[SYNTHETIC_ROW_KIND];
  return kind === 'group' || kind === 'subtotal';
}

function cellText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'number' && Number.isFinite(value)) return formatNumber(value, 2);
  if (typeof value === 'object') return '';
  return String(value);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatGridExportAmount(value: number): string {
  if (!Number.isFinite(value)) return '';
  return formatNumber(value, 2);
}

function selectExportColumns<T>(
  columns: ColumnDef<T, unknown>[],
  visibleColumnIds?: string[],
): ColumnDef<T, unknown>[] {
  const usable = columns.filter((c) => {
    const id = columnIdOf(c);
    return id !== 'select' && id !== 'actions';
  });
  if (!visibleColumnIds) return usable;
  if (visibleColumnIds.length === 0) return [];
  const byId = new Map<string, ColumnDef<T, unknown>>();
  for (const col of usable) {
    const id = columnIdOf(col);
    if (id && !byId.has(id)) byId.set(id, col);
  }
  const ordered: ColumnDef<T, unknown>[] = [];
  for (const id of visibleColumnIds) {
    const col = byId.get(id);
    if (col) ordered.push(col);
  }
  return ordered;
}

function formatExportCell<T>(
  col: ColumnDef<T, unknown>,
  value: unknown,
  _row: T,
  amountIds: Set<string>,
): unknown {
  const id = columnIdOf(col);
  const meta = (col.meta || {}) as { type?: string; filterKind?: string; format?: string };
  if (meta.type === 'date' || meta.filterKind === 'date' || meta.format === 'date') {
    return formatReportDateCell(value as string | number | Date);
  }
  if (amountIds.has(id) || isReportSumColumnId(id) || isReportMoneyColumnId(id)) {
    const n =
      typeof value === 'number' && Number.isFinite(value)
        ? value
        : coerceReportNumber(value);
    return n;
  }
  if (value == null) return '';
  if (typeof value === 'object') return '';
  return value;
}

export function buildDataGridExportAoa<T>(
  rows: T[],
  columns: ColumnDef<T, unknown>[],
  options?: GridExportOptions<T>,
): { headers: string[]; aoa: unknown[][] } {
  const exportCols = selectExportColumns(columns, options?.visibleColumnIds);
  const headers = exportCols.map((c) => headerLabel(c));
  const detailRows = rows.filter((row) => !isSyntheticGroupRow(row));
  const footerSums = (options?.footerSumColumns ?? []).filter(
    (def) => def.columnId && typeof def.getValue === 'function',
  );
  const amountIds = new Set<string>();
  for (const def of footerSums) amountIds.add(def.columnId);
  for (const col of exportCols) {
    const id = columnIdOf(col);
    if (isReportSumColumnId(id) || isReportMoneyColumnId(id)) amountIds.add(id);
  }

  const aoa: unknown[][] = [headers];
  for (let rowIdx = 0; rowIdx < detailRows.length; rowIdx++) {
    const row = detailRows[rowIdx]!;
    aoa.push(
      exportCols.map((col) =>
        formatExportCell(col, readExportValue(col, row, rowIdx), row, amountIds),
      ),
    );
  }

  const sumById = new Map<string, number>();
  for (const def of footerSums) {
    let sum = 0;
    for (const row of detailRows) {
      const n = Number(def.getValue(row));
      sum += Number.isFinite(n) ? n : 0;
    }
    sumById.set(def.columnId, sum);
  }
  if (sumById.size === 0) {
    for (const col of exportCols) {
      const id = columnIdOf(col);
      if (!isReportSumColumnId(id)) continue;
      let sum = 0;
      for (let rowIdx = 0; rowIdx < detailRows.length; rowIdx++) {
        sum += coerceReportNumber(readExportValue(col, detailRows[rowIdx]!, rowIdx));
      }
      sumById.set(id, sum);
    }
  }

  if (detailRows.length > 0 && sumById.size > 0) {
    const label = (options?.footerLabel || 'Toplam').trim() || 'Toplam';
    let labelPlaced = false;
    aoa.push(
      exportCols.map((col) => {
        const id = columnIdOf(col);
        if (sumById.has(id)) return sumById.get(id) ?? 0;
        if (!labelPlaced) {
          labelPlaced = true;
          return `${label} (${detailRows.length})`;
        }
        return '';
      }),
    );
  }

  return { headers, aoa };
}

function writeAoaWorkbook(aoa: unknown[][], fileName: string): void {
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Veri');
  const safeName = fileName.replace(/[^\w\-]+/g, '_').slice(0, 80) || 'export';
  XLSX.writeFile(wb, safeName.endsWith('.xlsx') ? safeName : `${safeName}.xlsx`);
}

/** DevExDataGrid ile aynı imza: (rows, columns, fileName, options) */
export function exportDataGridToExcel<T>(
  rows: T[],
  columns: ColumnDef<T, unknown>[],
  fileName = 'export',
  options?: GridExportOptions<T>,
): void {
  const { aoa } = buildDataGridExportAoa(rows, columns, options);
  writeAoaWorkbook(aoa, fileName);
}

export function exportAoaToExcel(aoa: unknown[][], fileName = 'export'): void {
  writeAoaWorkbook(aoa, fileName);
}

export async function printDataGridHtml<T>(
  rows: T[],
  columns: ColumnDef<T, unknown>[],
  title = 'Rapor',
  options?: GridExportOptions<T>,
): Promise<void> {
  const { aoa } = buildDataGridExportAoa(rows, columns, options);
  const bodyRows = aoa.slice(1);
  const thead = `<tr>${(aoa[0] || []).map((h) => `<th>${escapeHtml(String(h ?? ''))}</th>`).join('')}</tr>`;
  const tbody = bodyRows
    .map(
      (r, idx) =>
        `<tr class="${idx === bodyRows.length - 1 && rows.length > 0 ? 'total' : ''}">${r
          .map((c) => `<td>${escapeHtml(cellText(c))}</td>`)
          .join('')}</tr>`,
    )
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
    <style>table{border-collapse:collapse;width:100%;font:12px sans-serif}th,td{border:1px solid #ccc;padding:4px 6px}th{background:#f3f4f6}.total{font-weight:700}</style>
    </head><body><h1>${escapeHtml(title)}</h1><table><thead>${thead}</thead><tbody>${tbody}</tbody></table></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}
