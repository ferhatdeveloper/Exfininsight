import { DashboardBuilder } from './DashboardBuilder';
import { ERPDashboard } from './ERPDashboard';
import { OperationalDashboard } from './OperationalDashboard';
import { InsightLiveDashboard } from './InsightLiveDashboard';
import { ReportBrowserAdvanced } from '@/app/components/reports/ReportBrowserAdvanced';
import { dashboardTemplates } from '@/data/dashboard-templates';
import { operationalDashboardPreset } from '@/data/operational-dashboard-preset';
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { Dashboard } from '@/types/dashboard';
import { DashboardGallery } from './DashboardGallery';
import { ErpGroupDashboard } from './ErpGroupDashboard';
import { PreparedAppOverview } from './PreparedAppOverview';
import { postgrest } from '@/lib/postgrest-client';
import { authClient } from '@/lib/auth-client';
import type { ErpDashboardGroup } from '@/lib/erp-dashboard-groups';
import type { DashboardPin } from '@/lib/dashboard-pins';
import { LOGO_REPORTS, type LOGOReport } from '@/data/logo-reports';
import { ReportViewer } from '@/app/components/reports/ReportViewer';
import type { MindHubApp, MindHubSheet } from '@/lib/mind-hub-apps';
import {
  isDashboardMenuKey,
  parseDashboardMenu,
  type DashboardMenuKey,
} from '@/lib/dashboard-menu';
import {
  isBuilderDashboard,
  mergeDashboardsWithBuilder,
  removeBuilderDashboard,
  saveBuilderDashboard,
} from '@/lib/builder-dashboards';
import { useI18n } from '@/i18n';

