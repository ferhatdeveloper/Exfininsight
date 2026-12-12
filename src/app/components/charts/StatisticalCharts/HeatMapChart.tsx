interface HeatMapData {
  x: string | number;
  y: string | number;
  value: number;
}

interface HeatMapChartProps {
  data: HeatMapData[];
  height?: number;
  colorScale?: [string, string]; // [minColor, maxColor]
}

export function HeatMapChart({ 
  data, 
  height = 400,
  colorScale = ['#fff5f0', '#67000d']
}: HeatMapChartProps) {
  // Get unique x and y values
  const xValues = Array.from(new Set(data.map(d => d.x)));
  const yValues = Array.from(new Set(data.map(d => d.y)));
  
  // Find min and max values for color scaling
  const values = data.map(d => d.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  
  const getColor = (value: number) => {
    const ratio = (value - minValue) / (maxValue - minValue);
    // Simple linear interpolation between two colors
    const r1 = parseInt(colorScale[0].slice(1, 3), 16);
    const g1 = parseInt(colorScale[0].slice(3, 5), 16);
    const b1 = parseInt(colorScale[0].slice(5, 7), 16);
    const r2 = parseInt(colorScale[1].slice(1, 3), 16);
    const g2 = parseInt(colorScale[1].slice(3, 5), 16);
    const b2 = parseInt(colorScale[1].slice(5, 7), 16);
    
    const r = Math.round(r1 + (r2 - r1) * ratio);
    const g = Math.round(g1 + (g2 - g1) * ratio);
    const b = Math.round(b1 + (b2 - b1) * ratio);
    
    return `rgb(${r}, ${g}, ${b})`;
  };
  
  const cellWidth = 100 / xValues.length;
  const cellHeight = height / yValues.length;

  return (
    <div style={{ width: '100%', height }}>
      <svg width="100%" height={height}>
        {yValues.map((y, yIndex) => (
          <g key={y}>
            {xValues.map((x, xIndex) => {
              const cell = data.find(d => d.x === x && d.y === y);
              const value = cell?.value || 0;
              
              return (
                <g key={`${x}-${y}`}>
                  <rect
                    x={`${xIndex * cellWidth}%`}
                    y={yIndex * cellHeight}
                    width={`${cellWidth}%`}
                    height={cellHeight}
                    fill={getColor(value)}
                    stroke="#fff"
                    strokeWidth={1}
                  />
                  <text
                    x={`${(xIndex + 0.5) * cellWidth}%`}
                    y={yIndex * cellHeight + cellHeight / 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={value > (maxValue - minValue) / 2 + minValue ? '#fff' : '#000'}
                    fontSize={12}
                  >
                    {value.toFixed(1)}
                  </text>
                </g>
              );
            })}
          </g>
        ))}
        
        {/* X-axis labels */}
        {xValues.map((x, index) => (
          <text
            key={`x-${x}`}
            x={`${(index + 0.5) * cellWidth}%`}
            y={height - 5}
            textAnchor="middle"
            fontSize={12}
            fill="#666"
          >
            {x}
          </text>
        ))}
        
        {/* Y-axis labels */}
        {yValues.map((y, index) => (
          <text
            key={`y-${y}`}
            x={10}
            y={index * cellHeight + cellHeight / 2}
            dominantBaseline="middle"
            fontSize={12}
            fill="#666"
          >
            {y}
          </text>
        ))}
      </svg>
    </div>
  );
}
