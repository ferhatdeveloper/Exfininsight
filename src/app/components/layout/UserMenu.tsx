import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui/dropdown-menu';
import { Button } from '@/app/components/ui/button';
import { Avatar, AvatarFallback } from '@/app/components/ui/avatar';
import { 
  User, 
  Settings, 
  LogOut, 
  HelpCircle, 
  Bell,
  Moon,
  Sun,
  Globe
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/app/components/ui/dialog';
import { Label } from '@/app/components/ui/label';
import { Input } from '@/app/components/ui/input';
import { useI18n, languageMetadata, type Language } from '@/i18n';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { useTenantCountry } from '@/hooks/useTenantCountry';
import type { TenantCountry } from '@/lib/tenant-country';

interface UserMenuProps {
  userEmail?: string;
  userName?: string;
}

export function UserMenu({ userEmail, userName }: UserMenuProps) {
  const { language, setLanguage, t } = useI18n();
  const { country, setCountry } = useTenantCountry();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Get initials for avatar
  const getInitials = (name?: string, email?: string) => {
    if (name) {
      return name
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }
    if (email) {
      return email.slice(0, 2).toUpperCase();
    }
    return 'U';
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      
      toast.success(t('auth.logoutSuccess'));
      // Page will reload and redirect to auth via App.tsx
    } catch (error: any) {
      toast.error(error.message || t('auth.logoutFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleThemeToggle = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    // TODO: Implement actual theme switching
    toast.info(`${t('settings.theme')}: ${newTheme === 'light' ? t('settings.light') : t('settings.dark')}`);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="relative h-10 w-10 rounded-full">
            <Avatar className="h-10 w-10">
              <AvatarFallback className="bg-blue-600 text-white">
                {getInitials(userName, userEmail)}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56" align="end">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium leading-none">
                {userName || t('common.user')}
              </p>
              <p className="text-xs leading-none text-muted-foreground">
                {userEmail || 'email@example.com'}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          
          <DropdownMenuItem onClick={() => setIsProfileOpen(true)}>
            <User className="mr-2 h-4 w-4" />
            <span>{t('nav.profile')}</span>
          </DropdownMenuItem>
          
          <DropdownMenuItem onClick={() => setIsSettingsOpen(true)}>
            <Settings className="mr-2 h-4 w-4" />
            <span>{t('nav.settings')}</span>
          </DropdownMenuItem>
          
          <DropdownMenuItem>
            <Bell className="mr-2 h-4 w-4" />
            <span>{t('settings.notifications')}</span>
          </DropdownMenuItem>
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem onClick={handleThemeToggle}>
            {theme === 'light' ? (
              <Moon className="mr-2 h-4 w-4" />
            ) : (
              <Sun className="mr-2 h-4 w-4" />
            )}
            <span>{t('common.toggleTheme')}</span>
          </DropdownMenuItem>
          
          <DropdownMenuItem>
            <HelpCircle className="mr-2 h-4 w-4" />
            <span>{t('common.help')}</span>
          </DropdownMenuItem>
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem 
            onClick={handleLogout}
            disabled={loading}
            className="text-red-600 focus:text-red-600"
          >
            <LogOut className="mr-2 h-4 w-4" />
            <span>{loading ? t('auth.loggingOut') : t('auth.logout')}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Profile Dialog */}
      <Dialog open={isProfileOpen} onOpenChange={setIsProfileOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('settings.profileInfo')}</DialogTitle>
            <DialogDescription>
              {t('settings.profileDesc')}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="flex justify-center">
              <Avatar className="h-24 w-24">
                <AvatarFallback className="bg-blue-600 text-white text-2xl">
                  {getInitials(userName, userEmail)}
                </AvatarFallback>
              </Avatar>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="profile-name">{t('settings.name')}</Label>
              <Input
                id="profile-name"
                defaultValue={userName || ''}
                placeholder={t('settings.name')}
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="profile-email">{t('settings.email')}</Label>
              <Input
                id="profile-email"
                type="email"
                value={userEmail || ''}
                disabled
                className="bg-muted"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="profile-company">{t('settings.company')}</Label>
              <Input
                id="profile-company"
                placeholder={t('settings.companyPlaceholder')}
              />
            </div>
            
            <Button className="w-full">
              {t('settings.updateProfile')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Settings Dialog */}
      <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('settings.title')}</DialogTitle>
            <DialogDescription>
              {t('settings.preferencesDesc')}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="settings-language">
                <Globe className="inline mr-2 h-4 w-4" />
                {t('settings.language')}
              </Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as Language)}>
                <SelectTrigger id="settings-language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(languageMetadata) as Language[]).map((code) => (
                    <SelectItem key={code} value={code}>
                      {languageMetadata[code].flag} {languageMetadata[code].nativeName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="settings-country">Ülke / bölge</Label>
              <Select
                value={country}
                onValueChange={(v) => setCountry(v as TenantCountry)}
              >
                <SelectTrigger id="settings-country">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="IQ">Irak (varsayılan)</SelectItem>
                  <SelectItem value="TR">Türkiye</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Türkiye dışında vergi paket raporları gizlenir.
              </p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="settings-theme">
                {theme === 'light' ? (
                  <Sun className="inline mr-2 h-4 w-4" />
                ) : (
                  <Moon className="inline mr-2 h-4 w-4" />
                )}
                {t('settings.theme')}
              </Label>
              <Select value={theme} onValueChange={(v: any) => setTheme(v)}>
                <SelectTrigger id="settings-theme">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">🌞 {t('settings.light')}</SelectItem>
                  <SelectItem value="dark">🌙 {t('settings.dark')}</SelectItem>
                  <SelectItem value="auto">⚙️ {t('common.auto')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="settings-timezone">{t('settings.timezone')}</Label>
              <Select defaultValue="Europe/Istanbul">
                <SelectTrigger id="settings-timezone">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Europe/Istanbul">🇹🇷 İstanbul (UTC+3)</SelectItem>
                  <SelectItem value="Asia/Riyadh">🇸🇦 Riyad (UTC+3)</SelectItem>
                  <SelectItem value="Europe/London">🇬🇧 Londra (UTC+0)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <Button className="w-full">
              {t('settings.saveSettings')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
