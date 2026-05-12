import { Card } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { Switch } from '@/app/components/ui/switch';
import { Label } from '@/app/components/ui/label';
import { Input } from '@/app/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Activity, Clock, Zap, Wifi, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { useWebSocket } from '@/app/hooks/useWebSocket';

interface AutoRefreshConfig {
  enabled: boolean;
  interval: number; // seconds
  pauseOnInactive: boolean;
}

interface LiveDashboardProps {
  dashboardId: string;
  onRefresh?: () => void;
}

export function LiveDashboard({ dashboardId, onRefresh }: LiveDashboardProps) {
  const [config, setConfig] = useState<AutoRefreshConfig>({
    enabled: false,
    interval: 30,
    pauseOnInactive: true,
  });

  const { isConnected, send } = useWebSocket({
    onConnect: () => {
      // Subscribe to dashboard updates
      send({
        type: 'subscribe',
        dashboardId,
      });
    },
    onMessage: (message) => {
      if (message.type === 'data_update') {
        onRefresh?.();
      }
    },
  });

  const intervals = [
    { value: 5, label: '5 seconds' },
    { value: 10, label: '10 seconds' },
    { value: 30, label: '30 seconds' },
    { value: 60, label: '1 minute' },
    { value: 300, label: '5 minutes' },
    { value: 600, label: '10 minutes' },
  ];

  return (
    <Card className="p-4">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-primary" />
            <h3 className="font-semibold">Live Dashboard</h3>
          </div>
          <Badge variant={isConnected ? 'default' : 'secondary'}>
            {isConnected ? (
              <>
                <Wifi className="w-3 h-3 mr-1" />
                Connected
              </>
            ) : (
              <>
                <WifiOff className="w-3 h-3 mr-1" />
                Disconnected
              </>
            )}
          </Badge>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="auto-refresh">Auto Refresh</Label>
            <Switch
              id="auto-refresh"
              checked={config.enabled}
              onCheckedChange={(enabled) =>
                setConfig((prev) => ({ ...prev, enabled }))
              }
            />
          </div>

          {config.enabled && (
            <>
              <div className="space-y-2">
                <Label htmlFor="refresh-interval">Refresh Interval</Label>
                <Select
                  value={config.interval.toString()}
                  onValueChange={(value) =>
                    setConfig((prev) => ({ ...prev, interval: parseInt(value) }))
                  }
                >
                  <SelectTrigger id="refresh-interval">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {intervals.map((interval) => (
                      <SelectItem key={interval.value} value={interval.value.toString()}>
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4" />
                          {interval.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between">
                <Label htmlFor="pause-inactive">Pause when inactive</Label>
                <Switch
                  id="pause-inactive"
                  checked={config.pauseOnInactive}
                  onCheckedChange={(pauseOnInactive) =>
                    setConfig((prev) => ({ ...prev, pauseOnInactive }))
                  }
                />
              </div>
            </>
          )}
        </div>

        <div className="pt-3 border-t">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => onRefresh?.()}
          >
            <Zap className="w-4 h-4 mr-2" />
            Refresh Now
          </Button>
        </div>
      </div>
    </Card>
  );
}

// Auto-refresh hook
export function useAutoRefresh(
  callback: () => void,
  interval: number,
  enabled: boolean = true
) {
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  useEffect(() => {
    if (!enabled) return;

    const timer = setInterval(() => {
      callback();
      setLastRefresh(new Date());
    }, interval * 1000);

    return () => clearInterval(timer);
  }, [callback, interval, enabled]);

  return { lastRefresh };
}
