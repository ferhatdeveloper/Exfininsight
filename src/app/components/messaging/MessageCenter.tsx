import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Textarea } from '@/app/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Badge } from '@/app/components/ui/badge';
import { Switch } from '@/app/components/ui/switch';
import { MessagingService } from '@/lib/messaging-service';
import { toast } from 'sonner';
import { 
  Send, 
  MessageCircle, 
  Mail, 
  Phone, 
  Calendar,
  CheckCircle2,
  Clock,
  XCircle
} from 'lucide-react';

interface MessageCenterProps {
  reportData?: any;
  onBack?: () => void;
}

export function MessageCenter({ reportData, onBack }: MessageCenterProps) {
  const [loading, setLoading] = useState(false);
  
  // Channel toggles
  const [channels, setChannels] = useState({
    whatsapp: false,
    telegram: false,
    email: true,
    sms: false
  });

  // Recipients
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [telegramChatId, setTelegramChatId] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [smsNumber, setSmsNumber] = useState('');

  // Message
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  // Schedule
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');

  const handleSend = async () => {
    setLoading(true);
    const results = [];

    try {
      // WhatsApp
      if (channels.whatsapp && whatsappNumber) {
        const result = await MessagingService.sendWhatsApp(
          whatsappNumber,
          message
        );
        results.push({ channel: 'WhatsApp', ...result });
      }

      // Telegram
      if (channels.telegram && telegramChatId) {
        const result = await MessagingService.sendTelegram(
          telegramChatId,
          message
        );
        results.push({ channel: 'Telegram', ...result });
      }

      // Email
      if (channels.email && emailAddress) {
        const result = await MessagingService.sendEmail(
          emailAddress,
          subject || 'EXFIN Insight - Rapor',
          `<html><body><p>${message.replace(/\n/g, '<br>')}</p></body></html>`
        );
        results.push({ channel: 'Email', ...result });
      }

      // SMS
      if (channels.sms && smsNumber) {
        const result = await MessagingService.sendSMS(
          smsNumber,
          message
        );
        results.push({ channel: 'SMS', ...result });
      }

      // Show results
      const successful = results.filter(r => r.success).length;
      const failed = results.filter(r => !r.success).length;

      if (successful > 0) {
        toast.success(`${successful} mesaj başarıyla gönderildi!`);
      }
      if (failed > 0) {
        toast.error(`${failed} mesaj gönderilemedi`);
      }

    } catch (error: any) {
      toast.error(error.message || 'Gönderme hatası');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold">Mesaj Merkezi</h2>
        <p className="text-muted-foreground">
          Raporlarınızı WhatsApp, Telegram, Email ve SMS ile gönderin
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-6">
          {/* Channels */}
          <Card>
            <CardHeader>
              <CardTitle>Kanal Seçimi</CardTitle>
              <CardDescription>Mesajı göndermek istediğiniz kanalları seçin</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="flex items-center space-x-2">
                  <Switch
                    id="whatsapp"
                    checked={channels.whatsapp}
                    onCheckedChange={(v) => setChannels({ ...channels, whatsapp: v })}
                  />
                  <Label htmlFor="whatsapp" className="flex items-center gap-2 cursor-pointer">
                    <MessageCircle className="h-4 w-4 text-green-600" />
                    WhatsApp
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    id="telegram"
                    checked={channels.telegram}
                    onCheckedChange={(v) => setChannels({ ...channels, telegram: v })}
                  />
                  <Label htmlFor="telegram" className="flex items-center gap-2 cursor-pointer">
                    <Send className="h-4 w-4 text-blue-500" />
                    Telegram
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    id="email"
                    checked={channels.email}
                    onCheckedChange={(v) => setChannels({ ...channels, email: v })}
                  />
                  <Label htmlFor="email" className="flex items-center gap-2 cursor-pointer">
                    <Mail className="h-4 w-4 text-red-600" />
                    Email
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Switch
                    id="sms"
                    checked={channels.sms}
                    onCheckedChange={(v) => setChannels({ ...channels, sms: v })}
                  />
                  <Label htmlFor="sms" className="flex items-center gap-2 cursor-pointer">
                    <Phone className="h-4 w-4 text-purple-600" />
                    SMS
                  </Label>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Recipients */}
          <Card>
            <CardHeader>
              <CardTitle>Alıcılar</CardTitle>
              <CardDescription>Her kanal için alıcı bilgilerini girin</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {channels.whatsapp && (
                <div className="space-y-2">
                  <Label htmlFor="whatsapp-number">
                    <MessageCircle className="inline h-4 w-4 mr-2 text-green-600" />
                    WhatsApp Numarası
                  </Label>
                  <Input
                    id="whatsapp-number"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="+90 555 123 4567"
                  />
                </div>
              )}

              {channels.telegram && (
                <div className="space-y-2">
                  <Label htmlFor="telegram-chat">
                    <Send className="inline h-4 w-4 mr-2 text-blue-500" />
                    Telegram Chat ID
                  </Label>
                  <Input
                    id="telegram-chat"
                    value={telegramChatId}
                    onChange={(e) => setTelegramChatId(e.target.value)}
                    placeholder="@username veya chat_id"
                  />
                </div>
              )}

              {channels.email && (
                <div className="space-y-2">
                  <Label htmlFor="email-address">
                    <Mail className="inline h-4 w-4 mr-2 text-red-600" />
                    Email Adresi
                  </Label>
                  <Input
                    id="email-address"
                    type="email"
                    value={emailAddress}
                    onChange={(e) => setEmailAddress(e.target.value)}
                    placeholder="user@example.com"
                  />
                </div>
              )}

              {channels.sms && (
                <div className="space-y-2">
                  <Label htmlFor="sms-number">
                    <Phone className="inline h-4 w-4 mr-2 text-purple-600" />
                    SMS Numarası
                  </Label>
                  <Input
                    id="sms-number"
                    value={smsNumber}
                    onChange={(e) => setSmsNumber(e.target.value)}
                    placeholder="+90 555 123 4567"
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Message */}
          <Card>
            <CardHeader>
              <CardTitle>Mesaj İçeriği</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {channels.email && (
                <div className="space-y-2">
                  <Label htmlFor="subject">Konu (Email için)</Label>
                  <Input
                    id="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="EXFIN Insight - Rapor"
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="message">Mesaj</Label>
                <Textarea
                  id="message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Mesajınızı yazın..."
                  rows={8}
                />
                <p className="text-xs text-muted-foreground">
                  {message.length} karakter
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Schedule */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Zamanlama</CardTitle>
                  <CardDescription>İsteğe bağlı: Mesajı ileri bir tarihte gönderin</CardDescription>
                </div>
                <Switch
                  checked={isScheduled}
                  onCheckedChange={setIsScheduled}
                />
              </div>
            </CardHeader>
            {isScheduled && (
              <CardContent className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="scheduled-date">Tarih</Label>
                  <Input
                    id="scheduled-date"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="scheduled-time">Saat</Label>
                  <Input
                    id="scheduled-time"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                  />
                </div>
              </CardContent>
            )}
          </Card>

          {/* Actions */}
          <div className="flex gap-2">
            <Button onClick={handleSend} disabled={loading} className="flex-1">
              <Send className="mr-2 h-4 w-4" />
              {loading ? 'Gönderiliyor...' : isScheduled ? 'Zamanla' : 'Gönder'}
            </Button>
            {onBack && (
              <Button onClick={onBack} variant="outline">
                İptal
              </Button>
            )}
          </div>
        </div>

        {/* Sidebar - Quick Templates & History */}
        <div className="space-y-6">
          {/* Quick Templates */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Hızlı Şablonlar</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start text-xs"
                onClick={() => setMessage('📊 Günlük satış raporu hazır. Lütfen inceleyiniz.')}
              >
                Günlük Rapor
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start text-xs"
                onClick={() => setMessage('⚠️ Kritik stok seviyesi uyarısı! Acil müdahale gerekiyor.')}
              >
                Stok Uyarısı
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start text-xs"
                onClick={() => setMessage('💰 Aylık finansal rapor hazırlandı. Detaylar ektedir.')}
              >
                Finansal Rapor
              </Button>
            </CardContent>
          </Card>

          {/* Status */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Gönderim Durumu</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span className="text-muted-foreground">12 başarılı</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Clock className="h-4 w-4 text-yellow-600" />
                <span className="text-muted-foreground">3 beklemede</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <XCircle className="h-4 w-4 text-red-600" />
                <span className="text-muted-foreground">1 başarısız</span>
              </div>
            </CardContent>
          </Card>

          {/* Info */}
          <Card className="border-blue-200 bg-blue-50">
            <CardHeader>
              <CardTitle className="text-sm">💡 İpucu</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2">
              <p>• WhatsApp için Twilio veya Offici API gereklidir</p>
              <p>• Telegram için Bot Token ayarlanmalı</p>
              <p>• Email için SMTP ayarları yapılmalı</p>
              <p>• SMS için Twilio veya yerel sağlayıcı gerekli</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
