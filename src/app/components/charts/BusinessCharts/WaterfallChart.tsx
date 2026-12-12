import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell, ReferenceLine } from 'recharts';

interface WaterfallData {
  name: string;
  value: number;
  type?: 'increase' | 'decrease' | 'total';
}

interface WaterfallChartProps {
  data: WaterfallData[];
  height?: number;
}

export function WaterfallChart({ data, height = 400 }: WaterfallChartProps) {
  // Calculate cumulative values
  let cumulative = 0;
  const processedData = data.map((item, index) => {
    const start = cumulative;
    cumulative += item.value;
    const end = cumulative;
    
    return {
      name: item.name,
      value: item.value,
      start,
      end,
      total: item.type === 'total',
      positive: item.value >= 0,
    };
  });

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={processedData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis />
        <Tooltip />
        <Legend />
        <ReferenceLine y={0} stroke="#000" />
        <Bar dataKey="value" stackId="a">
          {processedData.map((entry, index) => (
            <Cell 
              key={`cell-${index}`} 
              fill={entry.total ? '#8884d8' : entry.positive ? '#82ca9d' : '#ff8080'} 
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
