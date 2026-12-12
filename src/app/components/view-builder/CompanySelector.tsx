import { useState, useEffect } from 'react';
import { Button } from '@/app/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import { Building2, Check } from 'lucide-react';
import { exfinApi } from '@/lib/exfin-api';

interface Company {
  id: number;
  name: string;
  code?: string;
  logo_nr?: number;
}

interface CompanySelectorProps {
  onCompanyChange?: (company: Company) => void;
  className?: string;
}

export function CompanySelector({ onCompanyChange, className }: CompanySelectorProps) {
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(false);

  // Load companies from API
  useEffect(() => {
    loadCompanies();
  }, []);

  const loadCompanies = async () => {
    setLoading(true);
    try {
      // Try to fetch from real API (silent)
      const response = await exfinApi.getCompanies();
      
      if (response.success && response.data) {
        const apiCompanies: Company[] = response.data.map((c: any) => ({
          id: c.id,
          name: c.name,
          code: c.code,
          logo_nr: c.logo_nr
        }));

        // Add "All Companies" option at the beginning
        const allCompanies = [
          { id: 0, name: 'Tüm Şirketler', code: 'ALL' },
          ...apiCompanies
        ];

        setCompanies(allCompanies);
        
        // Set default: first company or "All Companies"
        const defaultCompany = allCompanies.find(c => c.id === 0) || allCompanies[0];
        setSelectedCompany(defaultCompany);
        
        // Save to localStorage
        localStorage.setItem('exfin_selected_company', JSON.stringify(defaultCompany));
        return; // Success - exit
      }
    } catch (error) {
      // Silent fallback
    }
    
    // FALLBACK MODE - Used when backend is not ready
    const fallbackCompanies: Company[] = [
      { id: 0, name: 'Tüm Şirketler', code: 'ALL' },
      { id: 1, name: 'Şirket 001 - Ana Şirket', code: '001', logo_nr: 1 },
      { id: 2, name: 'Şirket 002 - Şube A', code: '002', logo_nr: 2 },
      { id: 3, name: 'Şirket 003 - Şube B', code: '003', logo_nr: 3 },
    ];
    setCompanies(fallbackCompanies);
    setSelectedCompany(fallbackCompanies[0]);
    localStorage.setItem('exfin_selected_company', JSON.stringify(fallbackCompanies[0]));
    
    setLoading(false);
  };

  const handleCompanySelect = (company: Company) => {
    setSelectedCompany(company);
    localStorage.setItem('exfin_selected_company', JSON.stringify(company));
    onCompanyChange?.(company);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button 
          variant="outline" 
          className={`gap-2 min-w-[180px] justify-start ${className || ''}`}
          disabled={loading}
        >
          <Building2 className="w-4 h-4 text-primary" />
          <span className="flex-1 text-left truncate">
            {selectedCompany?.name || 'Şirket Seçin'}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Aktif Şirket</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {companies.map((company) => (
          <DropdownMenuItem
            key={company.id}
            onClick={() => handleCompanySelect(company)}
            className="cursor-pointer"
          >
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-muted-foreground" />
                <div>
                  <div className="font-medium">{company.name}</div>
                  {company.code && (
                    <div className="text-xs text-muted-foreground">{company.code}</div>
                  )}
                </div>
              </div>
              {selectedCompany?.id === company.id && (
                <Check className="w-4 h-4 text-primary" />
              )}
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}