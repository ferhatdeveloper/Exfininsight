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
import { useI18n, languageMetadata } from '@/i18n';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';

interface UserMenuProps {
  userEmail?: string;
  userName?: string;
}

export function UserMenu({ userEmail, userName }: UserMenuProps) {
  const { language, setLanguage } = useI18n();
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
      
      toast.success('Başarıyla çıkış yapıldı');
      // Page will reload and redirect to auth via App.tsx
    } catch (error: any) {
      toast.error(error.message || 'Çıkış yapılamadı');
    } finally {
      setLoading(false);
    }
  };

  const handleThemeToggle = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    // TODO: Implement actual theme switching
    toast.info(`Tema: ${newTheme === 'light' ? 'Aydınlık' : 'Karanlık'}`);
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
                {userName || 'Kullanıcı'}
              </p>
              <p className="text-xs leading-none text-muted-foreground">
                {userEmail || 'email@example.com'}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          
          <DropdownMenuItem onClick={() => setIsProfileOpen(true)}>
            <User className="mr-2 h-4 w-4" />
            <span>Profil</span>
          </DropdownMenuItem>
          
          <DropdownMenuItem onClick={() => setIsSettingsOpen(true)}>
            <Settings className="mr-2 h-4 w-4" />
            <span>Ayarlar</span>
          </DropdownMenuItem>
          
          <DropdownMenuItem>
            <Bell className="mr-2 h-4 w-4" />
            <span>Bildirimler</span>
          </DropdownMenuItem>
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem onClick={handleThemeToggle}>
            {theme === 'light' ? (
              <Moon className="mr-2 h-4 w-4" />
            ) : (
              <Sun className="mr-2 h-4 w-4" />
            )}
            <span>Tema Değiştir</span>
          </DropdownMenuItem>
          
          <DropdownMenuItem>
            <HelpCircle className="mr-2 h-4 w-4" />
            <span>Yardım</span>
          </DropdownMenuItem>
          
          <DropdownMenuSeparator />
          
          <DropdownMenuItem 
            onClick={handleLogout}
            disabled={loading}
            className="text-red-600 focus:text-red-600"
          >
            <LogOut className="mr-2 h-4 w-4" />
            <span>{loading ? 'Çıkış yapılıyor...' : 'Çıkış Yap'}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Profile Dialog */}
      <Dialog open={isProfileOpen} onOpenChange={setIsProfileOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Profil Bilgileri</DialogTitle>
            <DialogDescription>
              Hesap bilgilerinizi görüntüleyin ve düzenleyin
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
              <Label htmlFor="profile-name">Ad Soyad</Label>
              <Input
                id="profile-name"
                defaultValue={userName || ''}
                placeholder="Ad Soyad"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="profile-email">E-posta</Label>
              <Input
                id="profile-email"
                type="email"
                value={userEmail || ''}
                disabled
                className="bg-muted"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="profile-company">Şirket</Label>
              <Input
                id="profile-company"
                placeholder="Şirket Adı"
              />
            </div>
            
            <Button className="w-full">
              Profili Güncelle
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Settings Dialog */}
      <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ayarlar</DialogTitle>
            <DialogDescription>
              Uygulama tercihlerinizi yapılandırın
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="settings-language">
                <Globe className="inline mr-2 h-4 w-4" />
                Dil
              </Label>
              <Select value={language} onValueChange={(v: any) => setLanguage(v)}>
                <SelectTrigger id="settings-language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(languageMetadata).map(([code, meta]) => (
                    <SelectItem key={code} value={code}>
                      {meta.flag} {meta.nativeName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="settings-theme">
                {theme === 'light' ? (
                  <Sun className="inline mr-2 h-4 w-4" />
                ) : (
                  <Moon className="inline mr-2 h-4 w-4" />
                )}
                Tema
              </Label>
              <Select value={theme} onValueChange={(v: any) => setTheme(v)}>
                <SelectTrigger id="settings-theme">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="light">🌞 Aydınlık</SelectItem>
                  <SelectItem value="dark">🌙 Karanlık</SelectItem>
                  <SelectItem value="auto">⚙️ Otomatik</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="settings-timezone">Saat Dilimi</Label>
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
              Ayarları Kaydet
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
