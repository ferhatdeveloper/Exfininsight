import { useMemo, type ReactNode } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  DevExDataGrid,
  type DevExDataGridProps,
} from '../../shared/DevExDataGrid';
import { formatReportFooterSum, isReportSumColumnId } from '../../../utils/reportGridChrome';
import { formatReportDateCell } from '../../../utils/dateLocale';
import { useFirmaDonem } from '../../../contexts/FirmaDonemContext';
import { useResponsive } from '../../../hooks/useResponsive';
import {
  formatLedgerAmount,
  getFirmLedgerCurrency,
  getGlobalCurrency,
  inferDisplayCurrencyFromColumn,
} from '../../../utils/currency';
import { formatNumber } from '../../../utils/formatNumber';
import { getAppDefaultCurrency } from '../../../services/postgres';

/** Rapor ızgarasında client-side sayfalama yok — tüm filtrelenmiş satırlar. */
export const REPORT_GRID_PAGE_SIZE = 50;
export const REPORT_GRID_PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 200, 500, 1000];
/** Sunucu TOP üst sınırı (uyarı eşiği). */
export const REPORT_ROW_SOFT_CAP = 5000;

/** Malzeme listesi ile aynı DevExDataGrid varsayılanları. */
export const REPORT_GRID_DEFAULTS = {
  enableFiltering: true as const,
  enablePagination: false as const,
  enableColumnVisibility: true as const,
  showColumnVisibilityToolbar: true as const,
  enableExcelExport: true as const,
  enablePrint: true as const,
  autoFooterSums: true as const,
  /** Toolbar + kolon başlığında kolona göre grupla */
  enableGrouping: true as const,
  /** Kolon başlığı sürükle-bırak; sıra localStorage’da otomatik kalıcı (veya `columnOrderStorageKey` / `storageNamespace`) */
  enableColumnReorder: true as const,
  density: 'compact' as const,
  pageSize: REPORT_GRID_PAGE_SIZE,
  pageSizeOptions: REPORT_GRID_PAGE_SIZE_OPTIONS,
};

function alignClass(align?: 'left' | 'right' | 'center'): string {
  if (align === 'right') return 'text-right tabular-nums';
  if (align === 'center') return 'text-center';
  return '';
}

export type ReportGridColumn<T> = {
  id: string;
  header: string;
  accessor?: (row: T) => unknown;
  cell?: (row: T) => ReactNode;
  size?: number;
  minSize?: number;
  maxSize?: number;
  align?: 'left' | 'right' | 'center';
  enableColumnFilter?: boolean;
  filterKind?: 'date' | 'text' | 'number';
  /** number | currency → sağ hiza + dar genişlik (DevEx ortak kural) */
  type?: 'text' | 'number' | 'currency' | 'date';
  /** DevEx `meta.defaultVisible`. Kayıtlı gizleme bu kolonu kapatamaz. */
  defaultVisible?: boolean;
};

/** Kolon başlığında huni filtresi üreten factory — Malzeme listesi ile aynı FilterMenu. */
export function buildReportGridColumns<T>(cols: ReportGridColumn<T>[]): ColumnDef<T, unknown>[] {
  return cols.map((c) => {
    const resolvedType = c.type ?? (c.filterKind === 'number' ? 'number' : c.filterKind === 'date' ? 'date' : undefined);
    const align =
      c.align ??
      (resolvedType === 'number' || resolvedType === 'currency' || c.filterKind === 'number' ? 'right' : undefined);
    const filterKind =
      c.filterKind ??
      (resolvedType === 'date' ? 'date' : resolvedType === 'number' || resolvedType === 'currency' ? 'number' : undefined);
    return {
      id: c.id,
      accessorFn: c.accessor ?? ((row: T) => (row as Record<string, unknown>)[c.id]),
      header: c.header,
      size: c.size,
      minSize: c.minSize,
      maxSize: c.maxSize,
      enableColumnFilter: c.enableColumnFilter !== false,
      filterFn: 'gridColumnFilter',
      meta: {
        ...(filterKind
          ? {
              filterKind,
              format:
                resolvedType === 'currency'
                  ? 'currency'
                  : filterKind === 'date'
                    ? 'date'
                    : filterKind === 'number'
                      ? 'number'
                      : undefined,
              type: resolvedType,
            }
          : {}),
        ...(align ? { align } : {}),
        ...(resolvedType ? { type: resolvedType } : {}),
        ...(c.defaultVisible ? { defaultVisible: true as const } : {}),
      },
      cell: (info) => {
        const row = info.row.original as T;
        const inner = c.cell ? c.cell(row) : (() => {
          const v = info.getValue();
          if (v == null || v === '') return '—';
          if (filterKind === 'date' || resolvedType === 'date') {
            return formatReportDateCell(v as string | number | Date);
          }
          if (v instanceof Date) return formatReportDateCell(v);
          if (typeof v === 'object') {
            try {
              return String(v);
            } catch {
              return '—';
            }
          }
          // Sayı / para — float çöpü yok, TRY etiketi yok
          if (
            resolvedType === 'currency' ||
            resolvedType === 'number' ||
            (typeof v === 'number' && Number.isFinite(v))
          ) {
            const n =
              typeof v === 'number'
                ? v
                : Number(String(v).replace(/\s/g, '').replace(',', '.'));
            if (!Number.isFinite(n)) return String(v);
            if (resolvedType === 'currency') {
              return formatLedgerAmount(n, inferDisplayCurrencyFromColumn(c.id), c.id);
            }
            const qtyish = /(ton|qty|quantity|miktar|adet|onhand)/i.test(c.id);
            return formatNumber(n, qtyish ? 3 : 2, true);
          }
          return v as ReactNode;
        })();
        return <div className={alignClass(align)}>{inner}</div>;
      },
    };
  });
}

