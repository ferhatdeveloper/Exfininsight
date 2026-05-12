import { useState, useMemo } from 'react';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/app/components/ui/table';
import { Button } from '@/app/components/ui/button';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/app/components/ui/select';
import { 
  ChevronDown, 
  ChevronRight, 
  Download, 
  Settings,
  SlidersHorizontal,
  ArrowUpDown,
  Filter
} from 'lucide-react';
import { Card } from '@/app/components/ui/card';

export interface PivotTableConfig {
  data: any[];
  rows: string[];
  columns: string[];
  values: string[];
  aggregation: 'sum' | 'count' | 'avg' | 'min' | 'max';
}

interface PivotTableProps {
  config: PivotTableConfig;
  onConfigChange?: (config: PivotTableConfig) => void;
}

export function PivotTable({ config, onConfigChange }: PivotTableProps) {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Kullanılabilir kolonlar
  const availableColumns = useMemo(() => {
    if (config.data.length === 0) return [];
    return Object.keys(config.data[0]);
  }, [config.data]);

  // Pivot hesaplaması
  const pivotData = useMemo(() => {
    if (config.data.length === 0) return { headers: [], rows: [] };

    // Column başlıklarını oluştur
    const columnValues = new Set<string>();
    config.data.forEach(row => {
      const colKey = config.columns.map(col => row[col]).join('|');
      if (colKey) columnValues.add(colKey);
    });

    const headers = Array.from(columnValues).sort();

    // Row gruplarını oluştur
    const rowGroups = new Map<string, any>();
    config.data.forEach(row => {
      const rowKey = config.rows.map(col => row[col]).join('|');
      const colKey = config.columns.map(col => row[col]).join('|');

      if (!rowGroups.has(rowKey)) {
        rowGroups.set(rowKey, {
          key: rowKey,
          label: config.rows.map(col => row[col]),
          values: new Map<string, number[]>()
        });
      }

      const group = rowGroups.get(rowKey)!;
      if (!group.values.has(colKey)) {
        group.values.set(colKey, []);
      }

      config.values.forEach(valueCol => {
        const val = parseFloat(row[valueCol]) || 0;
        group.values.get(colKey)!.push(val);
      });
    });

    // Aggregation uygula
    const rows = Array.from(rowGroups.values()).map(group => {
      const aggregatedValues = new Map<string, number>();
      
      headers.forEach(header => {
        const values = group.values.get(header) || [];
        let aggregated = 0;

        switch (config.aggregation) {
          case 'sum':
            aggregated = values.reduce((a, b) => a + b, 0);
            break;
          case 'avg':
            aggregated = values.length > 0 
              ? values.reduce((a, b) => a + b, 0) / values.length 
              : 0;
            break;
          case 'count':
            aggregated = values.length;
            break;
          case 'min':
            aggregated = values.length > 0 ? Math.min(...values) : 0;
            break;
          case 'max':
            aggregated = values.length > 0 ? Math.max(...values) : 0;
            break;
        }

        aggregatedValues.set(header, aggregated);
      });

      return {
        ...group,
        aggregatedValues
      };
    });

    return { headers, rows };
  }, [config]);

  // Sıralama
  const sortedRows = useMemo(() => {
    if (!sortColumn) return pivotData.rows;

    return [...pivotData.rows].sort((a, b) => {
      let aVal: any;
      let bVal: any;

      if (sortColumn === 'row') {
        aVal = a.label[0];
        bVal = b.label[0];
      } else {
        aVal = a.aggregatedValues.get(sortColumn) || 0;
        bVal = b.aggregatedValues.get(sortColumn) || 0;
      }

      if (typeof aVal === 'string') {
        return sortDirection === 'asc' 
          ? aVal.localeCompare(bVal) 
          : bVal.localeCompare(aVal);
      }

      return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
    });
  }, [pivotData.rows, sortColumn, sortDirection]);

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const formatValue = (value: number) => {
    if (config.aggregation === 'avg') {
      return value.toFixed(2);
    }
    return value.toLocaleString('tr-TR');
  };

  const handleExport = () => {
    // CSV export
    const headers = [''].concat(pivotData.headers);
    const rows = sortedRows.map(row => {
      const values = pivotData.headers.map(h => 
        formatValue(row.aggregatedValues.get(h) || 0)
      );
      return [row.label.join(' - ')].concat(values);
    });

    const csv = [headers, ...rows]
      .map(row => row.join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pivot-table.csv';
    a.click();
  };

  if (config.data.length === 0) {
    return (
      <Card className="p-8 text-center">
        <SlidersHorizontal className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
        <h3 className="text-lg font-medium mb-2">Pivot Tablosu</h3>
        <p className="text-sm text-muted-foreground">
          Pivot tablosu oluşturmak için veri yükleyin
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Configuration Panel */}
      <Card className="p-4">
        <div className="grid grid-cols-4 gap-4">
          {/* Rows */}
          <div>
            <label className="text-sm font-medium mb-2 block">Satırlar</label>
            <Select
              value={config.rows[0] || ''}
              onValueChange={(value) => {
                onConfigChange?.({
                  ...config,
                  rows: [value]
                });
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Satır seçin..." />
              </SelectTrigger>
              <SelectContent>
                {availableColumns.map(col => (
                  <SelectItem key={col} value={col}>{col}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Columns */}
          <div>
            <label className="text-sm font-medium mb-2 block">Sütunlar</label>
            <Select
              value={config.columns[0] || ''}
              onValueChange={(value) => {
                onConfigChange?.({
                  ...config,
                  columns: [value]
                });
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Sütun seçin..." />
              </SelectTrigger>
              <SelectContent>
                {availableColumns.map(col => (
                  <SelectItem key={col} value={col}>{col}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Values */}
          <div>
            <label className="text-sm font-medium mb-2 block">Değerler</label>
            <Select
              value={config.values[0] || ''}
              onValueChange={(value) => {
                onConfigChange?.({
                  ...config,
                  values: [value]
                });
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Değer seçin..." />
              </SelectTrigger>
              <SelectContent>
                {availableColumns.map(col => (
                  <SelectItem key={col} value={col}>{col}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Aggregation */}
          <div>
            <label className="text-sm font-medium mb-2 block">Toplama</label>
            <Select
              value={config.aggregation}
              onValueChange={(value: any) => {
                onConfigChange?.({
                  ...config,
                  aggregation: value
                });
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sum">Toplam</SelectItem>
                <SelectItem value="avg">Ortalama</SelectItem>
                <SelectItem value="count">Sayı</SelectItem>
                <SelectItem value="min">Minimum</SelectItem>
                <SelectItem value="max">Maksimum</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-4">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            CSV İndir
          </Button>
        </div>
      </Card>

      {/* Pivot Table */}
      <Card>
        <div className="overflow-auto max-h-[600px]">
          <Table>
            <TableHeader className="sticky top-0 bg-white z-10">
              <TableRow>
                <TableHead 
                  className="font-semibold cursor-pointer hover:bg-slate-50"
                  onClick={() => handleSort('row')}
                >
                  <div className="flex items-center gap-2">
                    {config.rows[0] || 'Satır'}
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </TableHead>
                {pivotData.headers.map((header, idx) => (
                  <TableHead 
                    key={idx}
                    className="text-right font-semibold cursor-pointer hover:bg-slate-50"
                    onClick={() => handleSort(header)}
                  >
                    <div className="flex items-center justify-end gap-2">
                      {header}
                      <ArrowUpDown className="w-3 h-3" />
                    </div>
                  </TableHead>
                ))}
                <TableHead className="text-right font-semibold bg-slate-50">
                  Toplam
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedRows.map((row, rowIdx) => {
                const rowTotal = Array.from(row.aggregatedValues.values())
                  .reduce((a, b) => a + b, 0);

                return (
                  <TableRow key={rowIdx} className="hover:bg-slate-50">
                    <TableCell className="font-medium">
                      {row.label.join(' - ')}
                    </TableCell>
                    {pivotData.headers.map((header, colIdx) => (
                      <TableCell key={colIdx} className="text-right">
                        {formatValue(row.aggregatedValues.get(header) || 0)}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-semibold bg-slate-50">
                      {formatValue(rowTotal)}
                    </TableCell>
                  </TableRow>
                );
              })}

              {/* Grand Total Row */}
              <TableRow className="bg-slate-100 font-semibold">
                <TableCell>Genel Toplam</TableCell>
                {pivotData.headers.map((header, idx) => {
                  const columnTotal = sortedRows.reduce((sum, row) => 
                    sum + (row.aggregatedValues.get(header) || 0), 0
                  );
                  return (
                    <TableCell key={idx} className="text-right">
                      {formatValue(columnTotal)}
                    </TableCell>
                  );
                })}
                <TableCell className="text-right">
                  {formatValue(
                    sortedRows.reduce((sum, row) => 
                      sum + Array.from(row.aggregatedValues.values())
                        .reduce((a, b) => a + b, 0), 0
                    )
                  )}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        {/* Summary */}
        <div className="border-t p-4 bg-slate-50 flex items-center justify-between">
          <div className="text-sm text-muted-foreground">
            {sortedRows.length} satır × {pivotData.headers.length} sütun
          </div>
          <div className="text-sm text-muted-foreground">
            Toplama: <span className="font-medium text-foreground">
              {config.aggregation === 'sum' && 'Toplam'}
              {config.aggregation === 'avg' && 'Ortalama'}
              {config.aggregation === 'count' && 'Sayı'}
              {config.aggregation === 'min' && 'Minimum'}
              {config.aggregation === 'max' && 'Maksimum'}
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}
