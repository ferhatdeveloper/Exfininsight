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
  type DashboardPin,
} from '@/lib/dashboard-pins';
import { removeDashboardPinWithUndo } from '@/lib/remove-with-undo';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/app/components/ui/alert-dialog';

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

const CARD_LIFT =
  'transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-[0_6px_16px_rgba(15,23,42,0.08)]';

type ThumbTone = { thumb: string; accentHex: string };

function groupThumbTone(group: ErpDashboardGroup): ThumbTone {
  if (group.isExecutive) return { thumb: 'bg-[#1e3a8a]', accentHex: '#1d4ed8' };
  if (group.isAccounting) return { thumb: 'bg-[#1e293b]', accentHex: '#475569' };
  if (group.isAnaliz) return { thumb: 'bg-[#115e59]', accentHex: '#0f766e' };
  if (group.isCustom) return { thumb: 'bg-[#78350f]', accentHex: '#b45309' };
  const key = (group.key || group.name || '').toLowerCase();
  if (key.includes('stok')) return { thumb: 'bg-[#115e59]', accentHex: '#0f766e' };
  if (key.includes('kasa') || key.includes('banka') || key.includes('finans'))
    return { thumb: 'bg-[#064e3b]', accentHex: '#047857' };
  if (key.includes('cari')) return { thumb: 'bg-[#7f1d1d]', accentHex: '#be123c' };
  if (key.includes('satış') || key.includes('satis') || key.includes('sipariş') || key.includes('siparis'))
    return { thumb: 'bg-[#1e3a8a]', accentHex: '#1d4ed8' };
  if (key.includes('alım') || key.includes('alim') || key.includes('satın') || key.includes('satin'))
    return { thumb: 'bg-[#78350f]', accentHex: '#b45309' };
  return { thumb: 'bg-[#1e3a8a]', accentHex: '#1e40af' };
}

function pinThumbTone(pin: DashboardPin): ThumbTone {
  const lower = (pin.category || '').toLowerCase();
  if (lower.includes('muhasebe') || lower.includes('mizan'))
    return { thumb: 'bg-[#1e293b]', accentHex: '#475569' };
  if (lower.includes('analiz')) return { thumb: 'bg-[#115e59]', accentHex: '#0f766e' };
  if (lower.includes('yönetici') || lower.includes('yonetici'))
    return { thumb: 'bg-[#1e3a8a]', accentHex: '#1d4ed8' };
  if (lower.includes('stok')) return { thumb: 'bg-[#115e59]', accentHex: '#0f766e' };
  if (lower.includes('cari')) return { thumb: 'bg-[#7f1d1d]', accentHex: '#be123c' };
  if (lower.includes('kasa') || lower.includes('banka'))
    return { thumb: 'bg-[#064e3b]', accentHex: '#047857' };
  if (lower.includes('satış') || lower.includes('satis'))
    return { thumb: 'bg-[#1e3a8a]', accentHex: '#1d4ed8' };
  return { thumb: 'bg-[#1e3a8a]', accentHex: '#1e40af' };
}

function GalleryThumb({
  tone,
  Icon,
  initials,
}: {
  tone: ThumbTone;
  Icon: LucideIcon;
  initials: string;
}) {
  return (
    <div className={`relative h-[64px] sm:h-[72px] w-full overflow-hidden ${tone.thumb}`}>
      <div
        className="absolute inset-0 opacity-50"
        style={{
          backgroundImage: `linear-gradient(135deg, ${tone.accentHex} 0%, transparent 50%)`,
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.12]"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(255,255,255,.4) 1px, transparent 1px), linear-gradient(rgba(255,255,255,.28) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
        }}
      />
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-white/20" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-2 pb-1.5 pt-3 bg-gradient-to-t from-black/30 to-transparent">
        <span className="inline-flex items-center h-5 px-1.5 rounded-[2px] bg-white/15 text-[10px] font-bold tracking-[0.1em] text-white tabular-nums">
          {initials}
        </span>
        <Icon className="w-4 h-4 text-white/75 shrink-0 mb-0.5" strokeWidth={1.75} />
      </div>
    </div>
  );
}