export type ReportDataGridProps<T> = DevExDataGridProps<T>;

/**
 * Rapor ızgarası — Malzeme / Envanter Listesi `DevExDataGrid` sarmalayıcısı.
 * Kolon başlığı filtresi, compact yoğunluk, sayfalama ve sütun araçları.
 */
export function ReportDataGrid<T>(props: ReportDataGridProps<T>) {
  return (
    <DevExDataGrid<T>
      {...REPORT_GRID_DEFAULTS}
      {...props}
    />
  );
}

export type ReportColumnTableCol<T> = {
  key: string;
  header: string;
  type?: 'text' | 'number' | 'date' | 'currency';
  align?: 'left' | 'right' | 'center';
  size?: number;
  minSize?: number;
  maxSize?: number;
  /** false → kolon başlığında huni yok (ör. gün 1–31) */
  enableColumnFilter?: boolean;
  cell?: (row: T) => ReactNode;
  /** Excel ve filtre ham `row[key]` yerine bu değeri okur. Ekran hücresi `cell` ile kalır. */
  accessor?: (row: T) => unknown;
  /** Açılışta görünür. Kolonlar menüsü ve eski sütun kaydı bu kolonu gizleyemez. */
  defaultVisible?: boolean;
  footerSum?: boolean;
  /**
   * 12.10.2026 — Dip toplam (grand total) için özel değer çıkarıcı.
   * Verilirse `footerSum: true` kolonlarda ham `row[key]` yerine bu
   * çağrılır. Durum-aware hesap (status'a göre Alınan Ödeme / Kalan
   * Bakiye) veya DB tarafında olmayan türetilmiş alanlar için
   * kullanılır. `cell` içinde de aynı helper çağrılabilir; DevExDataGrid
   * bu değeri hem grup alt toplamı (`groupFooterSumColumns` bağımsız),
   * hem de dip toplam için okur.
   */
  footerGetValue?: (row: T) => number;
  footerFormat?: (sum: number, rows: T[]) => ReactNode;
};

/**
 * HTML &lt;table&gt; + ReportColumnFilters yerine Malzeme ızgarası.
 * Başlık ikonu, sayfalama ve dip toplam (opsiyonel).
 */
