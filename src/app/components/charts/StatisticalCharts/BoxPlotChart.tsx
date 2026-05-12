import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ErrorBar } from 'recharts';

interface BoxPlotData {
  name: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
}

interface BoxPlotChartProps {
  data: BoxPlotData[];
  height?: number;
}

export function BoxPlotChart({ data, height = 400 }: BoxPlotChartProps) {
  const processedData = data.map(item => ({
    name: item.name,
    median: item.median,
    range: [item.min, item.max],
    iqr: [item.q1, item.q3],
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={processedData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis />
        <Tooltip />
        <Legend />
        
        {/* IQR Box */}
        <Bar dataKey="iqr" fill="#8884d8" barSize={40}>
          <ErrorBar dataKey="range" width={2} strokeWidth={2} stroke="#000" />
        </Bar>
        
        {/* Median Line */}
        <Line dataKey="median" stroke="#ff7300" strokeWidth={3} dot={{ r: 0 }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
