import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/app/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Badge } from '@/app/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Textarea } from '@/app/components/ui/textarea';
import { Plus, Trash2, Play, Save, Link as LinkIcon, Table, Columns } from 'lucide-react';
import { toast } from 'sonner';

interface TableJoin {
  id: string;
  leftTable: string;
  rightTable: string;
  leftColumn: string;
  rightColumn: string;
  joinType: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL';
}

interface SelectedColumn {
  id: string;
  table: string;
  column: string;
  alias?: string;
  aggregation?: 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX' | '';
}

interface WhereCondition {
  id: string;
  column: string;
  operator: string;
  value: string;
  logic: 'AND' | 'OR';
}

// LOGO ERP Tables
const LOGO_TABLES = {
  'Cari Hesap': ['LG_CLCARD', 'LG_CLFLINE', 'LG_CLFICHE'],
  'Stok': ['LG_ITEMS', 'LG_STLINE', 'LG_STFICHE', 'LV_STINVTOT'],
  'Satış': ['LG_INVOICE', 'LG_STLINE', 'LG_PAYLINES'],
  'Kasa/Banka': ['LG_BNCARD', 'LG_BNFLINE', 'LG_CSROLL'],
  'Üretim': ['LG_WORKORD', 'LG_BOMASTER', 'LG_BOMLINE']
};

const TABLE_COLUMNS: Record<string, string[]> = {
  'LG_CLCARD': ['LOGICALREF', 'CODE', 'DEFINITION_', 'ADDR1', 'CITY', 'TAXNR', 'TEL1', 'EMAIL'],
  'LG_CLFLINE': ['LOGICALREF', 'CLIENTREF', 'DATE_', 'DEBIT', 'CREDIT', 'REPORTRATE', 'TRCODE'],
  'LG_ITEMS': ['LOGICALREF', 'CODE', 'NAME', 'VAT', 'SPECODE', 'STGRPCODE'],
  'LG_STLINE': ['LOGICALREF', 'STOCKREF', 'DATE_', 'AMOUNT', 'PRICE', 'TOTAL', 'TRCODE', 'IOCODE'],
  'LG_INVOICE': ['LOGICALREF', 'FICHENO', 'DATE_', 'CLIENTREF', 'NETTOTAL', 'GROSSTOTAL', 'TRCODE'],
  'LV_STINVTOT': ['STOCKREF', 'INVENNO', 'ONHAND', 'RESERVED']
};

interface ReportBuilderProps {
  onSave?: (report: any) => void;
  onRun?: (sql: string) => void;
}

