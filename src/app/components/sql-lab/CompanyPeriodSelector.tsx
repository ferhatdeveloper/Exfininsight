import { useState, useEffect } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Label } from '@/app/components/ui/label';
import { Button } from '@/app/components/ui/button';
import { RefreshCw, Database } from 'lucide-react';
import { exfinApi, Company, Period } from '@/lib/exfin-api';
import { toast } from 'sonner';

interface CompanyPeriodSelectorProps {
  onSelectionChange?: (companyId: number | null, periodId: number | null) => void;
}

export function CompanyPeriodSelector({ onSelectionChange }: CompanyPeriodSelectorProps) {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null);
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [backendAvailable, setBackendAvailable] = useState<boolean>(false); // Track backend status

  useEffect(() => {
    loadCompanies();
  }, []);

  useEffect(() => {
    if (selectedCompanyId) {
      loadPeriods(selectedCompanyId);
    } else {
      setPeriods([]);
      setSelectedPeriodId(null);
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    if (onSelectionChange) {
      onSelectionChange(selectedCompanyId, selectedPeriodId);
    }
  }, [selectedCompanyId, selectedPeriodId, onSelectionChange]);

  const loadCompanies = async () => {
    setIsLoading(true);
    try {
      const response = await exfinApi.getCompanies();
      
      if (response.success && response.data) {
        setCompanies(response.data);
        
        // Auto-select default company
        const defaultCompany = response.data.find(c => c.is_default);
        if (defaultCompany) {
          setSelectedCompanyId(defaultCompany.id);
        } else if (response.data.length > 0) {
          setSelectedCompanyId(response.data[0].id);
        }
        setBackendAvailable(true); // Backend is available
        return; // Success
      }
    } catch (error: any) {
      // Silent fallback
    }
    
    // FALLBACK MODE
    const fallbackCompanies = [
      { id: 1, name: 'Şirket 001 - Ana Şirket', code: '001', logo_nr: 1, is_active: true, is_default: true },
      { id: 2, name: 'Şirket 002 - Şube A', code: '002', logo_nr: 2, is_active: true, is_default: false },
    ];
    setCompanies(fallbackCompanies);
    setSelectedCompanyId(1);
    
    setIsLoading(false);
  };

  const loadPeriods = async (companyId: number) => {
    setIsLoading(true);
    try {
      const response = await exfinApi.getPeriods(companyId);
      
      if (response.success && response.data) {
        setPeriods(response.data);
        
        // Auto-select default period
        const defaultPeriod = response.data.find(p => p.is_default);
        if (defaultPeriod) {
          setSelectedPeriodId(defaultPeriod.id);
        } else if (response.data.length > 0) {
          setSelectedPeriodId(response.data[0].id);
        }
        return; // Success
      }
    } catch (error: any) {
      // Silent fallback
    }
    
    // FALLBACK PERIODS
    const fallbackPeriods = [
      { id: 1, company_id: companyId, logo_period_nr: 1, code: '2024', name: 'Dönem 2024', is_active: true, is_default: true },
      { id: 2, company_id: companyId, logo_period_nr: 2, code: '2023', name: 'Dönem 2023', is_active: true, is_default: false },
    ];
    setPeriods(fallbackPeriods);
    setSelectedPeriodId(1);
    
    setIsLoading(false);
  };

  const handleSyncFromLogo = async () => {
    setIsSyncing(true);
    try {
      const response = await exfinApi.syncCompaniesFromLogo();
      
      if (response.success) {
        toast.success(`${response.data?.synced_companies || 0} firma senkronize edildi`);
        await loadCompanies();
      } else {
        toast.warning('Backend bağlantısı yok');
      }
    } catch (error: any) {
      toast.warning('Backend bağlantısı yok - fallback mode aktif');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">Firma ve Dönem Seçimi</Label>
        <div className="flex items-center gap-2">
          {!backendAvailable && (
            <span className="text-xs text-amber-600 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Fallback Mode
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncFromLogo}
            disabled={isSyncing || !backendAvailable}
            className="gap-2"
            title={!backendAvailable ? 'Backend bağlantısı gerekli' : 'Logo\'dan firmaları senkronize et'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Logo'dan Senkronize Et
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="company-select" className="text-xs text-muted-foreground">
            Firma
          </Label>
          <Select
            value={selectedCompanyId?.toString()}
            onValueChange={(value) => setSelectedCompanyId(Number(value))}
            disabled={isLoading || companies.length === 0}
          >
            <SelectTrigger id="company-select">
              <SelectValue placeholder="Firma seçin">
                {selectedCompanyId && (
                  <div className="flex items-center gap-2">
                    <Database className="w-3.5 h-3.5" />
                    {companies.find(c => c.id === selectedCompanyId)?.name}
                  </div>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {companies.map(company => (
                <SelectItem key={company.id} value={company.id.toString()}>
                  <div className="flex items-center gap-2">
                    <Database className="w-3.5 h-3.5" />
                    <span>{company.name}</span>
                    {company.is_default && (
                      <span className="text-xs text-muted-foreground">(Varsayılan)</span>
                    )}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="period-select" className="text-xs text-muted-foreground">
            Dönem
          </Label>
          <Select
            value={selectedPeriodId?.toString()}
            onValueChange={(value) => setSelectedPeriodId(Number(value))}
            disabled={isLoading || periods.length === 0 || !selectedCompanyId}
          >
            <SelectTrigger id="period-select">
              <SelectValue placeholder="Dönem seçin">
                {selectedPeriodId && periods.find(p => p.id === selectedPeriodId)?.name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {periods.map(period => (
                <SelectItem key={period.id} value={period.id.toString()}>
                  <div className="flex items-center gap-2">
                    <span>{period.name}</span>
                    {period.is_default && (
                      <span className="text-xs text-muted-foreground">(Varsayılan)</span>
                    )}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {companies.length === 0 && !isLoading && (
        <div className="text-sm text-muted-foreground text-center py-4 border border-dashed rounded-lg">
          Firma bulunamadı. Logo'dan senkronize edin.
        </div>
      )}
    </div>
  );
}