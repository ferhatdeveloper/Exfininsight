import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Textarea } from '@/app/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { X, Save, BarChart3, LineChart, PieChart as PieChartIcon, Activity, Hash } from 'lucide-react';
import { ChartConfig } from '@/types/dashboard';

interface ChartEditorPanelProps {
  chart: ChartConfig;
  onClose: () => void;
  onUpdate: (chart: ChartConfig) => void;
}

export function ChartEditorPanel({ chart, onClose, onUpdate }: ChartEditorPanelProps) {
  const [editedChart, setEditedChart] = useState<ChartConfig>(chart);

  const handleSave = () => {
    onUpdate(editedChart);
    onClose();
  };

  const chartTypeOptions = [
    { value: 'line', label: 'Çizgi Grafik', icon: LineChart },
    { value: 'bar', label: 'Çubuk Grafik', icon: BarChart3 },
    { value: 'pie', label: 'Pasta Grafik', icon: PieChartIcon },
    { value: 'area', label: 'Alan Grafik', icon: Activity },
    { value: 'kpi', label: 'KPI Kartı', icon: Hash },
  ];

  const colorOptions = [
    { value: '#1e3a8a', label: 'Koyu Mavi' },
    { value: '#06b6d4', label: 'Teal' },
    { value: '#10b981', label: 'Yeşil' },
    { value: '#f59e0b', label: 'Turuncu' },
    { value: '#8b5cf6', label: 'Mor' },
    { value: '#ef4444', label: 'Kırmızı' },
  ];

  return (
    <>
      {/* Overlay */}
      <div 
        className="fixed inset-0 bg-black/50 z-40"
        onClick={onClose}
      />
      
      {/* Panel */}
      <div className="fixed right-0 top-0 bottom-0 w-[480px] bg-white shadow-2xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <div>
            <h2 className="text-primary">Grafik Düzenle</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Grafik ayarlarını özelleştirin
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-8 w-8 p-0"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Basic Info */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="title">Grafik Başlığı</Label>
              <Input
                id="title"
                value={editedChart.title}
                onChange={(e) => setEditedChart({ ...editedChart, title: e.target.value })}
                placeholder="Grafik başlığı girin"
                className="mt-1.5"
              />
            </div>

            <div>
              <Label htmlFor="type">Grafik Tipi</Label>
              <Select
                value={editedChart.type}
                onValueChange={(value: any) => setEditedChart({ ...editedChart, type: value })}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {chartTypeOptions.map((option) => {
                    const Icon = option.icon;
                    return (
                      <SelectItem key={option.value} value={option.value}>
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4" />
                          {option.label}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="color">Renk</Label>
              <Select
                value={editedChart.color}
                onValueChange={(value) => setEditedChart({ ...editedChart, color: value })}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {colorOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-4 h-4 rounded border border-slate-300"
                          style={{ backgroundColor: option.value }}
                        />
                        {option.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Data Source */}
          <div className="space-y-4 pt-4 border-t">
            <div>
              <Label htmlFor="dataSource">Veri Kaynağı</Label>
              <Select
                value={editedChart.dataSource}
                onValueChange={(value) => setEditedChart({ ...editedChart, dataSource: value })}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LOGO ERP">LOGO ERP</SelectItem>
                  <SelectItem value="NEBIM V3">NEBIM V3</SelectItem>
                  <SelectItem value="PostgreSQL">PostgreSQL</SelectItem>
                  <SelectItem value="MSSQL">Microsoft SQL Server</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="query">SQL Sorgusu</Label>
              <Textarea
                id="query"
                value={editedChart.query}
                onChange={(e) => setEditedChart({ ...editedChart, query: e.target.value })}
                placeholder="SELECT * FROM table WHERE..."
                rows={4}
                className="mt-1.5 font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground mt-1.5">
                SQL sorgusu ile veri kaynağından veri çekin
              </p>
            </div>
          </div>

          {/* Preview */}
          <div className="space-y-4 pt-4 border-t">
            <Label>Önizleme</Label>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 h-48 flex items-center justify-center text-muted-foreground text-sm">
              Grafik önizlemesi burada görünecek
            </div>
          </div>

          {/* Sample Data Info */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h4 className="text-sm font-medium text-blue-900 mb-2">
              💡 Örnek Veri
            </h4>
            <p className="text-sm text-blue-700">
              Şu anda örnek verilerle çalışıyorsunuz. Gerçek veri için veri kaynağı bağlantısı kurun ve SQL sorgusu yazın.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t bg-slate-50 flex items-center justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            İptal
          </Button>
          <Button onClick={handleSave}>
            <Save className="w-4 h-4 mr-2" />
            Kaydet
          </Button>
        </div>
      </div>
    </>
  );
}