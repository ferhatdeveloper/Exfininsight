import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { AIProviderSettings } from './AIProviderSettings';
import { AlertManager } from '@/app/components/alerts/AlertManager';
import { 
  Brain, 
  Bell, 
  Database, 
  User, 
  Shield,
  Palette
} from 'lucide-react';

export function SettingsPage() {
  return (
    <div className="h-full bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold">Ayarlar</h1>
          <p className="text-muted-foreground mt-1">
            EXFIN Insight platform ayarlarını yönetin
          </p>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="ai" className="space-y-6">
          <TabsList className="grid grid-cols-6 w-full">
            <TabsTrigger value="ai" className="gap-2">
              <Brain className="w-4 h-4" />
              AI Providers
            </TabsTrigger>
            <TabsTrigger value="alerts" className="gap-2">
              <Bell className="w-4 h-4" />
              Uyarılar
            </TabsTrigger>
            <TabsTrigger value="datasources" className="gap-2">
              <Database className="w-4 h-4" />
              Veri Kaynakları
            </TabsTrigger>
            <TabsTrigger value="users" className="gap-2">
              <User className="w-4 h-4" />
              Kullanıcılar
            </TabsTrigger>
            <TabsTrigger value="security" className="gap-2">
              <Shield className="w-4 h-4" />
              Güvenlik
            </TabsTrigger>
            <TabsTrigger value="appearance" className="gap-2">
              <Palette className="w-4 h-4" />
              Görünüm
            </TabsTrigger>
          </TabsList>

          <TabsContent value="ai">
            <AIProviderSettings />
          </TabsContent>

          <TabsContent value="alerts">
            <AlertManager />
          </TabsContent>

          <TabsContent value="datasources">
            <div className="text-center py-12 text-muted-foreground">
              <Database className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>Veri Kaynakları ayarları yakında...</p>
            </div>
          </TabsContent>

          <TabsContent value="users">
            <div className="text-center py-12 text-muted-foreground">
              <User className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>Kullanıcı yönetimi yakında...</p>
            </div>
          </TabsContent>

          <TabsContent value="security">
            <div className="text-center py-12 text-muted-foreground">
              <Shield className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>Güvenlik ayarları yakında...</p>
            </div>
          </TabsContent>

          <TabsContent value="appearance">
            <div className="text-center py-12 text-muted-foreground">
              <Palette className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p>Görünüm ayarları yakında...</p>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
