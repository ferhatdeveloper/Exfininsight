import { useState } from 'react';
import { LOGO_REPORTS, LOGO_CATEGORIES, isNewPoolReport } from '@/data/logo-reports';
import { filterReportsByPermissions } from '@/lib/report-permissions';
import { useTenantCountry } from '@/hooks/useTenantCountry';
import { useI18n } from '@/i18n';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Input } from '@/app/components/ui/input';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Search, FileText, Play, BadgePlus } from 'lucide-react';
import { ReportViewer } from './ReportViewer';

interface ReportBrowserProps {
  onSelectReport?: (report: any) => void;
}

export function ReportBrowser({ onSelectReport }: ReportBrowserProps) {
  const { language, catalog } = useI18n();
  const { country } = useTenantCountry();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);

  // If a report is selected, show viewer
  if (selectedReport) {
    return (
      <ReportViewer 
        report={selectedReport} 
        onBack={() => setSelectedReport(null)} 
      />
    );
  }

  const q = searchQuery.toLowerCase().trim();
  const poolVisible = filterReportsByPermissions(LOGO_REPORTS);
  void country; // ülke değişince yeniden hesap
  const filteredLogoReports = poolVisible.filter((report) => {
    if (!q) return true;
    const nameTr = report.name.toLowerCase();
    const nameI18n = catalog.reportName(language, report.id, report.name).toLowerCase();
    const descTr = (report.description || '').toLowerCase();
    const descI18n = catalog
      .reportDescription(language, report.id, report.description || '')
      .toLowerCase();
    const catTr = (report.category || '').toLowerCase();
    const catI18n = catalog
      .reportCategoryName(language, report.category, report.category)
      .toLowerCase();
    return (
      nameTr.includes(q) ||
      nameI18n.includes(q) ||
      descTr.includes(q) ||
      descI18n.includes(q) ||
      catTr.includes(q) ||
      catI18n.includes(q)
    );
  });

  return (
    <div className="h-full bg-slate-50">
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Search Bar */}
        <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <Input
              placeholder="Rapor ara... (örn: satış raporu, stok analizi)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-12 h-11 text-base border-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="text-sm font-medium text-slate-700">
            LOGO ERP ({LOGO_REPORTS.length})
          </div>

          {/* Categories */}
          <div className="flex gap-2 flex-wrap">
            <Button
              variant={selectedCategory === null ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedCategory(null)}
            >
              Tümü
            </Button>
            {LOGO_CATEGORIES.map(cat => (
              <Button
                key={cat.id}
                variant={selectedCategory === cat.id ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSelectedCategory(cat.id)}
              >
                {catalog.reportCategoryName(language, cat.id, cat.name)} ({cat.reportCount})
              </Button>
            ))}
          </div>

          {/* Reports Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredLogoReports
              .filter(report => !selectedCategory || report.category.toLowerCase().includes(selectedCategory))
              .map(report => (
                <Card key={report.id} className="hover:shadow-md transition-shadow cursor-pointer">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      {isNewPoolReport(report.id) ? (
                        <BadgePlus className="h-5 w-5 text-emerald-600" aria-label="Yeni rapor" />
                      ) : (
                        <FileText className="h-5 w-5 text-blue-600" />
                      )}
                      <div className="flex items-center gap-1 flex-wrap justify-end">
                        {isNewPoolReport(report.id) && (
                          <Badge className="text-xs bg-emerald-50 text-emerald-800 hover:bg-emerald-50 gap-1">
                            <BadgePlus className="w-3 h-3" />
                            Yeni
                          </Badge>
                        )}
                        <Badge variant="outline" className="text-xs">
                          {catalog.reportCategoryName(
                            language,
                            report.category,
                            report.category,
                          )}
                        </Badge>
                      </div>
                    </div>
                    <CardTitle className="text-base mt-2">
                      {catalog.reportName(language, report.id, report.name)}
                    </CardTitle>
                    <CardDescription className="text-xs">
                      {catalog.reportDescription(
                        language,
                        report.id,
                        report.description,
                      )}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Tablo: {report.table}</span>
                        <span>{report.code}</span>
                      </div>
                      <Button
                        onClick={() => {
                          if (onSelectReport) {
                            onSelectReport(report);
                          } else {
                            setSelectedReport(report);
                          }
                        }}
                        className="w-full"
                        size="sm"
                      >
                        <Play className="mr-2 h-3 w-3" />
                        Raporu Çalıştır
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
