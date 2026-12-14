/**
 * Rapor satırlarını profesyonel grafik / KPI olarak gösterir — tablo değil.
 */

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import {
  CHART_PALETTE,
  formatCompact,
  formatMoney,
  inferChartFromRows,
  type InferredChart,
} from '@/lib/report-chart-infer';

type Props = {
  rows: Record<string, unknown>[];
  queryId?: string;
  loading?: boolean;
  error?: string;
  height?: number;
  emptyLabel?: string;
  /** Dışarıdan çıkarılmış grafik (opsiyonel) */
  chart?: InferredChart | null;
};

function tipFormatter(value: number, name: string) {
  const moneyish = /(tutar|ciro|bakiye|borc|borç|alacak|kar|kâr|deger|değer|net)/i.test(name);
  return [moneyish ? formatMoney(value) : formatCompact(value), name.replace(/_/g, ' ')];
}

function KpiStrip({ items }: { items: NonNullable<InferredChart['kpiItems']> }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 w-full">
      {items.map((item, i) => {
        const money = /(tutar|ciro|bakiye|borc|borç|alacak|kar|kâr|deger|değer|net)/i.test(
          item.key,
        );
        return (
          <div key={item.key} className="corp-kpi px-3 py-3 min-w-0">
            <div className="corp-kpi-label">{item.label}</div>
            <div
              className="corp-kpi-value mt-1"
              style={{ color: CHART_PALETTE[i % CHART_PALETTE.length] }}
              title={
                money
                  ? formatMoney(item.value)
                  : item.value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
              }
            >
              {money
                ? formatMoney(item.value)
                : item.value.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ChartBody({ chart, height }: { chart: InferredChart; height: number }) {
  const { kind, points, valueKeys, kpiItems } = chart;

  if (kind === 'kpi' && kpiItems?.length) {
    return <KpiStrip items={kpiItems} />;
  }

  if (!points.length || !valueKeys.length) {
    return (
      <p className="text-sm text-muted-foreground text-center py-10">Grafik için uygun metrik yok</p>
    );
  }

  const primary = valueKeys[0];

  if (kind === 'pie') {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie
            data={points}
            dataKey={primary}
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius="42%"
            outerRadius="68%"
            paddingAngle={2}
          >
            {points.map((_, i) => (
              <Cell key={i} fill={CHART_PALETTE[i % CHART_PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip formatter={tipFormatter as never} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (kind === 'line' || kind === 'area') {
    const Chart = kind === 'area' ? AreaChart : LineChart;
    return (
      <ResponsiveContainer width="100%" height={height}>
        <Chart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompact(Number(v))} width={52} />
          <Tooltip formatter={tipFormatter as never} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          {valueKeys.map((vk, i) =>
            kind === 'area' ? (
              <Area
                key={vk}
                type="monotone"
                dataKey={vk}
                stroke={CHART_PALETTE[i % CHART_PALETTE.length]}
                fill={CHART_PALETTE[i % CHART_PALETTE.length]}
                fillOpacity={0.15}
                strokeWidth={2}
                name={vk.replace(/_/g, ' ')}
              />
            ) : (
              <Line
                key={vk}
                type="monotone"
                dataKey={vk}
                stroke={CHART_PALETTE[i % CHART_PALETTE.length]}
                strokeWidth={2.5}
                dot={{ r: 3 }}
                name={vk.replace(/_/g, ' ')}
              />
            ),
          )}
        </Chart>
      </ResponsiveContainer>
    );
  }

  if (kind === 'hbar') {
    return (
      <ResponsiveContainer width="100%" height={height}>
        <BarChart
          layout="vertical"
          data={points}
          margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
          <XAxis
            type="number"
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => formatCompact(Number(v))}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={110}
            tick={{ fontSize: 10 }}
          />
          <Tooltip formatter={tipFormatter as never} />
          {valueKeys.map((vk, i) => (
            <Bar
              key={vk}
              dataKey={vk}
              fill={CHART_PALETTE[i % CHART_PALETTE.length]}
              radius={[0, 4, 4, 0]}
              name={vk.replace(/_/g, ' ')}
              barSize={valueKeys.length > 1 ? 10 : 14}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 36 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
        <XAxis
          dataKey="name"
          tick={{ fontSize: 10 }}
          interval={0}
          angle={-28}
          textAnchor="end"
          height={56}
        />
        <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatCompact(Number(v))} width={52} />
        <Tooltip formatter={tipFormatter as never} />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {valueKeys.map((vk, i) => (
          <Bar
            key={vk}
            dataKey={vk}
            fill={CHART_PALETTE[i % CHART_PALETTE.length]}
            radius={[4, 4, 0, 0]}
            name={vk.replace(/_/g, ' ')}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ReportChartPanel({
  rows,
  queryId,
  loading,
  error,
  height = 260,
  emptyLabel = 'Görselleştirilecek veri yok',
  chart: chartProp,
}: Props) {
  const chart = chartProp ?? inferChartFromRows(rows, { queryId, limit: 12 });

  if (loading && !rows.length) {
    return (
      <div className="flex items-center justify-center" style={{ height }}>
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error && !rows.length) {
    return (
      <p className="text-sm text-amber-700 text-center py-10 px-4">{error}</p>
    );
  }

  if (!chart) {
    return (
      <p className="text-sm text-muted-foreground text-center py-10">{emptyLabel}</p>
    );
  }

  return (
    <div className="relative w-full">
      {loading ? (
        <div className="absolute top-2 right-2 z-10">
          <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
        </div>
      ) : null}
      <ChartBody chart={chart} height={chart.kind === 'kpi' ? Math.max(height - 40, 120) : height} />
    </div>
  );
}
