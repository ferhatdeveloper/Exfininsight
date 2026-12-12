import { useState, useEffect } from 'react';

interface WordCloudData {
  text: string;
  value: number;
}

interface WordCloudProps {
  data: WordCloudData[];
  height?: number;
  colors?: string[];
}

const DEFAULT_COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7c7c', '#8dd1e1', '#a4de6c'];

export function WordCloud({ data, height = 400, colors = DEFAULT_COLORS }: WordCloudProps) {
  const [words, setWords] = useState<Array<WordCloudData & { x: number; y: number; size: number; color: string }>>([]);

  useEffect(() => {
    // Simple word cloud layout
    const maxValue = Math.max(...data.map(d => d.value));
    const minValue = Math.min(...data.map(d => d.value));
    
    const width = 600;
    const positioned = data.map((word, index) => {
      const size = 12 + ((word.value - minValue) / (maxValue - minValue)) * 48;
      const angle = (Math.random() - 0.5) * 30; // Random rotation
      
      return {
        ...word,
        x: Math.random() * (width - 100) + 50,
        y: Math.random() * (height - 50) + 25,
        size,
        rotation: angle,
        color: colors[index % colors.length]
      };
    });
    
    setWords(positioned);
  }, [data, height, colors]);

  return (
    <svg width="100%" height={height} viewBox="0 0 600 400">
      {words.map((word, index) => (
        <text
          key={index}
          x={word.x}
          y={word.y}
          fontSize={word.size}
          fill={word.color}
          textAnchor="middle"
          dominantBaseline="middle"
          transform={`rotate(${word.rotation || 0}, ${word.x}, ${word.y})`}
          style={{ fontWeight: word.value > (words.reduce((a, b) => a + b.value, 0) / words.length) ? 'bold' : 'normal' }}
        >
          {word.text}
        </text>
      ))}
    </svg>
  );
}
