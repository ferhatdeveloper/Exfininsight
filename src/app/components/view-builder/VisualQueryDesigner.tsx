import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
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
  Loader2,
  FileCode2,
  RefreshCw,
  AlertCircle,
  BadgePlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { exfinApi } from '@/lib/exfin-api';
import { useFirmPeriodOptional } from '@/contexts/FirmPeriodContext';
import { isNewPoolReport, sanitizePoolReportDisplay } from '@/data/logo-reports';
import {
  applyFirmTokens,
  extractLogoTablesFromSql,
  filterFirmLogoTables,
  parseSelectColumnNames,
  resolveErpPhysicalTable,
  shortAliasFromTable,
  type ErpPoolQuery,
} from './erpViewBuilder';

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
  /** Havuz sorgu kimliği (varsa) */
  poolQueryId?: string;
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
  /** SQL Lab hub içinde — parent yüksekliğine uy */
  embedded?: boolean;
}

type ExplorerTab = 'queries' | 'tables';

function mapApiColumns(
  cols: Array<{ name: string; type?: string; is_nullable?: string }>,
): ColumnInfo[] {
  return cols.map((c) => ({
    name: c.name,
    type: String(c.type || 'unknown'),
    nullable: String(c.is_nullable || 'YES').toUpperCase() !== 'NO',
    isPrimaryKey: c.name.toUpperCase() === 'LOGICALREF',
    isForeignKey: /REF$/i.test(c.name) && c.name.toUpperCase() !== 'LOGICALREF',
  }));
}

