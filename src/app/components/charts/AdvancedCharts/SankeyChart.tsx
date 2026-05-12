interface SankeyNode {
  id: string;
  label: string;
}

interface SankeyLink {
  source: string;
  target: string;
  value: number;
}

interface SankeyChartProps {
  nodes: SankeyNode[];
  links: SankeyLink[];
  height?: number;
  colors?: string[];
}

const DEFAULT_COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7c7c', '#8dd1e1'];

export function SankeyChart({ nodes, links, height = 400, colors = DEFAULT_COLORS }: SankeyChartProps) {
  // Calculate node positions
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const width = 800;
  const nodeWidth = 20;
  const nodePadding = 10;
  
  // Simple layout algorithm
  const layers: Map<string, number> = new Map();
  const visited = new Set<string>();
  
  const calculateLayers = (nodeId: string, layer: number) => {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    layers.set(nodeId, Math.max(layers.get(nodeId) || 0, layer));
    
    links
      .filter(l => l.source === nodeId)
      .forEach(l => calculateLayers(l.target, layer + 1));
  };
  
  // Start from source nodes
  const sourceNodes = nodes.filter(n => !links.some(l => l.target === n.id));
  sourceNodes.forEach(n => calculateLayers(n.id, 0));
  
  const maxLayer = Math.max(...Array.from(layers.values()));
  const layerWidth = width / (maxLayer + 1);
  
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
      <defs>
        {links.map((link, i) => (
          <linearGradient key={`gradient-${i}`} id={`gradient-${i}`}>
            <stop offset="0%" stopColor={colors[i % colors.length]} stopOpacity={0.5} />
            <stop offset="100%" stopColor={colors[(i + 1) % colors.length]} stopOpacity={0.5} />
          </linearGradient>
        ))}
      </defs>
      
      {/* Draw links */}
      {links.map((link, i) => {
        const sourceLayer = layers.get(link.source) || 0;
        const targetLayer = layers.get(link.target) || 0;
        
        const x1 = sourceLayer * layerWidth + nodeWidth;
        const x2 = targetLayer * layerWidth;
        const y1 = height / 2;
        const y2 = height / 2;
        
        const thickness = Math.max(2, link.value / 10);
        
        return (
          <path
            key={`link-${i}`}
            d={`M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`}
            fill="none"
            stroke={`url(#gradient-${i})`}
            strokeWidth={thickness}
            opacity={0.6}
          />
        );
      })}
      
      {/* Draw nodes */}
      {nodes.map((node, i) => {
        const layer = layers.get(node.id) || 0;
        const x = layer * layerWidth;
        const y = (height / (nodes.length + 1)) * (i + 1);
        
        return (
          <g key={`node-${node.id}`}>
            <rect
              x={x}
              y={y - 25}
              width={nodeWidth}
              height={50}
              fill={colors[i % colors.length]}
              rx={2}
            />
            <text
              x={x + nodeWidth + 5}
              y={y}
              dominantBaseline="middle"
              fontSize={12}
              fill="#333"
            >
              {node.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
