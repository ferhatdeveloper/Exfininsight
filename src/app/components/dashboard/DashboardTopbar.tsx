import React, { useState } from 'react';
import { useI18n } from '@/i18n';
import { 
  LayoutDashboard, 
  FileText, 
  Database, 
  MessageSquare, 
  User,
  LogOut,
  ChevronDown,
  RefreshCw,
  Settings,
  Bell,
  Check,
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
import { Avatar, AvatarFallback } from '@/app/components/ui/avatar';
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
    if (!date) return 'Henüz yenilenmedi';
    
    const seconds = Math.floor((new Date().getTime() - date.getTime()) / 1000);
    if (seconds < 60) return `${seconds}s önce`;
    
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}dk önce`;
    
    const hours = Math.floor(minutes / 60);
    return `${hours}sa önce`;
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
                Ana Sayfa
              </Button>
              <Button variant="ghost" size="sm" className="text-white/90 hover:text-white hover:bg-white/10">
                <LayoutDashboard className="w-4 h-4 mr-2" />
                Dashboard'lar
              </Button>
              {/* CRITICAL BUTTON: Data Source Management */}
              <Button
                variant="ghost"
                size="sm"
                onClick={onOpenDataSources}
                className="text-white/90 hover:text-white hover:bg-white/10 border border-white/20"
              >
                <Database className="w-4 h-4 mr-2" />
                ERP / Data Sources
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
                  className="text-white/90 hover:text-white hover:bg-white/10"
                  onClick={onRefresh}
                  disabled={isRefreshing}
                >
                  <RefreshCw className={`w-4 h-4 mr-2 ${isRefreshing ? 'animate-spin' : ''}`} />
                  Yenile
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
                      <SelectItem value="0">Kapalı</SelectItem>
                      <SelectItem value="10">10 saniye</SelectItem>
                      <SelectItem value="30">30 saniye</SelectItem>
                      <SelectItem value="60">1 dakika</SelectItem>
                      <SelectItem value="300">5 dakika</SelectItem>
                      <SelectItem value="600">10 dakika</SelectItem>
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
                  Profil Ayarları
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <User className="mr-2 h-4 w-4" />
                  <span>Profilim</span>
                </DropdownMenuItem>
                <DropdownMenuItem>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span onClick={handleLogout}>Çıkış Yap</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </>
  );
}