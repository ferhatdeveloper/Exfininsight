import { Card } from '@/app/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Button } from '@/app/components/ui/button';
import { Calendar, MapPin, RefreshCw } from 'lucide-react';
import { Label } from '@/app/components/ui/label';

interface DashboardFiltersProps {
  selectedLocation: string;
  setSelectedLocation: (value: string) => void;
  dateRange: { from: string; to: string };
  setDateRange: (range: { from: string; to: string }) => void;
}

export function DashboardFilters({
  selectedLocation,
  setSelectedLocation,
  dateRange,
  setDateRange,
}: DashboardFiltersProps) {
  return (
    <Card className="p-4 mb-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[200px]">
          <Label className="mb-2 flex items-center gap-2">
            <MapPin className="w-4 h-4" />
            Lokasyon
          </Label>
          <Select value={selectedLocation} onValueChange={setSelectedLocation}>
            <SelectTrigger className="bg-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ankara">Ankara Şubesi</SelectItem>
              <SelectItem value="istanbul">İstanbul Şubesi</SelectItem>
              <SelectItem value="izmir">İzmir Şubesi</SelectItem>
              <SelectItem value="all">Tüm Lokasyonlar</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 min-w-[200px]">
          <Label className="mb-2 flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            Başlangıç Tarihi
          </Label>
          <input
            type="date"
            value={dateRange.from}
            onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
            className="w-full px-3 py-2 border rounded-md bg-white"
          />
        </div>

        <div className="flex-1 min-w-[200px]">
          <Label className="mb-2">Bitiş Tarihi</Label>
          <input
            type="date"
            value={dateRange.to}
            onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
            className="w-full px-3 py-2 border rounded-md bg-white"
          />
        </div>

        <Button
          variant="outline"
          className="h-9 w-9 md:w-auto md:gap-2 p-0 md:px-4"
          aria-label="Yenile"
          title="Yenile"
        >
          <RefreshCw className="w-4 h-4" />
          <span className="hidden md:inline">Yenile</span>
        </Button>
      </div>
    </Card>
  );
}
