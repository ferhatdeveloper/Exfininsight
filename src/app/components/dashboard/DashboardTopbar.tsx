import React, { useState } from 'react';
import { useI18n } from '@/i18n';
import { 
  LayoutDashboard, 
  Database, 
  User,
  LogOut,
  RefreshCw,
  Settings,
  Bell,
  Home,
  FileBarChart,
  Clock,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/components/ui/select';
import { Badge } from '@/app/components/ui/badge';
import { toast } from 'sonner';
import { SettingsPanel } from '@/app/components/settings/SettingsPanel';
import { NotificationCenter } from '@/app/components/notifications/NotificationCenter';

interface DashboardTopbarProps {
  onOpenDataSources: () => void;
  isRefreshing?: boolean;
  lastRefresh?: Date | null;
  autoRefreshInterval?: number;
  onRefresh?: () => void;
  onAutoRefreshChange?: (interval: number) => void;
}

export function DashboardTopbar({ 
  onOpenDataSources,
  isRefreshing = false,
  lastRefresh = null,
  autoRefreshInterval = 0,
  onRefresh,
  onAutoRefreshChange
}: DashboardTopbarProps) {
  const { t } = useI18n();
  const [showSettings, setShowSettings] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(3);
  
  const formatTimeAgo = (date: Date | null): string => {
    if (!date) return t('common.notYetRefreshed');
    
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 60) return t('common.secondsAgo', { count: seconds });
    
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return t('common.minutesAgo', { count: minutes });
    
    const hours = Math.floor(minutes / 60);
    return t('common.hoursAgo', { count: hours });
  };

  const handleLogout = () => {
    toast.success(t('nav.logout'));
    // Implement logout logic
  };

  return (
    <>
      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
      {showNotifications && <NotificationCenter onClose={() => setShowNotifications(false)} />}
      <div className="bg-primary text-primary-foreground shadow-sm border-b border-primary/20">
        <div className="px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center">
                <FileBarChart className="w-5 h-5 text-accent-foreground" />
              </div>
              <h3 className="text-white">EXFIN Insight</h3>
            </div>

            <nav className="hidden md:flex items-center gap-1">
              <Button variant="ghost" size="sm" className="text-white/90 hover:text-white hover:bg-white/10">
                <Home className="w-4 h-4 mr-2" />
                {t('nav.home')}
              </Button>
              <Button variant="ghost" size="sm" className="text-white/90 hover:text-white hover:bg-white/10">
                <LayoutDashboard className="w-4 h-4 mr-2" />
                {t('nav.dashboards')}
              </Button>
              {/* CRITICAL BUTTON: Data Source Management */}
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenDataSources}
                className="text-white/90 hover:text-white hover:bg-white/10 border border-white/20"
              >
                <Database className="w-4 h-4 mr-2" />
                {t('nav.erpDataSources')}
              </Button>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Refresh Controls */}
            {onRefresh && (
              <>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="text-white/90 hover:text-white hover:bg-white/10 h-8 w-8 md:w-auto p-0 md:px-3"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                  aria-label={t('common.refresh')}
                  title={t('common.refresh')}
                >
                  <RefreshCw className={`w-4 h-4 md:mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span className="hidden md:inline">{t('common.refresh')}</span>
                </Button>
                
                {lastRefresh && (
                  <div className="flex items-center gap-1 px-2 text-xs text-white/70">
                    <Clock className="w-3 h-3" />
                    {formatTimeAgo(lastRefresh)}
                  </div>
                )}
                
                {onAutoRefreshChange && (
                  <Select 
                    value={String(autoRefreshInterval)} 
                    onValueChange={(value) => onAutoRefreshChange(Number(value))}
                  >
                    <SelectTrigger className="w-32 h-8 text-xs bg-white/10 border-white/20 text-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">{t('common.off')}</SelectItem>
                      <SelectItem value="10">{t('common.secondsCount', { count: 10 })}</SelectItem>
                      <SelectItem value="30">{t('common.secondsCount', { count: 30 })}</SelectItem>
                      <SelectItem value="60">{t('common.minutesCount', { count: 1 })}</SelectItem>
                      <SelectItem value="300">{t('common.minutesCount', { count: 5 })}</SelectItem>
                      <SelectItem value="600">{t('common.minutesCount', { count: 10 })}</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </>
            )}
            
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-white/90 hover:text-white hover:bg-white/10"
              onClick={() => setShowNotifications(true)}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <Badge className="absolute top-0 right-0 bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                  {unreadNotifications}
                </Badge>
              )}
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              className="text-white/90 hover:text-white hover:bg-white/10"
              onClick={() => setShowSettings(true)}
            >
              <Settings className="w-4 h-4" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="text-white/90 hover:text-white hover:bg-white/10">
                  <User className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56">
                <DropdownMenuLabel className="font-normal">
                  {t('settings.profileSettings')}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <User className="mr-2 h-4 w-4" />
                  <span>{t('nav.myProfile')}</span>
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span onClick={handleLogout}>{t('auth.logout')}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </>
  );
}