interface ErpReportsGallerySectionProps {
  onOpenGroup: (group: ErpDashboardGroup) => void;
  onOpenPin?: (pin: DashboardPin) => void;
  onBrowseAllReports?: () => void;
  /** Sol rail kategori id (LOGO_CATEGORIES.id veya özel grup id) */
  focusCategoryId?: string | null;
  /** Üst hızlı filtre butonlarını gizle (rail zaten kategori seçiyor) */
  hideQuickFilters?: boolean;
  /** Gallery’den gelen hazır gruplar — tekrar fetch etmeyi atlar */
  groupsOverride?: ErpDashboardGroup[];
}

function matchFocusGroup(
  groups: ErpDashboardGroup[],
  focusCategoryId: string | null | undefined,
): ErpDashboardGroup[] {
  if (!focusCategoryId) return groups;
  const cat = LOGO_CATEGORIES.find((c) => c.id === focusCategoryId || c.name === focusCategoryId);
  if (cat) {
    const hit = groups.filter(
      (g) =>
        g.key === cat.name ||
        g.name === cat.name ||
        (cat.id === 'yonetici' && g.isExecutive) ||
        (cat.id === 'muhasebe' && g.isAccounting),
    );
    if (hit.length) return hit;
  }
  const byKey = groups.filter(
    (g) =>
      g.key === focusCategoryId ||
      g.name === focusCategoryId ||
      (focusCategoryId === '__yonetici__' && g.isExecutive) ||
      (focusCategoryId === '__muhasebe_std__' && g.isAccounting) ||
      (focusCategoryId === '__analiz__' && g.isAnaliz) ||
      (focusCategoryId === '__ozellestirilmis__' && g.isCustom),
  );
  return byKey.length ? byKey : groups;
}

