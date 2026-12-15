import React, { useState } from 'react';
import { useI18n, languageMetadata, type Language } from '@/i18n';
import {
  Settings,
  User,
  Database,
  Bell,
  Globe,
  Palette,
  Shield,
  Save,
  X,
  Moon,
  Sun,
  Monitor,
  Check,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Switch } from '@/app/components/ui/switch';
import { Separator } from '@/app/components/ui/separator';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { toast } from 'sonner';
import { useTenantCountry } from '@/hooks/useTenantCountry';
import type { TenantCountry } from '@/lib/tenant-country';

interface SettingsPanelProps {
  onClose: () => void;
}

interface UserSettings {
  name: string;
  email: string;
  company: string;
  phone: string;
  language: string;
  theme: 'light' | 'dark' | 'system';
  dateFormat: string;
  numberFormat: string;
  timezone: string;
}

interface ConnectionSettings {
  type: 'MSSQL' | 'PostgreSQL' | 'API';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  apiUrl: string;
  apiKey: string;
  timeout: number;
  maxConnections: number;
}

interface NotificationSettings {
  emailNotifications: boolean;
  pushNotifications: boolean;
  smsNotifications: boolean;
  reportCompletion: boolean;
  errorAlerts: boolean;
  weeklyDigest: boolean;
  marketingEmails: boolean;
}

