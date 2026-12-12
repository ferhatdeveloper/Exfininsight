import { useState } from 'react';
import { Button } from '@/app/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Alert, AlertDescription } from '@/app/components/ui/alert';
import { Database, Plus, Trash2, Check, ArrowLeft } from 'lucide-react';

interface DatabaseConnection {
  id: string;
  name: string;
  type: 'MSSQL' | 'PostgreSQL' | 'API';
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  api_url?: string;
  is_active?: boolean;
  last_test_at?: string;
  last_test_status?: string;
}

interface ConnectionManagerProps {
  onBack?: () => void;
}

export function ConnectionManager({ onBack }: ConnectionManagerProps = {}) {
  const [connections] = useState<DatabaseConnection[]>([
    {
      id: '1',
      name: 'LOGO Production',
      type: 'MSSQL',
      host: 'localhost',
      port: 1433,
      database: 'LOGO_001_2025',
      username: 'sa',
      is_active: true,
      last_test_at: new Date().toISOString(),
      last_test_status: 'success',
    },
    {
      id: '2',
      name: 'NEBIM V3',
      type: 'MSSQL',
      host: '192.168.1.100',
      port: 1433,
      database: 'NEBIM_V3',
      username: 'nebim_user',
      is_active: true,
      last_test_at: new Date().toISOString(),
      last_test_status: 'success',
    },
  ]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          {onBack && (
            <Button variant="ghost" onClick={onBack} className="mb-2">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Geri
            </Button>
          )}
          <h2 className="text-2xl font-bold">Veritabanı Bağlantıları</h2>
          <p className="text-sm text-muted-foreground mt-1">
            MSSQL, PostgreSQL ve API bağlantılarınızı yönetin
          </p>
        </div>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Yeni Bağlantı
        </Button>
      </div>

      {connections.length === 0 ? (
        <Alert>
          <Database className="h-4 w-4" />
          <AlertDescription>
            Henüz bağlantı eklenmemiş. LOGO veya NEBIM sistemlerinizi bağlamak için "Yeni Bağlantı" butonuna tıklayın.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {connections.map((conn) => (
            <Card key={conn.id} className="hover:shadow-md transition-shadow">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="h-5 w-5 text-primary" />
                    {conn.last_test_status === 'success' && (
                      <div className="h-2 w-2 rounded-full bg-green-500" title="Bağlantı aktif" />
                    )}
                  </div>
                  <Button variant="ghost" size="sm">
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
                <CardTitle className="text-lg">{conn.name}</CardTitle>
                <CardDescription>{conn.type}</CardDescription>
              </CardHeader>
              <CardContent>
                {conn.type !== 'API' ? (
                  <div className="text-sm space-y-1">
                    <p className="text-muted-foreground">
                      {conn.host}:{conn.port}
                    </p>
                    <p className="text-muted-foreground">{conn.database}</p>
                    <p className="text-xs text-muted-foreground mt-2">
                      Kullanıcı: {conn.username}
                    </p>
                  </div>
                ) : (
                  <div className="text-sm">
                    <p className="text-muted-foreground truncate">{conn.api_url}</p>
                    <p className="text-xs text-muted-foreground mt-2">
                      API Key: ************
                    </p>
                  </div>
                )}
                {conn.last_test_at && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Son test: {new Date(conn.last_test_at).toLocaleString('tr-TR')}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
