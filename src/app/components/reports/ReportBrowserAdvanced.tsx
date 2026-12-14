import { useState, useEffect, useMemo } from 'react';
import {
  LOGO_CATEGORIES,
  isNewPoolReport,
  type LOGOReport,
} from '@/data/logo-reports';
import { buildErpDashboardGroups, mergeLogoReports } from '@/lib/erp-dashboard-groups';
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
  ChevronRight,
  ChevronLeft,
  Database,
  Columns,
  X,
  CheckSquare,
  Square,
  Loader2,
  CalendarRange,
  Sparkles,
  FolderOpen,
  BadgePlus,
  BarChart3,
  Users,
  Package,
  ShoppingCart,
  ShoppingBag,
  Wallet,
  Factory,
  TrendingUp,
  BookOpen,
  ClipboardList,
  type LucideIcon,
} from 'lucide-react';

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Users,
  Package,
  ShoppingCart,
  ShoppingBag,
  Wallet,
  Factory,
  TrendingUp,
  BookOpen,
  ClipboardList,
  BadgePlus,
  BarChart3,
  FolderOpen,
};

function categoryIcon(nameOrIcon: string): LucideIcon {
  const fromMeta = LOGO_CATEGORIES.find((c) => c.name === nameOrIcon || c.icon === nameOrIcon);
  const key = fromMeta?.icon || nameOrIcon;
  return CATEGORY_ICONS[key] || FolderOpen;
}
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { ReportViewer } from './ReportViewer';
import { AIReportBuilder } from './AIReportBuilder';
import { toast } from 'sonner';
import { exfinApi } from '@/lib/exfin-api';
import { FirmPeriodBar } from '@/app/components/dashboard/FirmPeriodBar';
import {
  listSavedAiReports,
  SAVED_AI_REPORTS_EVENT,
  type SavedAiReport,
} from '@/lib/saved-ai-reports';