export function SettingsPanel({ onClose }: SettingsPanelProps) {
  const { t, language, setLanguage } = useI18n();
  const { country, setCountry } = useTenantCountry();

  const [userSettings, setUserSettings] = useState<UserSettings>({
    name: 'Demo User',
    email: 'demo@exfin.com',
    company: 'EXFIN Demo',
    phone: '+90 555 123 4567',
    language: language,
    theme: 'system',
    dateFormat: 'DD/MM/YYYY',
    numberFormat: '1.234,56',
    timezone: 'Europe/Istanbul',
  });

  const [connectionSettings, setConnectionSettings] = useState<ConnectionSettings>({
    type: 'API',
    host: '192.168.1.100',
    port: 8080,
    database: 'LOGO_001_2025',
    username: 'sa',
    password: '',
    apiUrl: import.meta.env.VITE_CUSTOMER_API_URL || '',
    apiKey: import.meta.env.VITE_CUSTOMER_API_KEY || '',
    timeout: 30000,
    maxConnections: 100,
  });

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({
    emailNotifications: true,
    pushNotifications: true,
    smsNotifications: false,
    reportCompletion: true,
    errorAlerts: true,
    weeklyDigest: true,
    marketingEmails: false,
  });

  const [isSaving, setIsSaving] = useState(false);

  const handleSaveUserSettings = async () => {
    setIsSaving(true);
    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Change language if changed
      if (userSettings.language !== language) {
        setLanguage(userSettings.language as any);
      }

      // Apply theme
      document.documentElement.classList.remove('light', 'dark');
      if (userSettings.theme === 'system') {
        const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        document.documentElement.classList.add(systemTheme);
      } else {
        document.documentElement.classList.add(userSettings.theme);
      }

      toast.success(t('settings.saved'));
    } catch (error) {
      toast.error(t('settings.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveConnectionSettings = async () => {
    setIsSaving(true);
    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));
      toast.success(t('settings.connectionSaved'));
    } catch (error) {
      toast.error(t('settings.connectionFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    toast.loading(t('settings.testingConnection'));
    try {
      // Simulate connection test
      await new Promise((resolve) => setTimeout(resolve, 2000));
      toast.success(t('settings.connectionSuccess'));
    } catch (error) {
      toast.error(t('settings.connectionError'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div className="flex items-center gap-2">
            <Settings className="w-6 h-6" />
            <CardTitle className="text-2xl">{t('settings.title')}</CardTitle>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </CardHeader>

        <Separator />

        <CardContent className="flex-1 overflow-y-auto p-6">
          <Tabs defaultValue="profile" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="profile" className="flex items-center gap-2">
                <User className="w-4 h-4" />
                {t('settings.profile')}
              </TabsTrigger>
              <TabsTrigger value="connection" className="flex items-center gap-2">
                <Database className="w-4 h-4" />
                {t('settings.connection')}
              </TabsTrigger>
              <TabsTrigger value="notifications" className="flex items-center gap-2">
                <Bell className="w-4 h-4" />
                {t('settings.notifications')}
              </TabsTrigger>
              <TabsTrigger value="preferences" className="flex items-center gap-2">
                <Palette className="w-4 h-4" />
                {t('settings.preferences')}
              </TabsTrigger>
            </TabsList>

            {/* Profile Tab */}
            <TabsContent value="profile" className="space-y-6 mt-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">{t('settings.name')}</Label>
                  <Input
                    id="name"
                    value={userSettings.name}
                    onChange={(e) => setUserSettings({ ...userSettings, name: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">{t('settings.email')}</Label>
                  <Input
                    id="email"
                    type="email"
                    value={userSettings.email}
                    onChange={(e) => setUserSettings({ ...userSettings, email: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="company">{t('settings.company')}</Label>
                  <Input
                    id="company"
                    value={userSettings.company}
                    onChange={(e) => setUserSettings({ ...userSettings, company: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone">{t('settings.phone')}</Label>
                  <Input
                    id="phone"
                    value={userSettings.phone}
                    onChange={(e) => setUserSettings({ ...userSettings, phone: e.target.value })}
                  />
                </div>
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label className="text-base">{t('settings.twoFactorAuth')}</Label>
                  <p className="text-sm text-muted-foreground">
                    {t('settings.twoFactorAuthDesc')}
                  </p>
                </div>
                <Switch />
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button onClick={handleSaveUserSettings} disabled={isSaving}>
                  {isSaving ? (
                    <>{t('common.saving')}</>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      {t('common.save')}
                    </>
                  )}
                </Button>
              </div>
            </TabsContent>

            {/* Connection Tab */}
            <TabsContent value="connection" className="space-y-6 mt-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t('settings.connectionType')}</Label>
                  <Select
                    value={connectionSettings.type}
                    onValueChange={(value: 'MSSQL' | 'PostgreSQL' | 'API') =>
                      setConnectionSettings({ ...connectionSettings, type: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="API">API Service (Recommended)</SelectItem>
                      <SelectItem value="MSSQL">MSSQL Direct</SelectItem>
                      <SelectItem value="PostgreSQL">PostgreSQL Direct</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {connectionSettings.type === 'API' ? (
                  <>
                    <div className="space-y-2">
                      <Label>{t('settings.apiUrl')}</Label>
                      <Input
                        value={connectionSettings.apiUrl}
                        onChange={(e) =>
                          setConnectionSettings({ ...connectionSettings, apiUrl: e.target.value })
                        }
                        placeholder="http://192.168.1.100:8080/api"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>{t('settings.apiKey')}</Label>
                      <Input
                        type="password"
                        value={connectionSettings.apiKey}
                        onChange={(e) =>
                          setConnectionSettings({ ...connectionSettings, apiKey: e.target.value })
                        }
                        placeholder="your-secure-api-key"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>{t('settings.host')}</Label>
                        <Input
                          value={connectionSettings.host}
                          onChange={(e) =>
                            setConnectionSettings({ ...connectionSettings, host: e.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>{t('settings.port')}</Label>
                        <Input
                          type="number"
                          value={connectionSettings.port}
                          onChange={(e) =>
                            setConnectionSettings({
                              ...connectionSettings,
                              port: parseInt(e.target.value),
                            })
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>{t('settings.database')}</Label>
                        <Input
                          value={connectionSettings.database}
                          onChange={(e) =>
                            setConnectionSettings({ ...connectionSettings, database: e.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-2">
                        <Label>{t('settings.username')}</Label>
                        <Input
                          value={connectionSettings.username}
                          onChange={(e) =>
                            setConnectionSettings({ ...connectionSettings, username: e.target.value })
                          }
                        />
                      </div>

                      <div className="space-y-2 col-span-2">
                        <Label>{t('settings.password')}</Label>
                        <Input
                          type="password"
                          value={connectionSettings.password}
                          onChange={(e) =>
                            setConnectionSettings({ ...connectionSettings, password: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('settings.timeout')}</Label>
                    <Input
                      type="number"
                      value={connectionSettings.timeout}
                      onChange={(e) =>
                        setConnectionSettings({
                          ...connectionSettings,
                          timeout: parseInt(e.target.value),
                        })
                      }
                    />
                    <p className="text-xs text-muted-foreground">{t('settings.milliseconds')}</p>
                  </div>

                  <div className="space-y-2">
                    <Label>{t('settings.maxConnections')}</Label>
                    <Input
                      type="number"
                      value={connectionSettings.maxConnections}
                      onChange={(e) =>
                        setConnectionSettings({
                          ...connectionSettings,
                          maxConnections: parseInt(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={handleTestConnection}>
                  <Database className="w-4 h-4 mr-2" />
                  {t('settings.testConnection')}
                </Button>
                <Button onClick={handleSaveConnectionSettings} disabled={isSaving}>
                  {isSaving ? (
                    <>{t('common.saving')}</>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      {t('common.save')}
                    </>
                  )}
                </Button>
              </div>
            </TabsContent>

            {/* Notifications Tab */}
            <TabsContent value="notifications" className="space-y-6 mt-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label className="text-base">{t('settings.emailNotifications')}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t('settings.emailNotificationsDesc')}
                    </p>
                  </div>
                  <Switch
                    checked={notificationSettings.emailNotifications}
                    onCheckedChange={(checked) =>
                      setNotificationSettings({ ...notificationSettings, emailNotifications: checked })
                    }
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label className="text-base">{t('settings.pushNotifications')}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t('settings.pushNotificationsDesc')}
                    </p>
                  </div>
                  <Switch
                    checked={notificationSettings.pushNotifications}
                    onCheckedChange={(checked) =>
                      setNotificationSettings({ ...notificationSettings, pushNotifications: checked })
                    }
                  />
                </div>

                <Separator />

                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label className="text-base">{t('settings.smsNotifications')}</Label>
                    <p className="text-sm text-muted-foreground">
                      {t('settings.smsNotificationsDesc')}
                    </p>
                  </div>
                  <Switch
                    checked={notificationSettings.smsNotifications}
                    onCheckedChange={(checked) =>
                      setNotificationSettings({ ...notificationSettings, smsNotifications: checked })
                    }
                  />
                </div>

                <Separator />

                <div className="space-y-4 pl-6">
                  <h3 className="font-medium">{t('settings.notificationTypes')}</h3>

                  <div className="flex items-center justify-between">
                    <Label>{t('settings.reportCompletion')}</Label>
                    <Switch
                      checked={notificationSettings.reportCompletion}
                      onCheckedChange={(checked) =>
                        setNotificationSettings({ ...notificationSettings, reportCompletion: checked })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label>{t('settings.errorAlerts')}</Label>
                    <Switch
                      checked={notificationSettings.errorAlerts}
                      onCheckedChange={(checked) =>
                        setNotificationSettings({ ...notificationSettings, errorAlerts: checked })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label>{t('settings.weeklyDigest')}</Label>
                    <Switch
                      checked={notificationSettings.weeklyDigest}
                      onCheckedChange={(checked) =>
                        setNotificationSettings({ ...notificationSettings, weeklyDigest: checked })
                      }
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label>{t('settings.marketingEmails')}</Label>
                    <Switch
                      checked={notificationSettings.marketingEmails}
                      onCheckedChange={(checked) =>
                        setNotificationSettings({ ...notificationSettings, marketingEmails: checked })
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button onClick={handleSaveUserSettings} disabled={isSaving}>
                  {isSaving ? (
                    <>{t('common.saving')}</>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      {t('common.save')}
                    </>
                  )}
                </Button>
              </div>
            </TabsContent>

            {/* Preferences Tab */}
            <TabsContent value="preferences" className="space-y-6 mt-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>{t('settings.language')}</Label>
                  <Select
                    value={userSettings.language}
                    onValueChange={(value) => setUserSettings({ ...userSettings, language: value })}
                  >
                    <SelectTrigger>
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
                  <Label>Ülke / bölge</Label>
                  <Select
                    value={country}
                    onValueChange={(value) => setCountry(value as TenantCountry)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="IQ">Irak (varsayılan)</SelectItem>
                      <SelectItem value="TR">Türkiye</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Türkiye dışında vergi paket raporları menüde gizlenir.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>{t('settings.theme')}</Label>
                  <div className="grid grid-cols-3 gap-4">
                    <Button
                      variant={userSettings.theme === 'light' ? 'default' : 'outline'}
                      className="justify-start"
                      onClick={() => setUserSettings({ ...userSettings, theme: 'light' })}
                    >
                      <Sun className="w-4 h-4 mr-2" />
                      {t('settings.light')}
                      {userSettings.theme === 'light' && <Check className="w-4 h-4 ml-auto" />}
                    </Button>
                    <Button
                      variant={userSettings.theme === 'dark' ? 'default' : 'outline'}
                      className="justify-start"
                      onClick={() => setUserSettings({ ...userSettings, theme: 'dark' })}
                    >
                      <Moon className="w-4 h-4 mr-2" />
                      {t('settings.dark')}
                      {userSettings.theme === 'dark' && <Check className="w-4 h-4 ml-auto" />}
                    </Button>
                    <Button
                      variant={userSettings.theme === 'system' ? 'default' : 'outline'}
                      className="justify-start"
                      onClick={() => setUserSettings({ ...userSettings, theme: 'system' })}
                    >
                      <Monitor className="w-4 h-4 mr-2" />
                      {t('settings.system')}
                      {userSettings.theme === 'system' && <Check className="w-4 h-4 ml-auto" />}
                    </Button>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('settings.dateFormat')}</Label>
                    <Select
                      value={userSettings.dateFormat}
                      onValueChange={(value) => setUserSettings({ ...userSettings, dateFormat: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                        <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                        <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t('settings.numberFormat')}</Label>
                    <Select
                      value={userSettings.numberFormat}
                      onValueChange={(value) =>
                        setUserSettings({ ...userSettings, numberFormat: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1.234,56">1.234,56 (TR)</SelectItem>
                        <SelectItem value="1,234.56">1,234.56 (US)</SelectItem>
                        <SelectItem value="1 234,56">1 234,56 (FR)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>{t('settings.timezone')}</Label>
                  <Select
                    value={userSettings.timezone}
                    onValueChange={(value) => setUserSettings({ ...userSettings, timezone: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Europe/Istanbul">Istanbul (GMT+3)</SelectItem>
                      <SelectItem value="Europe/London">London (GMT+0)</SelectItem>
                      <SelectItem value="America/New_York">New York (GMT-5)</SelectItem>
                      <SelectItem value="Asia/Dubai">Dubai (GMT+4)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button onClick={handleSaveUserSettings} disabled={isSaving}>
                  {isSaving ? (
                    <>{t('common.saving')}</>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      {t('common.save')}
                    </>
                  )}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}