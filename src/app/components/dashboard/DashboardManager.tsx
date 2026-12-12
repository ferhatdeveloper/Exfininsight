import { DashboardBuilder } from './DashboardBuilder';
import { ERPDashboard } from './ERPDashboard';
import { SQLProfiler } from '@/app/components/sql-lab/SQLProfiler';
import { ConnectionManager } from '@/app/components/connections/ConnectionManager';
import { ReportBrowserAdvanced } from '@/app/components/reports/ReportBrowserAdvanced';
import { VisualQueryDesigner } from '@/app/components/view-builder/VisualQueryDesigner';
import { dashboardTemplates } from '@/data/dashboard-templates';
import { Button } from '@/app/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { useState, useEffect, useCallback } from 'react';
import type { Dashboard, DashboardTemplate } from '@/types/dashboard';
import { DashboardGallery } from './DashboardGallery';
import { TemplateGallery } from './TemplateGallery';
import { 
  LayoutDashboard, 
  Sparkles, 
  Star, 
  Clock, 
  FileText,
  Plus,
  Zap,
  Database as DatabaseIcon,
  BarChart3,
  Table2
} from 'lucide-react';
import { postgrest } from '@/lib/postgrest-client';
import { authClient } from '@/lib/auth-client';

type ViewMode = 'gallery' | 'builder' | 'viewer' | 'reports' | 'sql-profiler' | 'connections' | 'view-builder';

function mapRowToDashboard(row: any): Dashboard {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    category: (row.category || 'custom') as Dashboard['category'],
    dataSource: 'LOGO' as any,
    charts: row.charts || [],
    layouts: row.layout || [],
    createdAt: new Date(row.created_at || Date.now()),
    updatedAt: new Date(row.updated_at || Date.now()),
    isFavorite: Boolean(row.is_favorite),
    isTemplate: Boolean(row.is_template),
    thumbnail: undefined,
  };
}

