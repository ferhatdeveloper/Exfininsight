import { useState } from 'react';
import { Dashboard } from '@/types/dashboard';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import {
  Search,
  Plus,
  Activity,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { ErpReportsGallerySection } from './ErpReportsGallerySection';
import { PreparedPanelsHub } from './PreparedPanelsHub';
import type { ErpDashboardGroup } from '@/lib/erp-dashboard-groups';
import type { DashboardPin } from '@/lib/dashboard-pins';
import type { MindHubApp, MindHubSheet } from '@/lib/mind-hub-apps';

interface DashboardGalleryProps {
  dashboards: Dashboard[];
  onSelectDashboard: (dashboard: Dashboard) => void;
  onCreateNew: () => void;
  onDeleteDashboard: (dashboardId: string) => void;
  onToggleFavorite: (dashboardId: string) => void;
  onDuplicateDashboard: (dashboardId: string) => void;
  onRefresh?: () => void;
  onOpenOperational?: () => void;
  onOpenErpGroup?: (group: ErpDashboardGroup) => void;
  onOpenErpPin?: (pin: DashboardPin) => void;
  onBrowseErpReports?: () => void;
  onOpenPreparedApp?: (app: MindHubApp) => void;
  onOpenPreparedSheet?: (app: MindHubApp, sheet: MindHubSheet) => void;
  /** Favoriler / son açılanlar gibi kısıtlı listelerde ERP bölümünü gizle */
  showErpReports?: boolean;
}

export function DashboardGallery({
  dashboards,
  onSelectDashboard,
  onCreateNew,
  onDeleteDashboard: _onDeleteDashboard,
  onToggleFavorite,
  onDuplicateDashboard: _onDuplicateDashboard,
  onOpenOperational,
  onOpenErpGroup,
  onOpenErpPin,
  onBrowseErpReports,
  onOpenPreparedApp,
  onOpenPreparedSheet,
  showErpReports = true,
}: DashboardGalleryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'favorite'>('recent');

  const filteredDashboards = dashboards
    .filter(d => {
      const matchesSearch = d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           d.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = filterCategory === 'all' || d.category === filterCategory;
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (sortBy === 'favorite') {
        return (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      const bTime =
        b.updatedAt instanceof Date
          ? b.updatedAt.getTime()
          : new Date(b.updatedAt as unknown as string).getTime();
      const aTime =
        a.updatedAt instanceof Date
          ? a.updatedAt.getTime()
          : new Date(a.updatedAt as unknown as string).getTime();
      return bTime - aTime;
    });

  const favoriteCount = dashboards.filter((d) => d.isFavorite).length;

  return (
    <div className="flex flex-col h-full corp-page">
      {/* Tek satır chrome: başlık · arama/filtre · aksiyonlar */}
      <div className="corp-header px-3 sm:px-4 py-2.5">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
          <div className="shrink-0 min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h1 className="text-base font-semibold text-slate-900 tracking-tight">
                Dashboard&apos;larım
              </h1>
              <span className="text-xs text-slate-500 tabular-nums">
                {dashboards.length} panel
                {favoriteCount > 0 ? ` · ${favoriteCount} favori` : ''}
              </span>
            </div>
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-[10rem] max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
              <Input
                placeholder="Ara…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 pl-8 text-sm rounded-sm border-slate-200"
              />
            </div>

            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="h-8 w-[8.5rem] text-sm rounded-sm border-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tüm kategoriler</SelectItem>
                <SelectItem value="sales">Satış</SelectItem>
                <SelectItem value="inventory">Stok</SelectItem>
                <SelectItem value="finance">Finans</SelectItem>
                <SelectItem value="customer">Müşteri</SelectItem>
                <SelectItem value="custom">Özel</SelectItem>
              </SelectContent>
            </Select>

            <Select value={sortBy} onValueChange={(v) => setSortBy(v as typeof sortBy)}>
              <SelectTrigger className="h-8 w-[8.5rem] text-sm rounded-sm border-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Son güncelleme</SelectItem>
                <SelectItem value="name">İsim</SelectItem>
                <SelectItem value="favorite">Favoriler</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5 ml-auto shrink-0">
              {onOpenOperational && (
                <Button
                  onClick={onOpenOperational}
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 rounded-sm border-slate-300 text-slate-700"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Canlı panel</span>
                </Button>
              )}
              <Button onClick={onCreateNew} size="sm" className="h-8 gap-1.5 rounded-sm">
                <Plus className="w-3.5 h-3.5" />
                Yeni
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-4">
        {onOpenPreparedApp ? (
          <PreparedPanelsHub
            dashboards={filteredDashboards}
            searchQuery={searchQuery}
            onOpenApp={onOpenPreparedApp}
            onOpenDashboard={onSelectDashboard}
            onOpenSheet={onOpenPreparedSheet}
            onCreateNew={onCreateNew}
            onToggleDashboardFavorite={onToggleFavorite}
          />
        ) : null}

        {showErpReports && onOpenErpGroup ? (
          <ErpReportsGallerySection
            onOpenGroup={onOpenErpGroup}
            onOpenPin={onOpenErpPin}
            onBrowseAllReports={onBrowseErpReports}
          />
        ) : null}
      </div>
    </div>
  );
}
