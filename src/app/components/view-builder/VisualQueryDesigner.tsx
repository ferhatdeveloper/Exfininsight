import { useState, useCallback, useRef, useEffect } from 'react';
import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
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
  ChevronRight,
  ChevronDown,
  Database,
  Table2,
  Key,
  Link2,
  ArrowLeft,
  Play,
  Copy,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { CompanySelector } from './CompanySelector';

// Interfaces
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

interface TableBox {
  id: string;
  metadata: TableMetadata;
  alias: string;
  position: { x: number; y: number };
  selectedColumns: Set<string>;
}

interface JoinLine {
  id: string;
  fromTableId: string;
  fromColumn: string;
  toTableId: string;
  toColumn: string;
  joinType: 'INNER' | 'LEFT' | 'RIGHT' | 'FULL';
}

interface GridRow {
  id: string;
  tableAlias: string;
  column: string;
  alias: string;
  output: boolean;
  sortType: 'none' | 'ASC' | 'DESC';
  sortOrder: number;
  filter: string;
}

interface DragConnection {
  tableId: string;
  column: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

interface VisualQueryDesignerProps {
  onBack?: () => void;
}

// Mock data - Logo ERP standard tables
// TODO: Fetch from API when ready: GET /api/v1/database/{type}/tables?schema=dbo
function getMockTables(): TableMetadata[] {
  return [
    {
      schema: 'dbo',
      name: 'LG_INVOICE',
      fullName: 'dbo.LG_INVOICE',
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'CLIENTREF', type: 'INT', nullable: true, isForeignKey: true },
        { name: 'DATE_', type: 'DATETIME', nullable: true },
        { name: 'AMOUNT', type: 'DECIMAL(18,2)', nullable: true },
        { name: 'FICHENO', type: 'VARCHAR(50)', nullable: false },
      ],
      rowCount: 0, // Will be fetched from API
    },
    {
      schema: 'dbo',
      name: 'LG_CLCARD',
      fullName: 'dbo.LG_CLCARD',
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'CODE', type: 'VARCHAR(25)', nullable: true },
        { name: 'DEFINITION_', type: 'VARCHAR(50)', nullable: true },
        { name: 'ADDR1', type: 'VARCHAR(50)', nullable: true },
        { name: 'CITY', type: 'VARCHAR(15)', nullable: true },
        { name: 'COUNTRY', type: 'VARCHAR(15)', nullable: true },
      ],
      rowCount: 0, // Will be fetched from API
    },
    {
      schema: 'dbo',
      name: 'LG_HISTORY',
      fullName: 'dbo.LG_HISTORY',
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'TABLEID', type: 'INT', nullable: true },
        { name: 'TRCODE', type: 'INT', nullable: true },
        { name: 'DATE_', type: 'DATETIME', nullable: true },
        { name: 'MODIFIEDBY', type: 'VARCHAR(25)', nullable: true },
        { name: 'MODIFIEDDATE', type: 'DATETIME', nullable: true },
        { name: 'CLIENTREF', type: 'INT', nullable: true, isForeignKey: true },
      ],
      rowCount: 0, // Will be fetched from API
    },
    {
      schema: 'dbo',
      name: 'LG_ITEMS',
      fullName: 'dbo.LG_ITEMS',
      columns: [
        { name: 'LOGICALREF', type: 'INT', nullable: false, isPrimaryKey: true },
        { name: 'CODE', type: 'VARCHAR(25)', nullable: true },
        { name: 'NAME', type: 'VARCHAR(50)', nullable: true },
        { name: 'PRICE', type: 'DECIMAL(18,2)', nullable: true },
      ],
      rowCount: 0, // Will be fetched from API
    },
  ];
}

