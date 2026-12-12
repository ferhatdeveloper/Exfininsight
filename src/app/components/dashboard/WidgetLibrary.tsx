import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { ScrollArea } from '@/app/components/ui/scroll-area';
import { Badge } from '@/app/components/ui/badge';
import { 
  BarChart3, 
  LineChart, 
  PieChart, 
  TrendingUp, 
  Activity,
  Gauge,
  Filter,
  Table2,
  Map,
  Sparkles,
  Search,
  Plus
} from 'lucide-react';
import { useState } from 'react';

export interface WidgetTemplate {
  id: string;
  name: string;
  description: string;
  icon: React.ReactNode;
  category: 'chart' | 'metric' | 'table' | 'map' | 'advanced';
  type: string;
  config: {
    chartType?: string;
    dataSource?: string;
    width?: number;
    height?: number;
  };
}

const WIDGET_TEMPLATES: WidgetTemplate[] = [
  // Charts
  {
    id: 'bar-chart',
    name: 'Bar Chart',
    description: 'Compare values across categories',
    icon: <BarChart3 className="w-5 h-5" />,
    category: 'chart',
    type: 'bar-chart',
    config: { chartType: 'bar', width: 6, height: 4 }
  },
  {
    id: 'line-chart',
    name: 'Line Chart',
    description: 'Show trends over time',
    icon: <LineChart className="w-5 h-5" />,
    category: 'chart',
    type: 'line-chart',
    config: { chartType: 'line', width: 6, height: 4 }
  },
  {
    id: 'pie-chart',
    name: 'Pie Chart',
    description: 'Display proportions',
    icon: <PieChart className="w-5 h-5" />,
    category: 'chart',
    type: 'pie-chart',
    config: { chartType: 'pie', width: 4, height: 4 }
  },
  {
    id: 'area-chart',
    name: 'Area Chart',
    description: 'Stacked time series data',
    icon: <Activity className="w-5 h-5" />,
    category: 'chart',
    type: 'area-chart',
    config: { chartType: 'area', width: 6, height: 4 }
  },
  {
    id: 'funnel-chart',
    name: 'Funnel Chart',
    description: 'Visualize conversion rates',
    icon: <Filter className="w-5 h-5" />,
    category: 'chart',
    type: 'funnel-chart',
    config: { chartType: 'funnel', width: 4, height: 5 }
  },
  {
    id: 'gauge-chart',
    name: 'Gauge',
    description: 'KPI progress indicator',
    icon: <Gauge className="w-5 h-5" />,
    category: 'metric',
    type: 'gauge-chart',
    config: { chartType: 'gauge', width: 3, height: 3 }
  },
  
  // Metrics
  {
    id: 'kpi-card',
    name: 'KPI Card',
    description: 'Single metric display',
    icon: <TrendingUp className="w-5 h-5" />,
    category: 'metric',
    type: 'kpi-card',
    config: { width: 3, height: 2 }
  },
  {
    id: 'stat-grid',
    name: 'Stat Grid',
    description: 'Multiple metrics in grid',
    icon: <BarChart3 className="w-5 h-5" />,
    category: 'metric',
    type: 'stat-grid',
    config: { width: 6, height: 2 }
  },
  
  // Tables
  {
    id: 'data-table',
    name: 'Data Table',
    description: 'Interactive data table',
    icon: <Table2 className="w-5 h-5" />,
    category: 'table',
    type: 'data-table',
    config: { width: 12, height: 6 }
  },
  {
    id: 'pivot-table',
    name: 'Pivot Table',
    description: 'Dynamic pivot analysis',
    icon: <Table2 className="w-5 h-5" />,
    category: 'table',
    type: 'pivot-table',
    config: { width: 12, height: 6 }
  },
  
  // Maps
  {
    id: 'geo-map',
    name: 'Geographic Map',
    description: 'Location-based visualization',
    icon: <Map className="w-5 h-5" />,
    category: 'map',
    type: 'geo-map',
    config: { width: 8, height: 6 }
  },
  {
    id: 'heat-map',
    name: 'Heat Map',
    description: 'Density visualization',
    icon: <Activity className="w-5 h-5" />,
    category: 'map',
    type: 'heat-map',
    config: { width: 6, height: 4 }
  },
  
  // Advanced
  {
    id: 'waterfall',
    name: 'Waterfall Chart',
    description: 'Sequential value changes',
    icon: <BarChart3 className="w-5 h-5" />,
    category: 'advanced',
    type: 'waterfall-chart',
    config: { chartType: 'waterfall', width: 6, height: 4 }
  },
  {
    id: 'treemap',
    name: 'TreeMap',
    description: 'Hierarchical data',
    icon: <Sparkles className="w-5 h-5" />,
    category: 'advanced',
    type: 'treemap-chart',
    config: { chartType: 'treemap', width: 6, height: 5 }
  },
  {
    id: 'sankey',
    name: 'Sankey Diagram',
    description: 'Flow visualization',
    icon: <Activity className="w-5 h-5" />,
    category: 'advanced',
    type: 'sankey-chart',
    config: { chartType: 'sankey', width: 8, height: 5 }
  },
  {
    id: 'word-cloud',
    name: 'Word Cloud',
    description: 'Text frequency visualization',
    icon: <Sparkles className="w-5 h-5" />,
    category: 'advanced',
    type: 'word-cloud',
    config: { chartType: 'wordcloud', width: 6, height: 4 }
  },
  {
    id: 'radar-chart',
    name: 'Radar Chart',
    description: 'Multi-dimensional comparison',
    icon: <Activity className="w-5 h-5" />,
    category: 'advanced',
    type: 'radar-chart',
    config: { chartType: 'radar', width: 5, height: 5 }
  },
  {
    id: 'bullet-chart',
    name: 'Bullet Chart',
    description: 'Goal progress tracking',
    icon: <TrendingUp className="w-5 h-5" />,
    category: 'advanced',
    type: 'bullet-chart',
    config: { chartType: 'bullet', width: 6, height: 2 }
  },
];

