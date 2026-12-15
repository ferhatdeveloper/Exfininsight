import type { ReactNode } from 'react';
import { CalendarRange, RefreshCw } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { CompanySelector } from '@/app/components/view-builder/CompanySelector';
import { useFirmPeriod } from '@/contexts/FirmPeriodContext';
import { useI18n } from '@/i18n';

interface FirmPeriodBarProps {
  sticky?: boolean;
  compact?: boolean;
  onRefreshData?: () => void;
  refreshing?: boolean;
  /** Tarih aralığı seçicisini göster (varsayılan: true) */
  showDates?: boolean;
  /**
   * Şirket/dönem dropdown’ları — üst header’da zaten varsa false tutun.
   * Canlı Panel / ERP: false (tek kaynak: SupersetTopbar CompanySelector).
   */
  showFirmPeriod?: boolean;
  /** Yenile butonu (varsayılan: true). Üst chrome’da tek Yenile kalsın diye kapatılabilir. */
  showRefresh?: boolean;
  /** Sol taraf: Geri + başlık gibi içerik — tek satır toolbar için */
  leading?: ReactNode;
  /** Yenile’den önce ek aksiyonlar (ör. ERP Raporları) */
  trailing?: ReactNode;
  className?: string;
}

export function FirmPeriodBar({
  sticky = true,
  compact = false,
  onRefreshData,
  refreshing = false,
  showDates = true,
  showFirmPeriod = false,
  showRefresh = true,
  leading,
  trailing,
  className = '',
}: FirmPeriodBarProps) {
  const { tf } = useI18n();
  const {
    dateFrom,
    dateTo,
    loading,
    setDateFrom,
    setDateTo,
    refresh,
  } = useFirmPeriod();

  const handleRefresh = () => {
    void refresh();
    onRefreshData?.();
  };

  const py = compact || leading ? 'py-1.5' : 'py-2';
  const shellClass = [
    sticky ? 'sticky top-0 z-30' : '',
    'corp-header',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const refreshBtn =
    showRefresh ? (
      <Button
        variant="outline"
        size="sm"
        className="h-8 w-8 md:w-auto md:gap-1.5 shrink-0 rounded-sm p-0 md:px-3"
        onClick={handleRefresh}
        disabled={loading || refreshing}
        aria-label={tf('sheets.refresh', 'Yenile')}
        title={tf('sheets.refresh', 'Yenile')}
      >
        <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin' : ''}`} />
        <span className="hidden md:inline">{tf('sheets.refresh', 'Yenile')}</span>
      </Button>
    ) : null;

  if (!showDates && !showFirmPeriod && !leading) {
    return (
      <div className={shellClass}>
        <div
          className={`max-w-[1800px] mx-auto px-3 sm:px-4 md:px-6 ${py} flex items-center justify-end gap-2`}
        >
          {trailing}
          {refreshBtn}
        </div>
      </div>
    );
  }

  return (
    <div className={shellClass}>
      <div
        className={`max-w-[1800px] mx-auto px-3 sm:px-4 md:px-6 ${py} flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-x-3`}
      >
        {leading ? (
          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial sm:mr-1">
            {leading}
          </div>
        ) : null}

        {showFirmPeriod && (
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <CompanySelector />
            {showDates && (
              <div className="hidden sm:block h-5 w-px bg-slate-200 mx-0.5" aria-hidden />
            )}
          </div>
        )}

        {showDates && (
          <>
            {!leading && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 shrink-0">
                <CalendarRange className="w-3.5 h-3.5 text-slate-500" />
                {tf('sheets.date', 'Tarih')}
              </span>
            )}
            {leading && (
              <CalendarRange
                className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block"
                aria-hidden
              />
            )}

            <div className="inline-flex items-center rounded-sm border border-slate-200 bg-white overflow-hidden">
              <Input
                id="exfin-date-from"
                type="date"
                aria-label={tf('sheets.dateFrom', 'Başlangıç tarihi')}
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-8 w-[128px] sm:w-[138px] border-0 bg-transparent rounded-none shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 text-sm px-2"
              />
              <span className="px-1 text-slate-400 text-xs select-none" aria-hidden>
                –
              </span>
              <Input
                id="exfin-date-to"
                type="date"
                aria-label={tf('sheets.dateTo', 'Bitiş tarihi')}
                value={dateTo}
                min={dateFrom}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-8 w-[128px] sm:w-[138px] border-0 bg-transparent rounded-none shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 text-sm px-2"
              />
            </div>
          </>
        )}

        <div
          className={`flex items-center gap-2 shrink-0 ${leading || showDates || showFirmPeriod ? 'ml-auto' : ''}`}
        >
          {trailing}
          {refreshBtn}
        </div>
      </div>
    </div>
  );
}