export function VisualQueryDesigner({ onBack }: VisualQueryDesignerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());
  const [availableTables] = useState<TableMetadata[]>(getMockTables());
  const [tableBoxes, setTableBoxes] = useState<TableBox[]>([]);
  const [joinLines, setJoinLines] = useState<JoinLine[]>([]);
  const [gridRows, setGridRows] = useState<GridRow[]>([]);
  
  const canvasRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  
  // JOIN drag state
  const [dragConnection, setDragConnection] = useState<DragConnection | null>(null);
  const [hoveredConnection, setHoveredConnection] = useState<{tableId: string, column: string} | null>(null);

  // Filter tables
  const filteredTables = availableTables.filter(table =>
    table.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    table.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Toggle tree node
  const toggleExpand = (tableName: string) => {
    setExpandedTables(prev => {
      const next = new Set(prev);
      if (next.has(tableName)) {
        next.delete(tableName);
      } else {
        next.add(tableName);
      }
      return next;
    });
  };

  // Add table to canvas
  const handleAddTable = (table: TableMetadata) => {
    if (tableBoxes.find(t => t.metadata.fullName === table.fullName)) {
      toast.error('Bu tablo zaten eklendi');
      return;
    }

    const newBox: TableBox = {
      id: `table-${Date.now()}`,
      metadata: table,
      alias: table.name.toLowerCase().replace(/^lg_\d+_/, ''),
      position: {
        x: 100 + tableBoxes.length * 250,
        y: 20,
      },
      selectedColumns: new Set(),
    };

    setTableBoxes([...tableBoxes, newBox]);
    toast.success(`${table.name} eklendi`);
  };

  // Remove table
  const handleRemoveTable = (tableId: string) => {
    setTableBoxes(tableBoxes.filter(t => t.id !== tableId));
    setJoinLines(joinLines.filter(j => j.fromTableId !== tableId && j.toTableId !== tableId));
    setGridRows(gridRows.filter(r => {
      const box = tableBoxes.find(t => t.id === tableId);
      return r.tableAlias !== box?.alias;
    }));
  };

  // Toggle column selection
  const handleToggleColumn = (tableId: string, columnName: string) => {
    setTableBoxes(tableBoxes.map(box => {
      if (box.id === tableId) {
        const newSelected = new Set(box.selectedColumns);
        if (newSelected.has(columnName)) {
          newSelected.delete(columnName);
          setGridRows(gridRows.filter(r => 
            !(r.tableAlias === box.alias && r.column === columnName)
          ));
        } else {
          newSelected.add(columnName);
          setGridRows([...gridRows, {
            id: `row-${Date.now()}`,
            tableAlias: box.alias,
            column: columnName,
            alias: '',
            output: true,
            sortType: 'none',
            sortOrder: 0,
            filter: '',
          }]);
        }
        return { ...box, selectedColumns: newSelected };
      }
      return box;
    }));
  };

  // Get column position
  const getColumnPosition = (tableId: string, columnName: string) => {
    const box = tableBoxes.find(t => t.id === tableId);
    if (!box) return null;

    const columnIndex = box.metadata.columns.findIndex(c => c.name === columnName);
    if (columnIndex === -1) return null;

    return {
      x: box.position.x + 150, // Right edge of box
      y: box.position.y + 32 + (columnIndex * 28) + 14, // Header + column offset + center
    };
  };

  // Start dragging connection
  const handleConnectionMouseDown = (e: React.MouseEvent, tableId: string, column: string) => {
    e.stopPropagation();
    const pos = getColumnPosition(tableId, column);
    if (!pos) return;

    setDragConnection({
      tableId,
      column,
      startX: pos.x,
      startY: pos.y,
      currentX: pos.x,
      currentY: pos.y,
    });
  };

  // Handle connection drag
  const handleConnectionMouseMove = useCallback((e: MouseEvent) => {
    if (!dragConnection) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    setDragConnection({
      ...dragConnection,
      currentX: e.clientX - rect.left + canvas.scrollLeft,
      currentY: e.clientY - rect.top + canvas.scrollTop,
    });
  }, [dragConnection]);

  // Complete connection
  const handleConnectionMouseUp = useCallback((targetTableId?: string, targetColumn?: string) => {
    if (!dragConnection) return;

    if (targetTableId && targetColumn && 
        (targetTableId !== dragConnection.tableId || targetColumn !== dragConnection.column)) {
      
      // Create JOIN
      const newJoin: JoinLine = {
        id: `join-${Date.now()}`,
        fromTableId: dragConnection.tableId,
        fromColumn: dragConnection.column,
        toTableId: targetTableId,
        toColumn: targetColumn,
        joinType: 'INNER',
      };

      setJoinLines([...joinLines, newJoin]);
      
      const fromTable = tableBoxes.find(t => t.id === dragConnection.tableId);
      const toTable = tableBoxes.find(t => t.id === targetTableId);
      toast.success(`JOIN oluşturuldu: ${fromTable?.alias}.${dragConnection.column} = ${toTable?.alias}.${targetColumn}`);
    }

    setDragConnection(null);
    setHoveredConnection(null);
  }, [dragConnection, tableBoxes, joinLines]);

  // Drag handlers for table movement
  const handleMouseDown = (e: React.MouseEvent, tableId: string) => {
    const box = tableBoxes.find(t => t.id === tableId);
    if (!box) return;
    
    setIsDragging(tableId);
    setDragOffset({
      x: e.clientX - box.position.x,
      y: e.clientY - box.position.y,
    });
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    
    setTableBoxes(boxes => boxes.map(box => {
      if (box.id === isDragging) {
        return {
          ...box,
          position: {
            x: e.clientX - dragOffset.x,
            y: e.clientY - dragOffset.y,
          },
        };
      }
      return box;
    }));
  }, [isDragging, dragOffset]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(null);
  }, []);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  useEffect(() => {
    if (dragConnection) {
      document.addEventListener('mousemove', handleConnectionMouseMove);
      document.addEventListener('mouseup', () => handleConnectionMouseUp());
      return () => {
        document.removeEventListener('mousemove', handleConnectionMouseMove);
        document.removeEventListener('mouseup', () => handleConnectionMouseUp());
      };
    }
  }, [dragConnection, handleConnectionMouseMove, handleConnectionMouseUp]);

  // Create auto join
  const handleCreateJoin = () => {
    if (tableBoxes.length < 2) {
      toast.error('En az 2 tablo gerekli');
      return;
    }

    const [table1, table2] = tableBoxes;
    const pk1 = table1.metadata.columns.find(c => c.isPrimaryKey);
    const fk2 = table2.metadata.columns.find(c => c.isForeignKey);

    if (pk1 && fk2) {
      const newJoin: JoinLine = {
        id: `join-${Date.now()}`,
        fromTableId: table1.id,
        fromColumn: pk1.name,
        toTableId: table2.id,
        toColumn: fk2.name,
        joinType: 'INNER',
      };
      setJoinLines([...joinLines, newJoin]);
      toast.success('JOIN eklendi');
    } else {
      toast.error('PK/FK bulunamadı');
    }
  };

  // Generate SQL
  const generateSQL = () => {
    if (tableBoxes.length === 0) return '';

    const selectedCols = gridRows
      .filter(r => r.output)
      .map(r => `  ${r.tableAlias}.${r.column}${r.alias ? ` AS ${r.alias}` : ''}`)
      .join(',\n');

    const fromClause = tableBoxes[0] 
      ? `FROM ${tableBoxes[0].metadata.fullName} AS ${tableBoxes[0].alias}`
      : '';

    const joinClauses = joinLines.map(join => {
      const fromTable = tableBoxes.find(t => t.id === join.fromTableId);
      const toTable = tableBoxes.find(t => t.id === join.toTableId);
      if (!fromTable || !toTable) return '';
      
      return `  ${join.joinType} JOIN ${toTable.metadata.fullName} AS ${toTable.alias}\n    ON ${fromTable.alias}.${join.fromColumn} = ${toTable.alias}.${join.toColumn}`;
    }).join('\n');

    const filters = gridRows
      .filter(r => r.filter && r.filter.trim() !== '')
      .map(r => `${r.tableAlias}.${r.column} ${r.filter}`)
      .join(' AND\n  ');

    const whereClause = filters ? `WHERE ${filters}` : '';

    const sortedRows = gridRows
      .filter(r => r.sortType !== 'none' && r.sortOrder > 0)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map(r => `${r.tableAlias}.${r.column} ${r.sortType}`)
      .join(', ');

    const orderByClause = sortedRows ? `ORDER BY ${sortedRows}` : '';

    let sql = `SELECT\n${selectedCols || '  *'}\n${fromClause}`;
    if (joinClauses) sql += '\n' + joinClauses;
    if (whereClause) sql += '\n' + whereClause;
    if (orderByClause) sql += '\n' + orderByClause;

    return sql;
  };

  const sql = generateSQL();

  return (
    <div className="flex flex-col h-[calc(100vh-60px)] bg-slate-50">
      {/* Top Toolbar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-2">
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            Geri
          </Button>
        )}
        <div className="h-6 w-px bg-slate-300 mx-2" />
        
        <Button variant="outline" size="sm" onClick={handleCreateJoin} className="gap-2">
          <Link2 className="w-4 h-4" />
          Auto JOIN
        </Button>
        <Button 
          variant="outline" 
          size="sm" 
          onClick={() => {
            navigator.clipboard.writeText(sql);
            toast.success('SQL kopyalandı');
          }}
          className="gap-2"
        >
          <Copy className="w-4 h-4" />
          Kopyala
        </Button>
        <Button variant="default" size="sm" className="gap-2">
          <Play className="w-4 h-4" />
          Çalıştır
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel - Object Explorer */}
        <div className="w-64 bg-[#2d2d30] text-white border-r border-slate-700 flex flex-col">
          <div className="bg-[#007acc] px-3 py-2 text-sm font-semibold flex items-center justify-between">
            <span>Object Explorer</span>
            <Database className="w-4 h-4" />
          </div>

          <div className="p-2 border-b border-slate-700">
            <div className="relative">
              <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-slate-400" />
              <Input
                placeholder="Ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 bg-[#3e3e42] border-slate-600 text-white text-xs"
              />
            </div>
          </div>

          <div className="px-2 py-2 border-b border-slate-700">
            <Button size="sm" variant="ghost" className="w-full justify-start text-xs text-white hover:bg-slate-700">
              <Database className="w-3.5 h-3.5 mr-2" />
              Connect
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 text-xs">
            {filteredTables.map(table => {
              const isExpanded = expandedTables.has(table.fullName);
              return (
                <div key={table.fullName} className="mb-1">
                  <div
                    className="flex items-center gap-1 py-1 px-2 hover:bg-slate-700 rounded cursor-pointer"
                    onDoubleClick={() => handleAddTable(table)}
                  >
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(table.fullName);
                      }}
                      className="p-0 w-4 h-4"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                    </button>
                    <Table2 className="w-3.5 h-3.5 text-blue-400" />
                    <span className="text-[11px]">{table.fullName}</span>
                  </div>

                  {isExpanded && (
                    <div className="ml-6 mt-1 space-y-0.5">
                      {table.columns.map(col => (
                        <div
                          key={col.name}
                          className="flex items-center gap-1 py-0.5 px-2 hover:bg-slate-700 rounded text-[11px]"
                        >
                          {col.isPrimaryKey && <Key className="w-3 h-3 text-yellow-400" />}
                          {col.isForeignKey && <Link2 className="w-3 h-3 text-slate-400" />}
                          {!col.isPrimaryKey && !col.isForeignKey && (
                            <div className="w-3 h-3" />
                          )}
                          <span className="text-slate-300">{col.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Panel */}
        <div className="flex-1 flex flex-col">
          {/* Canvas Area */}
          <div
            ref={canvasRef}
            className="flex-1 bg-white border-b border-slate-300 relative overflow-auto"
            style={{ minHeight: '300px' }}
          >
            {/* SVG for join lines */}
            <svg 
              className="absolute inset-0 pointer-events-none" 
              style={{ 
                zIndex: 10,
                width: '100%',
                height: '100%',
              }}
            >
              {/* Existing JOINs */}
              {joinLines.map(join => {
                const fromPos = getColumnPosition(join.fromTableId, join.fromColumn);
                const toPos = getColumnPosition(join.toTableId, join.toColumn);
                if (!fromPos || !toPos) return null;

                return (
                  <g key={join.id}>
                    <path
                      d={`M ${fromPos.x} ${fromPos.y} L ${toPos.x} ${toPos.y}`}
                      stroke="#007acc"
                      strokeWidth="3"
                      fill="none"
                      markerEnd="url(#arrowhead)"
                    />
                    <circle cx={fromPos.x} cy={fromPos.y} r="4" fill="#007acc" />
                    <circle cx={toPos.x} cy={toPos.y} r="4" fill="#007acc" />
                  </g>
                );
              })}

              {/* Drag preview line */}
              {dragConnection && (
                <g>
                  <path
                    d={`M ${dragConnection.startX} ${dragConnection.startY} L ${dragConnection.currentX} ${dragConnection.currentY}`}
                    stroke="#f59e0b"
                    strokeWidth="2"
                    strokeDasharray="5,5"
                    fill="none"
                  />
                  <circle cx={dragConnection.startX} cy={dragConnection.startY} r="4" fill="#f59e0b" />
                  <circle cx={dragConnection.currentX} cy={dragConnection.currentY} r="4" fill="#f59e0b" />
                </g>
              )}

              {/* Arrow marker definition */}
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="10"
                  markerHeight="10"
                  refX="5"
                  refY="5"
                  orient="auto"
                >
                  <polygon points="0 0, 10 5, 0 10" fill="#007acc" />
                </marker>
              </defs>
            </svg>

            {/* Table Boxes */}
            {tableBoxes.map(box => (
              <div
                key={box.id}
                className="absolute bg-white border-2 border-slate-300 rounded shadow-lg"
                style={{
                  left: box.position.x,
                  top: box.position.y,
                  width: '150px',
                  zIndex: 20,
                  cursor: isDragging === box.id ? 'grabbing' : 'grab',
                }}
              >
                {/* Header */}
                <div 
                  className="bg-[#007acc] text-white px-2 py-1 text-xs font-semibold flex items-center justify-between"
                  onMouseDown={(e) => handleMouseDown(e, box.id)}
                >
                  <span className="truncate">{box.metadata.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveTable(box.id);
                    }}
                    className="hover:bg-blue-600 rounded p-0.5"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                {/* Columns */}
                <div className="max-h-48 overflow-y-auto text-xs">
                  {box.metadata.columns.map(col => {
                    const isHovered = hoveredConnection?.tableId === box.id && 
                                     hoveredConnection?.column === col.name;
                    
                    return (
                      <div
                        key={col.name}
                        className="flex items-center gap-1 px-2 py-1 hover:bg-slate-50 border-b border-slate-100 cursor-pointer relative group"
                        onClick={() => handleToggleColumn(box.id, col.name)}
                        onMouseEnter={() => setHoveredConnection({ tableId: box.id, column: col.name })}
                        onMouseLeave={() => setHoveredConnection(null)}
                      >
                        <Checkbox
                          checked={box.selectedColumns.has(col.name)}
                          className="h-3 w-3 pointer-events-none"
                        />
                        {col.isPrimaryKey && <Key className="w-3 h-3 text-yellow-500" />}
                        {col.isForeignKey && <Link2 className="w-3 h-3 text-slate-400" />}
                        <span className="text-[11px] truncate flex-1">{col.name}</span>
                        
                        {/* Connection point */}
                        <div
                          className={`w-2 h-2 rounded-sm border-2 transition-all ${
                            isHovered ? 'bg-blue-500 border-blue-600 scale-150' : 'bg-slate-300 border-slate-400'
                          } group-hover:bg-blue-400 group-hover:border-blue-500 cursor-crosshair`}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            handleConnectionMouseDown(e, box.id, col.name);
                          }}
                          onMouseUp={(e) => {
                            e.stopPropagation();
                            handleConnectionMouseUp(box.id, col.name);
                          }}
                          style={{ zIndex: 30 }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {tableBoxes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-slate-400">
                <div className="text-center">
                  <Table2 className="w-16 h-16 mx-auto mb-2 opacity-20" />
                  <p className="text-sm">Tabloları çift tıklayarak ekleyin</p>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Splitter */}
          <div className="h-1 bg-slate-300 hover:bg-blue-500 cursor-ns-resize" />

          {/* Bottom Grid + SQL */}
          <div className="h-64 flex flex-col bg-white">
            {/* Grid */}
            <div className="flex-1 overflow-auto border-b border-slate-200">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="w-32 text-xs">Column</TableHead>
                    <TableHead className="w-24 text-xs">Alias</TableHead>
                    <TableHead className="w-24 text-xs">Table</TableHead>
                    <TableHead className="w-16 text-xs">Output</TableHead>
                    <TableHead className="w-24 text-xs">Sort Type</TableHead>
                    <TableHead className="w-20 text-xs">Sort Order</TableHead>
                    <TableHead className="w-32 text-xs">Filter</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gridRows.map(row => (
                    <TableRow key={row.id} className="text-xs">
                      <TableCell className="font-mono">{row.column}</TableCell>
                      <TableCell>
                        <Input
                          value={row.alias}
                          onChange={(e) => {
                            setGridRows(gridRows.map(r => 
                              r.id === row.id ? { ...r, alias: e.target.value } : r
                            ));
                          }}
                          className="h-7 text-xs"
                        />
                      </TableCell>
                      <TableCell className="font-mono text-slate-600">{row.tableAlias}</TableCell>
                      <TableCell>
                        <Checkbox
                          checked={row.output}
                          onCheckedChange={(checked) => {
                            setGridRows(gridRows.map(r => 
                              r.id === row.id ? { ...r, output: !!checked } : r
                            ));
                          }}
                          className="h-4 w-4"
                        />
                      </TableCell>
                      <TableCell>
                        <Select
                          value={row.sortType}
                          onValueChange={(value) => {
                            setGridRows(gridRows.map(r => 
                              r.id === row.id ? { ...r, sortType: value as any } : r
                            ));
                          }}
                        >
                          <SelectTrigger className="h-7 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">-</SelectItem>
                            <SelectItem value="ASC">ASC</SelectItem>
                            <SelectItem value="DESC">DESC</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          value={row.sortOrder || ''}
                          onChange={(e) => {
                            setGridRows(gridRows.map(r => 
                              r.id === row.id ? { ...r, sortOrder: parseInt(e.target.value) || 0 } : r
                            ));
                          }}
                          className="h-7 text-xs w-16"
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          value={row.filter}
                          onChange={(e) => {
                            setGridRows(gridRows.map(r => 
                              r.id === row.id ? { ...r, filter: e.target.value } : r
                            ));
                          }}
                          className="h-7 text-xs"
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* SQL Preview */}
            <div className="h-24 bg-slate-50 border-t border-slate-200 p-2 overflow-auto">
              <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap">
                {sql || '-- SQL önizlemesi burada görünecek'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}