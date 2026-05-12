import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/app/components/ui/dialog';
import { 
  Bell, 
  Plus, 
  Mail, 
  MessageSquare, 
  TrendingUp, 
  TrendingDown,
  AlertCircle,
  Check,
  X,
  Edit,
  Trash2,
  Play,
  Pause
} from 'lucide-react';
import { toast } from 'sonner';

interface Alert {
  id: string;
  name: string;
  description: string;
  metric: string;
  condition: 'greater' | 'less' | 'equal' | 'between';
  threshold: number;
  threshold2?: number;
  frequency: 'realtime' | 'hourly' | 'daily' | 'weekly';
  channels: Array<'email' | 'sms' | 'slack' | 'teams'>;
  enabled: boolean;
  lastTriggered?: Date;
}

const DEMO_ALERTS: Alert[] = [
  {
    id: '1',
    name: 'Kritik Stok Seviyesi',
    description: 'Stok minimum seviyenin altına düştüğünde bildirim gönder',
    metric: 'stok_miktari',
    condition: 'less',
    threshold: 10,
    frequency: 'hourly',
    channels: ['email', 'sms'],
    enabled: true,
    lastTriggered: new Date(Date.now() - 1000 * 60 * 45)
  },
  {
    id: '2',
    name: 'Günlük Ciro Hedefi',
    description: 'Günlük ciro 100.000 TL\'nin üzerine çıktığında bildir',
    metric: 'gunluk_ciro',
    condition: 'greater'
  },
  {
    id: '3',
    name: 'Vade Uyarısı',
    description: 'Vadesi 3 gün içinde dolacak faturalar',
    metric: 'vade_suresi',
    condition: 'less',
    threshold: 3,
    frequency: 'daily',
    channels: ['email', 'slack'],
    enabled: false
  }
];