type ViewMode =
  | 'gallery'
  | 'builder'
  | 'viewer'
  | 'reports'
  | 'operational'
  | 'erp-group'
  | 'erp-pin'
  | 'prepared-app'
  | 'prepared-sheet'
  | 'prepared-live';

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
  const { language, catalog } = useI18n();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [viewMode, setViewMode] = useState<ViewMode>('gallery');
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [currentDashboard, setCurrentDashboard] = useState<Dashboard | null>(null);
  const [erpGroup, setErpGroup] = useState<ErpDashboardGroup | null>(null);
  const [erpPinReport, setErpPinReport] = useState<LOGOReport | null>(null);
  const [reportsInitialGroup, setReportsInitialGroup] = useState<string | null>(null);
  const [preparedApp, setPreparedApp] = useState<MindHubApp | null>(null);
  const [preparedSheetReport, setPreparedSheetReport] = useState<LOGOReport | null>(null);
  const [preparedLivePresetId, setPreparedLivePresetId] = useState<string | null>(null);

  const activeMenu: DashboardMenuKey = parseDashboardMenu(searchParams.toString());

  const setActiveMenu = useCallback(
    (menu: DashboardMenuKey) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('menu', menu);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // URL'de menu yoksa / eski mind-hub → varsayılan
  useEffect(() => {
    const raw = searchParams.get('menu');
    if (raw === 'mind-hub' || !isDashboardMenuKey(raw)) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('menu', activeMenu);
          return next;
        },
        { replace: true }
      );
    }
  }, [searchParams, activeMenu, setSearchParams]);

  const loadDashboards = useCallback(async () => {
    const user = authClient.getUser();
    const { data, error } = await postgrest.listDashboards(user?.id);
    if (!error && data && data.length > 0) {
      setDashboards(mergeDashboardsWithBuilder(data.map(mapRowToDashboard)));
      return;
    }
    const seedTemplates = [
      dashboardTemplates.find((t) => t.live) || dashboardTemplates[0],
      ...dashboardTemplates.filter((t) => !t.live).slice(0, 2),
    ].filter(Boolean);
    const sampleDashboards: Dashboard[] = seedTemplates.map((template) => ({
      id: `sample-${template.id}`,
      name: template.name,
      description: template.description,
      category: template.live ? ('sales' as const) : ('custom' as const),
      dataSource: template.dataSource,
      charts: template.charts,
      layouts: template.layouts,
      createdAt: new Date(),
      updatedAt: new Date(),
      isFavorite: Boolean(template.live),
      isTemplate: false,
      thumbnail: template.thumbnail,
      tags: template.live ? ['live', 'api'] : undefined,
    }));
    setDashboards(mergeDashboardsWithBuilder(sampleDashboards));
  }, []);

  useEffect(() => {
    loadDashboards();
  }, [loadDashboards]);

  // Topbar menü değişince alt görünümleri kapat
  useEffect(() => {
    setViewMode('gallery');
    setErpGroup(null);
    setErpPinReport(null);
    setCurrentDashboard(null);
    setPreparedApp(null);
    setPreparedSheetReport(null);
  }, [activeMenu]);

  const handleCreateNew = () => {
    setCurrentDashboard(null);
    setViewMode('builder');
  };

  const handleSelectDashboard = (dashboard: Dashboard) => {
    if (
      dashboard.id.includes(operationalDashboardPreset.id) ||
      dashboard.tags?.includes('live')
    ) {
      setActiveMenu('live-ops');
      setViewMode('gallery');
      return;
    }
    setCurrentDashboard(dashboard);
    setViewMode(isBuilderDashboard(dashboard) ? 'builder' : 'viewer');
  };

  const handleEditDashboard = (dashboard: Dashboard) => {
    setCurrentDashboard(dashboard);
    setViewMode('builder');
  };

  const handleSaveDashboard = async (dashboard: Dashboard) => {
    const persisted = saveBuilderDashboard(dashboard);
    setDashboards((prev) =>
      mergeDashboardsWithBuilder(
        prev.some((d) => d.id === persisted.id)
          ? prev.map((d) => (d.id === persisted.id ? persisted : d))
          : [persisted, ...prev],
      ),
    );
    setActiveMenu('my-dashboards');
    setViewMode('gallery');

    const user = authClient.getUser();
    const payload = {
      id:
        dashboard.id?.startsWith('sample-') || dashboard.id?.startsWith('dash-')
          ? undefined
          : dashboard.id,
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
    try {
      await postgrest.saveDashboard(payload as any);
      await loadDashboards();
    } catch {
      // Yerel kayıt yeterli
    }
  };

  const handleDeleteDashboard = (dashboardId: string) => {
    removeBuilderDashboard(dashboardId);
    setDashboards(dashboards.filter((d) => d.id !== dashboardId));
  };

  const handleToggleFavorite = (dashboardId: string) => {
    setDashboards(
      dashboards.map((d) =>
        d.id === dashboardId ? { ...d, isFavorite: !d.isFavorite } : d,
      ),
    );
  };

  const handleDuplicateDashboard = (dashboardId: string) => {
    const dashboard = dashboards.find((d) => d.id === dashboardId);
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

  const handleOpenOperational = () => {
    setActiveMenu('live-ops');
    setViewMode('gallery');
  };

  const handleOpenErpGroup = (group: ErpDashboardGroup) => {
    setErpGroup(group);
    setViewMode('erp-group');
  };

  const handleBrowseErpReports = (groupKey?: string | null) => {
    setReportsInitialGroup(groupKey ?? null);
    setActiveMenu('reports');
    setViewMode('gallery');
  };

  const handleOpenErpPin = (pin: DashboardPin) => {
    const fromStatic = LOGO_REPORTS.find((r) => r.id === pin.queryId);
    const report: LOGOReport = fromStatic || {
      id: pin.queryId,
      code: pin.queryId,
      name: pin.name,
      category: pin.category || 'ERP',
      table: '',
      description: pin.description || pin.name,
      sqlTemplate: '',
    };
    setErpPinReport(report);
    setViewMode('erp-pin');
  };

  const handleOpenPreparedApp = (app: MindHubApp) => {
    setPreparedApp(app);
    setViewMode('prepared-app');
  };

  const handleOpenPreparedSheet = (sheet: MindHubSheet, app?: MindHubApp | null) => {
    if (!sheet.queryId) return;
    const host = app || preparedApp;
    if (app) setPreparedApp(app);
    const fromStatic = LOGO_REPORTS.find((r) => r.id === sheet.queryId);
    const localizedSheetName = catalog.mindSheetName(language, sheet.id, sheet.name);
    const localizedSubtitle = sheet.subtitle
      ? catalog.mindSheetSubtitle(language, sheet.id, sheet.subtitle)
      : undefined;
    const hostName = host
      ? catalog.mindAppName(language, host.id, host.name)
      : undefined;
    const report: LOGOReport = {
      ...(fromStatic || {
        id: sheet.queryId,
        code: sheet.queryId,
        name: localizedSheetName,
        category: 'Analiz',
        table: '',
        description: localizedSubtitle || localizedSheetName,
        sqlTemplate: '',
        parameters: ['firm_no', 'period', 'date_from', 'date_to'],
      }),
      name: localizedSheetName,
      description:
        localizedSubtitle ||
        (fromStatic
          ? catalog.reportDescription(language, fromStatic.id, fromStatic.description)
          : undefined) ||
        hostName ||
        localizedSheetName,
      sheetKind: sheet.sheetKind,
    };
    setPreparedSheetReport(report);
    setViewMode('prepared-sheet');
  };

  if (viewMode === 'operational') {
    return <OperationalDashboard onBack={() => setViewMode('gallery')} />;
  }

  if (viewMode === 'prepared-live' && preparedLivePresetId) {
    return (
      <OperationalDashboard
        presetId={preparedLivePresetId}
        onBack={() => {
          setPreparedLivePresetId(null);
          setViewMode(preparedApp ? 'prepared-app' : 'gallery');
        }}
      />
    );
  }

  if (viewMode === 'prepared-sheet' && preparedSheetReport) {
    return (
      <ReportViewer
        report={preparedSheetReport}
        onBack={() => {
          setPreparedSheetReport(null);
          setViewMode(preparedApp ? 'prepared-app' : 'gallery');
        }}
      />
    );
  }

  if (viewMode === 'prepared-app' && preparedApp) {
    return (
      <PreparedAppOverview
        app={preparedApp}
        onBack={() => {
          setPreparedApp(null);
          setViewMode('gallery');
          setActiveMenu('my-dashboards');
        }}
        onOpenSheet={(sheet) => handleOpenPreparedSheet(sheet, preparedApp)}
        onCreateSheet={handleCreateNew}
        onOpenLivePreset={(presetId) => {
          setPreparedLivePresetId(presetId);
          setViewMode('prepared-live');
        }}
      />
    );
  }

  if (viewMode === 'erp-group' && erpGroup) {
    return (
      <ErpGroupDashboard
        group={erpGroup}
        onBack={() => {
          setErpGroup(null);
          setViewMode('gallery');
          setActiveMenu('my-dashboards');
        }}
        onOpenAllReports={() => {
          const key = erpGroup.isPrepared ? null : erpGroup.key;
          setErpGroup(null);
          handleBrowseErpReports(key);
        }}
      />
    );
  }

  if (viewMode === 'erp-pin' && erpPinReport) {
    return (
      <ReportViewer
        report={erpPinReport}
        onBack={() => {
          setErpPinReport(null);
          setViewMode('gallery');
          setActiveMenu('my-dashboards');
        }}
      />
    );
  }

  if (viewMode === 'builder') {
    return (
      <DashboardBuilder
        key={currentDashboard?.id || 'new'}
        dashboard={currentDashboard}
        onSave={handleSaveDashboard}
        onBack={() => {
          setActiveMenu('my-dashboards');
          setViewMode('gallery');
        }}
      />
    );
  }

  const openAgingFromCari = () => {
    const aging =
      LOGO_REPORTS.find((r) => r.id === 'logo-087') ||
      LOGO_REPORTS.find((r) => r.id === 'logo-004');
    if (!aging) return;
    setErpPinReport({ ...aging, sheetKind: 'aging' });
    setViewMode('erp-pin');
  };

  if (viewMode === 'viewer' && currentDashboard) {
    return (
      <ERPDashboard
        initialDashboard={currentDashboard}
        onBack={() => setViewMode('gallery')}
        onEdit={() => handleEditDashboard(currentDashboard)}
        onOpenAging={openAgingFromCari}
      />
    );
  }

  if (viewMode === 'reports') {
    return (
      <ERPDashboard onBack={() => setViewMode('gallery')} onOpenAging={openAgingFromCari} />
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 min-h-0 overflow-auto">
        {activeMenu === 'live-ops' && (
          <div className="h-[calc(100vh-140px)] overflow-auto">
            <InsightLiveDashboard />
          </div>
        )}

        {activeMenu === 'my-dashboards' && (
          <DashboardGallery
            dashboards={dashboards}
            onSelectDashboard={handleSelectDashboard}
            onCreateNew={handleCreateNew}
            onDeleteDashboard={handleDeleteDashboard}
            onToggleFavorite={handleToggleFavorite}
            onDuplicateDashboard={handleDuplicateDashboard}
            onOpenOperational={handleOpenOperational}
            onOpenErpGroup={handleOpenErpGroup}
            onOpenErpPin={handleOpenErpPin}
            onOpenErpReport={(report) => {
              setErpPinReport(report);
              setViewMode('erp-pin');
            }}
            onBrowseErpReports={() => handleBrowseErpReports(null)}
            onOpenPreparedApp={handleOpenPreparedApp}
            onOpenPreparedSheet={(app, sheet) => handleOpenPreparedSheet(sheet, app)}
            onOpenLivePreset={(presetId) => {
              setPreparedLivePresetId(presetId);
              setViewMode('prepared-live');
            }}
            showErpReports
          />
        )}

        {activeMenu === 'reports' && (
          <ReportBrowserAdvanced
            onNavigateToViewBuilder={() => navigate('/sqllab?mode=view')}
            initialGroupKey={reportsInitialGroup}
            onInitialGroupConsumed={() => setReportsInitialGroup(null)}
          />
        )}
      </div>
    </div>
  );
}