export function DashboardManager() {
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [currentDashboard, setCurrentDashboard] = useState<Dashboard | null>(null);
  const [activeTab, setActiveTab] = useState<string>('my-dashboards');

  const loadDashboards = useCallback(async () => {
    const user = authClient.getUser();
    const { data, error } = await postgrest.listDashboards(user?.id);
    if (!error && data && data.length > 0) {
      setDashboards(data.map(mapRowToDashboard));
      return;
    }
    // Seed gallery from templates when PostgREST empty / offline
    const sampleDashboards: Dashboard[] = dashboardTemplates.slice(0, 3).map((template) => ({
      id: `sample-${template.id}`,
      name: template.name,
      description: template.description,
      category: 'custom' as const,
      dataSource: template.dataSource,
      charts: template.charts,
      layouts: template.layouts,
      createdAt: new Date(),
      updatedAt: new Date(),
      isFavorite: false,
      isTemplate: false,
      thumbnail: template.thumbnail,
    }));
    setDashboards(sampleDashboards);
  }, []);

  useEffect(() => {
    loadDashboards();
  }, [loadDashboards]);

  const handleCreateNew = () => {
    setCurrentDashboard(null);
    setViewMode('builder');
  };

  const handleSelectDashboard = (dashboard: Dashboard) => {
    setCurrentDashboard(dashboard);
    setViewMode('viewer');
  };

  const handleEditDashboard = (dashboard: Dashboard) => {
    setCurrentDashboard(dashboard);
    setViewMode('builder');
  };

  const handleSaveDashboard = async (dashboard: Dashboard) => {
    const user = authClient.getUser();
    const payload = {
      id: dashboard.id?.startsWith('sample-') ? undefined : dashboard.id,
      user_id: user?.id,
      name: dashboard.name,
      description: dashboard.description,
      category: dashboard.category || 'custom',
      charts: dashboard.charts || [],
      layout: dashboard.layouts || [],
      is_favorite: dashboard.isFavorite,
      is_template: dashboard.isTemplate,
      updated_at: new Date().toISOString(),
    };
    const result = await postgrest.saveDashboard(payload as any);
    if (!result.error) {
      await loadDashboards();
    } else {
      const existing = dashboards.find((d) => d.id === dashboard.id);
      if (existing) {
        setDashboards(dashboards.map((d) => (d.id === dashboard.id ? dashboard : d)));
      } else {
        setDashboards([...dashboards, dashboard]);
      }
    }
    setViewMode('gallery');
  };

  const handleDeleteDashboard = (dashboardId: string) => {
    setDashboards(dashboards.filter(d => d.id !== dashboardId));
  };

  const handleToggleFavorite = (dashboardId: string) => {
    setDashboards(dashboards.map(d => 
      d.id === dashboardId ? { ...d, isFavorite: !d.isFavorite } : d
    ));
  };

  const handleDuplicateDashboard = (dashboardId: string) => {
    const dashboard = dashboards.find(d => d.id === dashboardId);
    if (dashboard) {
      const duplicate: Dashboard = {
        ...dashboard,
        id: `dashboard-${Date.now()}`,
        name: `${dashboard.name} (Kopya)`,
        createdAt: new Date(),
        updatedAt: new Date(),
        isFavorite: false,
      };
      setDashboards([...dashboards, duplicate]);
    }
  };

  const handleSelectTemplate = (template: DashboardTemplate) => {
    const newDashboard: Dashboard = {
      id: `dashboard-${Date.now()}`,
      name: template.name,
      description: template.description,
      category: 'custom',
      dataSource: template.dataSource,
      charts: template.charts,
      layouts: template.layouts,
      createdAt: new Date(),
      updatedAt: new Date(),
      isFavorite: false,
      isTemplate: false,
      thumbnail: template.thumbnail,
    };
    setCurrentDashboard(newDashboard);
    setViewMode('builder');
  };

  const favoriteDashboards = dashboards.filter(d => d.isFavorite);
  const recentDashboards = [...dashboards]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, 5);

  if (viewMode === 'builder') {
    return (
      <DashboardBuilder
        dashboard={currentDashboard}
        onSave={handleSaveDashboard}
        onBack={() => setViewMode('gallery')}
      />
    );
  }

  if (viewMode === 'viewer' && currentDashboard) {
    return (
      <ERPDashboard
        initialDashboard={currentDashboard}
        onBack={() => setViewMode('gallery')}
        onEdit={() => handleEditDashboard(currentDashboard)}
      />
    );
  }

  if (viewMode === 'reports') {
    return (
      <ERPDashboard
        onBack={() => setViewMode('gallery')}
      />
    );
  }

  if (viewMode === 'sql-profiler') {
    return (
      <SQLProfiler
        onBack={() => setViewMode('gallery')}
      />
    );
  }

  if (viewMode === 'connections') {
    return (
      <ConnectionManager
        onBack={() => setViewMode('gallery')}
      />
    );
  }

  if (viewMode === 'view-builder') {
    return (
      <VisualQueryDesigner
        onBack={() => setViewMode('gallery')}
      />
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Navigation Tabs */}
      <div className="bg-white border-b border-slate-200">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="px-6">
            <TabsList className="h-12">
              <TabsTrigger value="my-dashboards" className="gap-2">
                <LayoutDashboard className="w-4 h-4" />
                Dashboard'larım
              </TabsTrigger>
              <TabsTrigger value="templates" className="gap-2">
                <Sparkles className="w-4 h-4" />
                Şablonlar
              </TabsTrigger>
              <TabsTrigger value="favorites" className="gap-2">
                <Star className="w-4 h-4" />
                Favoriler
              </TabsTrigger>
              <TabsTrigger value="recent" className="gap-2">
                <Clock className="w-4 h-4" />
                Son Açılanlar
              </TabsTrigger>
              <TabsTrigger value="reports" className="gap-2">
                <FileText className="w-4 h-4" />
                ERP Raporları
              </TabsTrigger>
              <TabsTrigger value="sql-profiler" className="gap-2">
                <Zap className="w-4 h-4" />
                SQL Profiler
              </TabsTrigger>
              <TabsTrigger value="connections" className="gap-2">
                <DatabaseIcon className="w-4 h-4" />
                Bağlantılar
              </TabsTrigger>
              <TabsTrigger value="view-builder" className="gap-2">
                <Table2 className="w-4 h-4" />
                View Builder
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="my-dashboards" className="m-0 flex-1">
            <DashboardGallery
              dashboards={dashboards}
              onSelectDashboard={handleSelectDashboard}
              onCreateNew={handleCreateNew}
              onDeleteDashboard={handleDeleteDashboard}
              onToggleFavorite={handleToggleFavorite}
              onDuplicateDashboard={handleDuplicateDashboard}
            />
          </TabsContent>

          <TabsContent value="templates" className="m-0 flex-1">
            <TemplateGallery
              templates={dashboardTemplates}
              onSelectTemplate={handleSelectTemplate}
            />
          </TabsContent>

          <TabsContent value="favorites" className="m-0 flex-1">
            {favoriteDashboards.length > 0 ? (
              <DashboardGallery
                dashboards={favoriteDashboards}
                onSelectDashboard={handleSelectDashboard}
                onCreateNew={handleCreateNew}
                onDeleteDashboard={handleDeleteDashboard}
                onToggleFavorite={handleToggleFavorite}
                onDuplicateDashboard={handleDuplicateDashboard}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-[600px] bg-slate-50">
                <Star className="w-16 h-16 text-slate-300 mb-4" />
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Henüz favori dashboard yok
                </h3>
                <p className="text-slate-500 mb-4">
                  Dashboard'ları favorilere ekleyerek hızlı erişim sağlayın
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="recent" className="m-0 flex-1">
            {recentDashboards.length > 0 ? (
              <DashboardGallery
                dashboards={recentDashboards}
                onSelectDashboard={handleSelectDashboard}
                onCreateNew={handleCreateNew}
                onDeleteDashboard={handleDeleteDashboard}
                onToggleFavorite={handleToggleFavorite}
                onDuplicateDashboard={handleDuplicateDashboard}
              />
            ) : (
              <div className="flex flex-col items-center justify-center h-[600px] bg-slate-50">
                <Clock className="w-16 h-16 text-slate-300 mb-4" />
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Henüz açılmış dashboard yok
                </h3>
                <p className="text-slate-500 mb-4">
                  Dashboard'larınızı kullanmaya başlayın
                </p>
                <Button onClick={handleCreateNew} className="gap-2">
                  <Plus className="w-4 h-4" />
                  İlk Dashboard'u Oluştur
                </Button>
              </div>
            )}
          </TabsContent>

          <TabsContent value="reports" className="m-0 flex-1">
            <ReportBrowserAdvanced 
              onNavigateToViewBuilder={() => setActiveTab('view-builder')}
            />
          </TabsContent>

          <TabsContent value="sql-profiler" className="m-0 flex-1">
            <div onClick={() => setViewMode('sql-profiler')} className="cursor-pointer">
              <div className="flex flex-col items-center justify-center h-[600px] bg-slate-50">
                <Zap className="w-16 h-16 text-blue-500 mb-4" />
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  SQL Profiler
                </h3>
                <p className="text-slate-500 mb-4">
                  SQL'den anlık rapor üretin ve görselleştirin
                </p>
                <Button>SQL Profiler'i Aç</Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="connections" className="m-0 flex-1">
            <div onClick={() => setViewMode('connections')} className="cursor-pointer">
              <div className="flex flex-col items-center justify-center h-[600px] bg-slate-50">
                <DatabaseIcon className="w-16 h-16 text-blue-500 mb-4" />
                <h3 className="text-lg font-semibold text-slate-900 mb-2">
                  Bağlantı Yönetimi
                </h3>
                <p className="text-slate-500 mb-4">
                  Veri kaynaklarınızı yönetin ve yeni bağlantılar ekleyin
                </p>
                <Button>Bağlantıları Yönet</Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="view-builder" className="m-0 flex-1 h-[calc(100vh-120px)]">
            <VisualQueryDesigner onBack={() => setActiveTab('my-dashboards')} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}