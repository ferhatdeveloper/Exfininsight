/**
 * Rapor filtre paneli — masaüstünde yan şerit, mobilde Sheet drawer.
 * Daraltma yok: liste her zaman kaydırılabilir.
 */

import type { ReactNode } from 'react';
import { Filter, X } from 'lucide-react';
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
};

export function ReportMobileFilterTrigger({
  activeCount = 0,
  onClick,
  className = '',
}: {
  activeCount?: number;
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className={[
        'lg:hidden h-8 gap-1.5 text-xs rounded-sm shadow-none shrink-0',
        className,
      ].join(' ')}
      onClick={onClick}
    >
      <Filter className="w-3.5 h-3.5" />
      Filtreler
      {activeCount > 0 ? (
        <span className="inline-flex min-w-[1.25rem] h-5 items-center justify-center rounded-sm bg-teal-800 px-1 text-[10px] font-semibold text-white">
          {activeCount}
        </span>
      ) : null}
    </Button>
  );
}

/** Masaüstü yan panel + mobil Sheet — children her ikisinde aynı */
export function ReportFilterChrome({
  open,
  onOpenChange,
  activeCount = 0,
  title = 'Filtreler',
  children,
  asideClassName = '',
}: Props) {
  return (
    <>
      {/* Masaüstü: sabit yan şerit */}
      <aside
        className={[
          'hidden lg:flex w-[340px] xl:w-[360px] min-w-[300px] max-w-[42vw] shrink-0 border-l border-slate-200 flex-col min-h-0 bg-white overflow-hidden',
          asideClassName,
        ].join(' ')}
      >
        {children}
      </aside>

      {/* Mobil: alttan / yandan drawer */}
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="lg:hidden flex h-[88dvh] max-h-[88dvh] flex-col p-0 gap-0 rounded-t-lg border-slate-200 [&>button]:hidden"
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
          <div className="shrink-0 border-t border-slate-200 px-3 py-2.5 safe-pb bg-white">
            <Button
              type="button"
              className="w-full h-10 rounded-sm text-sm"
              onClick={() => onOpenChange(false)}
            >
              Uygula / Kapat
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

export default ReportFilterChrome;
