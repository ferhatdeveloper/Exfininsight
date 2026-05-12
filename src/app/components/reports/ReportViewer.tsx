import { executeQuery } from '@/lib/github-api-service';
import { toast } from 'sonner';
import { useI18n } from '@/i18n';
import { AIChatPanel } from '@/app/components/ai/AIChatPanel';

interface ReportViewerProps {
  report: any;
  onBack?: () => void;
}

interface QueryResult {
  columns: string[];
  rows: any[];
  rowCount: number;
  executionTime: number;
}

export function ReportViewer({ report, onBack }: ReportViewerProps) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage] = useState(50);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [isAIChatOpen, setIsAIChatOpen] = useState(false);

  // Execute report on mount
  useEffect(() => {
    executeReport();
  }, []);

  const executeReport = async () => {
    setLoading(true);
    setError(null);

    try {
      // Get SQL query from report
      const query = report.sql || report.query;
      
      if (!query) {
        throw new Error('No SQL query found in report');
      }

      // Execute via GitHub API service
      const response = await executeQuery(query, 'default-connection');

      if (response.success && response.data) {
        setResult(response.data);
        toast.success(t('common.success'), {
          description: `${t('reports.executed')} - ${response.data.rowCount} ${t('common.rows')} (${response.data.executionTime}ms)`
        });
      } else {
        throw new Error(response.error || 'Query execution failed');
      }
    } catch (err: any) {
      setError(err.message);
      toast.error(t('common.error'), {
        description: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  const exportToCSV = () => {
    if (!result) return;

    try {
      // Create CSV content
      const headers = result.columns.join(',');
      const rows = result.rows.map(row => 
        result.columns.map(col => {
          const value = row[col];
          // Escape quotes and wrap in quotes if contains comma
          const escaped = String(value || '').replace(/"/g, '""');
          return escaped.includes(',') ? `"${escaped}"` : escaped;
        }).join(',')
      );

      const csv = [headers, ...rows].join('\n');

      // Download
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${report.name}_${new Date().toISOString().split('T')[0]}.csv`;
      link.click();

      toast.success(t('common.success'), {
        description: t('reports.exported')
      });
    } catch (err: any) {
      toast.error(t('common.error'), {
        description: err.message
      });
    }
  };

  const exportToExcel = () => {
    if (!result) return;

    try {
      // Create HTML table for Excel
      const headers = result.columns.map(col => `<th>${col}</th>`).join('');
      const rows = result.rows.map(row => 
        `<tr>${result.columns.map(col => `<td>${row[col] || ''}</td>`).join('')}</tr>`
      ).join('');

      const html = `
        <html xmlns:x="urn:schemas-microsoft-com:office:excel">
          <head>
            <meta charset="UTF-8">
            <xml>
              <x:ExcelWorkbook>
                <x:ExcelWorksheets>
                  <x:ExcelWorksheet>
                    <x:Name>${report.name}</x:Name>
                    <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
                  </x:ExcelWorksheet>
                </x:ExcelWorksheets>
              </x:ExcelWorkbook>
            </xml>
          </head>
          <body>
            <table>
              <thead><tr>${headers}</tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </body>
        </html>
      `;

      const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${report.name}_${new Date().toISOString().split('T')[0]}.xls`;
      link.click();

      toast.success(t('common.success'), {
        description: t('reports.exported')
      });
    } catch (err: any) {
      toast.error(t('common.error'), {
        description: err.message
      });
    }
  };

  // Filter and paginate data
  const filteredRows = result?.rows.filter(row => {
    // Search filter
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase();
      const matchesSearch = result.columns.some(col => 
        String(row[col] || '').toLowerCase().includes(searchLower)
      );
      if (!matchesSearch) return false;
    }

    // Column filters
    for (const [col, filterValue] of Object.entries(filters)) {
      if (filterValue && !String(row[col] || '').toLowerCase().includes(filterValue.toLowerCase())) {
        return false;
      }
    }

    return true;
  }) || [];

  const totalPages = Math.ceil(filteredRows.length / rowsPerPage);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const paginatedRows = filteredRows.slice(startIndex, startIndex + rowsPerPage);

  const formatCellValue = (value: any, column: string) => {
    if (value === null || value === undefined) return '-';
    
    // Format numbers with thousand separators
    if (typeof value === 'number') {
      // Currency columns
      if (column.includes('AMOUNT') || column.includes('TOTAL') || column.includes('PRICE') || 
          column.includes('DEBIT') || column.includes('CREDIT') || column.includes('BALANCE')) {
        return new Intl.NumberFormat('tr-TR', { 
          style: 'decimal', 
          minimumFractionDigits: 2,
          maximumFractionDigits: 2 
        }).format(value);
      }
      // Quantity columns
      if (column.includes('QUANTITY') || column.includes('QTY') || column.includes('ONHAND')) {
        return new Intl.NumberFormat('tr-TR', { 
          style: 'decimal',
          minimumFractionDigits: 0,
          maximumFractionDigits: 2 
        }).format(value);
      }
      return new Intl.NumberFormat('tr-TR').format(value);
    }

    // Format dates
    if (typeof value === 'string' && value.match(/^\d{4}-\d{2}-\d{2}/)) {
      return new Date(value).toLocaleDateString('tr-TR');
    }

    return String(value);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {onBack && (
              <Button variant="ghost" size="sm" onClick={onBack}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
            )}
            <div>
              <h2 className="text-xl font-bold">{report.name}</h2>
              <p className="text-sm text-muted-foreground">{report.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge variant="outline">{report.category}</Badge>
            <Badge variant="outline">{report.type || 'LOGO'}</Badge>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button 
              onClick={executeReport} 
              disabled={loading}
              size="sm"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('common.loading')}...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  {t('reports.refresh')}
                </>
              )}
            </Button>

            {result && (
              <>
                <Button 
                  variant="default" 
                  size="sm" 
                  onClick={() => setIsAIChatOpen(true)}
                  className="bg-gradient-to-r from-accent to-primary text-white hover:opacity-90"
                >
                  <Sparkles className="h-4 w-4 mr-2" />
                  AI ile Yorumla
                </Button>
                <Button variant="outline" size="sm" onClick={exportToCSV}>
                  <FileDown className="h-4 w-4 mr-2" />
                  CSV
                </Button>
                <Button variant="outline" size="sm" onClick={exportToExcel}>
                  <FileDown className="h-4 w-4 mr-2" />
                  Excel
                </Button>
                <Button variant="outline" size="sm">
                  <Share2 className="h-4 w-4 mr-2" />
                  {t('common.share')}
                </Button>
              </>
            )}
          </div>

          {result && (
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                {result.executionTime}ms
              </div>
              <div className="flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                {result.rowCount} {t('common.rows')}
              </div>
            </div>
          )}
        </div>

        {/* Search and Filter */}
        {result && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t('common.search')}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="pl-10"
              />
            </div>
            <Button variant="outline" size="sm">
              <Filter className="h-4 w-4 mr-2" />
              {t('common.filter')}
            </Button>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden">
        {loading && !result && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center space-y-4">
              <Loader2 className="h-12 w-12 animate-spin mx-auto text-blue-600" />
              <div>
                <p className="font-medium">{t('reports.executing')}...</p>
                <p className="text-sm text-muted-foreground">{t('common.pleaseWait')}</p>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-center justify-center h-full p-8">
            <Card className="max-w-md">
              <CardHeader>
                <div className="flex items-center gap-2 text-red-600">
                  <XCircle className="h-5 w-5" />
                  <CardTitle>{t('common.error')}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4">{error}</p>
                <Button onClick={executeReport} className="w-full">
                  <RefreshCw className="h-4 w-4 mr-2" />
                  {t('common.retry')}
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        {result && !loading && (
          <div className="flex flex-col h-full">
            {/* Results Tabs */}
            <Tabs defaultValue="table" className="flex-1 flex flex-col">
              <TabsList className="mx-4 mt-4 w-auto">
                <TabsTrigger value="table">{t('reports.tableView')}</TabsTrigger>
                <TabsTrigger value="sql">{t('reports.sqlQuery')}</TabsTrigger>
              </TabsList>

              <TabsContent value="table" className="flex-1 overflow-hidden mt-0 p-4">
                <div className="border rounded-lg h-full flex flex-col">
                  {/* Table */}
                  <ScrollArea className="flex-1">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {result.columns.map((column, idx) => (
                            <TableHead key={idx} className="whitespace-nowrap">
                              {column}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {paginatedRows.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={result.columns.length} className="text-center py-8">
                              {t('common.noData')}
                            </TableCell>
                          </TableRow>
                        ) : (
                          paginatedRows.map((row, rowIdx) => (
                            <TableRow key={rowIdx}>
                              {result.columns.map((column, colIdx) => (
                                <TableCell key={colIdx} className="whitespace-nowrap">
                                  {formatCellValue(row[column], column)}
                                </TableCell>
                              ))}
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </ScrollArea>

                  {/* Pagination */}
                  {totalPages > 1 && (
                    <div className="border-t p-3 flex items-center justify-between">
                      <div className="text-sm text-muted-foreground">
                        {t('common.showing')} {startIndex + 1}-{Math.min(startIndex + rowsPerPage, filteredRows.length)} {t('common.of')} {filteredRows.length}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <div className="text-sm">
                          {t('common.page')} {currentPage} / {totalPages}
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                          disabled={currentPage === totalPages}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="sql" className="flex-1 overflow-hidden mt-0 p-4">
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle className="text-base">{t('reports.sqlQuery')}</CardTitle>
                    <CardDescription>{t('reports.queryUsed')}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-96">
                      <pre className="bg-muted p-4 rounded-lg text-sm overflow-x-auto">
                        <code>{report.sql || report.query}</code>
                      </pre>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </div>

      {/* AI Chat Panel */}
      <AIChatPanel
        isOpen={isAIChatOpen}
        onClose={() => setIsAIChatOpen(false)}
        report={report}
        reportData={result || undefined}
      />
    </div>
  );
}