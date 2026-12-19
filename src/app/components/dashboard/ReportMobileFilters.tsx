/**
 * Rapor filtre paneli — masaüstü yan şerit, mobil sağdan slide-over drawer.
 * <md: Filtre butonu → drawer (listeler + Ara panelleri + Uygula/Temizle).
 * ≥md: mevcut aside.
 */

import type { ReactNode } from 'react';
import { Eraser, Filter, X } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/app/components/ui/sheet';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Seçili filtre sayısı (badge) */
  activeCount?: number;
  title?: string;
  children: ReactNode;
  /** Masaüstü aside genişliği */
  asideClassName?: string;
  /** Mobil tetikleyici ekstra sınıf */
  triggerClassName?: string;
  /** Drawer altındaki Temizle */
  onClear?: () => void;
  clearDisabled?: boolean;
  applyLabel?: string;
  clearLabel?: string;
};

export function ReportMobileFilterTrigger({
  activeCount = 0,
  onClick,
  className = '',
  label = 'Filtre',
}: {
  activeCount?: number;
  onClick: () => void;
  className?: string;
  label?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={[
        'md:hidden h-7 gap-1 text-[11px] rounded-sm shadow-none shrink-0',
        className,
      ].join(' ')}
      onClick={onClick}
      aria-label={label}
    >
      <Filter className="w-3.5 h-3.5" />
      {label}
      {activeCount > 0 ? (
        <span className="inline-flex min-w-[1.25rem] h-5 items-center justify-center rounded-sm bg-teal-800 px-1 text-[10px] font-semibold text-white">
          {activeCount}
        </span>
      ) : null}
    </Button>
  );
}

/** Masaüstü yan panel + mobil sağ drawer — children her ikisinde aynı */
export function ReportFilterChrome({
  open,
  onOpenChange,
  activeCount = 0,
  title = 'Filtre',
  children,
  asideClassName = '',
  onClear,
  clearDisabled,
  applyLabel = 'Uygula',
  clearLabel = 'Temizle',
}: Props) {
  const clearIsDisabled = clearDisabled ?? activeCount === 0;

  return (
    <>
      {/* Masaüstü: sabit yan şerit (≥md) */}
      <aside
        className={[
          'hidden md:flex w-[340px] xl:w-[360px] min-w-[300px] max-w-[42vw] shrink-0 border-l border-slate-200 flex-col min-h-0 bg-white overflow-hidden',
          asideClassName,
        ].join(' ')}
      >
        {children}
      </aside>

      {/* Mobil: sağdan slide-over */}
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="md:hidden flex h-full w-[min(92vw,22rem)] max-w-sm flex-col p-0 gap-0 border-slate-200 [&>button]:hidden"
        >
          <SheetHeader className="corp-header flex-row items-center justify-between gap-2 px-3 py-2.5 space-y-0 border-b border-slate-200 shrink-0">
            <SheetTitle className="text-[13px] font-semibold text-slate-900">
              {title}
              {activeCount > 0 ? (
                <span className="ml-1.5 font-normal text-slate-500">({activeCount})</span>
              ) : null}
            </SheetTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => onOpenChange(false)}
              aria-label="Kapat"
            >
              <X className="w-4 h-4" />
            </Button>
          </SheetHeader>
          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col overscroll-contain">
            {children}
          </div>
          <div className="shrink-0 border-t border-slate-200 px-3 py-2.5 safe-pb bg-white flex gap-2">
            {onClear ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 flex-1 rounded-sm text-sm gap-1.5"
                disabled={clearIsDisabled}
                onClick={() => {
                  onClear();
                }}
              >
                <Eraser className="w-3.5 h-3.5" />
                {clearLabel}
              </Button>
            ) : null}
            <Button
              type="button"
              className="h-10 flex-1 rounded-sm text-sm"
              onClick={() => onOpenChange(false)}
            >
              {applyLabel}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export default ReportFilterChrome;