export function ReportColumnTable<T extends object>({
  data,
  columns,
  onRowClick,
  onRowDoubleClick,
  height = 520,
  footerLabel,
  storageNamespace,
  columnOrderStorageKey,
  groupByColumnId,
  onGroupByColumnIdChange,
  enableGrouping,
  enableFiltering,
  columnVisibility,
  onColumnVisibilityChange,
  groupFooterSumColumns,
  onRefresh,
  refreshing,
  excelFileName,
  /** false → kolon sırası / görünürlük / grup değiştirme kilitli (alan düzenleme pasif) */
  fieldsEditable = true,
}: {
  data: T[];
  columns: ReportColumnTableCol<T>[];
  /** Tek tıklama — varsayılan primary drill-down (örn. gün detayı). */
  onRowClick?: (row: T) => void;
  /** Çift tıklama — secondary drill-down (örn. masraf paylaşımı detayı). */
  onRowDoubleClick?: (row: T) => void;
  height?: string | number;
  footerLabel?: ReactNode;
  /** Aynı ekranda birden fazla tablo için sabit ad alanı */
  storageNamespace?: string;
  columnOrderStorageKey?: string;
  /** Varsayılan grup kolonu (kullanıcı kolon başlığından değiştirebilir) */
  groupByColumnId?: string | null;
  onGroupByColumnIdChange?: (columnId: string | null) => void;
  /** PDKS gün ızgarası gibi sık kolonlarda grup ikonunu kapat */
  enableGrouping?: boolean;
  enableFiltering?: boolean;
  columnVisibility?: Record<string, boolean>;
  onColumnVisibilityChange?: (visibility: Record<string, boolean>) => void;
  /**
   * 07.10.2026 — Otomatik grup alt toplamı için kolon listesi. Verilirse
   * `DevExDataGrid`'in grup subtotal satırı bu kolonlar üzerinden toplam
   * gösterir. Verilmezse global `footerSumColumns` kullanılır.
   */
  groupFooterSumColumns?: Array<{
    columnId: string;
    getValue: (row: T) => number;
    format?: (sum: number, rows: T[]) => ReactNode;
  }>;
  onRefresh?: () => void | Promise<void>;
  refreshing?: boolean;
  excelFileName?: string;
  fieldsEditable?: boolean;
}) {
  const { selectedFirm } = useFirmaDonem();
  const footerCurrency = useMemo(
    () => getFirmLedgerCurrency(selectedFirm, getAppDefaultCurrency() || getGlobalCurrency()),
    [selectedFirm],
  );

  const gridColumns = useMemo(
    () =>
      buildReportGridColumns<T>(
        columns.map((c) => ({
          id: c.key,
          header: c.header,
          align: c.align,
          size: c.size,
          minSize: c.minSize,
          maxSize: c.maxSize,
          enableColumnFilter: c.enableColumnFilter,
          filterKind: c.type === 'date' ? 'date' : c.type === 'number' || c.type === 'currency' ? 'number' : 'text',
          type: c.type === 'currency' ? 'currency' : c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : undefined,
          cell: c.cell,
          accessor: c.accessor,
          defaultVisible: c.defaultVisible,
        })),
      ),
    [columns],
  );

  const footerSumColumns = useMemo(
    () =>
      columns
        .filter((c) => c.footerSum || (c.type === 'number' && isReportSumColumnId(c.key)))
        .map((c) => ({
          columnId: c.key,
          // 12.10.2026 — `footerGetValue` verildiyse ham `row[key]` yerine
          // status-aware helper çağrılır (ör. `computeTakenPayment(r)`).
          // Bu, dip toplam satırının grup alt toplamıyla aynı mantığı
          // kullanmasını garanti eder.
          getValue: c.footerGetValue
            ? c.footerGetValue
            : (row: T) => {
                const n = Number((row as Record<string, unknown>)[c.key]);
                return Number.isFinite(n) ? n : 0;
              },
          format:
            c.footerFormat ??
            ((sum: number) => formatReportFooterSum(sum, c.key, footerCurrency)),
        })),
    [columns, footerCurrency],
  );

  const { isMobile } = useResponsive();
  const heightStyle = typeof height === 'number' ? `${height}px` : height;

  /** Client-side sayfalama yok — filtreye göre tüm satırlar + dip toplam. */
  const showAllPageSize = Math.max(data.length, 1);
  const hitSoftCap = data.length >= REPORT_ROW_SOFT_CAP;

  return (
    <div
      className={isMobile ? 'min-h-0 h-auto' : 'min-h-[280px]'}
      style={isMobile ? undefined : { height: heightStyle }}
    >
      {hitSoftCap ? (
        <div className="mb-1.5 rounded-sm border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
          İlk {REPORT_ROW_SOFT_CAP.toLocaleString('tr-TR')} satır gösteriliyor. Daha dar filtre uygulayın.
        </div>
      ) : null}
      <DevExDataGrid<T>
        {...REPORT_GRID_DEFAULTS}
        data={data}
        columns={gridColumns}
        onRowClick={onRowClick}
        onRowDoubleClick={onRowDoubleClick}
        footerSumColumns={footerSumColumns.length > 0 ? footerSumColumns : undefined}
        footerLabel={footerLabel}
        storageNamespace={storageNamespace}
        columnOrderStorageKey={columnOrderStorageKey}
        groupByColumnId={groupByColumnId}
        onGroupByColumnIdChange={fieldsEditable ? onGroupByColumnIdChange : undefined}
        enableGrouping={enableGrouping}
        enableFiltering={enableFiltering}
        columnVisibility={columnVisibility}
        onColumnVisibilityChange={fieldsEditable ? onColumnVisibilityChange : undefined}
        enableColumnReorder={fieldsEditable}
        enableColumnVisibility={fieldsEditable}
        showColumnVisibilityToolbar={fieldsEditable}
        enablePagination={false}
        pageSize={showAllPageSize}
        groupFooterSumColumns={groupFooterSumColumns}
        onRefresh={onRefresh}
        refreshing={refreshing}
        excelFileName={excelFileName}
        height={isMobile ? undefined : '100%'}
      />
    </div>
  );
}

export default ReportDataGrid;
