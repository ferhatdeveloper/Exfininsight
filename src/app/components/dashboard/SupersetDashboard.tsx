import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Database, Bell, User, Settings, BarChart3 } from 'lucide-react';
import { DashboardTopbar } from './DashboardTopbar';
import { DashboardFilters } from './DashboardFilters';
import { DashboardKPIs } from './DashboardKPIs';
import { DashboardCharts } from './DashboardCharts';
import { DataSourceModal } from '../data-sources/DataSourceModal';
import { AIChatPanel } from '../ai-chat/AIChatPanel';

export function SupersetDashboard() {
  const [isDataSourceModalOpen, setIsDataSourceModalOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState('ankara');
  const [dateRange, setDateRange] = useState({ from: '2025-01-01', to: '2025-01-22' });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Superset-like Topbar */}
      <DashboardTopbar onOpenDataSources={() => setIsDataSourceModalOpen(true)} />

      {/* Dashboard Content */}
      <div className="p-6 max-w-[1600px] mx-auto">
        {/* Dashboard Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <h1>Satış Performans Analizi</h1>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsChatOpen(true)}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <BarChart3 className="w-4 h-4 mr-2" />
                Dashboard'u Yorumla
              </Button>
            </div>
          </div>
          <p className="text-muted-foreground">
            Güncel satış verileri ve trendler - Son güncelleme: Bugün, 14:23
          </p>
        </div>

        {/* Filters */}
        <DashboardFilters
          selectedLocation={selectedLocation}
          setSelectedLocation={setSelectedLocation}
          dateRange={dateRange}
          setDateRange={setDateRange}
        />

        {/* KPI Cards */}
        <DashboardKPIs location={selectedLocation} />

        {/* Charts */}
        <DashboardCharts location={selectedLocation} />
      </div>

      {/* Data Source Management Modal */}
      <DataSourceModal
        isOpen={isDataSourceModalOpen}
        onClose={() => setIsDataSourceModalOpen(false)}
      />

      {/* AI Chat Panel */}
      <AIChatPanel isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />
    </div>
  );
}
