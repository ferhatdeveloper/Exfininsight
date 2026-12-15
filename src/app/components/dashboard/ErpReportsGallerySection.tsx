/**
 * Dashboard'larım içinde ERP rapor kategorileri + panele eklenen pin'ler.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  BadgePlus,
  BarChart3,
  BookOpen,
  ChevronRight,
  ClipboardList,
  Factory,
  FileText,
  FolderOpen,
  Loader2,
  Package,
  Pin,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '@/i18n';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { LOGO_CATEGORIES, type LOGOReport } from '@/data/logo-reports';
import { exfinApi } from '@/lib/exfin-api';
import {
  buildErpDashboardGroups,
  erpGroupsForGallery,
  mergeLogoReports,
  type ErpDashboardGroup,
} from '@/lib/erp-dashboard-groups';
import { filterReportsByPermissions, getCachedReportPermissions } from '@/lib/report-permissions';
import { useTenantCountry } from '@/hooks/useTenantCountry';
import { filterKdvReportsForCountry } from '@/lib/tenant-country';
import {
  DASHBOARD_PINS_EVENT,
  ensureCoreFirmPins,
  listDashboardPins,
  removeDashboardPin,
  type DashboardPin,
} from '@/lib/dashboard-pins';
import { toast } from 'sonner';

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
  FolderOpen,
};

function groupIcon(group: ErpDashboardGroup): LucideIcon {
  if (group.isExecutive) return TrendingUp;
  if (group.isAccounting) return BookOpen;
  if (group.isAnaliz) return BarChart3;
  if (group.isCustom) return BadgePlus;
  const meta = LOGO_CATEGORIES.find((c) => c.name === group.name);
  return CATEGORY_ICONS[meta?.icon || ''] || FolderOpen;
}

function pinIcon(pin: DashboardPin): LucideIcon {
  const category = (pin.category || '').trim();
  if (!category) return FileText;
  const meta = LOGO_CATEGORIES.find(
    (c) => c.name === category || c.name.toLowerCase() === category.toLowerCase(),
  );
  if (meta?.icon && CATEGORY_ICONS[meta.icon]) return CATEGORY_ICONS[meta.icon];
  const lower = category.toLowerCase();
  if (lower.includes('muhasebe') || lower.includes('mizan')) return BookOpen;
  if (lower.includes('analiz')) return BarChart3;
  if (lower.includes('yönetici') || lower.includes('yonetici')) return TrendingUp;
  if (lower.includes('üretim') || lower.includes('uretim')) return Factory;
  if (lower.includes('satın') || lower.includes('satin') || lower.includes('alım') || lower.includes('alim'))
    return ShoppingBag;
  if (lower.includes('satış') || lower.includes('satis')) return ShoppingCart;
  if (lower.includes('stok')) return Package;
  if (lower.includes('cari')) return Users;
  if (lower.includes('kasa') || lower.includes('banka')) return Wallet;
  return FileText;
}

interface ErpReportsGallerySectionProps {
  onOpenGroup: (group: ErpDashboardGroup) => void;
  onOpenPin?: (pin: DashboardPin) => void;
  onBrowseAllReports?: () => void;
}

export function ErpReportsGallerySection({
  onOpenGroup,
  onOpenPin,
  onBrowseAllReports,
}: ErpReportsGallerySectionProps) {
  const { language, catalog, t } = useI18n();
  const { country } = useTenantCountry();
  const [poolReports, setPoolReports] = useState<LOGOReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [pins, setPins] = useState<DashboardPin[]>(() => listDashboardPins());

  useEffect(() => {
    setPins(ensureCoreFirmPins());
  }, []);

  useEffect(() => {
    const sync = () => setPins(listDashboardPins());
    window.addEventListener(DASHBOARD_PINS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DASHBOARD_PINS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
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
        } else {
          setPoolReports([]);
        }
      } catch {
        if (!cancelled) setPoolReports([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const groups = useMemo(() => {
    const perms = getCachedReportPermissions();
    const allowed = filterReportsByPermissions(poolReports, perms);
    const merged = mergeLogoReports(allowed);
    return erpGroupsForGallery(buildErpDashboardGroups(merged));
  }, [poolReports, country]);

  const visiblePins = useMemo(
    () => filterKdvReportsForCountry(pins.map((p) => ({ ...p, id: p.queryId, name: p.name }))),
    [pins, country],
  );

  const executiveGroup = useMemo(
    () => groups.find((g) => g.isExecutive) || null,
    [groups],
  );
  const accountingGroup = useMemo(
    () => groups.find((g) => g.isAccounting) || null,
    [groups],
  );
  const analizGroup = useMemo(() => groups.find((g) => g.isAnaliz) || null, [groups]);

  return (
    <div className="space-y-5 mb-5">
      <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            ERP raporları
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">
            Kategoriye tıklayın — canlı panel açılır
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {executiveGroup ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 rounded-sm border-slate-300 text-slate-700"
              onClick={() => onOpenGroup(executiveGroup)}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('dashboard.gallery.filterExecutive')}</span>
            </Button>
          ) : null}
          {accountingGroup ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 rounded-sm border-slate-300 text-slate-700 hidden sm:inline-flex"
              onClick={() => onOpenGroup(accountingGroup)}
            >
              <BookOpen className="w-3.5 h-3.5" />
              {t('dashboard.gallery.filterAccounting')}
            </Button>
          ) : null}
          {analizGroup ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 rounded-sm border-slate-300 text-slate-700 hidden sm:inline-flex"
              onClick={() => onOpenGroup(analizGroup)}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              {t('dashboard.gallery.filterAnaliz')}
            </Button>
          ) : null}
          {onBrowseAllReports ? (
            <Button variant="outline" size="sm" className="h-8 rounded-sm" onClick={onBrowseAllReports}>
              {t('dashboard.gallery.filterAll')}
            </Button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500 py-6">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t('dashboard.gallery.loadingPool')}
        </div>
      ) : (
        <div className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3">
          {groups.map((group) => {
            const Icon = groupIcon(group);
            const title = catalog.erpGroupName(language, group.key, group.name);
            return (
              <Card
                key={group.key}
                role="button"
                tabIndex={0}
                onClick={() => onOpenGroup(group)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenGroup(group);
                  }
                }}
                className="corp-surface rounded-sm cursor-pointer hover:border-slate-400 transition-colors bg-white shadow-none"
              >
                <CardHeader className="p-2.5 sm:p-4 sm:pb-3 space-y-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="rounded-sm p-1.5 sm:p-2 bg-slate-100 text-slate-700 shrink-0">
                      <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="text-[12px] sm:text-sm font-semibold text-slate-900 leading-snug line-clamp-2 flex items-start gap-0.5">
                        <span className="min-w-0 break-words">{title}</span>
                        <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      </CardTitle>
                      <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        <Badge
                          variant="outline"
                          className="rounded-sm font-normal border-slate-300 text-slate-700 text-[10px] sm:text-xs px-1.5 py-0 h-5 tabular-nums"
                        >
                          {group.reports.length}
                        </Badge>
                        <CardDescription className="hidden sm:block text-xs text-slate-500 truncate min-w-0">
                          {(() => {
                            if (group.isExecutive) return t('dashboard.gallery.descExecutive');
                            if (group.isAccounting) return t('dashboard.gallery.descAccounting');
                            if (group.isAnaliz) return t('dashboard.gallery.descAnaliz');
                            if (group.isCustom) return t('dashboard.gallery.descCustom');
                            const catId =
                              LOGO_CATEGORIES.find((c) => c.name === group.key || c.id === group.key)
                                ?.id ?? '';
                            const catKey =
                              catId === 'yonetici'
                                ? 'catYonetici'
                                : catId === 'cari'
                                  ? 'catCari'
                                  : catId === 'stok'
                                    ? 'catStok'
                                    : catId === 'satis'
                                      ? 'catSatis'
                                      : catId === 'alim'
                                        ? 'catAlim'
                                        : catId === 'kasa'
                                          ? 'catKasa'
                                          : catId === 'muhasebe'
                                            ? 'catMuhasebe'
                                            : catId === 'uretim'
                                              ? 'catUretim'
                                              : catId === 'finans'
                                                ? 'catFinans'
                                                : catId === 'plasiyer'
                                                  ? 'catPlasiyer'
                                                  : catId === 'siparis'
                                                    ? 'catSiparis'
                                                    : '';
                            if (catKey) return t(`dashboard.gallery.${catKey}`);
                            return (
                              catalog.erpGroupDescription(language, group.key, '') ||
                              t('dashboard.gallery.erpQueryCount', { count: group.reports.length })
                            );
                          })()}
                        </CardDescription>
                      </div>
                    </div>
                  </div>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      )}
      </div>

      {visiblePins.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
              <Pin className="w-4 h-4 text-amber-600" />
              {t('dashboard.gallery.pinnedReports')}
            </h3>
            <Badge
              variant="outline"
              className="rounded-sm font-normal border-slate-300 text-slate-700"
            >
              {visiblePins.length}
            </Badge>
          </div>
          <div className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-3">
            {visiblePins.map((pin) => {
              const Icon = pinIcon(pin);
              return (
                <Card
                  key={pin.queryId}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenPin?.(pin)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenPin?.(pin);
                    }
                  }}
                  className="group corp-surface rounded-sm cursor-pointer hover:border-slate-400 transition-colors bg-white shadow-none"
                >
                  <CardHeader className="p-2.5 sm:p-4 sm:pb-3 space-y-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="rounded-sm p-1.5 sm:p-2 bg-slate-100 text-slate-700 shrink-0">
                        <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <CardTitle className="text-[12px] sm:text-sm font-semibold text-slate-900 leading-snug line-clamp-2 flex items-start gap-0.5">
                          <span className="min-w-0 break-words">
                            {catalog.reportName(language, pin.queryId, pin.name)}
                          </span>
                          <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        </CardTitle>
                        <CardDescription className="hidden sm:block text-xs text-slate-500 truncate mt-0.5">
                          {pin.category
                            ? catalog.reportCategoryName(language, pin.category, pin.category)
                            : pin.queryId}
                        </CardDescription>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 rounded-sm text-slate-400 opacity-100 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-slate-700 hover:bg-slate-100"
                        title={t('dashboard.gallery.removePin')}
                        aria-label={t('dashboard.gallery.removePin')}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDashboardPin(pin.queryId);
                          setPins(listDashboardPins());
                          toast.success(t('dashboard.gallery.pinRemoved'));
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
