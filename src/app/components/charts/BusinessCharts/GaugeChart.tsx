import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

interface GaugeChartProps {
  value: number;
  min?: number;
  max?: number;
  label?: string;
  height?: number;
  colors?: [string, string, string]; // [low, medium, high]
}

export function GaugeChart({ 
  value, 
  min = 0, 
  max = 100, 
  label = '',
  height = 300,
  colors = ['#ff4d4f', '#faad14', '#52c41a']
}: GaugeChartProps) {
  const percentage = ((value - min) / (max - min)) * 100;
  
  const data = [
    { name: 'value', value: percentage },
    { name: 'empty', value: 100 - percentage }
  ];

  const getColor = () => {
    if (percentage < 33) return colors[0];
    if (percentage < 66) return colors[1];
    return colors[2];
  };

  return (
    <div style={{ position: 'relative' }}>
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="70%"
            startAngle={180}
            endAngle={0}
            innerRadius="60%"
            outerRadius="80%"
            dataKey="value"
            stroke="none"
          >
            <Cell fill={getColor()} />
            <Cell fill="#f0f0f0" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div 
        style={{
          position: 'absolute',
          top: '60%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          textAlign: 'center'
        }}
      >
        <div style={{ fontSize: '32px', fontWeight: 'bold', color: getColor() }}>
          {value.toFixed(1)}
        </div>
        {label && <div style={{ fontSize: '14px', color: '#666', marginTop: '4px' }}>{label}</div>}
      </div>
    </div>
  );
}
