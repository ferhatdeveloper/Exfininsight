/**
 * Ortak sürükle-bırak + resize grid — tüm rapor yüzeyleri için.
 * react-grid-layout v2 + localStorage kalıcılığı.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { GridLayout, useContainerWidth, type Layout, type LayoutItem } from 'react-grid-layout';
import { GripVertical, RotateCcw } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  loadReportGridLayout,
  resetReportGridLayout,
  saveReportGridLayout,
  type ReportGridItem,
} from '@/lib/report-grid-layout';
import 'react-grid-layout/css/styles.css';

export type ReportGridPanel = {
  id: string;
  title?: string;
  subtitle?: string;
  /** Panel gövdesi — yükseklik %100 doldurmalı */
  children: ReactNode;
  /** Üst sağ aksiyonlar (sil, pin vb.) */
  actions?: ReactNode;
  className?: string;
};

type Props = {
  /** localStorage anahtarı (rapor/dashboard id) */
  storageKey: string;
  defaults: ReportGridItem[];
  panels: ReportGridPanel[];
  /** Satır yüksekliği px (varsayılan 48) */
  rowHeight?: number;
  cols?: number;
  className?: string;
  /** Mobilde DnD kapat (varsayılan: true <768px) */
  disableDragBelow?: number;
  /** Üstte “düzeni sıfırla” göster (yalnızca editMode açıkken) */
  showReset?: boolean;
  compact?: boolean;
  /**
   * true → sürükle, resize, sıfırla görünür/çalışır.
   * false (varsayılan) → temiz izleme; tutamaç ve köşeler gizli.
   * Dashboard oluşturma / builder’da true geçin.
   */
  editMode?: boolean;
};

export function ReportGridPanelChrome({
  title,
  subtitle,
  actions,
  children,
  className = '',
  dragDisabled,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  dragDisabled?: boolean;
}) {
  return (
    <div
      className={[
        'flex h-full min-h-0 flex-col overflow-hidden bg-white border border-slate-200 corp-surface rounded-sm shadow-none',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {(title || actions) && (
        <div className="flex items-center gap-1.5 shrink-0 px-2 py-1.5 border-b border-slate-100 bg-slate-50/80">
          {!dragDisabled ? (
            <div
              className="drag-handle cursor-grab active:cursor-grabbing hover:bg-slate-200/80 p-1 rounded-sm shrink-0"
              title="Sürükleyerek taşı"
            >
              <GripVertical className="w-3.5 h-3.5 text-slate-400" />
            </div>
          ) : null}
          <div className="flex-1 min-w-0">
            {title ? (
              <div className="text-[12px] font-semibold text-slate-800 truncate">{title}</div>
            ) : null}
            {subtitle ? (
              <div className="hidden sm:block text-[10px] text-slate-500 truncate">{subtitle}</div>
            ) : null}
          </div>
          {actions ? <div className="flex items-center gap-1 shrink-0">{actions}</div> : null}
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-auto overflow-x-hidden">{children}</div>
    </div>
  );
}

export function ReportGridLayout({
  storageKey,
  defaults,
  panels,
  rowHeight = 48,
  cols = 12,
  className = '',
  disableDragBelow = 768,
  showReset = true,
  compact = false,
  editMode = false,
}: Props) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const [layout, setLayout] = useState<ReportGridItem[]>(() =>
    loadReportGridLayout(storageKey, defaults),
  );
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    setLayout(loadReportGridLayout(storageKey, defaults));
  }, [storageKey]); // defaults sabit referans beklenir

  useEffect(() => {
    const check = () => setNarrow(window.innerWidth < disableDragBelow);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [disableDragBelow]);

  const layoutEditable = editMode && !narrow;

  const onLayoutChange = useCallback(
    (next: Layout) => {
      if (!editMode) return;
      const items = next.map((item: LayoutItem) => ({
        i: item.i,
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h,
        minW: item.minW,
        minH: item.minH,
        maxW: item.maxW,
        maxH: item.maxH,
        static: item.static,
      }));
      setLayout(items);
      saveReportGridLayout(storageKey, items);
    },
    [storageKey, editMode],
  );

  const handleReset = () => {
    resetReportGridLayout(storageKey);
    setLayout(defaults);
  };

  const panelMap = useMemo(() => {
    const m = new Map<string, ReportGridPanel>();
    for (const p of panels) m.set(p.id, p);
    return m;
  }, [panels]);

  // Dar ekranda dikey stack — KPI her zaman yeterli yükseklik (tam değer görünsün)
  const effectiveLayout = useMemo(() => {
    if (!narrow) return layout;
    let y = 0;
    return layout.map((item) => {
      let h = item.h;
      if (item.i === 'kpi') h = Math.max(item.h, 4);
      else if (item.i === 'chart') h = Math.min(Math.max(item.h, 5), 7);
      else if (item.i === 'table') h = Math.max(item.h, 8);
      const next = { ...item, x: 0, y, w: cols, h, static: true as const };
      y += h;
      return next;
    });
  }, [narrow, layout, cols]);

  const margin: [number, number] = narrow || compact ? [6, 6] : [10, 10];
  const effectiveRowHeight = narrow ? 44 : rowHeight;

  return (
    <div className={['w-full', className].filter(Boolean).join(' ')}>
      {showReset && layoutEditable ? (
        <div className="flex justify-end mb-1.5 px-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-[11px] text-slate-500 hover:text-slate-800"
            onClick={handleReset}
            title="Widget düzenini varsayılana sıfırla"
          >
            <RotateCcw className="w-3 h-3" />
            Düzeni sıfırla
          </Button>
        </div>
      ) : null}

      <div ref={containerRef} className="w-full">
        {mounted && width > 0 ? (
          <GridLayout
            className={['layout', layoutEditable ? 'rgl-edit-mode' : 'rgl-view-only']
              .filter(Boolean)
              .join(' ')}
            width={width}
            layout={effectiveLayout}
            onLayoutChange={onLayoutChange}
            autoSize
            gridConfig={{
              cols,
              rowHeight: effectiveRowHeight,
              margin,
              containerPadding: [0, 0],
            }}
            dragConfig={{
              enabled: layoutEditable,
              handle: '.drag-handle',
              cancel: 'input,textarea,button,a,select,[data-no-drag]',
            }}
            resizeConfig={{
              enabled: layoutEditable,
              handles: ['se', 'sw', 'ne', 'nw', 'e', 's'],
            }}
          >
            {effectiveLayout.map((item) => {
              const panel = panelMap.get(item.i);
              if (!panel) {
                return <div key={item.i} />;
              }
              return (
                <div key={item.i} className="h-full">
                  <ReportGridPanelChrome
                    title={panel.title}
                    subtitle={panel.subtitle}
                    actions={layoutEditable ? panel.actions : null}
                    className={panel.className}
                    dragDisabled={!layoutEditable}
                  >
                    {panel.children}
                  </ReportGridPanelChrome>
                </div>
              );
            })}
          </GridLayout>
        ) : (
          <div className="h-40 flex items-center justify-center text-xs text-slate-400">
            Düzen yükleniyor…
          </div>
        )}
      </div>
    </div>
  );
}
