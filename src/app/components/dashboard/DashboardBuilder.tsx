/**
 * Dashboard Edit Mode — satır/chart ekle, 12 kolon grid, DnD resize, Preview, Save.
 * Kaynak: ERP query havuzu (logo-*). Mock chart listesi yok.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  BarChart3,
  Eye,
  EyeOff,
  LayoutGrid,
  LineChart,
  PieChart,
  Plus,
  Save,
  Table as TableIcon,
  Trash2,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Badge } from '@/app/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import type { ChartConfig, Dashboard, LayoutItem } from '@/types/dashboard';
import { LOGO_REPORTS } from '@/data/logo-reports';
import { exfinApi } from '@/lib/exfin-api';
import { saveBuilderDashboard } from '@/lib/builder-dashboards';
import { ReportGridLayout } from './ReportGridLayout';
import { ReportChartPanel } from './ReportChartPanel';
import { useFirmPeriodOptional } from '@/contexts/FirmPeriodContext';
import type { ReportGridItem } from '@/lib/report-grid-layout';
import { useI18n } from '@/i18n';

const CHART_COLORS = ['#1e3a8a', '#06b6d4', '#10b981', '#f59e0b', '#0f766e', '#b45309'];

type QueryOption = {
  id: string;
  name: string;
  category: string;
};

type Props = {
  dashboard?: Dashboard | null;
  onSave?: (dashboard: Dashboard) => void | Promise<void>;
  onBack?: () => void;
};

function defaultLayoutForCharts(charts: ChartConfig[]): LayoutItem[] {
  return charts.map((c, idx) => ({
    i: c.id,
    x: (idx % 2) * 6,
    y: Math.floor(idx / 2) * 5,
    w: 6,
    h: 5,
    minW: 3,
    minH: 3,
  }));
}

function chartTypeIcon(type: ChartConfig['type']) {
  switch (type) {
    case 'line':
    case 'area':
      return <LineChart className="w-4 h-4" />;
    case 'pie':
      return <PieChart className="w-4 h-4" />;
    case 'table':
      return <TableIcon className="w-4 h-4" />;
    default:
      return <BarChart3 className="w-4 h-4" />;
  }
}

export function DashboardBuilder({ dashboard, onSave, onBack }: Props = {}) {
  const { language, catalog } = useI18n();
  const firmPeriod = useFirmPeriodOptional();
  const firmNo = firmPeriod?.firmNo || '002';
  const periodCode = firmPeriod?.periodCode || '01';

  const [name, setName] = useState(dashboard?.name || 'New Dashboard');
  const chartTitle = useCallback(
    (chart: ChartConfig) =>
      catalog.widgetTitle(
        language,
        chart.id,
        catalog.templateChartTitle(language, chart.id, chart.title),
      ),
    [catalog, language],
  );
  const [charts, setCharts] = useState<ChartConfig[]>(() => dashboard?.charts || []);
  const [layouts, setLayouts] = useState<LayoutItem[]>(
    () =>
      dashboard?.layouts?.length
        ? dashboard.layouts
        : defaultLayoutForCharts(dashboard?.charts || []),
  );
  /** Hazır / şablon panellerde Edit Mode kapalı varsayılan */
  const [editMode, setEditMode] = useState(() => {
    if (dashboard?.isTemplate) return false;
    if (dashboard?.tags?.includes('prepared') || dashboard?.tags?.includes('live-preset')) {
      return false;
    }
    return true;
  });
  const [showAddChart, setShowAddChart] = useState(false);
  const [queryOptions, setQueryOptions] = useState<QueryOption[]>([]);
  const [queryFilter, setQueryFilter] = useState('');
  const [pickQueryId, setPickQueryId] = useState('');
  const [pickType, setPickType] = useState<ChartConfig['type']>('bar');
  const [pickWidth, setPickWidth] = useState(6);
  const [liveRows, setLiveRows] = useState<Record<string, Record<string, unknown>[]>>({});
  const [loadingIds, setLoadingIds] = useState<Set<string>>(new Set());
  const [dashId] = useState(
    () => dashboard?.id || `dash-${Date.now().toString(36)}`,
  );

  // Havuz sorguları
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const banned = /mbt|logoplus|zeus/i;
      const fromStatic: QueryOption[] = LOGO_REPORTS.filter(
        (r) => r.id && !banned.test(`${r.id} ${r.name} ${r.code || ''}`),
      ).map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category || 'LOGO',
      }));
      try {
        const res = await exfinApi.listQueries();
        const pool = res.success && res.data?.data ? res.data.data : [];
        const mapped: QueryOption[] = pool
          .filter((q) => !banned.test(`${q.id} ${q.name} ${q.code || ''}`))
          .map((q) => ({
            id: q.id,
            name: q.name,
            category: q.category || 'Havuz',
          }));
        const byId = new Map<string, QueryOption>();
        for (const q of [...fromStatic, ...mapped]) {
          if (!byId.has(q.id)) byId.set(q.id, q);
        }
        if (!cancelled) {
          setQueryOptions(
            Array.from(byId.values()).sort((a, b) =>
              a.name.localeCompare(b.name, 'tr'),
            ),
          );
        }
      } catch {
        if (!cancelled) setQueryOptions(fromStatic);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadChartData = useCallback(
    async (chart: ChartConfig) => {
      const qid = chart.apiQueryId;
      if (!qid) return;
      setLoadingIds((prev) => new Set(prev).add(chart.id));
      try {
        const res = await exfinApi.runPoolQuery(qid, {
          firm_no: firmNo,
          period: periodCode,
        });
        const rows =
          res.success && res.data && Array.isArray(res.data.data)
            ? (res.data.data as Record<string, unknown>[])
            : [];
        setLiveRows((prev) => ({ ...prev, [chart.id]: rows }));
        setCharts((prev) =>
          prev.map((c) =>
            c.id === chart.id
              ? {
                  ...c,
                  data: rows.slice(0, 40).map((r, i) => ({
                    name: String(
                      r.DEFINITION_ ?? r.NAME ?? r.CODE ?? r.name ?? `#${i + 1}`,
                    ).slice(0, 24),
                    value: Number(
                      r.BAKIYE ??
                        r.TOPLAM_BORC ??
                        r.AMOUNT ??
                        r.NET_CIRO ??
                        r.TON_ON_HAND ??
                        Object.values(r).find((v) => typeof v === 'number') ??
                        0,
                    ),
                  })),
                }
              : c,
          ),
        );
      } catch {
        setLiveRows((prev) => ({ ...prev, [chart.id]: [] }));
      } finally {
        setLoadingIds((prev) => {
          const next = new Set(prev);
          next.delete(chart.id);
          return next;
        });
      }
    },
    [firmNo, periodCode],
  );

  useEffect(() => {
    for (const c of charts) {
      if (c.apiQueryId && liveRows[c.id] === undefined) {
        void loadChartData(c);
      }
    }
  }, [charts, liveRows, loadChartData]);

  const filteredQueries = useMemo(() => {
    const q = queryFilter.trim().toLowerCase();
    if (!q) return queryOptions.slice(0, 80);
    return queryOptions
      .filter(
        (o) =>
          o.name.toLowerCase().includes(q) ||
          o.id.toLowerCase().includes(q) ||
          o.category.toLowerCase().includes(q),
      )
      .slice(0, 80);
  }, [queryOptions, queryFilter]);

  const handleAddChart = () => {
    if (!pickQueryId) {
      toast.error('Bir ERP sorgusu seçin');
      return;
    }
    const opt = queryOptions.find((o) => o.id === pickQueryId);
    const id = `chart-${Date.now().toString(36)}`;
    const w = Math.min(12, Math.max(3, pickWidth));
    const newChart: ChartConfig = {
      id,
      type: pickType,
      title: opt?.name || pickQueryId,
      dataSource: 'LOGO ERP',
      query: pickQueryId,
      apiQueryId: pickQueryId,
      color: CHART_COLORS[charts.length % CHART_COLORS.length],
      data: [],
    };
    const maxY = layouts.reduce((m, l) => Math.max(m, l.y + l.h), 0);
    const newLayout: LayoutItem = {
      i: id,
      x: 0,
      y: maxY,
      w,
      h: pickType === 'kpi' ? 2 : 5,
      minW: 3,
      minH: pickType === 'kpi' ? 2 : 3,
    };
    setCharts((prev) => [...prev, newChart]);
    setLayouts((prev) => [...prev, newLayout]);
    setShowAddChart(false);
    setPickQueryId('');
    toast.success(`Chart eklendi · ${newChart.title}`);
    void loadChartData(newChart);
  };

  const handleRemoveChart = (chartId: string) => {
    setCharts((prev) => prev.filter((c) => c.id !== chartId));
    setLayouts((prev) => prev.filter((l) => l.i !== chartId));
    setLiveRows((prev) => {
      const next = { ...prev };
      delete next[chartId];
      return next;
    });
    toast.success('Chart kaldırıldı');
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Dashboard adı gerekli');
      return;
    }
    // Layout’u ReportGrid localStorage’dan da çek
    let nextLayouts = layouts;
    try {
      const raw = localStorage.getItem(`exfin_report_grid_v1:builder-${dashId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as LayoutItem[];
        if (Array.isArray(parsed) && parsed.length) nextLayouts = parsed;
      }
    } catch {
      /* ignore */
    }

    const payload: Dashboard = {
      id: dashId,
      name: name.trim(),
      description: dashboard?.description || 'Kullanıcı dashboard’ı',
      category: dashboard?.category || 'custom',
      dataSource: 'LOGO',
      charts,
      layouts: nextLayouts,
      createdAt: dashboard?.createdAt || new Date(),
      updatedAt: new Date(),
      isFavorite: dashboard?.isFavorite || false,
      isTemplate: false,
      tags: ['builder'],
    };

    const saved = saveBuilderDashboard(payload);
    try {
      await onSave?.(saved);
      toast.success('Dashboard kaydedildi');
      onBack?.();
    } catch (e) {
      console.error(e);
      toast.success('Yerel olarak kaydedildi — kayıtlı panellerde görünür');
      onBack?.();
    }
  };

  const gridDefaults: ReportGridItem[] = useMemo(() => {
    if (layouts.length) {
      return layouts.map((l) => ({
        i: l.i,
        x: l.x,
        y: l.y,
        w: l.w,
        h: l.h,
        minW: l.minW ?? 3,
        minH: l.minH ?? 3,
      }));
    }
    return defaultLayoutForCharts(charts);
  }, [layouts, charts]);

  const panels = charts.map((chart) => ({
    id: chart.id,
    title: chartTitle(chart),
    subtitle: chart.apiQueryId
      ? `${chart.apiQueryId} · ${chart.type}`
      : chart.type,
    actions: editMode ? (
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-red-600"
        onClick={() => handleRemoveChart(chart.id)}
        title="Kaldır"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </Button>
    ) : null,
    children: (
      <div className="h-full min-h-[140px] p-2">
        {loadingIds.has(chart.id) && !(liveRows[chart.id]?.length) ? (
          <p className="text-sm text-slate-400 text-center py-10">Yükleniyor…</p>
        ) : (
          <ReportChartPanel
            rows={(liveRows[chart.id] || []) as Record<string, unknown>[]}
            queryId={chart.apiQueryId}
            loading={loadingIds.has(chart.id)}
            height={Math.max(160, (gridDefaults.find((g) => g.i === chart.id)?.h || 5) * 36)}
            emptyLabel="Veri yok — sorgu/firma kontrol edin"
          />
        )}
      </div>
    ),
  }));

  return (
    <div className="h-full min-h-0 flex flex-col bg-slate-50">
      <div className="bg-white border-b px-4 sm:px-6 py-3 shrink-0">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            {onBack ? (
              <Button variant="ghost" size="sm" className="h-8" onClick={onBack}>
                <ArrowLeft className="w-4 h-4 mr-1" />
                Geri
              </Button>
            ) : null}
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="font-semibold text-base border-none shadow-none focus-visible:ring-0 w-48 sm:w-64"
              placeholder="Dashboard Name"
              disabled={!editMode}
            />
            <Badge variant={editMode ? 'default' : 'secondary'}>
              {editMode ? 'Edit Mode' : 'Preview'}
            </Badge>
            <Badge variant="outline" className="font-mono text-[10px]">
              {firmNo}/{periodCode}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            {editMode ? (
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => setShowAddChart(true)}
              >
                <Plus className="w-4 h-4 mr-1" />
                Add Chart
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setEditMode((v) => !v)}
            >
              {editMode ? (
                <Eye className="w-4 h-4 mr-1" />
              ) : (
                <EyeOff className="w-4 h-4 mr-1" />
              )}
              {editMode ? 'Preview' : 'Edit'}
            </Button>
            <Button size="sm" className="h-8" onClick={() => void handleSave()}>
              <Save className="w-4 h-4 mr-1" />
              Save
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-4">
        {charts.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-[320px] text-center">
            <LayoutGrid className="w-14 h-14 text-slate-300 mb-3" />
            <h3 className="text-lg font-semibold text-slate-800 mb-1">Chart yok</h3>
            <p className="text-sm text-slate-500 mb-4 max-w-sm">
              ERP sorgusu seçerek grafik ekleyin. Widget’ları sürükleyip
              yeniden boyutlandırabilirsiniz.
            </p>
            {editMode ? (
              <Button onClick={() => setShowAddChart(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Add Chart
              </Button>
            ) : null}
          </div>
        ) : (
          <ReportGridLayout
            storageKey={`builder-${dashId}`}
            defaults={gridDefaults}
            panels={panels}
            rowHeight={48}
            compact
            editMode={editMode}
            showReset={editMode}
            disableDragBelow={640}
          />
        )}
      </div>

      <Dialog open={showAddChart} onOpenChange={setShowAddChart}>
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Add Chart</DialogTitle>
            <DialogDescription>
              ERP / API sorgusu seçin · 12 kolon grid genişliği
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 flex-1 min-h-0 overflow-hidden flex flex-col">
            <div>
              <Label>Ara</Label>
              <Input
                className="mt-1"
                placeholder="logo-002, cari, stok…"
                value={queryFilter}
                onChange={(e) => setQueryFilter(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Grafik tipi</Label>
                <Select
                  value={pickType}
                  onValueChange={(v) => setPickType(v as ChartConfig['type'])}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bar">Bar</SelectItem>
                    <SelectItem value="line">Line</SelectItem>
                    <SelectItem value="pie">Pie</SelectItem>
                    <SelectItem value="area">Area</SelectItem>
                    <SelectItem value="kpi">KPI</SelectItem>
                    <SelectItem value="table">Tablo</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Genişlik (kolon)</Label>
                <Select
                  value={String(pickWidth)}
                  onValueChange={(v) => setPickWidth(parseInt(v, 10))}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3">3 (1/4)</SelectItem>
                    <SelectItem value="4">4 (1/3)</SelectItem>
                    <SelectItem value="6">6 (1/2)</SelectItem>
                    <SelectItem value="8">8 (2/3)</SelectItem>
                    <SelectItem value="12">12 (Full)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex-1 min-h-[200px] overflow-y-auto border rounded-md divide-y">
              {filteredQueries.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">Sorgu bulunamadı</p>
              ) : (
                filteredQueries.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={[
                      'w-full text-left px-3 py-2.5 text-sm hover:bg-slate-50 transition-colors',
                      pickQueryId === q.id ? 'bg-slate-100 ring-1 ring-inset ring-slate-300' : '',
                    ].join(' ')}
                    onClick={() => setPickQueryId(q.id)}
                  >
                    <div className="flex items-center gap-2">
                      {chartTypeIcon(pickType)}
                      <div className="min-w-0">
                        <div className="font-medium truncate">{q.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {q.id} · {q.category}
                        </div>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddChart(false)}>
              İptal
            </Button>
            <Button onClick={handleAddChart} disabled={!pickQueryId}>
              <Plus className="w-4 h-4 mr-1" />
              Ekle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
