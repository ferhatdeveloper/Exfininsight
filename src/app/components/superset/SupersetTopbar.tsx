import { useState } from 'react';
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/app/components/ui/popover';
import { 
  Database, 
  Code2, 
  Sparkles, 
  User, 
  Settings, 
  LogOut, 
  Globe,
  Bell,
  HelpCircle,
  BarChart3,
  Search,
  Table
} from 'lucide-react';
import { DataSourceModal } from '@/app/components/data-sources/DataSourceModal';
import { NotificationCenter } from '@/app/components/notifications/NotificationCenter';
import { CompanySelector } from '@/app/components/view-builder/CompanySelector';
import { useI18n, languageMetadata, type Language } from '@/i18n';

interface SupersetTopbarProps {
  onSQLLabClick?: () => void;
  onAIChatClick?: () => void;
  onDashboardClick?: () => void;
  onDataSourcesClick?: () => void;
  onExploreClick?: () => void;
  onDatasetsClick?: () => void;
  onLogout?: () => void;
  onSettingsClick?: () => void;
  currentPath?: string; // Add current path for active state
  user?: { name?: string; email?: string }; // User info
}

export function SupersetTopbar({ 
  onSQLLabClick, 
  onAIChatClick,
  onDashboardClick,
  onDataSourcesClick,
  onExploreClick,
  onDatasetsClick,
  onLogout,
  onSettingsClick,
  currentPath,
  user
}: SupersetTopbarProps) {
  const [showDataSourceModal, setShowDataSourceModal] = useState(false);
  const [currentView, setCurrentView] = useState<'dashboard' | 'sqllab' | 'aichat'>('dashboard');
  const { language, setLanguage, t } = useI18n();

  const handleSQLLabClick = () => {
    setCurrentView('sqllab');
    onSQLLabClick?.();
  };

  const handleAIChatClick = () => {
    setCurrentView('aichat');
    onAIChatClick?.();
  };

  const handleDashboardClick = () => {
    setCurrentView('dashboard');
    onDashboardClick?.();
  };

  const handleDataSourcesClick = () => {
    onDataSourcesClick?.();
  };

  const handleLogout = () => {
    if (onLogout) {
      onLogout();
    } else {
      // Default logout behavior
      localStorage.removeItem('exfin_access_token');
      localStorage.removeItem('exfin_user');
      window.location.reload();
    }
  };

  return (
    <>
      <div className="bg-white border-b border-slate-200 shadow-sm">
        <div className="flex items-center justify-between px-6 h-16">
          {/* Logo & Brand */}
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-primary">EXFIN Insight</h1>
                <p className="text-xs text-muted-foreground">Enterprise BI Platform</p>
              </div>
            </div>

            {/* Main Navigation */}
            <nav className="flex items-center gap-1">
              <Button 
                variant="ghost" 
                className={`gap-2 ${currentPath?.startsWith('/dashboard') ? 'bg-slate-100 text-primary' : ''}`}
                onClick={handleDashboardClick}
              >
                <BarChart3 className="w-4 h-4" />
                Dashboards
              </Button>
              
              <Button 
                variant="ghost" 
                className={`gap-2 ${currentPath === '/explore' ? 'bg-slate-100 text-primary' : ''}`}
                onClick={onExploreClick}
              >
                <Search className="w-4 h-4" />
                Explore
              </Button>
              
              <Button 
                variant="ghost" 
                className={`gap-2 ${currentPath === '/datasets' ? 'bg-slate-100 text-primary' : ''}`}
                onClick={onDatasetsClick}
              >
                <Table className="w-4 h-4" />
                Datasets
              </Button>
              
              <Button 
                variant="ghost" 
                className={`gap-2 ${currentPath === '/sqllab' ? 'bg-slate-100 text-primary' : ''}`}
                onClick={handleSQLLabClick}
              >
                <Code2 className="w-4 h-4" />
                SQL Lab
              </Button>
              
              <Button 
                variant="ghost" 
                className={`gap-2 text-accent hover:text-accent ${currentPath === '/aichat' ? 'bg-accent/10' : ''}`}
                onClick={handleAIChatClick}
              >
                <Sparkles className="w-4 h-4" />
                AI Chat
              </Button>
              
              <Button 
                variant="ghost" 
                className={`gap-2 ${currentPath === '/datasources' ? 'bg-slate-100 text-primary' : ''}`}
                onClick={handleDataSourcesClick}
              >
                <Database className="w-4 h-4" />
                Sources
              </Button>
            </nav>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            {/* Language Selector */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Globe className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t('settings.language')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {(Object.keys(languageMetadata) as Language[]).map((lang) => (
                  <DropdownMenuItem
                    key={lang}
                    onClick={() => setLanguage(lang)}
                    className={language === lang ? 'bg-accent/10' : ''}
                  >
                    <span className="mr-2">{languageMetadata[lang].flag}</span>
                    {languageMetadata[lang].nativeName}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Notifications */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Bell className="w-4 h-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-96 p-4" align="end">
                <NotificationCenter />
              </PopoverContent>
            </Popover>

            {/* Help */}
            <Button variant="ghost" size="icon">
              <HelpCircle className="w-4 h-4" />
            </Button>

            {/* Divider */}
            <div className="h-8 w-px bg-slate-200 mx-1" />

            {/* Company Selector - Minimal */}
            <CompanySelector 
              onCompanyChange={(company) => {
                console.log('Global company changed:', company);
              }}
            />

            {/* User Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                    <User className="w-4 h-4 text-primary" />
                  </div>
                  <div className="text-left hidden md:block">
                    <div className="text-sm font-medium">{user?.name || 'Admin User'}</div>
                    <div className="text-xs text-muted-foreground">{user?.email || 'admin@exfin.com'}</div>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Hesabım</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <User className="w-4 h-4 mr-2" />
                  Profil
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onSettingsClick}>
                  <Settings className="w-4 h-4 mr-2" />
                  {t('nav.settings')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-destructive" onClick={handleLogout}>
                  <LogOut className="w-4 h-4 mr-2" />
                  {t('nav.logout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Secondary Nav / Breadcrumb Area */}
        <div className="px-6 py-2 bg-slate-50 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>{t('nav.dashboard')}</span>
              <span>/</span>
              <span className="text-foreground font-medium">LOGO & NEBIM Raporları</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Fallback Mode (Backend Bağlantısı Yok)</span>
              </div>
              <span>•</span>
              <span>CORS middleware kontrol edin</span>
            </div>
          </div>
        </div>
      </div>

      {/* Data Source Modal */}
      <DataSourceModal
        isOpen={showDataSourceModal}
        onClose={() => setShowDataSourceModal(false)}
      />
    </>
  );
}