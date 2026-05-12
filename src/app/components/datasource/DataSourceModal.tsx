import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/app/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/app/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { 
  Database, 
  Server, 
  Link2, 
  CheckCircle2, 
  AlertCircle,
  Loader2,
  Plus,
  Trash2
} from 'lucide-react';

interface DataSource {
  id: string;
  name: string;
  erpSystem: 'LOGO' | 'NEBIM';
  connectionType: 'MSSQL' | 'PostgreSQL' | 'API';
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  apiUrl?: string;
  apiKey?: string;
  firmNo?: string;
  period?: string;
  status: 'connected' | 'disconnected' | 'testing';
}

interface DataSourceModalProps {
  open: boolean;
  onClose: () => void;
}

export function DataSourceModal({ open, onClose }: DataSourceModalProps) {
  const [activeTab, setActiveTab] = useState('list');
  const [dataSources, setDataSources] = useState<DataSource[]>([
    {
      id: '1',
      name: 'LOGO Production',
      erpSystem: 'LOGO',
      connectionType: 'MSSQL',
      host: '192.168.1.100',
      port: 1433,
      database: 'TIGER',
      username: 'sa',
      firmNo: '001',
      period: '2025',
      status: 'connected'
    },
    {
      id: '2',
      name: 'NEBIM Main Store',
      erpSystem: 'NEBIM',
      connectionType: 'MSSQL',
      host: '192.168.1.200',
      port: 1433,
      database: 'NEBIM_V3',
      username: 'nebim_user',
      status: 'connected'
    }
  ]);

  // Form state
  const [formData, setFormData] = useState<Partial<DataSource>>({
    erpSystem: 'LOGO',
    connectionType: 'MSSQL',
    port: 1433
  });
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);

    // Simulate connection test
    setTimeout(() => {
      const success = Math.random() > 0.3; // 70% success rate
      setTestResult({
        success,
        message: success 
          ? 'Bağlantı başarılı! Veritabanına erişim sağlandı.' 
          : 'Bağlantı başarısız! Lütfen bilgileri kontrol edin.'
      });
      setIsTesting(false);
    }, 2000);
  };

  const handleSaveConnection = () => {
    const newSource: DataSource = {
      id: Date.now().toString(),
      name: formData.name || `${formData.erpSystem} Connection`,
      erpSystem: formData.erpSystem!,
      connectionType: formData.connectionType!,
      host: formData.host,
      port: formData.port,
      database: formData.database,
      username: formData.username,
      password: formData.password,
      apiUrl: formData.apiUrl,
      apiKey: formData.apiKey,
      firmNo: formData.firmNo,
      period: formData.period,
      status: 'disconnected'
    };

    setDataSources([...dataSources, newSource]);
    setFormData({
      erpSystem: 'LOGO',
      connectionType: 'MSSQL',
      port: 1433
    });
    setTestResult(null);
    setActiveTab('list');
  };

  const handleDeleteSource = (id: string) => {
    setDataSources(dataSources.filter(ds => ds.id !== id));
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Database className="w-5 h-5" />
            Veri Kaynakları Yönetimi
          </DialogTitle>
          <DialogDescription>
            LOGO ve NEBIM ERP sistemlerine bağlantı ekleyin ve yönetin
          </DialogDescription>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="list">
              <Database className="w-4 h-4 mr-2" />
              Mevcut Bağlantılar
            </TabsTrigger>
            <TabsTrigger value="add">
              <Plus className="w-4 h-4 mr-2" />
              Yeni Bağlantı
            </TabsTrigger>
          </TabsList>

          {/* Mevcut Bağlantılar */}
          <TabsContent value="list" className="space-y-4">
            {dataSources.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <Database className="w-12 h-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">Henüz veri kaynağı eklenmemiş</p>
                  <Button className="mt-4" onClick={() => setActiveTab('add')}>
                    <Plus className="w-4 h-4 mr-2" />
                    Yeni Bağlantı Ekle
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {dataSources.map((source) => (
                  <Card key={source.id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-4">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                            source.erpSystem === 'LOGO' 
                              ? 'bg-primary/10 text-primary' 
                              : 'bg-accent/10 text-accent'
                          }`}>
                            <Server className="w-5 h-5" />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="font-medium">{source.name}</h4>
                              {source.status === 'connected' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-success/10 text-success">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Bağlı
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-muted text-muted-foreground">
                                  <AlertCircle className="w-3 h-3" />
                                  Bağlı Değil
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-4 text-sm text-muted-foreground">
                              <span className="font-medium">{source.erpSystem}</span>
                              <span>•</span>
                              <span>{source.connectionType}</span>
                              {source.host && (
                                <>
                                  <span>•</span>
                                  <span>{source.host}:{source.port}</span>
                                </>
                              )}
                              {source.database && (
                                <>
                                  <span>•</span>
                                  <span>{source.database}</span>
                                </>
                              )}
                            </div>
                            {source.firmNo && (
                              <div className="mt-1 text-xs text-muted-foreground">
                                Firma: {source.firmNo} | Dönem: {source.period}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button variant="outline" size="sm">
                            Test Et
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteSource(source.id)}
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Yeni Bağlantı Ekle */}
          <TabsContent value="add" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>ERP Sistemi Seçimi</CardTitle>
                <CardDescription>Bağlanmak istediğiniz ERP sistemini seçin</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => setFormData({ ...formData, erpSystem: 'LOGO' })}
                    className={`p-4 rounded-lg border-2 transition-all ${
                      formData.erpSystem === 'LOGO'
                        ? 'border-primary bg-primary/5'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-medium mb-1">LOGO ERP</div>
                    <div className="text-xs text-muted-foreground">160+ Standart Rapor</div>
                  </button>
                  <button
                    onClick={() => setFormData({ ...formData, erpSystem: 'NEBIM' })}
                    className={`p-4 rounded-lg border-2 transition-all ${
                      formData.erpSystem === 'NEBIM'
                        ? 'border-accent bg-accent/5'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-medium mb-1">NEBIM V3</div>
                    <div className="text-xs text-muted-foreground">30+ Perakende Raporu</div>
                  </button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bağlantı Tipi</CardTitle>
              </CardHeader>
              <CardContent>
                <Select
                  value={formData.connectionType}
                  onValueChange={(value: any) => setFormData({ ...formData, connectionType: value })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MSSQL">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4" />
                        Microsoft SQL Server
                      </div>
                    </SelectItem>
                    <SelectItem value="PostgreSQL">
                      <div className="flex items-center gap-2">
                        <Database className="w-4 h-4" />
                        PostgreSQL
                      </div>
                    </SelectItem>
                    <SelectItem value="API">
                      <div className="flex items-center gap-2">
                        <Link2 className="w-4 h-4" />
                        REST API
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            {(formData.connectionType === 'MSSQL' || formData.connectionType === 'PostgreSQL') && (
              <Card>
                <CardHeader>
                  <CardTitle>Veritabanı Bağlantı Bilgileri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="host">Sunucu Adresi</Label>
                      <Input
                        id="host"
                        placeholder="192.168.1.100"
                        value={formData.host || ''}
                        onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="port">Port</Label>
                      <Input
                        id="port"
                        type="number"
                        placeholder="1433"
                        value={formData.port || ''}
                        onChange={(e) => setFormData({ ...formData, port: parseInt(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="database">Veritabanı Adı</Label>
                    <Input
                      id="database"
                      placeholder={formData.erpSystem === 'LOGO' ? 'TIGER' : 'NEBIM_V3'}
                      value={formData.database || ''}
                      onChange={(e) => setFormData({ ...formData, database: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="username">Kullanıcı Adı</Label>
                      <Input
                        id="username"
                        placeholder="sa"
                        value={formData.username || ''}
                        onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="password">Şifre</Label>
                      <Input
                        id="password"
                        type="password"
                        placeholder="••••••••"
                        value={formData.password || ''}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      />
                    </div>
                  </div>

                  {formData.erpSystem === 'LOGO' && (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="firmNo">Firma No</Label>
                        <Input
                          id="firmNo"
                          placeholder="001"
                          value={formData.firmNo || ''}
                          onChange={(e) => setFormData({ ...formData, firmNo: e.target.value })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="period">Dönem</Label>
                        <Input
                          id="period"
                          placeholder="2025"
                          value={formData.period || ''}
                          onChange={(e) => setFormData({ ...formData, period: e.target.value })}
                        />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {formData.connectionType === 'API' && (
              <Card>
                <CardHeader>
                  <CardTitle>API Bağlantı Bilgileri</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="apiUrl">API URL</Label>
                    <Input
                      id="apiUrl"
                      placeholder="https://api.example.com/v1"
                      value={formData.apiUrl || ''}
                      onChange={(e) => setFormData({ ...formData, apiUrl: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="apiKey">API Key</Label>
                    <Input
                      id="apiKey"
                      type="password"
                      placeholder="sk-..."
                      value={formData.apiKey || ''}
                      onChange={(e) => setFormData({ ...formData, apiKey: e.target.value })}
                    />
                  </div>
                </CardContent>
              </Card>
            )}

            {testResult && (
              <Card className={testResult.success ? 'border-success' : 'border-destructive'}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    {testResult.success ? (
                      <CheckCircle2 className="w-5 h-5 text-success" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-destructive" />
                    )}
                    <p className={testResult.success ? 'text-success' : 'text-destructive'}>
                      {testResult.message}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={handleTestConnection}
                disabled={isTesting}
              >
                {isTesting ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Test Ediliyor...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 mr-2" />
                    Bağlantıyı Test Et
                  </>
                )}
              </Button>
              <Button
                onClick={handleSaveConnection}
                disabled={!testResult?.success}
                className="bg-primary text-primary-foreground"
              >
                <Database className="w-4 h-4 mr-2" />
                Bağlantıyı Kaydet
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
