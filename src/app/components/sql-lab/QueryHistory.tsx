import { useState, useEffect } from 'react';
import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Clock, Play, Trash2, Star } from 'lucide-react';
import { ScrollArea } from '@/app/components/ui/scroll-area';

interface QueryHistoryItem {
  id: string;
  query: string;
  timestamp: Date;
  duration: number;
  rowCount: number;
  status: 'success' | 'error';
  favorite?: boolean;
}

interface QueryHistoryProps {
  onQuerySelect: (query: string) => void;
}

export function QueryHistory({ onQuerySelect }: QueryHistoryProps) {
  const [history, setHistory] = useState<QueryHistoryItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');

  useEffect(() => {
    // Load from localStorage
    const saved = localStorage.getItem('exfin_query_history');
    if (saved) {
      const parsed = JSON.parse(saved);
      setHistory(parsed.map((item: any) => ({
        ...item,
        timestamp: new Date(item.timestamp)
      })));
    }
  }, []);

  const toggleFavorite = (id: string) => {
    setHistory(prev => {
      const updated = prev.map(item => 
        item.id === id ? { ...item, favorite: !item.favorite } : item
      );
      localStorage.setItem('exfin_query_history', JSON.stringify(updated));
      return updated;
    });
  };

  const deleteItem = (id: string) => {
    setHistory(prev => {
      const updated = prev.filter(item => item.id !== id);
      localStorage.setItem('exfin_query_history', JSON.stringify(updated));
      return updated;
    });
  };

  const filteredHistory = filter === 'favorites' 
    ? history.filter(item => item.favorite)
    : history;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Query History</h3>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={filter === 'all' ? 'default' : 'ghost'}
            onClick={() => setFilter('all')}
          >
            All
          </Button>
          <Button
            size="sm"
            variant={filter === 'favorites' ? 'default' : 'ghost'}
            onClick={() => setFilter('favorites')}
          >
            Favorites
          </Button>
        </div>
      </div>

      <ScrollArea className="h-[500px]">
        <div className="space-y-2">
          {filteredHistory.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              <Clock className="w-12 h-12 mx-auto mb-2 opacity-20" />
              <p>No query history yet</p>
            </div>
          ) : (
            filteredHistory.map((item) => (
              <div
                key={item.id}
                className="p-3 border rounded-lg hover:bg-accent/50 transition-colors group"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <code className="text-sm bg-muted px-2 py-1 rounded block mb-2 overflow-hidden text-ellipsis whitespace-nowrap">
                      {item.query}
                    </code>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      {item.timestamp.toLocaleString()}
                      <span>•</span>
                      <span>{item.duration}ms</span>
                      <span>•</span>
                      <span>{item.rowCount} rows</span>
                      <Badge 
                        variant={item.status === 'success' ? 'default' : 'destructive'}
                        className="ml-2"
                      >
                        {item.status}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => toggleFavorite(item.id)}
                    >
                      <Star 
                        className={`w-4 h-4 ${item.favorite ? 'fill-yellow-400 text-yellow-400' : ''}`} 
                      />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => onQuerySelect(item.query)}
                    >
                      <Play className="w-4 h-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => deleteItem(item.id)}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </Card>
  );
}

// Utility function to add query to history
export function addToQueryHistory(
  query: string,
  duration: number,
  rowCount: number,
  status: 'success' | 'error'
) {
  const history = JSON.parse(localStorage.getItem('exfin_query_history') || '[]');
  const newItem: QueryHistoryItem = {
    id: Date.now().toString(),
    query: query.trim(),
    timestamp: new Date(),
    duration,
    rowCount,
    status,
    favorite: false
  };
  
  // Keep only last 100 queries
  const updated = [newItem, ...history].slice(0, 100);
  localStorage.setItem('exfin_query_history', JSON.stringify(updated));
}
