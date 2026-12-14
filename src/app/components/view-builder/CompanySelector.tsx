import { Building2, CalendarRange, Check, Loader2 } from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import { useFirmPeriod } from '@/contexts/FirmPeriodContext';

interface CompanySelectorProps {
  onCompanyChange?: (company: {
    id: number;
    name: string;
    code?: string;
    logo_nr?: number;
  }) => void;
  className?: string;
}

/**
 * Global şirket + dönem seçici (FirmPeriodContext).
 * Üst header tek kaynak — panelde tekrarlanmaz.
 */
export function CompanySelector({ onCompanyChange, className }: CompanySelectorProps) {
  const {
    companies,
    periods,
    company,
    period,
    firmNo,
    periodCode,
    loading,
    setCompanyById,
    setPeriodById,
  } = useFirmPeriod();

  return (
    <div className={`flex items-center gap-1 sm:gap-1.5 min-w-0 ${className || ''}`}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="gap-1.5 sm:gap-2 min-w-0 max-w-[42vw] sm:min-w-[140px] sm:max-w-[220px] justify-start h-9 sm:h-9 px-2 sm:px-3 touch-manipulation"
            disabled={companies.length === 0}
          >
            {loading && companies.length === 0 ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
            ) : (
              <Building2 className="w-4 h-4 text-primary shrink-0" />
            )}
            <span className="flex-1 text-left truncate text-xs sm:text-sm">
              {company?.name || (loading ? '…' : 'Şirket')}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[min(18rem,90vw)]">
          <DropdownMenuLabel>Şirketler</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {companies.map((c) => (
            <DropdownMenuItem
              key={c.id}
              onClick={() => {
                setCompanyById(c.id);
                onCompanyChange?.({
                  id: c.id,
                  name: c.name,
                  code: c.code,
                  logo_nr: c.logo_nr,
                });
              }}
              className="cursor-pointer"
            >
              <div className="flex items-center justify-between w-full gap-2">
                <div className="min-w-0">
                  <div className="font-medium truncate">{c.name}</div>
                  <div className="text-xs text-muted-foreground">
                    kod {c.code} · Logo NR {c.logo_nr}
                    {c.is_default ? ' · varsayılan' : ''}
                  </div>
                </div>
                {company?.id === c.id && <Check className="w-4 h-4 text-primary shrink-0" />}
              </div>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="gap-1 sm:gap-2 shrink-0 h-9 px-2 sm:px-3 touch-manipulation"
            disabled={!company || periods.length === 0}
          >
            <CalendarRange className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-xs sm:text-sm font-mono">{period?.code || periodCode}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLabel>Dönem · firm {firmNo}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {periods.map((p) => (
            <DropdownMenuItem
              key={p.id}
              onClick={() => setPeriodById(p.id)}
              className="cursor-pointer"
            >
              <div className="flex items-center justify-between w-full">
                <span>{p.name}</span>
                {period?.id === p.id && <Check className="w-4 h-4 text-primary" />}
              </div>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
