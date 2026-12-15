import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Edit, Trash2, GripVertical, TrendingUp, TrendingDown } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts';
import { ChartConfig } from '@/types/dashboard';
import { PivotTable } from '@/app/components/pivot/PivotTable';
import { useI18n } from '@/i18n';

interface ChartWidgetProps {
  chart: ChartConfig;
  onEdit: (chartId: string) => void;
  onDelete: (chartId: string) => void;
}

const COLORS = ['#1e3a8a', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444'];

export function ChartWidget({ chart, onEdit, onDelete }: ChartWidgetProps) {
  const { language, catalog, tf } = useI18n();
  const title = catalog.widgetTitle(
    language,
    chart.id,
    catalog.templateChartTitle(language, chart.id, chart.title),
  );
  const renderChart = () => {
    if (chart.type === 'kpi') {
      const kpiData = chart.data[0];
      const isPositive = kpiData.change >= 0;
      
      return (
        <div className="flex flex-col items-center justify-center h-full">
          <div className="text-5xl font-bold text-primary mb-2">
            {kpiData.value.toLocaleString('tr-TR')}
          </div>
          <div className={`flex items-center gap-1 text-sm ${isPositive ? 'text-success' : 'text-destructive'}`}>
            {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            <span>
              {isPositive ? '+' : ''}
              {kpiData.change}% {tf('sheets.thisMonth', '(Bu ay)')}
            </span>
          </div>
        </div>
      );
    }

    if (chart.type === 'pivot' && chart.pivotConfig) {
      return (
        <div className="h-full overflow-auto p-2">
          <PivotTable 
            config={{
              data: chart.data,
              rows: chart.pivotConfig.rows,
              columns: chart.pivotConfig.columns,
              values: chart.pivotConfig.values,
              aggregation: chart.pivotConfig.aggregation
            }}
          />
        </div>
      );
    }

    if (chart.data.length === 0) {
      return (
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <div className="text-center">
            <p>{tf('sheets.noData', 'Veri yok')}</p>
            <p className="text-xs mt-1">
              {tf('sheets.noChartDataHint', 'Grafik ayarlarından veri kaynağı ekleyin')}
            </p>
          </div>
        </div>
      );
    }

    return (
      <ResponsiveContainer width="100%" height="100%">
        {chart.type === 'line' && (
          <LineChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Line type="monotone" dataKey="value" stroke={chart.color} strokeWidth={2} dot={{ r: 4 }} />
          </LineChart>
        )}
        
        {chart.type === 'bar' && (
          <BarChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="value" fill={chart.color} radius={[4, 4, 0, 0]} />
          </BarChart>
        )}
        
        {chart.type === 'pie' && (
          <PieChart>
            <Pie
              data={chart.data}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={(entry) => `${entry.name}: ${entry.value}%`}
              outerRadius={80}
              fill={chart.color}
              dataKey="value"
            >
              {chart.data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        )}
        
        {chart.type === 'area' && (
          <AreaChart data={chart.data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Area type="monotone" dataKey="value" stroke={chart.color} fill={chart.color} fillOpacity={0.3} />
          </AreaChart>
        )}
      </ResponsiveContainer>
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header with drag handle and actions */}
      <div className="flex items-center justify-between p-3 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="drag-handle cursor-move hover:bg-slate-200 p-1 rounded transition-colors">
            <GripVertical className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="truncate text-sm">{title}</h3>
            <p className="text-xs text-muted-foreground truncate">{chart.dataSource}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onEdit(chart.id)}
            className="h-7 w-7 p-0 hover:bg-slate-200"
          >
            <Edit className="w-3.5 h-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onDelete(chart.id)}
            className="h-7 w-7 p-0 hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Chart Content */}
      <div className="flex-1 p-4 overflow-hidden min-h-0">
        {renderChart()}
      </div>
    </div>
  );
}