export function AlertManager() {
  const [alerts, setAlerts] = useState<Alert[]>(DEMO_ALERTS);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newAlert, setNewAlert] = useState<Partial<Alert>>({
    name: '',
    description: '',
    metric: 'stok_miktari',
    condition: 'less',
    threshold: 0,
    frequency: 'hourly',
    channels: ['email'],
    enabled: true
  });

  const toggleAlert = (id: string) => {
    setAlerts(prev => prev.map(alert =>
      alert.id === id ? { ...alert, enabled: !alert.enabled } : alert
    ));
    
    const alert = alerts.find(a => a.id === id);
    toast.success(
      alert?.enabled ? 'Uyarı devre dışı bırakıldı' : 'Uyarı etkinleştirildi',
      { description: alert?.name }
    );
  };

  const deleteAlert = (id: string) => {
    const alert = alerts.find(a => a.id === id);
    setAlerts(prev => prev.filter(a => a.id !== id));
    toast.success('Uyarı silindi', { description: alert?.name });
  };

  const createAlert = () => {
    const alert: Alert = {
      ...newAlert,
      id: Date.now().toString(),
    } as Alert;
    
    setAlerts(prev => [alert, ...prev]);
    setIsCreateOpen(false);
    toast.success('Uyarı oluşturuldu', { description: alert.name });
    
    // Reset form
    setNewAlert({
      name: '',
      description: '',
      metric: 'stok_miktari',
      condition: 'less',
      threshold: 0,
      frequency: 'hourly',
      channels: ['email'],
      enabled: true
    });
  };

  const getConditionIcon = (condition: string) => {
    switch (condition) {
      case 'greater': return <TrendingUp className="w-4 h-4" />;
      case 'less': return <TrendingDown className="w-4 h-4" />;
      default: return <AlertCircle className="w-4 h-4" />;
    }
  };

  const getConditionText = (condition: string) => {
    switch (condition) {
      case 'greater': return 'Büyükse';
      case 'less': return 'Küçükse';
      case 'equal': return 'Eşitse';
      case 'between': return 'Arasındaysa';
      default: return condition;
    }
  };

  const getFrequencyText = (freq: string) => {
    switch (freq) {
      case 'realtime': return 'Anlık';
      case 'hourly': return 'Saatlik';
      case 'daily': return 'Günlük';
      case 'weekly': return 'Haftalık';
      default: return freq;
    }
  };

  const getChannelIcon = (channel: string) => {
    switch (channel) {
      case 'email': return <Mail className="w-3 h-3" />;
      case 'sms': return <MessageSquare className="w-3 h-3" />;
      case 'slack': return <MessageSquare className="w-3 h-3" />;
      case 'teams': return <MessageSquare className="w-3 h-3" />;
      default: return <Bell className="w-3 h-3" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Akıllı Uyarılar</h2>
          <p className="text-muted-foreground mt-1">
            Otomatik bildirimler ve threshold-based alerts
          </p>
        </div>
        
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" />
              Yeni Uyarı
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Yeni Uyarı Oluştur</DialogTitle>
              <DialogDescription>
                Metriklere göre otomatik bildirim kuralı tanımlayın
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="alert-name">Uyarı Adı</Label>
                <Input
                  id="alert-name"
                  value={newAlert.name}
                  onChange={(e) => setNewAlert({ ...newAlert, name: e.target.value })}
                  placeholder="Örn: Kritik Stok Seviyesi"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="alert-desc">Açıklama</Label>
                <Input
                  id="alert-desc"
                  value={newAlert.description}
                  onChange={(e) => setNewAlert({ ...newAlert, description: e.target.value })}
                  placeholder="Uyarı hakkında kısa açıklama"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Metrik</Label>
                  <Select
                    value={newAlert.metric}
                    onValueChange={(value) => setNewAlert({ ...newAlert, metric: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="stok_miktari">Stok Miktarı</SelectItem>
                      <SelectItem value="gunluk_ciro">Günlük Ciro</SelectItem>
                      <SelectItem value="vade_suresi">Vade Süresi</SelectItem>
                      <SelectItem value="musteri_bakiye">Müşteri Bakiye</SelectItem>
                      <SelectItem value="siparis_adedi">Sipariş Adedi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Koşul</Label>
                  <Select
                    value={newAlert.condition}
                    onValueChange={(value: any) => setNewAlert({ ...newAlert, condition: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="greater">Büyükse ({">"}) </SelectItem>
                      <SelectItem value="less">Küçükse ({"<"})</SelectItem>
                      <SelectItem value="equal">Eşitse (=)</SelectItem>
                      <SelectItem value="between">Arasındaysa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="threshold">Eşik Değer</Label>
                <Input
                  id="threshold"
                  type="number"
                  value={newAlert.threshold}
                  onChange={(e) => setNewAlert({ ...newAlert, threshold: parseFloat(e.target.value) })}
                  placeholder="100"
                />
              </div>

              <div className="space-y-2">
                <Label>Kontrol Sıklığı</Label>
                <Select
                  value={newAlert.frequency}
                  onValueChange={(value: any) => setNewAlert({ ...newAlert, frequency: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="realtime">Anlık</SelectItem>
                    <SelectItem value="hourly">Saatlik</SelectItem>
                    <SelectItem value="daily">Günlük</SelectItem>
                    <SelectItem value="weekly">Haftalık</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Bildirim Kanalları</Label>
                <div className="flex gap-2">
                  {(['email', 'sms', 'slack', 'teams'] as const).map(channel => (
                    <Button
                      key={channel}
                      variant={newAlert.channels?.includes(channel) ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => {
                        const channels = newAlert.channels || [];
                        setNewAlert({
                          ...newAlert,
                          channels: channels.includes(channel)
                            ? channels.filter(c => c !== channel)
                            : [...channels, channel]
                        });
                      }}
                      className="gap-2"
                    >
                      {getChannelIcon(channel)}
                      {channel.toUpperCase()}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                İptal
              </Button>
              <Button onClick={createAlert} disabled={!newAlert.name}>
                Oluştur
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Toplam Uyarı</p>
                <p className="text-2xl font-bold">{alerts.length}</p>
              </div>
              <Bell className="w-8 h-8 text-slate-300" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Aktif</p>
                <p className="text-2xl font-bold text-green-600">
                  {alerts.filter(a => a.enabled).length}
                </p>
              </div>
              <Check className="w-8 h-8 text-green-300" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Devre Dışı</p>
                <p className="text-2xl font-bold text-slate-500">
                  {alerts.filter(a => !a.enabled).length}
                </p>
              </div>
              <Pause className="w-8 h-8 text-slate-300" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Son 24 Saat</p>
                <p className="text-2xl font-bold text-blue-600">3</p>
              </div>
              <AlertCircle className="w-8 h-8 text-blue-300" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Alerts List */}
      <div className="space-y-3">
        {alerts.map(alert => (
          <Card key={alert.id} className={alert.enabled ? 'border-l-4 border-l-primary' : ''}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="font-semibold">{alert.name}</h3>
                    {alert.enabled ? (
                      <Badge variant="default" className="gap-1">
                        <Check className="w-3 h-3" />
                        Aktif
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <Pause className="w-3 h-3" />
                        Devre Dışı
                      </Badge>
                    )}
                  </div>
                  
                  <p className="text-sm text-muted-foreground mb-3">
                    {alert.description}
                  </p>

                  <div className="flex items-center gap-4 text-xs">
                    <div className="flex items-center gap-1">
                      {getConditionIcon(alert.condition)}
                      <span className="font-medium">{getConditionText(alert.condition)}</span>
                      <span className="text-primary">{alert.threshold.toLocaleString('tr-TR')}</span>
                    </div>
                    
                    <div className="text-muted-foreground">
                      Kontrol: {getFrequencyText(alert.frequency)}
                    </div>

                    <div className="flex items-center gap-1">
                      {alert.channels.map(channel => (
                        <div key={channel} className="flex items-center gap-1 text-muted-foreground">
                          {getChannelIcon(channel)}
                          <span className="capitalize">{channel}</span>
                        </div>
                      ))}
                    </div>

                    {alert.lastTriggered && (
                      <div className="text-muted-foreground">
                        Son: {new Date(alert.lastTriggered).toLocaleString('tr-TR', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => toggleAlert(alert.id)}
                  >
                    {alert.enabled ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                  </Button>
                  <Button variant="ghost" size="icon">
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => deleteAlert(alert.id)}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}