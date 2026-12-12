import { useState, useEffect, useCallback, useRef } from 'react';
import { executeQuery } from '@/lib/github-api-service';

interface RefreshOptions {
  enabled: boolean;
  interval: number; // in seconds
  onRefresh?: () => void;
  onError?: (error: Error) => void;
}

interface ChartData {
  id: string;
  query: string;
  connectionId?: string;
}

/**
 * Custom hook for dashboard auto-refresh
 */
export function useDashboardRefresh(
  charts: ChartData[],
  options: RefreshOptions
) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [refreshData, setRefreshData] = useState<Record<string, any>>({});
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const refresh = useCallback(async () => {
    if (isRefreshing || charts.length === 0) return;

    setIsRefreshing(true);
    
    try {
      // Execute all queries in parallel
      const results = await Promise.all(
        charts.map(async (chart) => {
          try {
            const result = await executeQuery(
              chart.query,
              chart.connectionId || 'default-connection'
            );
            
            return {
              id: chart.id,
              success: result.success,
              data: result.data
            };
          } catch (error) {
            return {
              id: chart.id,
              success: false,
              error: error
            };
          }
        })
      );

      // Update refresh data
      const newData: Record<string, any> = {};
      results.forEach(result => {
        if (result.success) {
          newData[result.id] = result.data;
        }
      });

      setRefreshData(newData);
      setLastRefresh(new Date());
      
      if (options.onRefresh) {
        options.onRefresh();
      }
    } catch (error: any) {
      console.error('[Dashboard Refresh] Error:', error);
      if (options.onError) {
        options.onError(error);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [charts, isRefreshing, options]);

  // Set up auto-refresh interval
  useEffect(() => {
    if (!options.enabled || options.interval <= 0) {
      // Clear interval if disabled
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    // Initial refresh
    refresh();

    // Set up interval
    intervalRef.current = setInterval(() => {
      refresh();
    }, options.interval * 1000);

    // Cleanup
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [options.enabled, options.interval, refresh]);

  return {
    isRefreshing,
    lastRefresh,
    refreshData,
    refresh
  };
}

/**
 * Format time ago string
 */
export function formatTimeAgo(date: Date | null): string {
  if (!date) return 'Henüz yenilenmedi';

  const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);

  if (seconds < 60) return `${seconds} saniye önce`;
  
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} dakika önce`;
  
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} saat önce`;
  
  const days = Math.floor(hours / 24);
  return `${days} gün önce`;
}