export function VisualQueryDesigner({ onBack, embedded = false }: VisualQueryDesignerProps) {
  const firmPeriod = useFirmPeriodOptional();
  const firmNo = firmPeriod?.firmNo || '001';
  const periodCode = firmPeriod?.periodCode || '01';

  const [explorerTab, setExplorerTab] = useState<ExplorerTab>('queries');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedTables, setExpandedTables] = useState<Set<string>>(new Set());
  const [poolQueries, setPoolQueries] = useState<ErpPoolQuery[]>([]);
  const [rawTables, setRawTables] = useState<Array<{ name: string; type?: string }>>([]);
  const [columnCache, setColumnCache] = useState<Record<string, ColumnInfo[]>>({});
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingColumns, setLoadingColumns] = useState<string | null>(null);
  const [metaError, setMetaError] = useState('');

  const [tableBoxes, setTableBoxes] = useState<TableBox[]>([]);
  const [joinLines, setJoinLines] = useState<JoinLine[]>([]);
  const [gridRows, setGridRows] = useState<GridRow[]>([]);

  const canvasRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [dragConnection, setDragConnection] = useState<DragConnection | null>(null);
  const [hoveredConnection, setHoveredConnection] = useState<{
    tableId: string;
    column: string;
  } | null>(null);

  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [runRows, setRunRows] = useState<Record<string, unknown>[]>([]);
  const [runMs, setRunMs] = useState(0);
  const [bottomTab, setBottomTab] = useState<'design' | 'sql' | 'results'>('design');

  const firmTables = useMemo(
    () => filterFirmLogoTables(rawTables, firmNo, periodCode, explorerTab === 'tables' ? searchQuery : ''),
    [rawTables, firmNo, periodCode, searchQuery, explorerTab],
  );

  const filteredQueries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return poolQueries;
    return poolQueries.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.table_name || '').toLowerCase().includes(q),
    );
  }, [poolQueries, searchQuery]);

  const queriesByCategory = useMemo(() => {
    const map = new Map<string, ErpPoolQuery[]>();
    for (const p of filteredQueries) {
      const cat = p.category || 'Diğer';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(p);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], 'tr'));
  }, [filteredQueries]);

  const loadMeta = useCallback(async () => {
    setLoadingMeta(true);
    setMetaError('');
    try {
      const [qRes, tRes] = await Promise.all([
        exfinApi.listQueries(),
        exfinApi.listSchemaTables('dbo'),
      ]);
      if (qRes.success && qRes.data?.data) {
        setPoolQueries(
          (qRes.data.data as ErpPoolQuery[]).map((q) => {
            const clean = sanitizePoolReportDisplay({
              id: q.id,
              code: q.code,
              name: q.name,
              description: q.description_tr,
              category: q.category,
            });
            return {
              ...q,
              code: clean.code || q.code,
              name: clean.name || q.name,
              description_tr: clean.description || q.description_tr,
              category: clean.category || q.category,
            };
          }),
        );
      } else {
        setPoolQueries([]);
      }
      const tables =
        tRes.data?.tables ||
        (Array.isArray((tRes.data as { data?: unknown })?.data)
          ? ((tRes.data as { data: Array<{ name: string; type?: string }> }).data)
          : []);
      if (tRes.success && Array.isArray(tables)) {
        setRawTables(tables);
      } else {
        setRawTables([]);
      }
      if (!qRes.success && !tRes.success) {
        setMetaError(qRes.error || tRes.error || 'ERP meta yüklenemedi');
      }
    } catch (e: unknown) {
      setMetaError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta, firmNo, periodCode]);

  const ensureColumns = useCallback(
    async (physicalName: string, hintSql?: string): Promise<ColumnInfo[]> => {
      if (columnCache[physicalName]?.length) return columnCache[physicalName];
      setLoadingColumns(physicalName);
      try {
        const res = await exfinApi.listSchemaColumns(physicalName, 'dbo');
        const cols = res.data?.columns;
        if (res.success && Array.isArray(cols) && cols.length > 0) {
          const mapped = mapApiColumns(cols);
          setColumnCache((prev) => ({ ...prev, [physicalName]: mapped }));
          return mapped;
        }
      } catch {
        /* fall through */
      } finally {
        setLoadingColumns(null);
      }
      const fromSelect = parseSelectColumnNames(hintSql || '');
      const fallback = fromSelect.map((name) => ({
        name,
        type: 'unknown',
        nullable: true,
        isPrimaryKey: name.toUpperCase() === 'LOGICALREF',
        isForeignKey: /REF$/i.test(name),
      }));
      if (fallback.length) {
        setColumnCache((prev) => ({ ...prev, [physicalName]: fallback }));
      }
      return fallback;
    },
    [columnCache],
  );

  const addPhysicalTable = useCallback(
    async (
      physicalName: string,
      opts?: { poolQueryId?: string; hintSql?: string; label?: string },
    ) => {
      if (tableBoxes.find((t) => t.metadata.name === physicalName)) {
        toast.message('Bu tablo zaten tuvalde');
        return;
      }
      const columns = await ensureColumns(physicalName, opts?.hintSql);
      if (columns.length === 0) {
        toast.error(`Kolon bulunamadı: ${physicalName}`);
        return;
      }
      const alias = shortAliasFromTable(physicalName);
      const uniqueAlias =
        tableBoxes.some((t) => t.alias === alias) ? `${alias}${tableBoxes.length + 1}` : alias;

      const preferred = new Set(
        columns
          .filter((c) =>
            /^(LOGICALREF|CODE|DEFINITION_|NAME|DATE_|AMOUNT|FICHENO|CLIENTREF|NETTOTAL|ACTIVE)$/i.test(
              c.name,
            ),
          )
          .map((c) => c.name),
      );
      if (preferred.size === 0) {
        columns.slice(0, 6).forEach((c) => preferred.add(c.name));
      }

      const newBox: TableBox = {
        id: `table-${Date.now()}`,
        metadata: {
          schema: 'dbo',
          name: physicalName,
          fullName: physicalName,
          columns,
          poolQueryId: opts?.poolQueryId,
        },
        alias: uniqueAlias,
        position: {
          x: 40 + (tableBoxes.length % 3) * 200,
          y: 24 + Math.floor(tableBoxes.length / 3) * 40,
        },
        selectedColumns: preferred,
      };

      const rows: GridRow[] = Array.from(preferred).map((col, i) => ({
        id: `row-${Date.now()}-${i}`,
        tableAlias: uniqueAlias,
        column: col,
        alias: '',
        output: true,
        sortType: 'none' as const,
        sortOrder: 0,
        filter: '',
      }));

      setTableBoxes((prev) => [...prev, newBox]);
      setGridRows((prev) => [...prev, ...rows]);
      toast.success(opts?.label || `${physicalName} eklendi`);
    },
    [ensureColumns, tableBoxes],
  );

  const handleAddPoolQuery = async (q: ErpPoolQuery) => {
    const sql = String(q.sql_template || '');
    const physical = resolveErpPhysicalTable(
      { table_name: q.table_name, sql_template: sql },
      firmNo,
      periodCode,
    );
    if (!physical) {
      toast.error('Bu sorgudan tablo çözülemedi');
      return;
    }
    // Şablondaki tüm Logo tablolarını ekle (JOIN için)
    const allFromSql = extractLogoTablesFromSql(sql).map((t) =>
      applyFirmTokens(t, firmNo, periodCode),
    );
    const targets = allFromSql.length > 0 ? allFromSql : [physical];
    for (const t of targets) {
      await addPhysicalTable(t, {
        poolQueryId: q.id,
        hintSql: applyFirmTokens(sql, firmNo, periodCode),
        label: `${q.name} → ${t}`,
      });
    }
  };

  const handleAddTableName = async (name: string) => {
    await addPhysicalTable(name);
  };

  const toggleExpand = (key: string) => {
    setExpandedTables((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleRemoveTable = (tableId: string) => {
    const box = tableBoxes.find((t) => t.id === tableId);
    setTableBoxes(tableBoxes.filter((t) => t.id !== tableId));
    setJoinLines(
      joinLines.filter((j) => j.fromTableId !== tableId && j.toTableId !== tableId),
    );
    if (box) {
      setGridRows(gridRows.filter((r) => r.tableAlias !== box.alias));
    }
  };

  const handleToggleColumn = (tableId: string, columnName: string) => {
    setTableBoxes(
      tableBoxes.map((box) => {
        if (box.id !== tableId) return box;
        const next = new Set(box.selectedColumns);
        if (next.has(columnName)) {
          next.delete(columnName);
          setGridRows((rows) =>
            rows.filter(
              (r) => !(r.tableAlias === box.alias && r.column === columnName),
            ),
          );
        } else {
          next.add(columnName);
          setGridRows((rows) => [
            ...rows,
            {
              id: `row-${Date.now()}`,
              tableAlias: box.alias,
              column: columnName,
              alias: '',
              output: true,
              sortType: 'none',
              sortOrder: 0,
              filter: '',
            },
          ]);
        }
        return { ...box, selectedColumns: next };
      }),
    );
  };

  const getColumnPosition = (tableId: string, columnName: string) => {
    const box = tableBoxes.find((t) => t.id === tableId);
    if (!box) return null;
    const columnIndex = box.metadata.columns.findIndex((c) => c.name === columnName);
    if (columnIndex === -1) return null;
    return {
      x: box.position.x + 168,
      y: box.position.y + 32 + columnIndex * 28 + 14,
    };
  };

  const handleConnectionMouseDown = (
    e: React.MouseEvent,
    tableId: string,
    column: string,
  ) => {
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

  const handleConnectionMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!dragConnection) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      setDragConnection({
        ...dragConnection,
        currentX: e.clientX - rect.left + canvas.scrollLeft,
        currentY: e.clientY - rect.top + canvas.scrollTop,
      });
    },
    [dragConnection],
  );

  const handleConnectionMouseUp = useCallback(
    (targetTableId?: string, targetColumn?: string) => {
      if (!dragConnection) return;
      if (
        targetTableId &&
        targetColumn &&
        (targetTableId !== dragConnection.tableId ||
          targetColumn !== dragConnection.column)
      ) {
        const newJoin: JoinLine = {
          id: `join-${Date.now()}`,
          fromTableId: dragConnection.tableId,
          fromColumn: dragConnection.column,
          toTableId: targetTableId,
          toColumn: targetColumn,
          joinType: 'INNER',
        };
        setJoinLines((prev) => [...prev, newJoin]);
        toast.success('JOIN eklendi');
      }
      setDragConnection(null);
      setHoveredConnection(null);
    },
    [dragConnection],
  );

  const handleMouseDown = (e: React.MouseEvent, tableId: string) => {
    const box = tableBoxes.find((t) => t.id === tableId);
    if (!box) return;
    setIsDragging(tableId);
    setDragOffset({
      x: e.clientX - box.position.x,
      y: e.clientY - box.position.y,
    });
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;
      setTableBoxes((boxes) =>
        boxes.map((box) =>
          box.id === isDragging
            ? {
                ...box,
                position: {
                  x: e.clientX - dragOffset.x,
                  y: e.clientY - dragOffset.y,
                },
              }
            : box,
        ),
      );
    },
    [isDragging, dragOffset],
  );

  const handleMouseUp = useCallback(() => setIsDragging(null), []);

  useEffect(() => {
    if (!isDragging) return;
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  useEffect(() => {
    if (!dragConnection) return;
    const onUp = () => handleConnectionMouseUp();
    document.addEventListener('mousemove', handleConnectionMouseMove);
    document.addEventListener('mouseup', onUp);
    return () => {
      document.removeEventListener('mousemove', handleConnectionMouseMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, [dragConnection, handleConnectionMouseMove, handleConnectionMouseUp]);

  const handleCreateJoin = () => {
    if (tableBoxes.length < 2) {
      toast.error('En az 2 tablo gerekli');
      return;
    }
    const [a, b] = tableBoxes;
    const pk = a.metadata.columns.find((c) => c.isPrimaryKey)?.name || 'LOGICALREF';
    const fk =
      b.metadata.columns.find((c) => c.isForeignKey)?.name ||
      b.metadata.columns.find((c) => /REF$/i.test(c.name))?.name;
    if (!fk) {
      toast.error('İkinci tabloda REF kolonu yok');
      return;
    }
    setJoinLines((prev) => [
      ...prev,
      {
        id: `join-${Date.now()}`,
        fromTableId: a.id,
        fromColumn: pk,
        toTableId: b.id,
        toColumn: fk,
        joinType: 'INNER',
      },
    ]);
    toast.success(`JOIN: ${a.alias}.${pk} = ${b.alias}.${fk}`);
  };

  const generateSQL = () => {
    if (tableBoxes.length === 0) return '';

    const selectedCols = gridRows
      .filter((r) => r.output)
      .map(
        (r) =>
          `  ${r.tableAlias}.${r.column}${r.alias ? ` AS ${r.alias}` : ''}`,
      )
      .join(',\n');

    const fromClause = `FROM ${tableBoxes[0].metadata.name} AS ${tableBoxes[0].alias} WITH (NOLOCK)`;

    const joinClauses = joinLines
      .map((join) => {
        const fromTable = tableBoxes.find((t) => t.id === join.fromTableId);
        const toTable = tableBoxes.find((t) => t.id === join.toTableId);
        if (!fromTable || !toTable) return '';
        return `  ${join.joinType} JOIN ${toTable.metadata.name} AS ${toTable.alias} WITH (NOLOCK)\n    ON ${fromTable.alias}.${join.fromColumn} = ${toTable.alias}.${join.toColumn}`;
      })
      .filter(Boolean)
      .join('\n');

    const filters = gridRows
      .filter((r) => r.filter && r.filter.trim() !== '')
      .map((r) => `${r.tableAlias}.${r.column} ${r.filter}`)
      .join(' AND\n  ');

    const whereClause = filters ? `WHERE ${filters}` : '';

    const sortedRows = gridRows
      .filter((r) => r.sortType !== 'none' && r.sortOrder > 0)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => `${r.tableAlias}.${r.column} ${r.sortType}`)
      .join(', ');

    const orderByClause = sortedRows ? `ORDER BY ${sortedRows}` : '';

    let sql = `SELECT TOP 500\n${selectedCols || '  *'}\n${fromClause}`;
    if (joinClauses) sql += `\n${joinClauses}`;
    if (whereClause) sql += `\n${whereClause}`;
    if (orderByClause) sql += `\n${orderByClause}`;
    return sql;
  };

  const sql = generateSQL();

  const handleRun = async () => {
    if (!sql.trim()) {
      toast.message('Önce ERP sorgusu veya tablo ekleyin');
      return;
    }
    setIsRunning(true);
    setRunError('');
    const started = performance.now();
    try {
      const res = await exfinApi.executeSql(sql, {
        firm_no: firmNo,
        period: periodCode,
      });
      const ms = Math.round(performance.now() - started);
      setRunMs(ms);
      if (!res.success || !res.data) {
        throw new Error(res.error || 'Sorgu başarısız');
      }
      const rows = Array.isArray(res.data.data) ? res.data.data : [];
      setRunRows(rows as Record<string, unknown>[]);
      setBottomTab('results');
      toast.success(`${rows.length} satır · ${ms}ms`);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setRunError(msg);
      setBottomTab('results');
      toast.error(msg);
    } finally {
      setIsRunning(false);
    }
  };

  const resultColumns =
    runRows.length > 0 ? Object.keys(runRows[0]) : [];

  return (
    <div
      className={`flex flex-col min-h-0 bg-[#0f172a] text-slate-100 ${
        embedded ? 'h-full' : 'h-[calc(100vh-3.5rem)]'
      }`}
    >
      <div className="bg-[#0b1220] border-b border-slate-800 px-3 py-2 flex flex-wrap items-center gap-2">
        {onBack && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="gap-1.5 h-8 text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <ArrowLeft className="w-4 h-4" />
            Geri
          </Button>
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight text-slate-100">
            View Builder
          </p>
          <p className="text-[10px] text-slate-500">
            ERP havuz sorguları · firma {firmNo.padStart(3, '0')} / dönem{' '}
            {periodCode.padStart(2, '0')}
          </p>
        </div>
        <div className="h-6 w-px bg-slate-700 mx-1 hidden sm:block" />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void loadMeta()}
          className="h-8 w-8 md:w-auto md:gap-1.5 p-0 md:px-3 text-slate-300 hover:text-white hover:bg-slate-800"
          aria-label="Yenile"
          title="Yenile"
        >
          <RefreshCw className={`w-4 h-4 ${loadingMeta ? 'animate-spin' : ''}`} />
          <span className="hidden md:inline">Yenile</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCreateJoin}
          className="gap-1.5 h-8 text-slate-300 hover:text-white hover:bg-slate-800"
        >
          <Link2 className="w-4 h-4" />
          Auto JOIN
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(sql);
            toast.success('SQL kopyalandı');
          }}
          className="gap-1.5 h-8 text-slate-300 hover:text-white hover:bg-slate-800"
        >
          <Copy className="w-4 h-4" />
          Kopyala
        </Button>
        <div className="flex-1" />
        <Badge className="bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-800">
          {tableBoxes.length} tablo · {joinLines.length} join · {poolQueries.length} sorgu
        </Badge>
        <Button
          size="sm"
          className="gap-1.5 h-8 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
          disabled={isRunning || !sql.trim()}
          onClick={() => void handleRun()}
        >
          {isRunning ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4" />
          )}
          Çalıştır
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Explorer */}
        <div className="w-64 shrink-0 bg-[#111827] border-r border-slate-800 flex flex-col min-h-0">
          <div className="flex border-b border-slate-800">
            <button
              type="button"
              onClick={() => setExplorerTab('queries')}
              className={`flex-1 px-2 py-2 text-[11px] font-semibold ${
                explorerTab === 'queries'
                  ? 'bg-[#1e3a8a] text-white'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5 inline mr-1" />
              ERP Sorguları
            </button>
            <button
              type="button"
              onClick={() => setExplorerTab('tables')}
              className={`flex-1 px-2 py-2 text-[11px] font-semibold ${
                explorerTab === 'tables'
                  ? 'bg-[#1e3a8a] text-white'
                  : 'text-slate-400 hover:bg-slate-800'
              }`}
            >
              <Database className="w-3.5 h-3.5 inline mr-1" />
              Tablolar
            </button>
          </div>

          <div className="p-2 border-b border-slate-800">
            <div className="relative">
              <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-slate-500" />
              <Input
                placeholder={
                  explorerTab === 'queries' ? 'Sorgu ara…' : 'Tablo ara…'
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 bg-slate-900 border-slate-700 text-slate-100 text-xs placeholder:text-slate-600"
              />
            </div>
          </div>

          <div className="px-3 py-1.5 border-b border-slate-800 text-[10px] text-slate-500">
            {explorerTab === 'queries'
              ? 'Çift tık → sorgunun tablolarını tuvale ekle'
              : `LG_${firmNo.padStart(3, '0')}_* · çift tıkla ekle`}
          </div>

          <div className="flex-1 overflow-y-auto p-2 text-xs min-h-0">
            {loadingMeta ? (
              <div className="flex items-center gap-2 text-slate-500 py-6 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" />
                Yükleniyor…
              </div>
            ) : metaError ? (
              <div className="text-red-300 text-[11px] p-2 space-y-2">
                <p className="flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {metaError}
                </p>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void loadMeta()}>
                  Tekrar dene
                </Button>
              </div>
            ) : explorerTab === 'queries' ? (
              queriesByCategory.map(([cat, list]) => (
                <div key={cat} className="mb-2">
                  <button
                    type="button"
                    className="w-full flex items-center gap-1 px-1 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500 hover:text-slate-300"
                    onClick={() => toggleExpand(`cat:${cat}`)}
                  >
                    {expandedTables.has(`cat:${cat}`) || searchQuery ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                    {cat}
                    <span className="ml-auto text-slate-600">{list.length}</span>
                  </button>
                  {(expandedTables.has(`cat:${cat}`) || !!searchQuery) &&
                    list.map((q) => (
                      <div
                        key={q.id}
                        className="ml-2 mb-0.5 rounded px-2 py-1.5 hover:bg-slate-800 cursor-pointer"
                        title={q.description_tr || q.sql_template || q.id}
                        onDoubleClick={() => void handleAddPoolQuery(q)}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {isNewPoolReport(q.id) ? (
                            <BadgePlus className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-label="Yeni" />
                          ) : (
                            <FileCode2 className="w-3 h-3 text-sky-400 shrink-0" />
                          )}
                          <span className="truncate text-[11px] text-slate-200">
                            {q.name}
                          </span>
                          {isNewPoolReport(q.id) && (
                            <span className="shrink-0 rounded px-1 py-0 text-[9px] font-semibold uppercase tracking-wide bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              Yeni
                            </span>
                          )}
                        </div>
                        <div className="pl-4 text-[10px] text-slate-500 truncate font-mono">
                          {q.table_name || q.id}
                        </div>
                      </div>
                    ))}
                </div>
              ))
            ) : (
              firmTables.slice(0, 200).map((t) => {
                const isExpanded = expandedTables.has(t.name);
                const cols = columnCache[t.name];
                return (
                  <div key={t.name} className="mb-0.5">
                    <div
                      className="flex items-center gap-1 py-1 px-2 hover:bg-slate-800 rounded cursor-pointer"
                      onDoubleClick={() => void handleAddTableName(t.name)}
                    >
                      <button
                        type="button"
                        className="p-0 w-4 h-4 text-slate-400"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(t.name);
                          if (!columnCache[t.name]) void ensureColumns(t.name);
                        }}
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                      </button>
                      <Table2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="text-[11px] text-slate-200 truncate">
                        {t.name}
                      </span>
                    </div>
                    {isExpanded && (
                      <div className="ml-6 mt-0.5 space-y-0.5 text-[10px] text-slate-500">
                        {loadingColumns === t.name && (
                          <div className="px-2 py-1">Kolonlar…</div>
                        )}
                        {(cols || []).slice(0, 40).map((c) => (
                          <div key={c.name} className="flex items-center gap-1 px-2 py-0.5">
                            {c.isPrimaryKey && (
                              <Key className="w-3 h-3 text-amber-400" />
                            )}
                            <span className="truncate">{c.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
            {explorerTab === 'tables' && firmTables.length > 200 && (
              <p className="text-[10px] text-slate-600 px-2 pt-2">
                İlk 200 tablo — arama ile daraltın ({firmTables.length} toplam)
              </p>
            )}
          </div>
        </div>

        {/* Canvas + bottom */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div
            ref={canvasRef}
            className="flex-1 relative overflow-auto border-b border-slate-800"
            style={{
              minHeight: '240px',
              backgroundColor: '#0f172a',
              backgroundImage:
                'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.14) 1px, transparent 0)',
              backgroundSize: '18px 18px',
            }}
          >
            <svg
              className="absolute inset-0 pointer-events-none"
              style={{ zIndex: 10, width: '100%', height: '100%' }}
            >
              {joinLines.map((join) => {
                const fromPos = getColumnPosition(join.fromTableId, join.fromColumn);
                const toPos = getColumnPosition(join.toTableId, join.toColumn);
                if (!fromPos || !toPos) return null;
                return (
                  <g key={join.id}>
                    <path
                      d={`M ${fromPos.x} ${fromPos.y} L ${toPos.x} ${toPos.y}`}
                      stroke="#38bdf8"
                      strokeWidth="2.5"
                      fill="none"
                      markerEnd="url(#arrowhead)"
                    />
                    <circle cx={fromPos.x} cy={fromPos.y} r="4" fill="#38bdf8" />
                    <circle cx={toPos.x} cy={toPos.y} r="4" fill="#38bdf8" />
                  </g>
                );
              })}
              {dragConnection && (
                <g>
                  <path
                    d={`M ${dragConnection.startX} ${dragConnection.startY} L ${dragConnection.currentX} ${dragConnection.currentY}`}
                    stroke="#f59e0b"
                    strokeWidth="2"
                    strokeDasharray="5,5"
                    fill="none"
                  />
                </g>
              )}
              <defs>
                <marker
                  id="arrowhead"
                  markerWidth="10"
                  markerHeight="10"
                  refX="5"
                  refY="5"
                  orient="auto"
                >
                  <polygon points="0 0, 10 5, 0 10" fill="#38bdf8" />
                </marker>
              </defs>
            </svg>

            {tableBoxes.map((box) => (
              <div
                key={box.id}
                className="absolute bg-slate-900 border border-slate-600 rounded-lg shadow-xl shadow-black/40 overflow-hidden"
                style={{
                  left: box.position.x,
                  top: box.position.y,
                  width: '168px',
                  zIndex: 20,
                  cursor: isDragging === box.id ? 'grabbing' : 'grab',
                }}
              >
                <div
                  className="bg-[#1e3a8a] text-white px-2 py-1.5 text-xs font-semibold flex items-center justify-between"
                  onMouseDown={(e) => handleMouseDown(e, box.id)}
                >
                  <span className="truncate" title={box.metadata.name}>
                    {box.metadata.name.replace(/^LG_\d{3}_(\d{2}_)?/, '')}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveTable(box.id);
                    }}
                    className="hover:bg-indigo-700 rounded p-0.5"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                {box.metadata.poolQueryId && (
                  <div className="px-2 py-0.5 text-[9px] font-mono text-sky-400/80 bg-slate-950 border-b border-slate-800 truncate">
                    {box.metadata.poolQueryId}
                  </div>
                )}
                <div className="max-h-48 overflow-y-auto text-xs">
                  {box.metadata.columns.map((col) => {
                    const isHovered =
                      hoveredConnection?.tableId === box.id &&
                      hoveredConnection?.column === col.name;
                    return (
                      <div
                        key={col.name}
                        className="flex items-center gap-1 px-2 py-1 hover:bg-slate-800 border-b border-slate-800 cursor-pointer relative group"
                        onClick={() => handleToggleColumn(box.id, col.name)}
                        onMouseEnter={() =>
                          setHoveredConnection({ tableId: box.id, column: col.name })
                        }
                        onMouseLeave={() => setHoveredConnection(null)}
                      >
                        <Checkbox
                          checked={box.selectedColumns.has(col.name)}
                          className="h-3 w-3 pointer-events-none border-slate-500"
                        />
                        {col.isPrimaryKey && (
                          <Key className="w-3 h-3 text-amber-400" />
                        )}
                        {col.isForeignKey && (
                          <Link2 className="w-3 h-3 text-slate-500" />
                        )}
                        <span className="text-[11px] truncate flex-1 text-slate-200">
                          {col.name}
                        </span>
                        <div
                          className={`w-2 h-2 rounded-sm border-2 transition-all ${
                            isHovered
                              ? 'bg-sky-400 border-sky-300 scale-150'
                              : 'bg-slate-600 border-slate-500'
                          } group-hover:bg-sky-500 cursor-crosshair`}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            handleConnectionMouseDown(e, box.id, col.name);
                          }}
                          onMouseUp={(e) => {
                            e.stopPropagation();
                            handleConnectionMouseUp(box.id, col.name);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {tableBoxes.length === 0 && (
              <div className="absolute inset-0 flex items-center justify-center text-slate-500 pointer-events-none">
                <div className="text-center max-w-sm px-4">
                  <FileCode2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p className="text-sm font-medium text-slate-400">
                    ERP sorgusu veya tablo ekleyin
                  </p>
                  <p className="text-xs mt-1 text-slate-500">
                    Solda <strong className="text-slate-400">ERP Sorguları</strong> sekmesinden
                    havuz sorgusuna çift tıklayın; firma/dönem tabloları tuvale gelir.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 px-2 py-1 border-b border-slate-800 bg-[#0b1220]">
            {(
              [
                { id: 'design', label: 'Kolonlar' },
                { id: 'sql', label: 'SQL' },
                { id: 'results', label: `Sonuç${runRows.length ? ` (${runRows.length})` : ''}` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setBottomTab(t.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                  bottomTab === t.id
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="h-56 flex flex-col bg-[#0b1220] min-h-0">
            {bottomTab === 'design' && (
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-slate-900/80 border-slate-800 hover:bg-slate-900/80">
                      <TableHead className="text-xs text-slate-400">Kolon</TableHead>
                      <TableHead className="text-xs text-slate-400">Takma ad</TableHead>
                      <TableHead className="text-xs text-slate-400">Tablo</TableHead>
                      <TableHead className="text-xs text-slate-400">Çıktı</TableHead>
                      <TableHead className="text-xs text-slate-400">Sıra</TableHead>
                      <TableHead className="text-xs text-slate-400">Öncelik</TableHead>
                      <TableHead className="text-xs text-slate-400">Filtre</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {gridRows.map((row) => (
                      <TableRow
                        key={row.id}
                        className="text-xs border-slate-800 hover:bg-slate-900/50"
                      >
                        <TableCell className="font-mono text-slate-200">
                          {row.column}
                        </TableCell>
                        <TableCell>
                          <Input
                            value={row.alias}
                            onChange={(e) =>
                              setGridRows(
                                gridRows.map((r) =>
                                  r.id === row.id ? { ...r, alias: e.target.value } : r,
                                ),
                              )
                            }
                            className="h-7 text-xs bg-slate-900 border-slate-700 text-slate-100"
                          />
                        </TableCell>
                        <TableCell className="font-mono text-slate-500">
                          {row.tableAlias}
                        </TableCell>
                        <TableCell>
                          <Checkbox
                            checked={row.output}
                            onCheckedChange={(checked) =>
                              setGridRows(
                                gridRows.map((r) =>
                                  r.id === row.id ? { ...r, output: !!checked } : r,
                                ),
                              )
                            }
                            className="h-4 w-4 border-slate-500"
                          />
                        </TableCell>
                        <TableCell>
                          <Select
                            value={row.sortType}
                            onValueChange={(value) =>
                              setGridRows(
                                gridRows.map((r) =>
                                  r.id === row.id
                                    ? { ...r, sortType: value as GridRow['sortType'] }
                                    : r,
                                ),
                              )
                            }
                          >
                            <SelectTrigger className="h-7 text-xs bg-slate-900 border-slate-700 text-slate-100">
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
                            onChange={(e) =>
                              setGridRows(
                                gridRows.map((r) =>
                                  r.id === row.id
                                    ? {
                                        ...r,
                                        sortOrder: parseInt(e.target.value, 10) || 0,
                                      }
                                    : r,
                                ),
                              )
                            }
                            className="h-7 text-xs w-16 bg-slate-900 border-slate-700 text-slate-100"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            value={row.filter}
                            placeholder="= 0"
                            onChange={(e) =>
                              setGridRows(
                                gridRows.map((r) =>
                                  r.id === row.id ? { ...r, filter: e.target.value } : r,
                                ),
                              )
                            }
                            className="h-7 text-xs bg-slate-900 border-slate-700 text-slate-100"
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {bottomTab === 'sql' && (
              <pre className="flex-1 overflow-auto p-3 text-[11px] font-mono text-sky-200/90 whitespace-pre-wrap leading-5">
                {sql || '-- ERP sorgusu veya tablo ekleyince SQL burada üretilir'}
              </pre>
            )}

            {bottomTab === 'results' && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                {runError ? (
                  <div className="m-3 rounded border border-red-900/50 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                    {runError}
                  </div>
                ) : null}
                {runRows.length > 0 ? (
                  <>
                    <div className="px-3 py-1 text-[10px] text-slate-500 shrink-0">
                      {runRows.length} satır · {runMs}ms
                    </div>
                    <div className="flex-1 overflow-auto">
                      <table className="min-w-full text-[11px]">
                        <thead className="sticky top-0 bg-slate-900 text-slate-300">
                          <tr>
                            {resultColumns.map((c) => (
                              <th
                                key={c}
                                className="px-2 py-1.5 text-left font-semibold border-b border-slate-700 whitespace-nowrap"
                              >
                                {c}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {runRows.slice(0, 200).map((row, i) => (
                            <tr key={i} className="border-b border-slate-800/80">
                              {resultColumns.map((c) => (
                                <td
                                  key={c}
                                  className="px-2 py-1 font-mono text-slate-200 whitespace-nowrap max-w-[16rem] truncate"
                                >
                                  {row[c] == null ? '—' : String(row[c])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  !runError && (
                    <div className="flex-1 flex items-center justify-center text-slate-500 text-xs">
                      Henüz sonuç yok — Çalıştır’a basın
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
