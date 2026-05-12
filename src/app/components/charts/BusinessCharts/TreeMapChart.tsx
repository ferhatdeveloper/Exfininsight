import { Treemap, ResponsiveContainer, Tooltip } from 'recharts';

interface TreeMapData {
  name: string;
  size: number;
  children?: TreeMapData[];
}

interface TreeMapChartProps {
  data: TreeMapData[];
  height?: number;
  colors?: string[];
}

const DEFAULT_COLORS = ['#8889DD', '#9597E4', '#8DC77B', '#A5D297', '#E2CF45', '#F8C12D'];

const CustomizedContent = (props: any) => {
  const { x, y, width, height, name, size, index, colors } = props;
  
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        style={{
          fill: colors[index % colors.length],
          stroke: '#fff',
          strokeWidth: 2,
        }}
      />
      {width > 50 && height > 30 && (
        <>
          <text
            x={x + width / 2}
            y={y + height / 2 - 7}
            textAnchor="middle"
            fill="#fff"
            fontSize={14}
            fontWeight="bold"
          >
            {name}
          </text>
          <text
            x={x + width / 2}
            y={y + height / 2 + 10}
            textAnchor="middle"
            fill="#fff"
            fontSize={12}
          >
            {size}
          </text>
        </>
      )}
    </g>
  );
};

export function TreeMapChart({ data, height = 400, colors = DEFAULT_COLORS }: TreeMapChartProps) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <Treemap
        data={data}
        dataKey="size"
        aspectRatio={4 / 3}
        stroke="#fff"
        fill="#8884d8"
        content={<CustomizedContent colors={colors} />}
      >
        <Tooltip />
      </Treemap>
    </ResponsiveContainer>
  );
}