interface WidgetLibraryProps {
  onWidgetAdd: (widget: WidgetTemplate) => void;
}

export function WidgetLibrary({ onWidgetAdd }: WidgetLibraryProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const categories = [
    { value: 'all', label: 'All', count: WIDGET_TEMPLATES.length },
    { value: 'chart', label: 'Charts', count: WIDGET_TEMPLATES.filter(w => w.category === 'chart').length },
    { value: 'metric', label: 'Metrics', count: WIDGET_TEMPLATES.filter(w => w.category === 'metric').length },
    { value: 'table', label: 'Tables', count: WIDGET_TEMPLATES.filter(w => w.category === 'table').length },
    { value: 'map', label: 'Maps', count: WIDGET_TEMPLATES.filter(w => w.category === 'map').length },
    { value: 'advanced', label: 'Advanced', count: WIDGET_TEMPLATES.filter(w => w.category === 'advanced').length },
  ];

  const filteredWidgets = WIDGET_TEMPLATES.filter(widget => {
    const matchesSearch = widget.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         widget.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || widget.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold mb-2">Widget Library</h3>
        <p className="text-sm text-muted-foreground">
          Drag and drop widgets to your dashboard
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search widgets..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>

      <div className="flex gap-2 flex-wrap">
        {categories.map(cat => (
          <Button
            key={cat.value}
            size="sm"
            variant={selectedCategory === cat.value ? 'default' : 'outline'}
            onClick={() => setSelectedCategory(cat.value)}
          >
            {cat.label} ({cat.count})
          </Button>
        ))}
      </div>

      <ScrollArea className="h-[600px]">
        <div className="grid grid-cols-1 gap-3">
          {filteredWidgets.map((widget) => (
            <Card
              key={widget.id}
              className="p-4 cursor-pointer hover:shadow-md transition-shadow group"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('widget', JSON.stringify(widget));
              }}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3 flex-1">
                  <div className="p-2 bg-primary/10 rounded-lg text-primary">
                    {widget.icon}
                  </div>
                  <div className="flex-1">
                    <h4 className="font-medium mb-1">{widget.name}</h4>
                    <p className="text-sm text-muted-foreground mb-2">
                      {widget.description}
                    </p>
                    <Badge variant="secondary" className="text-xs">
                      {widget.category}
                    </Badge>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => onWidgetAdd(widget)}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </Card>
          ))}

          {filteredWidgets.length === 0 && (
            <div className="text-center text-muted-foreground py-12">
              <Sparkles className="w-12 h-12 mx-auto mb-2 opacity-20" />
              <p>No widgets found</p>
              <p className="text-sm">Try a different search term or category</p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
