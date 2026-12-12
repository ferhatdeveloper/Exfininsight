import { useState, useEffect, useMemo } from 'react';
import { LOGO_REPORTS, LOGO_CATEGORIES } from '@/data/logo-reports';
import { NEBIM_REPORTS, NEBIM_CATEGORIES } from '@/data/nebim-reports';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Checkbox } from '@/app/components/ui/checkbox';
import { 
  Search, 
  FileText, 
  Play, 
  Star, 
  ChevronRight,
  Database,
  Columns,
  Filter,
  X,
  CheckSquare,
  Square
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { ReportViewer } from './ReportViewer';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';

interface ReportBrowserProps {
  onSelectReport?: (report: any) => void;
  onNavigateToViewBuilder?: () => void;
}

// Live search with debounce
function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

export function ReportBrowserAdvanced({ onSelectReport, onNavigateToViewBuilder }: ReportBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [selectedReports, setSelectedReports] = useState<Set<string>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [showColumnsPanel, setShowColumnsPanel] = useState(false);

  // Debounced search for live filtering
  const debouncedSearch = useDebounce(searchQuery, 300);

  // If a report is selected (single view), show viewer
  if (selectedReport && !selectionMode) {
    return (
      <ReportViewer 
        report={selectedReport} 
        onBack={() => setSelectedReport(null)} 
      />
    );
  }

  // Live filtered reports with debounce
  const filteredLogoReports = useMemo(() => {
    return LOGO_REPORTS.filter(report =>
      report.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.description.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.category.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.table?.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.code?.toLowerCase().includes(debouncedSearch.toLowerCase())
    );
  }, [debouncedSearch]);

  const filteredNebimReports = useMemo(() => {
    return NEBIM_REPORTS.filter(report =>
      report.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.description.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.category.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.table?.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.code?.toLowerCase().includes(debouncedSearch.toLowerCase())
    );
  }, [debouncedSearch]);

  // Toggle report selection
  const handleToggleReport = (reportId: string) => {
    const newSelection = new Set(selectedReports);
    if (newSelection.has(reportId)) {
      newSelection.delete(reportId);
    } else {
      newSelection.add(reportId);
    }
    setSelectedReports(newSelection);
  };

  // Select all visible reports
  const handleSelectAll = (reports: any[]) => {
    const newSelection = new Set(selectedReports);
    reports.forEach(report => newSelection.add(report.id));
    setSelectedReports(newSelection);
    toast.success(`${reports.length} rapor seçildi`);
  };

  // Clear selection
  const handleClearSelection = () => {
    setSelectedReports(new Set());
    toast.info('Seçim temizlendi');
  };

  // Get common columns from selected reports
  const getCommonColumns = () => {
    const selected = Array.from(selectedReports).map(id => 
      reports.find(r => r.id === id)
    ).filter(Boolean);
    
    if (selected.length === 0) return [];
    
    // Extract unique columns
    const columnsMap = new Map<string, { name: string; type: string; count: number }>();
    
    selected.forEach(report => {
      // TODO: Fetch real columns from API when available
      // const response = await exfinApi.get(`/api/v1/logo/reports/${report.id}/metadata`);
      
      // For now, use common Logo ERP columns
      const commonColumns = [
        { name: 'LOGICALREF', type: 'INT' },
        { name: 'DATE_', type: 'DATETIME' },
        { name: 'AMOUNT', type: 'DECIMAL' },
        { name: 'CLIENTREF', type: 'INT' },
        { name: 'DESCRIPTION', type: 'VARCHAR' },
        { name: 'INVOICENO', type: 'VARCHAR' },
        { name: 'LINEEXP', type: 'VARCHAR' },
        { name: 'TOTALDISCOUNT', type: 'DECIMAL' },
        { name: 'STATUS', type: 'INT' },
        { name: 'CAPIBLOCK_CREADEDDATE', type: 'DATETIME' },
      ];

      commonColumns.forEach(col => {
        if (columnsMap.has(col.name)) {
          const existing = columnsMap.get(col.name)!;
          existing.count++;
        } else {
          columnsMap.set(col.name, { ...col, count: 1 });
        }
      });
    });

    return Array.from(columnsMap.values());
  };

  // View columns panel
  const handleViewColumns = () => {
    if (selectedReports.size === 0) {
      toast.error('Lütfen en az bir rapor seçin');
      return;
    }
    setShowColumnsPanel(true);
  };

  return (
    <div className="h-full bg-slate-50">
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Search Bar */}
        <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <Input
                placeholder="Canlı arama: rapor adı, açıklama, tablo, kategori..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-12 h-11 text-base border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
              />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="absolute right-2 top-1/2 -translate-y-1/2"
                  onClick={() => setSearchQuery('')}
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
            
            {/* Selection Mode Toggle */}
            <Button
              variant={selectionMode ? 'default' : 'outline'}
              onClick={() => {
                setSelectionMode(!selectionMode);
                if (!selectionMode) {
                  setSelectedReports(new Set());
                }
              }}
              className="gap-2"
            >
              {selectionMode ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              Çoklu Seçim
            </Button>
          </div>

          {/* Live Search Results Info */}
          {debouncedSearch && (
            <div className="mt-3 flex items-center justify-between text-sm">
              <div className="text-slate-600">
                <span className="font-medium">{filteredLogoReports.length + filteredNebimReports.length}</span> rapor bulundu
              </div>
              <div className="text-slate-400">
                Arama: "<span className="font-medium text-slate-600">{debouncedSearch}</span>"
              </div>
            </div>
          )}
        </div>

        {/* Selection Toolbar */}
        {selectionMode && (
          <Card className="border-blue-200 bg-blue-50">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="text-sm font-medium">
                    {selectedReports.size} rapor seçildi
                  </div>
                  {selectedReports.size > 0 && (
                    <Button variant="ghost" size="sm" onClick={handleClearSelection}>
                      <X className="w-4 h-4 mr-2" />
                      Temizle
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={handleViewColumns}
                    disabled={selectedReports.size === 0}
                    size="sm"
                  >
                    <Columns className="w-4 h-4 mr-2" />
                    Sütunları Görüntüle
                  </Button>
                  <Button
                    onClick={() => {
                      // Navigate to View Builder
                      if (onNavigateToViewBuilder) {
                        onNavigateToViewBuilder();
                      } else {
                        toast.success('View Builder açılıyor...', {
                          description: 'Seçili raporlarla görünüm oluşturabilirsiniz'
                        });
                      }
                    }}
                    disabled={selectedReports.size === 0}
                    size="sm"
                  >
                    <Database className="w-4 h-4 mr-2" />
                    View Oluştur
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Tabs */}
        <Tabs defaultValue="logo" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="logo">
              LOGO ERP ({filteredLogoReports.length})
            </TabsTrigger>
            <TabsTrigger value="nebim">
              NEBIM V3 ({filteredNebimReports.length})
            </TabsTrigger>
          </TabsList>

          {/* LOGO Reports */}
          <TabsContent value="logo" className="space-y-4">
            {/* Categories */}
            <div className="flex gap-2 flex-wrap items-center">
              <Button
                variant={selectedCategory === null ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedCategory(null)}
              >
                Tümü
              </Button>
              {LOGO_CATEGORIES.map(cat => (
                <Button
                  key={cat.id}
                  variant={selectedCategory === cat.id ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.name} ({cat.reportCount})
                </Button>
              ))}
              
              {selectionMode && filteredLogoReports.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSelectAll(filteredLogoReports)}
                  className="ml-auto"
                >
                  <CheckSquare className="w-4 h-4 mr-2" />
                  Tümünü Seç ({filteredLogoReports.length})
                </Button>
              )}
            </div>

            {/* Reports Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredLogoReports
                .filter(report => !selectedCategory || report.category.toLowerCase().includes(selectedCategory))
                .map(report => (
                  <Card 
                    key={report.id} 
                    className={`hover:shadow-md transition-all cursor-pointer ${
                      selectedReports.has(report.id) ? 'ring-2 ring-blue-500 bg-blue-50' : ''
                    }`}
                  >
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          {selectionMode && (
                            <Checkbox
                              checked={selectedReports.has(report.id)}
                              onCheckedChange={() => handleToggleReport(report.id)}
                              onClick={(e) => e.stopPropagation()}
                            />
                          )}
                          <FileText className="h-5 w-5 text-blue-600" />
                        </div>
                        <Badge variant="outline" className="text-xs">
                          {report.category}
                        </Badge>
                      </div>
                      <CardTitle className="text-base mt-2">{report.name}</CardTitle>
                      <CardDescription className="text-xs">
                        {report.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Tablo: {report.table}</span>
                          <span>{report.code}</span>
                        </div>
                        {!selectionMode && (
                          <Button
                            onClick={() => {
                              if (onSelectReport) {
                                onSelectReport(report);
                              } else {
                                setSelectedReport(report);
                              }
                            }}
                            className="w-full"
                            size="sm"
                          >
                            <Play className="mr-2 h-3 w-3" />
                            Raporu Çalıştır
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>

            {/* No results */}
            {filteredLogoReports.length === 0 && debouncedSearch && (
              <Card className="p-12 text-center">
                <Search className="w-12 h-12 mx-auto text-slate-300 mb-4" />
                <h3 className="text-lg font-semibold mb-2">Rapor bulunamadı</h3>
                <p className="text-sm text-slate-500">
                  "{debouncedSearch}" için sonuç yok. Farklı bir arama yapın.
                </p>
              </Card>
            )}
          </TabsContent>

          {/* NEBIM Reports */}
          <TabsContent value="nebim" className="space-y-4">
            {/* Categories */}
            <div className="flex gap-2 flex-wrap items-center">
              <Button
                variant={selectedCategory === null ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedCategory(null)}
              >
                Tümü
              </Button>
              {NEBIM_CATEGORIES.map(cat => (
                <Button
                  key={cat.id}
                  variant={selectedCategory === cat.id ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.name} ({cat.reportCount})
                </Button>
              ))}

              {selectionMode && filteredNebimReports.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleSelectAll(filteredNebimReports)}
                  className="ml-auto"
                >
                  <CheckSquare className="w-4 h-4 mr-2" />
                  Tümünü Seç ({filteredNebimReports.length})
                </Button>
              )}
            </div>

            {/* Reports Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredNebimReports
                .filter(report => !selectedCategory || report.category.toLowerCase().includes(selectedCategory))
                .map(report => (
                  <Card 
                    key={report.id}
                    className={`hover:shadow-md transition-all cursor-pointer ${
                      selectedReports.has(report.id) ? 'ring-2 ring-green-500 bg-green-50' : ''
                    }`}
                  >
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          {selectionMode && (
                            <Checkbox
                              checked={selectedReports.has(report.id)}
                              onCheckedChange={() => handleToggleReport(report.id)}
                              onClick={(e) => e.stopPropagation()}
                            />
                          )}
                          <FileText className="h-5 w-5 text-green-600" />
                        </div>
                        <Badge variant="outline" className="text-xs">
                          {report.category}
                        </Badge>
                      </div>
                      <CardTitle className="text-base mt-2">{report.name}</CardTitle>
                      <CardDescription className="text-xs">
                        {report.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Tablo: {report.table}</span>
                          <span>{report.code}</span>
                        </div>
                        {!selectionMode && (
                          <Button
                            onClick={() => {
                              if (onSelectReport) {
                                onSelectReport(report);
                              } else {
                                setSelectedReport(report);
                              }
                            }}
                            className="w-full"
                            size="sm"
                          >
                            <Play className="mr-2 h-3 w-3" />
                            Raporu Çalıştır
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>

            {/* No results */}
            {filteredNebimReports.length === 0 && debouncedSearch && (
              <Card className="p-12 text-center">
                <Search className="w-12 h-12 mx-auto text-slate-300 mb-4" />
                <h3 className="text-lg font-semibold mb-2">Rapor bulunamadı</h3>
                <p className="text-sm text-slate-500">
                  "{debouncedSearch}" için sonuç yok. Farklı bir arama yapın.
                </p>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Columns Panel */}
      {showColumnsPanel && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-[800px] max-h-[600px] overflow-hidden flex flex-col">
            <CardHeader className="border-b">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Seçili Raporların Sütunları</CardTitle>
                  <CardDescription>
                    {selectedReports.size} rapordan toplanan sütunlar
                  </CardDescription>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowColumnsPanel(false)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-auto p-6">
              <div className="space-y-2">
                {getCommonColumns().map((col, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 bg-slate-50 rounded border"
                  >
                    <div className="flex items-center gap-3">
                      <Checkbox defaultChecked />
                      <div>
                        <div className="font-medium text-sm">{col.name}</div>
                        <div className="text-xs text-slate-500">{col.type}</div>
                      </div>
                    </div>
                    <Badge variant="secondary">
                      {col.count} raporda
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
            <div className="border-t p-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowColumnsPanel(false)}>
                İptal
              </Button>
              <Button onClick={() => {
                toast.success('Seçili sütunlar kaydedildi');
                setShowColumnsPanel(false);
              }}>
                Seçili Sütunlarla Devam Et
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}