export function ReportBuilder({ onSave, onRun }: ReportBuilderProps) {
  const [reportName, setReportName] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  
  // Visual Builder State
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [selectedColumns, setSelectedColumns] = useState<SelectedColumn[]>([]);
  const [joins, setJoins] = useState<TableJoin[]>([]);
  const [whereConditions, setWhereConditions] = useState<WhereCondition[]>([]);
  const [orderBy, setOrderBy] = useState<{ column: string; direction: 'ASC' | 'DESC' }[]>([]);
  
  // SQL Editor State
  const [customSQL, setCustomSQL] = useState('');
  const [builderMode, setBuilderMode] = useState<'visual' | 'sql'>('visual');

  // Add table
  const addTable = (table: string) => {
    if (!selectedTables.includes(table)) {
      setSelectedTables([...selectedTables, table]);
      toast.success(`${table} tablosu eklendi`);
    }
  };

  // Add column
  const addColumn = () => {
    const newColumn: SelectedColumn = {
      id: `col-${Date.now()}`,
      table: selectedTables[0] || '',
      column: '',
      alias: '',
      aggregation: ''
    };
    setSelectedColumns([...selectedColumns, newColumn]);
  };

  // Update column
  const updateColumn = (id: string, field: keyof SelectedColumn, value: string) => {
    setSelectedColumns(selectedColumns.map(col =>
      col.id === id ? { ...col, [field]: value } : col
    ));
  };

  // Delete column
  const deleteColumn = (id: string) => {
    setSelectedColumns(selectedColumns.filter(col => col.id !== id));
  };

  // Add JOIN
  const addJoin = () => {
    if (selectedTables.length < 2) {
      toast.error('En az 2 tablo seçmelisiniz');
      return;
    }
    
    const newJoin: TableJoin = {
      id: `join-${Date.now()}`,
      leftTable: selectedTables[0],
      rightTable: selectedTables[1],
      leftColumn: '',
      rightColumn: '',
      joinType: 'INNER'
    };
    setJoins([...joins, newJoin]);
  };

  // Update JOIN
  const updateJoin = (id: string, field: keyof TableJoin, value: string) => {
    setJoins(joins.map(join =>
      join.id === id ? { ...join, [field]: value } : join
    ));
  };

  // Delete JOIN
  const deleteJoin = (id: string) => {
    setJoins(joins.filter(join => join.id !== id));
  };

  // Add WHERE condition
  const addWhereCondition = () => {
    const newCondition: WhereCondition = {
      id: `where-${Date.now()}`,
      column: '',
      operator: '=',
      value: '',
      logic: 'AND'
    };
    setWhereConditions([...whereConditions, newCondition]);
  };

  // Generate SQL from visual builder
  const generateSQL = () => {
    if (selectedColumns.length === 0) {
      toast.error('En az bir kolon seçmelisiniz');
      return '';
    }

    // SELECT clause
    const selectColumns = selectedColumns.map(col => {
      let colStr = `${col.table}.${col.column}`;
      if (col.aggregation) {
        colStr = `${col.aggregation}(${colStr})`;
      }
      if (col.alias) {
        colStr += ` AS ${col.alias}`;
      }
      return colStr;
    }).join(',\n  ');

    let sql = `SELECT\n  ${selectColumns}\nFROM ${selectedTables[0]}`;

    // JOIN clauses
    joins.forEach(join => {
      sql += `\n${join.joinType} JOIN ${join.rightTable}`;
      sql += `\n  ON ${join.leftTable}.${join.leftColumn} = ${join.rightTable}.${join.rightColumn}`;
    });

    // WHERE clause
    if (whereConditions.length > 0) {
      sql += '\nWHERE ';
      sql += whereConditions.map((cond, idx) => {
        const prefix = idx > 0 ? ` ${cond.logic} ` : '';
        return `${prefix}${cond.column} ${cond.operator} '${cond.value}'`;
      }).join('\n  ');
    }

    // ORDER BY clause
    if (orderBy.length > 0) {
      sql += '\nORDER BY ';
      sql += orderBy.map(o => `${o.column} ${o.direction}`).join(', ');
    }

    return sql;
  };

  // Run query
  const handleRun = () => {
    const sql = builderMode === 'visual' ? generateSQL() : customSQL;
    if (!sql) {
      toast.error('SQL sorgusu oluşturulamadı');
      return;
    }
    
    if (onRun) {
      onRun(sql);
    }
    toast.success('Sorgu çalıştırılıyor...');
  };

  // Save report
  const handleSave = () => {
    if (!reportName) {
      toast.error('Rapor adı gerekli');
      return;
    }

    const sql = builderMode === 'visual' ? generateSQL() : customSQL;
    const report = {
      name: reportName,
      description: reportDescription,
      sql,
      tables: selectedTables,
      columns: selectedColumns,
      joins,
      whereConditions,
      createdAt: new Date().toISOString()
    };

    if (onSave) {
      onSave(report);
    }
    toast.success('Rapor kaydedildi!');
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold">Özel Rapor Oluştur</h2>
        <p className="text-muted-foreground">
          Visual builder veya SQL editör ile özel raporlar oluşturun
        </p>
      </div>

      {/* Report Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Rapor Bilgileri</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Rapor Adı *</Label>
              <Input
                value={reportName}
                onChange={(e) => setReportName(e.target.value)}
                placeholder="Örn: Müşteri Satış Analizi"
              />
            </div>
            <div className="space-y-2">
              <Label>Kategori</Label>
              <Select>
                <SelectTrigger>
                  <SelectValue placeholder="Kategori seçin" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sales">Satış</SelectItem>
                  <SelectItem value="inventory">Stok</SelectItem>
                  <SelectItem value="finance">Finans</SelectItem>
                  <SelectItem value="custom">Özel</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Açıklama</Label>
            <Textarea
              value={reportDescription}
              onChange={(e) => setReportDescription(e.target.value)}
              placeholder="Rapor açıklaması..."
              rows={2}
            />
          </div>
        </CardContent>
      </Card>

      {/* Builder Tabs */}
      <Tabs value={builderMode} onValueChange={(v: any) => setBuilderMode(v)}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="visual">
            <Table className="mr-2 h-4 w-4" />
            Visual Builder
          </TabsTrigger>
          <TabsTrigger value="sql">
            <Columns className="mr-2 h-4 w-4" />
            SQL Editor
          </TabsTrigger>
        </TabsList>

        {/* Visual Builder */}
        <TabsContent value="visual" className="space-y-4">
          {/* Table Selection */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">1. Tablo Seçimi</CardTitle>
              <CardDescription>Raporda kullanılacak tabloları seçin</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
                {Object.entries(LOGO_TABLES).map(([category, tables]) => (
                  <div key={category} className="space-y-2">
                    <h4 className="text-xs font-semibold text-muted-foreground">{category}</h4>
                    {tables.map(table => (
                      <Button
                        key={table}
                        variant={selectedTables.includes(table) ? 'default' : 'outline'}
                        size="sm"
                        className="w-full text-xs"
                        onClick={() => addTable(table)}
                      >
                        {table}
                      </Button>
                    ))}
                  </div>
                ))}
              </div>
              {selectedTables.length > 0 && (
                <div className="mt-4">
                  <div className="flex gap-2 flex-wrap">
                    {selectedTables.map(table => (
                      <Badge key={table} variant="secondary">
                        {table}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Column Selection */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">2. Kolon Seçimi</CardTitle>
                  <CardDescription>Raporda gösterilecek kolonları seçin</CardDescription>
                </div>
                <Button onClick={addColumn} size="sm">
                  <Plus className="h-4 w-4 mr-1" />
                  Kolon Ekle
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {selectedColumns.map(col => (
                <div key={col.id} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-12 md:col-span-3">
                    <Label className="text-xs">Tablo</Label>
                    <Select value={col.table} onValueChange={(v) => updateColumn(col.id, 'table', v)}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {selectedTables.map(table => (
                          <SelectItem key={table} value={table}>{table}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-12 md:col-span-3">
                    <Label className="text-xs">Kolon</Label>
                    <Select value={col.column} onValueChange={(v) => updateColumn(col.id, 'column', v)}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {(TABLE_COLUMNS[col.table] || []).map(column => (
                          <SelectItem key={column} value={column}>{column}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-6 md:col-span-2">
                    <Label className="text-xs">Aggregate</Label>
                    <Select value={col.aggregation} onValueChange={(v) => updateColumn(col.id, 'aggregation', v)}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Yok" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Yok</SelectItem>
                        <SelectItem value="SUM">SUM</SelectItem>
                        <SelectItem value="AVG">AVG</SelectItem>
                        <SelectItem value="COUNT">COUNT</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-6 md:col-span-3">
                    <Label className="text-xs">Alias</Label>
                    <Input
                      className="h-9 text-xs"
                      value={col.alias}
                      onChange={(e) => updateColumn(col.id, 'alias', e.target.value)}
                      placeholder="Örn: TOPLAM_SATIS"
                    />
                  </div>
                  <div className="col-span-12 md:col-span-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteColumn(col.id)}
                      className="h-9 w-full"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* JOIN Configuration */}
          {selectedTables.length > 1 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base">3. JOIN Ayarları</CardTitle>
                    <CardDescription>Tablolar arası ilişkileri tanımlayın</CardDescription>
                  </div>
                  <Button onClick={addJoin} size="sm">
                    <LinkIcon className="h-4 w-4 mr-1" />
                    JOIN Ekle
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {joins.map(join => (
                  <div key={join.id} className="grid grid-cols-12 gap-2 items-end border p-3 rounded">
                    <div className="col-span-6 md:col-span-2">
                      <Label className="text-xs">Sol Tablo</Label>
                      <Select value={join.leftTable} onValueChange={(v) => updateJoin(join.id, 'leftTable', v)}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedTables.map(table => (
                            <SelectItem key={table} value={table}>{table}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-6 md:col-span-2">
                      <Label className="text-xs">Sol Kolon</Label>
                      <Input
                        className="h-9 text-xs"
                        value={join.leftColumn}
                        onChange={(e) => updateJoin(join.id, 'leftColumn', e.target.value)}
                        placeholder="LOGICALREF"
                      />
                    </div>
                    <div className="col-span-6 md:col-span-2">
                      <Label className="text-xs">JOIN Tipi</Label>
                      <Select value={join.joinType} onValueChange={(v) => updateJoin(join.id, 'joinType', v)}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="INNER">INNER</SelectItem>
                          <SelectItem value="LEFT">LEFT</SelectItem>
                          <SelectItem value="RIGHT">RIGHT</SelectItem>
                          <SelectItem value="FULL">FULL</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-6 md:col-span-2">
                      <Label className="text-xs">Sağ Tablo</Label>
                      <Select value={join.rightTable} onValueChange={(v) => updateJoin(join.id, 'rightTable', v)}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedTables.map(table => (
                            <SelectItem key={table} value={table}>{table}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-6 md:col-span-3">
                      <Label className="text-xs">Sağ Kolon</Label>
                      <Input
                        className="h-9 text-xs"
                        value={join.rightColumn}
                        onChange={(e) => updateJoin(join.id, 'rightColumn', e.target.value)}
                        placeholder="STOCKREF"
                      />
                    </div>
                    <div className="col-span-12 md:col-span-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => deleteJoin(join.id)}
                        className="h-9 w-full"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* SQL Preview */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">SQL Önizleme</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                value={generateSQL()}
                readOnly
                rows={10}
                className="font-mono text-xs bg-slate-50"
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* SQL Editor */}
        <TabsContent value="sql">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">SQL Sorgusu</CardTitle>
              <CardDescription>Manuel SQL sorgusu yazın</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                value={customSQL}
                onChange={(e) => setCustomSQL(e.target.value)}
                rows={15}
                className="font-mono text-sm"
                placeholder="SELECT ... FROM ... WHERE ..."
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-2">
        <Button onClick={handleRun} className="flex-1">
          <Play className="mr-2 h-4 w-4" />
          Sorguyu Çalıştır
        </Button>
        <Button onClick={handleSave} variant="outline" className="flex-1">
          <Save className="mr-2 h-4 w-4" />
          Raporu Kaydet
        </Button>
      </div>
    </div>
  );
}