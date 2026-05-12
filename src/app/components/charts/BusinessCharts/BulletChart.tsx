import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';

interface BulletChartProps {
  title: string;
  value: number;
  target: number;
  ranges: { min: number; max: number; color: string }[];
  height?: number;
}

export function BulletChart({ title, value, target, ranges, height = 150 }: BulletChartProps) {
  const data = [
    {
      name: title,
      value,
      target,
      ...ranges.reduce((acc, range, idx) => {
        acc[`range${idx}`] = range.max - range.min;
        return acc;
      }, {} as Record<string, number>)
    }
  ];

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="horizontal" margin={{ top: 20, right: 30, bottom: 20, left: 100 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis type="number" />
        <YAxis type="category" dataKey="name" />
        <Tooltip />
        <Legend />
        
        {ranges.map((range, idx) => (
          <Bar 
            key={`range-${idx}`}
            dataKey={`range${idx}`} 
            stackId="a" 
            fill={range.color}
            fillOpacity={0.3}
          />
        ))}
        
        <Bar dataKey="value" fill="#1890ff" barSize={20} />
        <ReferenceLine x={target} stroke="#ff4d4f" strokeWidth={3} label="Target" />
      </BarChart>
    </ResponsiveContainer>
  );
}
