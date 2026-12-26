import { useCallback, useEffect, useState } from 'react';
import { Building2, Check, ChevronRight, Loader2 } from 'lucide-react';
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
import { exfinApi, type Company, type Period } from '@/lib/exfin-api';

interface CompanySelectorProps {
  onCompanyChange?: (company: {
    id: number;
    name: string;
    code?: string;
    logo_nr?: number;
  }) => void;
  className?: string;
}

function syntheticPeriod(company: Company, code = '01'): Period {
  const nr = Number(code) || 1;
  return {
    id: company.id * 100 + nr,
    company_id: company.id,
    logo_period_nr: nr,
    code: String(nr).padStart(2, '0'),
    name: `Dönem ${String(nr).padStart(2, '0')}`,
    is_active: true,
    is_default: true,
  };
}

/**
 * Tek kontrol: önce firma, sonra dönem (iç içe, ayrı chip yok).
 * Üst header tek kaynak — FirmPeriodContext bozulmaz.
 */
export function CompanySelector({ onCompanyChange, className }: CompanySelectorProps) {
  const {
    companies,
    periods,
    company,
    period,
    periodCode,
    loading,
    selectCompanyPeriod,
  } = useFirmPeriod();

  const [menuOpen, setMenuOpen] = useState(false);
  /** null = firma listesi; number = o firmanın dönem listesi */
  const [stepCompanyId, setStepCompanyId] = useState<number | null>(null);
  const [periodCache, setPeriodCache] = useState<Record<number, Period[]>>({});
  const [loadingPeriods, setLoadingPeriods] = useState(false);

  useEffect(() => {
    if (!menuOpen) {
      setStepCompanyId(null);
      return;
    }
    // Açılışta mevcut firmayı göster (hızlı dönem değişimi)
    if (company?.id) setStepCompanyId(company.id);
  }, [menuOpen, company?.id]);

  const loadPeriodsForCompany = useCallback(
    async (c: Company) => {
      if (company?.id === c.id && periods.length > 0) {
        setPeriodCache((prev) => ({ ...prev, [c.id]: periods }));
        return periods;
      }
      if (periodCache[c.id]?.length) return periodCache[c.id];

      setLoadingPeriods(true);
      try {
        const res = await exfinApi.getPeriods(c.id);
        const list =
          res.success && Array.isArray(res.data) && res.data.length > 0
            ? res.data
            : [syntheticPeriod(c)];
        setPeriodCache((prev) => ({ ...prev, [c.id]: list }));
        return list;
      } catch {
        const fallback = [syntheticPeriod(c)];
        setPeriodCache((prev) => ({ ...prev, [c.id]: fallback }));
        return fallback;
      } finally {
        setLoadingPeriods(false);
      }
    },
    [company?.id, periods, periodCache]
  );

  const openFirmStep = async (c: Company) => {
    setStepCompanyId(c.id);
    await loadPeriodsForCompany(c);
  };

  const handlePickPeriod = async (c: Company, p: Period) => {
    await selectCompanyPeriod(c.id, p.id);
    onCompanyChange?.({
      id: c.id,
      name: c.name,
      code: c.code,
      logo_nr: c.logo_nr,
    });
    setMenuOpen(false);
  };

  const stepCompany = companies.find((c) => c.id === stepCompanyId) || null;
  const stepPeriods =
    stepCompanyId != null
      ? periodCache[stepCompanyId] ||
        (company?.id === stepCompanyId ? periods : []) ||
        (stepCompany ? [syntheticPeriod(stepCompany)] : [])
      : [];

  const label = company
    ? `${company.name} · ${period?.code || periodCode}`
    : loading
      ? '…'
      : 'Firma / dönem';

  return (
    <div className={`flex items-center min-w-0 ${className || ''}`}>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            className="gap-1.5 sm:gap-2 min-w-0 max-w-[52vw] sm:min-w-[160px] sm:max-w-[280px] justify-start h-8 px-2 sm:px-2.5 touch-manipulation"
            disabled={companies.length === 0}
            title={label}
          >
            {loading && companies.length === 0 ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
            ) : (
              <Building2 className="w-4 h-4 text-primary shrink-0" />
            )}
            <span className="flex-1 text-left truncate text-xs sm:text-sm">{label}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="flex w-[min(18rem,90vw)] max-h-[min(70vh,28rem)] flex-col overflow-hidden p-0"
        >
          {stepCompanyId == null || !stepCompany ? (
            <>
              <DropdownMenuLabel className="shrink-0 px-3 py-2">Firma seçin</DropdownMenuLabel>
              <DropdownMenuSeparator className="shrink-0" />
              <div className="max-h-[min(calc(70vh-4rem),24rem)] overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-gutter:stable] [scrollbar-width:thin]">
                {companies.map((c) => (
                  <DropdownMenuItem
                    key={c.id}
                    className="cursor-pointer"
                    onSelect={(e) => {
                      e.preventDefault();
                      void openFirmStep(c);
                    }}
                  >
                    <div className="flex items-center justify-between w-full gap-2 min-w-0">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{c.name}</div>
                        <div className="text-xs text-muted-foreground">
                          kod {c.code}
                          {c.is_default ? ' · varsayılan' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {company?.id === c.id && <Check className="w-4 h-4 text-primary" />}
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      </div>
                    </div>
                  </DropdownMenuItem>
                ))}
              </div>
            </>
          ) : (
            <>
              <DropdownMenuLabel className="shrink-0 space-y-1 px-3 py-2">
                <button
                  type="button"
                  className="text-xs font-normal text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                  onClick={() => setStepCompanyId(null)}
                >
                  ← Firmalar
                </button>
                <div className="text-sm font-medium text-foreground truncate">{stepCompany.name}</div>
                <div className="text-xs font-normal text-muted-foreground">Dönem seçin</div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="shrink-0" />
              <div className="max-h-[min(calc(70vh-5.5rem),22.5rem)] overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-gutter:stable] [scrollbar-width:thin]">
                {loadingPeriods && stepPeriods.length === 0 ? (
                  <DropdownMenuItem disabled>
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    Dönemler yükleniyor…
                  </DropdownMenuItem>
                ) : (
                  (stepPeriods.length ? stepPeriods : [syntheticPeriod(stepCompany)]).map((p) => {
                    const selected = company?.id === stepCompany.id && period?.id === p.id;
                    return (
                      <DropdownMenuItem
                        key={p.id}
                        className="cursor-pointer"
                        onSelect={() => void handlePickPeriod(stepCompany, p)}
                      >
                        <div className="flex items-center justify-between w-full gap-2">
                          <span>
                            {p.name}
                            {p.is_default ? ' · varsayılan' : ''}
                          </span>
                          {selected && <Check className="w-4 h-4 text-primary shrink-0" />}
                        </div>
                      </DropdownMenuItem>
                    );
                  })
                )}
              </div>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