interface ReportBrowserProps {
  onSelectReport?: (report: any) => void;
  onNavigateToViewBuilder?: () => void;
  /** Dashboard'larım’dan gelen kategori drill-down */
  initialGroupKey?: string | null;
  onInitialGroupConsumed?: () => void;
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

type ReportGroup = {
  key: string;
  name: string;
  icon: LucideIcon;
  description?: string;
  reports: LOGOReport[];
  isCustom?: boolean;
  isExecutive?: boolean;
  isAnaliz?: boolean;
  isAccounting?: boolean;
};

export function ReportBrowserAdvanced({
  onSelectReport,
  onNavigateToViewBuilder,
  initialGroupKey,
  onInitialGroupConsumed,
}: ReportBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  /** null = kategori kartları; dolu = gruba drill-down */
  const [activeGroupKey, setActiveGroupKey] = useState<string | null>(null);
  const [selectedNebimCategory, setSelectedNebimCategory] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [selectedReports, setSelectedReports] = useState<Set<string>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [showColumnsPanel, setShowColumnsPanel] = useState(false);
  const [poolReports, setPoolReports] = useState<LOGOReport[]>([]);
  const [poolLoading, setPoolLoading] = useState(true);
  const [poolCount, setPoolCount] = useState(0);
  const [showAiBuilder, setShowAiBuilder] = useState(false);
  const [aiReports, setAiReports] = useState<SavedAiReport[]>(() => listSavedAiReports());

  useEffect(() => {
    const sync = () => setAiReports(listSavedAiReports());
    window.addEventListener(SAVED_AI_REPORTS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SAVED_AI_REPORTS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Debounced search for live filtering
  const debouncedSearch = useDebounce(searchQuery, 300);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setPoolLoading(true);
      try {
        const res = await exfinApi.listQueries();
        if (cancelled) return;
        if (res.success && res.data?.data) {
          const mapped: LOGOReport[] = res.data.data.map((q) => ({
            id: q.id,
            code: q.code || q.id,
            name: q.name,
            category: q.category || 'Havuz',
            table: q.table_name || '',
            description: q.description_tr || q.name,
            sqlTemplate: q.sql_template || '',
            parameters: q.parameters || [],
          }));
          setPoolReports(mapped);
          setPoolCount(res.data.count ?? mapped.length);
        } else {
          setPoolReports([]);
          setPoolCount(0);
        }
      } catch {
        if (!cancelled) {
          setPoolReports([]);
          setPoolCount(0);
        }
      } finally {
        if (!cancelled) setPoolLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const logoReports = useMemo(() => mergeLogoReports(poolReports), [poolReports]);

  const filteredLogoReports = useMemo(() => {
    const q = debouncedSearch.toLowerCase().trim();
    if (!q) return logoReports;
    return logoReports.filter(
      (report) =>
        report.name.toLowerCase().includes(q) ||
        report.description.toLowerCase().includes(q) ||
        report.category.toLowerCase().includes(q) ||
        report.table?.toLowerCase().includes(q) ||
        report.code?.toLowerCase().includes(q) ||
        report.id?.toLowerCase().includes(q),
    );
  }, [debouncedSearch, logoReports]);

  const reportGroups = useMemo((): ReportGroup[] => {
    return buildErpDashboardGroups(filteredLogoReports).map((g) => ({
      key: g.key,
      name: g.name,
      icon: g.isExecutive
        ? TrendingUp
        : g.isAccounting
          ? BookOpen
          : g.isAnaliz
            ? BarChart3
            : g.isCustom
              ? BadgePlus
              : categoryIcon(
                  LOGO_CATEGORIES.find((c) => c.name === g.name)?.icon || g.name,
                ),
      description: g.description,
      reports: g.reports,
      isCustom: g.isCustom,
      isExecutive: g.isExecutive,
      isAnaliz: g.isAnaliz,
      isAccounting: g.isAccounting,
    }));
  }, [filteredLogoReports]);

  const activeGroup = useMemo(
    () => reportGroups.find((g) => g.key === activeGroupKey) || null,
    [reportGroups, activeGroupKey],
  );

  useEffect(() => {
    if (activeGroupKey && !reportGroups.some((g) => g.key === activeGroupKey)) {
      setActiveGroupKey(null);
    }
  }, [activeGroupKey, reportGroups]);

  useEffect(() => {
    if (!initialGroupKey) return;
    setActiveGroupKey(initialGroupKey);
    onInitialGroupConsumed?.();
  }, [initialGroupKey, onInitialGroupConsumed]);

  const filteredNebimReports = useMemo(() => {
    return NEBIM_REPORTS.filter(report =>
      report.name.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.description.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.category.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.table?.toLowerCase().includes(debouncedSearch.toLowerCase()) ||
      report.code?.toLowerCase().includes(debouncedSearch.toLowerCase())
    );
  }, [debouncedSearch]);

  if (showAiBuilder) {
    return (
      <AIReportBuilder
        onBack={() => {
          setShowAiBuilder(false);
          setAiReports(listSavedAiReports());
        }}
        onSaved={() => {
          setAiReports(listSavedAiReports());
          setShowAiBuilder(false);
          toast.success('AI rapor hazır — ERP Raporları / AI Raporlar sekmesinde');
        }}
      />
    );
  }

  // If a report is selected (single view), show viewer
  if (selectedReport && !selectionMode) {
    return (
      <ReportViewer 
        report={selectedReport} 
        onBack={() => setSelectedReport(null)} 
      />
    );
  }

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
      logoReports.find(r => r.id === id)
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

  const reportNeedsDates = (report: LOGOReport) => {
    const params = report.parameters || [];
    if (params.includes('date_from') || params.includes('date_to')) return true;
    return /@BaslangicTarihi|@BitisTarihi|\{date_from\}|\{date_to\}/i.test(
      report.sqlTemplate || ''
    );
  };

  return (
    <div className="h-full bg-slate-50 flex flex-col">
      <FirmPeriodBar sticky showFirmPeriod={false} showDates />
      <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6 flex-1">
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
            
            <Button
              variant="outline"
              onClick={() => setShowAiBuilder(true)}
              className="gap-2 rounded-sm"
            >
              <Sparkles className="w-4 h-4" />
              AI ile rapor oluştur
            </Button>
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
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="logo">
              LOGO ERP ({filteredLogoReports.length}
              {poolLoading ? '' : poolCount > 0 ? ` · API ${poolCount}` : ''})
            </TabsTrigger>
            <TabsTrigger value="nebim">
              NEBIM V3 ({filteredNebimReports.length})
            </TabsTrigger>
            <TabsTrigger value="ai">
              AI Raporlar ({aiReports.length})
            </TabsTrigger>
          </TabsList>
          {poolLoading && (
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              API sorgu havuzu yükleniyor…
            </div>
          )}
          {!poolLoading && poolCount > 0 && (
            <div className="mt-2 text-xs text-emerald-700">
              API havuzu bağlı · {poolCount} sorgu (ör. ornek_cariler, logo-006)
            </div>
          )}

          {/* LOGO Reports — kategori kartları → drill-down */}
          <TabsContent value="logo" className="space-y-4">
            {activeGroup && !debouncedSearch ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 h-8"
                    onClick={() => setActiveGroupKey(null)}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Kategoriler
                  </Button>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                      {(() => {
                        const Icon = activeGroup.icon;
                        return (
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              activeGroup.isCustom ? 'text-emerald-600' : 'text-blue-600'
                            }`}
                          />
                        );
                      })()}
                      {activeGroup.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {activeGroup.reports.length} rapor
                      {activeGroup.description ? ` · ${activeGroup.description}` : ''}
                    </p>
                  </div>
                  {selectionMode && activeGroup.reports.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSelectAll(activeGroup.reports)}
                      className="ml-auto"
                    >
                      <CheckSquare className="w-4 h-4 mr-2" />
                      Tümünü Seç
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {activeGroup.reports.map((report) => (
                    <Card
                      key={report.id}
                      className={`hover:shadow-md transition-all ${
                        selectedReports.has(report.id) ? 'ring-2 ring-blue-500 bg-blue-50' : ''
                      }`}
                    >
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {selectionMode && (
                              <Checkbox
                                checked={selectedReports.has(report.id)}
                                onCheckedChange={() => handleToggleReport(report.id)}
                                onClick={(e) => e.stopPropagation()}
                              />
                            )}
                            {report.isNew || isNewPoolReport(report.id) ? (
                              <BadgePlus className="h-5 w-5 text-emerald-600 shrink-0" />
                            ) : (
                              <FileText className="h-5 w-5 text-blue-600 shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-1 flex-wrap justify-end">
                            {(report.isNew || isNewPoolReport(report.id)) && (
                              <Badge className="text-xs bg-emerald-50 text-emerald-800 hover:bg-emerald-50 gap-1">
                                <BadgePlus className="w-3 h-3" />
                                Yeni
                              </Badge>
                            )}
                            {reportNeedsDates(report) && (
                              <Badge className="text-xs bg-amber-50 text-amber-800 hover:bg-amber-50 gap-1">
                                <CalendarRange className="w-3 h-3" />
                                Tarih
                              </Badge>
                            )}
                            <Badge variant="outline" className="text-xs">
                              {report.category}
                            </Badge>
                          </div>
                        </div>
                        <CardTitle className="text-base mt-2">{report.name}</CardTitle>
                        <CardDescription className="text-xs line-clamp-2">
                          {report.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs text-muted-foreground gap-2">
                            <span className="truncate">Tablo: {report.table}</span>
                            <span className="shrink-0 font-mono">{report.code}</span>
                          </div>
                          {!selectionMode && (
                            <Button
                              onClick={() => {
                                if (onSelectReport) onSelectReport(report);
                                else setSelectedReport(report);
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

                {activeGroup.reports.length === 0 && (
                  <Card className="p-10 text-center">
                    <FolderOpen className="w-10 h-10 mx-auto text-slate-300 mb-3" />
                    <h3 className="font-semibold mb-1">Bu grupta rapor yok</h3>
                    <p className="text-sm text-muted-foreground">Başka bir kategori seçin.</p>
                  </Card>
                )}
              </>
            ) : debouncedSearch ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-slate-600">
                    Arama sonuçları · {filteredLogoReports.length} rapor
                  </p>
                  {selectionMode && filteredLogoReports.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSelectAll(filteredLogoReports)}
                    >
                      <CheckSquare className="w-4 h-4 mr-2" />
                      Tümünü Seç
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {filteredLogoReports.map((report) => (
                    <Card
                      key={report.id}
                      className={`hover:shadow-md transition-all ${
                        selectedReports.has(report.id) ? 'ring-2 ring-blue-500 bg-blue-50' : ''
                      }`}
                    >
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          {report.isNew || isNewPoolReport(report.id) ? (
                            <BadgePlus className="h-5 w-5 text-emerald-600" />
                          ) : (
                            <FileText className="h-5 w-5 text-blue-600" />
                          )}
                          <Badge variant="outline" className="text-xs">
                            {report.category}
                          </Badge>
                        </div>
                        <CardTitle className="text-base mt-2">{report.name}</CardTitle>
                        <CardDescription className="text-xs line-clamp-2">
                          {report.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        {!selectionMode && (
                          <Button
                            onClick={() => {
                              if (onSelectReport) onSelectReport(report);
                              else setSelectedReport(report);
                            }}
                            className="w-full"
                            size="sm"
                          >
                            <Play className="mr-2 h-3 w-3" />
                            Raporu Çalıştır
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
                {filteredLogoReports.length === 0 && (
                  <Card className="p-12 text-center">
                    <Search className="w-12 h-12 mx-auto text-slate-300 mb-4" />
                    <h3 className="text-lg font-semibold mb-2">Rapor bulunamadı</h3>
                    <p className="text-sm text-slate-500">
                      &quot;{debouncedSearch}&quot; için sonuç yok.
                    </p>
                  </Card>
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-slate-600">
                  Kategoriye tıklayın. En üstte yönetici, muhasebe ve analiz paketleri, ardından
                  saha raporları.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {reportGroups.map((group) => {
                    const Icon = group.icon;
                    return (
                      <Card
                        key={group.key}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveGroupKey(group.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveGroupKey(group.key);
                          }
                        }}
                        className="corp-surface rounded-sm cursor-pointer shadow-none hover:border-slate-400 transition-colors"
                      >
                        <CardHeader className="pb-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="rounded-sm p-2.5 bg-slate-100 text-slate-700">
                              <Icon className="h-6 w-6" />
                            </div>
                            <Badge
                              variant="outline"
                              className="rounded-sm font-normal border-slate-300 text-slate-700"
                            >
                              {group.reports.length}
                            </Badge>
                          </div>
                          <CardTitle className="text-base mt-3 flex items-center gap-1.5 font-semibold text-slate-900">
                            {group.name}
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </CardTitle>
                          <CardDescription className="text-xs line-clamp-2 text-slate-500">
                            {group.isExecutive
                              ? 'KPI · aylık trend · top cari/stok · alacak · stok değeri'
                              : group.isAccounting
                                ? 'Mizan · bilanço · gelir tablosu · hesap bakiyesi'
                                : group.isAnaliz
                                  ? 'En çok satılan · hareketsiz · tahsilat · genel analiz'
                                  : group.isCustom
                                    ? 'Saha SQL’den eklenen özel raporlar'
                                    : group.description || `${group.reports.length} ERP sorgusu`}
                          </CardDescription>
                        </CardHeader>
                      </Card>
                    );
                  })}
                </div>
              </>
            )}
          </TabsContent>

          {/* NEBIM Reports */}
          <TabsContent value="nebim" className="space-y-4">
            {/* Categories */}
            <div className="flex gap-2 flex-wrap items-center">
              <Button
                variant={selectedNebimCategory === null ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedNebimCategory(null)}
              >
                Tümü
              </Button>
              {NEBIM_CATEGORIES.map(cat => (
                <Button
                  key={cat.id}
                  variant={selectedNebimCategory === cat.id ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedNebimCategory(cat.id)}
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
                .filter(report => !selectedNebimCategory || report.category.toLowerCase().includes(selectedNebimCategory))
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

          <TabsContent value="ai" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-600">
                Mind Insight Advisor benzeri AI sheet’ler · gruplama kaydı · dashboard pin
              </p>
              <Button size="sm" onClick={() => setShowAiBuilder(true)} className="gap-2">
                <Sparkles className="h-4 w-4" />
                Yeni AI rapor
              </Button>
            </div>
            {aiReports.length === 0 ? (
              <Card className="p-10 text-center">
                <Sparkles className="w-10 h-10 mx-auto text-amber-400 mb-3" />
                <h3 className="font-semibold mb-1">Henüz AI rapor yok</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Doğal dil ile SQL üretip DevEx grid’de gruplayın, kaydedin.
                </p>
                <Button onClick={() => setShowAiBuilder(true)}>AI ile rapor oluştur</Button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {aiReports.map((r) => (
                  <Card key={r.id} className="hover:shadow-md transition-all">
                    <CardHeader>
                      <div className="flex items-start justify-between gap-2">
                        <Sparkles className="h-5 w-5 text-amber-500 shrink-0" />
                        <Badge variant="outline" className="text-xs">
                          {r.category}
                        </Badge>
                      </div>
                      <CardTitle className="text-base mt-2">{r.name}</CardTitle>
                      <CardDescription className="text-xs line-clamp-2">
                        {r.description || r.id}
                        {r.groupByColumnId ? ` · Grup: ${r.groupByColumnId}` : ''}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button
                        className="w-full"
                        size="sm"
                        onClick={() =>
                          setSelectedReport({
                            id: r.id,
                            code: r.id,
                            name: r.name,
                            category: r.category,
                            description: r.description,
                            sql: r.sql,
                            sqlTemplate: r.sql,
                            groupByColumnId: r.groupByColumnId,
                            parameters: [],
                          })
                        }
                      >
                        <Play className="mr-2 h-3 w-3" />
                        Aç
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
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