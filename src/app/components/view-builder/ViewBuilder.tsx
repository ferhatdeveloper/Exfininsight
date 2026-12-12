import { useState, useCallback } from 'react';
import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Badge } from '@/app/components/ui/badge';
import { Checkbox } from '@/app/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/app/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import {
  Search,
  Table2,
  Plus,
  Trash2,
  Link2,
  Eye,
  Code,
  Download,
  Play,
  Database,
  Columns,
  Filter,
  ArrowRight,
  Check,
  X,
  ArrowLeft
} from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';

// Mock table metadata
interface ColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
}

interface TableMetadata {
  schema: string;
  name: string;
  fullName: string;
  columns: ColumnInfo[];
  rowCount?: number;
}

interface SelectedTable {
  id: string;
  metadata: TableMetadata;
  alias: string;
  selectedColumns: Set<string>;
}

interface JoinRelation {
  id: string;
  leftTable: string;
  leftColumn: string;
  rightTable: string;
  rightColumn: string;
  joinType: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL';
}

interface ViewBuilderProps {
  onBack?: () => void;
}

export function ViewBuilder({ onBack }: ViewBuilderProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [availableTables, setAvailableTables] = useState<TableMetadata[]>(getMockTables());
  const [selectedTables, setSelectedTables] = useState<SelectedTable[]>([]);
  const [joins, setJoins] = useState<JoinRelation[]>([]);
  const [viewName, setViewName] = useState('');
  const [activeTab, setActiveTab] = useState<'tables' | 'columns' | 'joins' | 'preview'>('tables');

  // Filter tables by search
  const filteredTables = availableTables.filter(table =>
    table.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    table.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Add table to canvas
  const handleAddTable = (table: TableMetadata) => {
    if (selectedTables.find(t => t.metadata.fullName === table.fullName)) {
      toast.error('Bu tablo zaten eklenmiş');
      return;
    }

    const newTable: SelectedTable = {
      id: `table-${Date.now()}`,
      metadata: table,
      alias: table.name.toLowerCase(),
      selectedColumns: new Set(),
    };

    setSelectedTables([...selectedTables, newTable]);
    toast.success(`${table.fullName} eklendi`);
  };

  // Remove table
  const handleRemoveTable = (tableId: string) => {
    setSelectedTables(selectedTables.filter(t => t.id !== tableId));
    // Remove related joins
    setJoins(joins.filter(j => j.leftTable !== tableId && j.rightTable !== tableId));
    toast.success('Tablo kaldırıldı');
  };

  // Toggle column selection
  const handleToggleColumn = (tableId: string, columnName: string) => {
    setSelectedTables(selectedTables.map(table => {
      if (table.id === tableId) {
        const newSelected = new Set(table.selectedColumns);
        if (newSelected.has(columnName)) {
          newSelected.delete(columnName);
        } else {
          newSelected.add(columnName);
        }
        return { ...table, selectedColumns: newSelected };
      }
      return table;
    }));
  };

  // Select all columns for a table
  const handleSelectAllColumns = (tableId: string, select: boolean) => {
    setSelectedTables(selectedTables.map(table => {
      if (table.id === tableId) {
        if (select) {
          return {
            ...table,
            selectedColumns: new Set(table.metadata.columns.map(c => c.name))
          };
        } else {
          return { ...table, selectedColumns: new Set() };
        }
      }
      return table;
    }));
  };

  // Add join
  const handleAddJoin = () => {
    if (selectedTables.length < 2) {
      toast.error('En az 2 tablo seçmelisiniz');
      return;
    }

    const newJoin: JoinRelation = {
      id: `join-${Date.now()}`,
      leftTable: selectedTables[0].id,
      leftColumn: selectedTables[0].metadata.columns[0]?.name || '',
      rightTable: selectedTables[1].id,
      rightColumn: selectedTables[1].metadata.columns[0]?.name || '',
      joinType: 'INNER',
    };

    setJoins([...joins, newJoin]);
    toast.success('Join ilişkisi eklendi');
  };

  // Generate SQL
  const generateSQL = () => {
    if (selectedTables.length === 0) {
      return '-- Lütfen en az bir tablo seçin';
    }

    // Collect all selected columns
    const selectedColumns: string[] = [];
    selectedTables.forEach(table => {
      table.selectedColumns.forEach(colName => {
        selectedColumns.push(`${table.alias}.${colName}`);
      });
    });

    if (selectedColumns.length === 0) {
      selectedColumns.push('*');
    }

    // Build SELECT clause
    let sql = 'CREATE VIEW ' + (viewName || 'NewView') + ' AS\n';
    sql += 'SELECT\n';
    sql += '  ' + selectedColumns.join(',\n  ') + '\n';

    // FROM clause
    sql += 'FROM ' + selectedTables[0].metadata.fullName + ' AS ' + selectedTables[0].alias + '\n';

    // JOIN clauses
    joins.forEach(join => {
      const leftTable = selectedTables.find(t => t.id === join.leftTable);
      const rightTable = selectedTables.find(t => t.id === join.rightTable);
      
      if (leftTable && rightTable) {
        sql += `${join.joinType} JOIN ${rightTable.metadata.fullName} AS ${rightTable.alias}\n`;
        sql += `  ON ${leftTable.alias}.${join.leftColumn} = ${rightTable.alias}.${join.rightColumn}\n`;
      }
    });

    return sql;
  };

  // Copy SQL to clipboard
  const handleCopySQL = () => {
    const sql = generateSQL();
    navigator.clipboard.writeText(sql);
    toast.success('SQL kopyalandı!');
  };

  // Execute view creation
  const handleCreateView = () => {
    if (!viewName.trim()) {
      toast.error('View adı girmelisiniz');
      return;
    }

    const sql = generateSQL();
    console.log('Creating view:', sql);
    toast.success('View oluşturuldu! (Demo mod)', {
      description: `${viewName} başarıyla oluşturuldu.`
    });
  };

  return (
    <div className="h-full flex flex-col bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-6 h-6" />
              View Builder - Görünüm Tasarımcısı
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Tabloları seçin, sütunları belirleyin ve SQL View oluşturun
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              placeholder="View adı..."
              value={viewName}
              onChange={(e) => setViewName(e.target.value)}
              className="w-64"
            />
            <Button onClick={handleCreateView} className="gap-2">
              <Database className="w-4 h-4" />
              View Oluştur
            </Button>
          </div>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)}>
          <TabsList>
            <TabsTrigger value="tables" className="gap-2">
              <Table2 className="w-4 h-4" />
              Tablolar ({availableTables.length})
            </TabsTrigger>
            <TabsTrigger value="columns" className="gap-2" disabled={selectedTables.length === 0}>
              <Columns className="w-4 h-4" />
              Sütunlar ({selectedTables.length > 0 ? Array.from(selectedTables.reduce((acc, t) => acc + t.selectedColumns.size, 0)) : 0})
            </TabsTrigger>
            <TabsTrigger value="joins" className="gap-2" disabled={selectedTables.length < 2}>
              <Link2 className="w-4 h-4" />
              Join İlişkileri ({joins.length})
            </TabsTrigger>
            <TabsTrigger value="preview" className="gap-2">
              <Code className="w-4 h-4" />
              SQL Önizleme
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)}>
          {/* Tables Tab */}
          <TabsContent value="tables" className="h-full m-0">
            <div className="grid grid-cols-2 gap-4 h-full p-6">
              {/* Available Tables */}
              <Card className="flex flex-col">
                <div className="p-4 border-b">
                  <h3 className="font-semibold mb-3">Kullanılabilir Tablolar</h3>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <Input
                      placeholder="Tablo ara..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="flex-1 overflow-auto p-4 space-y-2">
                  {filteredTables.map(table => (
                    <Card
                      key={table.fullName}
                      className="p-3 cursor-pointer hover:bg-slate-50 transition-colors"
                      onClick={() => handleAddTable(table)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="font-medium text-sm">{table.fullName}</div>
                          <div className="text-xs text-slate-500">
                            {table.columns.length} sütun
                            {table.rowCount && ` • ${table.rowCount.toLocaleString('tr-TR')} satır`}
                          </div>
                        </div>
                        <Button size="sm" variant="ghost">
                          <Plus className="w-4 h-4" />
                        </Button>
                      </div>
                    </Card>
                  ))}
                </div>
              </Card>

              {/* Selected Tables */}
              <Card className="flex flex-col">
                <div className="p-4 border-b">
                  <h3 className="font-semibold">Seçili Tablolar ({selectedTables.length})</h3>
                </div>
                <div className="flex-1 overflow-auto p-4 space-y-2">
                  {selectedTables.length === 0 ? (
                    <div className="text-center py-12 text-slate-400">
                      <Table2 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p className="text-sm">Henüz tablo eklenmedi</p>
                      <p className="text-xs mt-1">Soldan tablo seçin</p>
                    </div>
                  ) : (
                    selectedTables.map(table => (
                      <Card key={table.id} className="p-3">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex-1">
                            <div className="font-medium text-sm">{table.metadata.fullName}</div>
                            <div className="text-xs text-slate-500">
                              Alias: {table.alias} • {table.selectedColumns.size}/{table.metadata.columns.length} sütun seçili
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleRemoveTable(table.id)}
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </div>
                      </Card>
                    ))
                  )}
                </div>
              </Card>
            </div>
          </TabsContent>

          {/* Columns Tab */}
          <TabsContent value="columns" className="h-full m-0 p-6">
            <div className="grid grid-cols-1 gap-4 h-full">
              {selectedTables.map(table => (
                <Card key={table.id}>
                  <div className="p-4 border-b flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold">{table.metadata.fullName}</h3>
                      <p className="text-xs text-slate-500">
                        {table.selectedColumns.size} / {table.metadata.columns.length} sütun seçili
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleSelectAllColumns(table.id, true)}
                      >
                        Tümünü Seç
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleSelectAllColumns(table.id, false)}
                      >
                        Temizle
                      </Button>
                    </div>
                  </div>
                  <div className="overflow-auto max-h-[300px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-12">Seç</TableHead>
                          <TableHead>Sütun Adı</TableHead>
                          <TableHead>Tip</TableHead>
                          <TableHead>Nullable</TableHead>
                          <TableHead>Key</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {table.metadata.columns.map(column => (
                          <TableRow key={column.name}>
                            <TableCell>
                              <Checkbox
                                checked={table.selectedColumns.has(column.name)}
                                onCheckedChange={() => handleToggleColumn(table.id, column.name)}
                              />
                            </TableCell>
                            <TableCell className="font-medium">{column.name}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{column.type}</Badge>
                            </TableCell>
                            <TableCell>
                              {column.nullable ? (
                                <Badge variant="secondary">NULL</Badge>
                              ) : (
                                <Badge variant="default">NOT NULL</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              {column.isPrimaryKey && <Badge>PK</Badge>}
                              {column.isForeignKey && <Badge variant="outline">FK</Badge>}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Joins Tab */}
          <TabsContent value="joins" className="h-full m-0 p-6">
            <Card>
              <div className="p-4 border-b flex items-center justify-between">
                <h3 className="font-semibold">Join İlişkileri</h3>
                <Button onClick={handleAddJoin} size="sm">
                  <Plus className="w-4 h-4 mr-2" />
                  Yeni Join
                </Button>
              </div>
              <div className="p-4 space-y-4">
                {joins.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <Link2 className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p className="text-sm">Henüz join eklenmedi</p>
                  </div>
                ) : (
                  joins.map((join, idx) => {
                    const leftTable = selectedTables.find(t => t.id === join.leftTable);
                    const rightTable = selectedTables.find(t => t.id === join.rightTable);

                    return (
                      <Card key={join.id} className="p-4">
                        <div className="flex items-center gap-4">
                          <div className="flex-1 grid grid-cols-5 gap-4 items-center">
                            {/* Left Table */}
                            <Select
                              value={join.leftTable}
                              onValueChange={(val) => {
                                setJoins(joins.map(j =>
                                  j.id === join.id ? { ...j, leftTable: val } : j
                                ));
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {selectedTables.map(t => (
                                  <SelectItem key={t.id} value={t.id}>
                                    {t.alias}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            {/* Left Column */}
                            <Select
                              value={join.leftColumn}
                              onValueChange={(val) => {
                                setJoins(joins.map(j =>
                                  j.id === join.id ? { ...j, leftColumn: val } : j
                                ));
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {leftTable?.metadata.columns.map(c => (
                                  <SelectItem key={c.name} value={c.name}>
                                    {c.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            {/* Join Type */}
                            <Select
                              value={join.joinType}
                              onValueChange={(val: any) => {
                                setJoins(joins.map(j =>
                                  j.id === join.id ? { ...j, joinType: val } : j
                                ));
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="INNER">INNER</SelectItem>
                                <SelectItem value="LEFT">LEFT</SelectItem>
                                <SelectItem value="RIGHT">RIGHT</SelectItem>
                                <SelectItem value="FULL">FULL</SelectItem>
                              </SelectContent>
                            </Select>

                            {/* Right Column */}
                            <Select
                              value={join.rightColumn}
                              onValueChange={(val) => {
                                setJoins(joins.map(j =>
                                  j.id === join.id ? { ...j, rightColumn: val } : j
                                ));
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {rightTable?.metadata.columns.map(c => (
                                  <SelectItem key={c.name} value={c.name}>
                                    {c.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            {/* Right Table */}
                            <Select
                              value={join.rightTable}
                              onValueChange={(val) => {
                                setJoins(joins.map(j =>
                                  j.id === join.id ? { ...j, rightTable: val } : j
                                ));
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {selectedTables.map(t => (
                                  <SelectItem key={t.id} value={t.id}>
                                    {t.alias}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setJoins(joins.filter(j => j.id !== join.id))}
                          >
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        </div>

                        {/* Preview */}
                        <div className="mt-3 p-3 bg-slate-50 rounded text-xs font-mono">
                          {leftTable?.alias}.{join.leftColumn} = {rightTable?.alias}.{join.rightColumn}
                        </div>
                      </Card>
                    );
                  })
                )}
              </div>
            </Card>
          </TabsContent>

          {/* Preview Tab */}
          <TabsContent value="preview" className="h-full m-0 p-6">
            <Card className="h-full flex flex-col">
              <div className="p-4 border-b flex items-center justify-between">
                <h3 className="font-semibold">SQL Önizleme</h3>
                <div className="flex gap-2">
                  <Button onClick={handleCopySQL} variant="outline" size="sm">
                    <Download className="w-4 h-4 mr-2" />
                    Kopyala
                  </Button>
                  <Button onClick={handleCreateView} size="sm">
                    <Play className="w-4 h-4 mr-2" />
                    Çalıştır
                  </Button>
                </div>
              </div>
              <div className="flex-1 p-4 overflow-auto bg-slate-900">
                <pre className="text-sm text-green-400 font-mono whitespace-pre-wrap">
                  {generateSQL()}
                </pre>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// Mock data generator
// Get Logo ERP standard tables
// TODO: When API is ready, fetch from: GET /api/v1/database/{type}/tables?schema=dbo
function getMockTables(): TableMetadata[] {
  // These are standard Logo ERP tables - can be fetched from API in production
  return [
    {
      schema: 'dbo',
      name: 'LG_INVOICE',
      fullName: 'dbo.LG_INVOICE',
      rowCount: 0, // Will be fetched from API
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'DATE_', type: 'DATETIME', nullable: false },
        { name: 'FICHENO', type: 'VARCHAR(50)', nullable: false },
        { name: 'CLIENTREF', type: 'INT', nullable: false, isForeignKey: true },
        { name: 'NETTOTAL', type: 'DECIMAL(18,2)', nullable: false },
        { name: 'GROSSTOTAL', type: 'DECIMAL(18,2)', nullable: false },
        { name: 'DISCRATE', type: 'DECIMAL(5,2)', nullable: true },
        { name: 'TRCODE', type: 'SMALLINT', nullable: false },
      ],
    },
    {
      schema: 'dbo',
      name: 'LG_CLCARD',
      fullName: 'dbo.LG_CLCARD',
      rowCount: 0,
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'CODE', type: 'VARCHAR(25)', nullable: false },
        { name: 'DEFINITION_', type: 'VARCHAR(150)', nullable: false },
        { name: 'TAXNR', type: 'VARCHAR(15)', nullable: true },
        { name: 'ADDR1', type: 'VARCHAR(150)', nullable: true },
        { name: 'CITY', type: 'VARCHAR(50)', nullable: true },
        { name: 'TOWN', type: 'VARCHAR(50)', nullable: true },
      ],
    },
    {
      schema: 'dbo',
      name: 'LG_ITEMS',
      fullName: 'dbo.LG_ITEMS',
      rowCount: 0,
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'CODE', type: 'VARCHAR(25)', nullable: false },
        { name: 'NAME', type: 'VARCHAR(100)', nullable: false },
        { name: 'SPECODE', type: 'VARCHAR(25)', nullable: true },
        { name: 'UNITSETREF', type: 'INT', nullable: false },
        { name: 'ONHAND', type: 'DECIMAL(18,4)', nullable: false },
        { name: 'PRICE', type: 'DECIMAL(18,2)', nullable: false },
      ],
    },
    {
      schema: 'dbo',
      name: 'LG_STLINE',
      fullName: 'dbo.LG_STLINE',
      rowCount: 0,
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'STOCKREF', type: 'INT', nullable: false, isForeignKey: true },
        { name: 'DATE_', type: 'DATETIME', nullable: false },
        { name: 'AMOUNT', type: 'DECIMAL(18,4)', nullable: false },
        { name: 'PRICE', type: 'DECIMAL(18,2)', nullable: false },
        { name: 'TOTAL', type: 'DECIMAL(18,2)', nullable: false },
        { name: 'TRCODE', type: 'SMALLINT', nullable: false },
      ],
    },
  ];
}