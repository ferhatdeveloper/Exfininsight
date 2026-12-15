import { useState } from 'react';
import { DashboardTemplate } from '@/types/dashboard';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Badge } from '@/app/components/ui/badge';
import { Search, Sparkles, Database, BarChart3 } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { useI18n } from '@/i18n';

interface TemplateGalleryProps {
  templates: DashboardTemplate[];
  onSelectTemplate: (template: DashboardTemplate) => void;
}

function localizeTemplate(
  catalog: ReturnType<typeof useI18n>['catalog'],
  language: string,
  template: DashboardTemplate,
): { name: string; description: string } {
  if (template.id.startsWith('preset-')) {
    return {
      name: catalog.panelName(language, template.id, template.name),
      description: catalog.panelDescription(language, template.id, template.description),
    };
  }
  return {
    name: catalog.templateName(language, template.id, template.name),
    description: catalog.templateDescription(language, template.id, template.description),
  };
}

export function TemplateGallery({ templates, onSelectTemplate }: TemplateGalleryProps) {
  const { language, catalog } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDataSource, setFilterDataSource] = useState<string>('all');

  const filteredTemplates = templates.filter((t) => {
    const loc = localizeTemplate(catalog, language, t);
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      loc.name.toLowerCase().includes(q) ||
      loc.description.toLowerCase().includes(q) ||
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q);
    const matchesDataSource = filterDataSource === 'all' || t.dataSource === filterDataSource;
    return matchesSearch && matchesDataSource;
  });

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-6 h-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-slate-900">Hazır Dashboard Şablonları</h1>
          </div>
          <p className="text-sm text-slate-500">
            Hemen kullanmaya başlayabileceğiniz önceden hazırlanmış dashboard'lar
          </p>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3">
          <div className="flex-1 max-w-md relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              placeholder="Şablon ara..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select value={filterDataSource} onValueChange={setFilterDataSource}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tüm Veri Kaynakları</SelectItem>
              <SelectItem value="LOGO">LOGO ERP</SelectItem>
              <SelectItem value="MIXED">Karma</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Template Grid */}
      <div className="flex-1 overflow-auto p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.map((template) => {
            const loc = localizeTemplate(catalog, language, template);
            return (
            <div
              key={template.id}
              className="bg-white rounded-lg border border-slate-200 hover:border-blue-300 hover:shadow-lg transition-all group overflow-hidden"
            >
              {/* Thumbnail */}
              <div className="relative h-48 overflow-hidden bg-gradient-to-br from-blue-50 to-slate-100">
                {template.thumbnail ? (
                  <img 
                    src={template.thumbnail} 
                    alt={loc.name} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <BarChart3 className="w-16 h-16 text-slate-300" />
                  </div>
                )}
                
                {/* Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="absolute bottom-4 left-4 right-4">
                    <Button 
                      onClick={() => onSelectTemplate(template)}
                      className="w-full"
                      size="sm"
                    >
                      Bu Şablonu Kullan
                    </Button>
                  </div>
                </div>

                {/* Data Source Badge */}
                <div className="absolute top-3 right-3 flex flex-col items-end gap-1">
                  {template.live && (
                    <Badge className="bg-emerald-500 text-white hover:bg-emerald-500">
                      Canlı API
                    </Badge>
                  )}
                  <Badge className="bg-white/90 text-slate-700 flex items-center gap-1">
                    <Database className="w-3 h-3" />
                    {template.dataSource}
                  </Badge>
                </div>
              </div>

              {/* Content */}
              <div className="p-5">
                <div className="mb-3">
                  <h3 className="font-semibold text-slate-900 mb-1 line-clamp-1">
                    {loc.name}
                  </h3>
                  <p className="text-sm text-slate-500 line-clamp-2">
                    {loc.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <Badge variant="outline" className="text-xs">
                    {template.category}
                  </Badge>
                  <span className="text-xs text-slate-500">
                    {template.live ? 'API widget' : `${template.charts.length} widget`}
                  </span>
                </div>
                <Button
                  onClick={() => onSelectTemplate(template)}
                  className="w-full mt-3"
                  size="sm"
                  variant={template.live ? 'default' : 'outline'}
                >
                  {template.live ? 'Canlı dashboard’u aç' : 'Bu Şablonu Kullan'}
                </Button>
              </div>
            </div>
            );
          })}
        </div>

        {filteredTemplates.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16">
            <Sparkles className="w-16 h-16 text-slate-300 mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">Şablon bulunamadı</h3>
            <p className="text-slate-500">Arama kriterlerinizi değiştirip tekrar deneyin</p>
          </div>
        )}
      </div>
    </div>
  );
}