export function ErpReportsGallerySection({
  onOpenGroup,
  onOpenPin,
  onBrowseAllReports,
  focusCategoryId = null,
  hideQuickFilters = false,
  groupsOverride,
}: ErpReportsGallerySectionProps) {
  const { language, catalog, t } = useI18n();
  const { country } = useTenantCountry();
  const [poolReports, setPoolReports] = useState<LOGOReport[]>([]);
  const [loading, setLoading] = useState(!groupsOverride);
  const [pins, setPins] = useState<DashboardPin[]>(() => listDashboardPins());
  const [pendingRemovePin, setPendingRemovePin] = useState<DashboardPin | null>(null);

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
    if (groupsOverride) {
      setLoading(false);
      return;
    }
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
  }, [groupsOverride]);

  const groupsAll = useMemo(() => {
    if (groupsOverride) return groupsOverride;
    const perms = getCachedReportPermissions();
    const allowed = filterReportsByPermissions(poolReports, perms);
    const merged = mergeLogoReports(allowed);
    return erpGroupsForGallery(buildErpDashboardGroups(merged));
  }, [poolReports, country, groupsOverride]);

  const groups = useMemo(
    () => matchFocusGroup(groupsAll, focusCategoryId),
    [groupsAll, focusCategoryId],
  );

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
    <div className="space-y-3 mb-3">
      <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="min-w-0">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500 flex items-center gap-1.5">
            <FileText className="w-3 h-3 text-slate-500" />
            ERP raporları
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">
            Kategoriye tıklayın — canlı panel açılır
          </p>
        </div>
        {!hideQuickFilters ? (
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
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-sm"
                onClick={onBrowseAllReports}
              >
                {t('dashboard.gallery.filterAll')}
              </Button>
            ) : null}
          </div>
        ) : onBrowseAllReports ? (
          <Button
            variant="outline"
            size="sm"
            className="h-8 rounded-sm"
            onClick={onBrowseAllReports}
          >
            {t('dashboard.gallery.filterAll')}
          </Button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500 py-6">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t('dashboard.gallery.loadingPool')}
        </div>
      ) : (
        <div className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-2.5">
          {groups.map((group) => {
            const Icon = groupIcon(group);
            const title = catalog.erpGroupName(language, group.key, group.name);
            const tone = groupThumbTone(group);
            const initials = (
              title.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9]/g, '').slice(0, 2) || 'RP'
            ).toUpperCase();
            const meta = (() => {
              if (group.isExecutive) return t('dashboard.gallery.descExecutive');
              if (group.isAccounting) return t('dashboard.gallery.descAccounting');
              if (group.isAnaliz) return t('dashboard.gallery.descAnaliz');
              if (group.isCustom) return t('dashboard.gallery.descCustom');
              const catId =
                LOGO_CATEGORIES.find((c) => c.name === group.key || c.id === group.key)?.id ?? '';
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
            })();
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
                className={`group corp-surface rounded-[2px] cursor-pointer bg-white shadow-none overflow-hidden p-0 gap-0 py-0 ${CARD_LIFT}`}
              >
                <GalleryThumb tone={tone} Icon={Icon} initials={initials} />
                <CardHeader className="!p-2 space-y-0 !gap-0 border-t border-slate-100">
                  <CardTitle className="text-[12px] font-semibold text-slate-900 leading-snug line-clamp-2 tracking-tight flex items-start gap-1">
                    <span className="min-w-0 break-words flex-1">{title}</span>
                    <ChevronRight className="w-3 h-3 text-slate-400 shrink-0 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </CardTitle>
                  <div className="mt-1 flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      {group.reports.length} rapor
                    </span>
                    <CardDescription className="hidden sm:block text-[10px] text-slate-400 truncate min-w-0 m-0">
                      {meta}
                    </CardDescription>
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
          <div className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-2.5">
            {visiblePins.map((pin) => {
              const Icon = pinIcon(pin);
              const title = catalog.reportName(language, pin.queryId, pin.name);
              const tone = pinThumbTone(pin);
              const initials = (
                title.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü0-9]/g, '').slice(0, 2) || 'RP'
              ).toUpperCase();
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
                  className={`group corp-surface rounded-[2px] cursor-pointer bg-white shadow-none overflow-hidden p-0 gap-0 py-0 relative ${CARD_LIFT}`}
                >
                  <div className="absolute top-1.5 right-1.5 z-10">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 rounded-sm bg-white/90 text-slate-400 shadow-sm opacity-90 group-hover:opacity-100 hover:text-slate-700 hover:bg-white"
                      title={t('dashboard.gallery.removePin')}
                      aria-label={t('dashboard.gallery.removePin')}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPendingRemovePin(pin);
                      }}
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                  <GalleryThumb tone={tone} Icon={Icon} initials={initials} />
                  <CardHeader className="!p-2 space-y-0 !gap-0 border-t border-slate-100">
                    <CardTitle className="text-[12px] font-semibold text-slate-900 leading-snug line-clamp-2 tracking-tight">
                      {title}
                    </CardTitle>
                    <CardDescription className="text-[10px] text-slate-500 truncate mt-1 m-0">
                      {pin.category
                        ? catalog.reportCategoryName(language, pin.category, pin.category)
                        : pin.queryId}
                    </CardDescription>
                  </CardHeader>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}

      <AlertDialog
        open={pendingRemovePin != null}
        onOpenChange={(open) => {
          if (!open) setPendingRemovePin(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('dashboard.gallery.removeConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('dashboard.gallery.removeConfirmDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!pendingRemovePin) return;
                removeDashboardPinWithUndo(
                  pendingRemovePin,
                  {
                    removed: t('dashboard.gallery.removed'),
                    undo: t('common.undo'),
                  },
                  () => setPins(listDashboardPins()),
                );
                setPendingRemovePin(null);
              }}
            >
              {t('dashboard.gallery.confirmRemove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
