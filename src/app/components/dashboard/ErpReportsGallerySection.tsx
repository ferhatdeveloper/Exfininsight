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
    const merged = mergeLogoReports(poolReports);
    return erpGroupsForGallery(buildErpDashboardGroups(merged));
  }, [poolReports]);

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
          <p className="text-xs text-slate-500 mt-0.5">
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
              Yönetici
            </Button>
          ) : null}
          {accountingGroup ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 rounded-sm border-slate-300 text-slate-700"
              onClick={() => onOpenGroup(accountingGroup)}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Muhasebe
            </Button>
          ) : null}
          {analizGroup ? (
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 rounded-sm border-slate-300 text-slate-700"
              onClick={() => onOpenGroup(analizGroup)}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Analiz
            </Button>
          ) : null}
          {onBrowseAllReports ? (
            <Button variant="outline" size="sm" className="h-8 rounded-sm" onClick={onBrowseAllReports}>
              Tümü
            </Button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500 py-6">
          <Loader2 className="w-4 h-4 animate-spin" />
          Havuz sorguları yükleniyor…
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {groups.map((group) => {
            const Icon = groupIcon(group);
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
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="rounded-sm p-2 bg-slate-100 text-slate-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <Badge
                      variant="outline"
                      className="rounded-sm font-normal border-slate-300 text-slate-700"
                    >
                      {group.reports.length}
                    </Badge>
                  </div>
                  <CardTitle className="text-sm mt-3 flex items-center gap-1 font-semibold text-slate-900">
                    {group.name}
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </CardTitle>
                  <CardDescription className="text-xs line-clamp-2 text-slate-500">
                    {group.isExecutive
                      ? 'KPI · trend · top cari · alacak · stok'
                      : group.isAccounting
                        ? 'Mizan · bilanço · gelir tablosu · kasa/çek'
                        : group.isAnaliz
                          ? 'En çok satılan · hareketsiz · tahsilat · genel analiz'
                          : group.isCustom
                            ? 'Saha SQL · canlı widget paneli'
                            : group.description || `${group.reports.length} ERP sorgusu`}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      )}
      </div>

      {pins.length > 0 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
              <Pin className="w-4 h-4 text-amber-600" />
              Panele eklenen raporlar
            </h3>
            <Badge
              variant="outline"
              className="rounded-sm font-normal border-slate-300 text-slate-700"
            >
              {pins.length}
            </Badge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {pins.map((pin) => {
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
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="rounded-sm p-2 bg-slate-100 text-slate-700">
                        <Icon className="h-5 w-5" />
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 rounded-sm text-slate-400 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-slate-700 hover:bg-slate-100"
                        title="Kaldır"
                        aria-label="Pin kaldır"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDashboardPin(pin.queryId);
                          setPins(listDashboardPins());
                          toast.success('Pin kaldırıldı');
                        }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                    <CardTitle className="text-sm mt-3 flex items-center gap-1 font-semibold text-slate-900">
                      <span className="truncate">{pin.name}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </CardTitle>
                    <CardDescription className="text-xs line-clamp-2 text-slate-500">
                      {pin.category || pin.queryId}
                    </CardDescription>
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
