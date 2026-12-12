import { ResponsiveContainer, Funnel, FunnelChart as RechartsFunnel, LabelList, Tooltip, Cell } from 'recharts';

interface FunnelChartProps {
  data: Array<{ name: string; value: number; fill?: string }>;
  colors?: string[];
  height?: number;
}

const DEFAULT_COLORS = ['#8884d8', '#83a6ed', '#8dd1e1', '#82ca9d', '#a4de6c'];

export function FunnelChart({ data, colors = DEFAULT_COLORS, height = 400 }: FunnelChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RechartsFunnel>
        <Tooltip />
        <Funnel
          dataKey="value"
          data={data}
          isAnimationActive
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.fill || colors[index % colors.length]} />
          ))}
          <LabelList position="right" fill="#000" stroke="none" dataKey="name" />
        </Funnel>
      </RechartsFunnel>
    </ResponsiveContainer>
  );
}
