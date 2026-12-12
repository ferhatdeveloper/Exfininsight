import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/app/components/ui/card';
import { Button } from '@/app/components/ui/button';
import { Badge } from '@/app/components/ui/badge';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Server, Wifi } from 'lucide-react';

const API_BASE = 'http://91.205.41.130:8000';

interface TestResult {
  endpoint: string;
  status: 'success' | 'error' | 'pending';
  statusCode?: number;
  error?: string;
  responseTime?: number;
  corsError?: boolean;
}

export function ApiDebugPanel() {
  const [tests, setTests] = useState<TestResult[]>([]);
  const [testing, setTesting] = useState(false);

  const endpoints = [
    { name: 'Health Check', url: `${API_BASE}/api/v1/health`, method: 'GET' },
    { name: 'Database Connections', url: `${API_BASE}/api/v1/database/connections`, method: 'GET' },
    { name: 'Companies', url: `${API_BASE}/api/v1/companies/companies`, method: 'GET' },
  ];

  const runTests = async () => {
    setTesting(true);
    const results: TestResult[] = [];
    
    console.log('');
    console.log('%c🧪 API CONNECTION TEST STARTED', 'background: #3b82f6; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
    console.log(`%c📡 Testing: ${API_BASE}`, 'color: #64748b; font-weight: bold;');
    console.log('');

    for (const endpoint of endpoints) {
      const startTime = Date.now();
      let result: TestResult = {
        endpoint: endpoint.name,
        status: 'pending',
      };

      try {
        console.log(`%c→ Testing: ${endpoint.name}`, 'color: #3b82f6;');
        console.log(`  URL: ${endpoint.url}`);
        
        const response = await fetch(endpoint.url, {
          method: endpoint.method,
          mode: 'cors',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(5000),
        });

        const responseTime = Date.now() - startTime;
        const data = await response.json();

        result = {
          endpoint: endpoint.name,
          status: response.ok ? 'success' : 'error',
          statusCode: response.status,
          responseTime,
          error: response.ok ? undefined : `HTTP ${response.status}: ${response.statusText}`,
        };

        if (response.ok) {
          console.log(`%c✅ ${endpoint.name} - SUCCESS`, 'color: #10b981; font-weight: bold;');
          console.log(`  Status: ${response.status}`);
          console.log(`  Time: ${responseTime}ms`);
          console.log(`  Response:`, data);
        } else {
          console.log(`%c❌ ${endpoint.name} - FAILED`, 'color: #ef4444; font-weight: bold;');
          console.log(`  Status: ${response.status}`);
          console.log(`  Error: ${response.statusText}`);
        }
      } catch (error: any) {
        const responseTime = Date.now() - startTime;
        
        // Detect CORS error
        const isCorsError = error.message.includes('CORS') || 
                           error.message.includes('fetch') ||
                           error.name === 'TypeError';

        result = {
          endpoint: endpoint.name,
          status: 'error',
          error: error.message,
          responseTime,
          corsError: isCorsError,
        };

        console.log(`%c❌ ${endpoint.name} - ERROR`, 'color: #ef4444; font-weight: bold;');
        console.log(`  Error Type: ${error.name}`);
        console.log(`  Message: ${error.message}`);
        
        if (isCorsError) {
          console.log(`  %c🔒 CORS ERROR DETECTED`, 'background: #fbbf24; color: #78350f; padding: 2px 6px; border-radius: 3px;');
          console.log(`  → Add CORS middleware to FastAPI backend`);
        }
      }
      
      console.log('');
      results.push(result);
      setTests([...results]);
    }

    // Summary
    const successCount = results.filter(r => r.status === 'success').length;
    const errorCount = results.filter(r => r.status === 'error').length;
    
    if (successCount === results.length) {
      console.log('%c✅ ALL TESTS PASSED!', 'background: #10b981; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 14px;');
      console.log('%c🎉 Backend is connected and working!', 'color: #10b981; font-weight: bold;');
      console.log('%c🔄 Fallback mode will be disabled automatically.', 'color: #64748b;');
    } else if (errorCount === results.length) {
      console.log('%c❌ ALL TESTS FAILED', 'background: #ef4444; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 14px;');
      console.log('%c🔧 SOLUTION:', 'color: #ef4444; font-weight: bold;');
      console.log('  1. Check if backend is running: uvicorn main:app --host 0.0.0.0 --port 8000');
      console.log('  2. Add CORS middleware to main.py (see /BACKEND_CORS_FIX.md)');
      console.log('  3. Restart backend and refresh this page');
      console.log('%c💡 Fallback mode is active - frontend still works with localStorage.', 'color: #3b82f6;');
    } else {
      console.log('%c⚠️ PARTIAL SUCCESS', 'background: #f59e0b; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 14px;');
      console.log(`  Passed: ${successCount}/${results.length}`);
      console.log(`  Failed: ${errorCount}/${results.length}`);
    }
    console.log('');

    setTesting(false);
  };

  useEffect(() => {
    runTests();
  }, []);

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Server className="w-5 h-5" />
            API Bağlantı Testi
          </CardTitle>
          <Button 
            onClick={runTests} 
            disabled={testing}
            variant="outline"
            size="sm"
          >
            {testing ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Test Ediliyor...
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 mr-2" />
                Yeniden Test Et
              </>
            )}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {/* API Base URL */}
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
            <div className="text-xs text-slate-600 mb-1">API Base URL</div>
            <div className="font-mono text-sm flex items-center gap-2">
              <Wifi className="w-4 h-4 text-slate-400" />
              {API_BASE}
            </div>
          </div>

          {/* Test Results */}
          <div className="space-y-2">
            {tests.map((test, index) => (
              <div 
                key={index}
                className="border border-slate-200 rounded-lg p-3 bg-white"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {test.status === 'pending' && (
                      <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                    )}
                    {test.status === 'success' && (
                      <CheckCircle2 className="w-4 h-4 text-green-500" />
                    )}
                    {test.status === 'error' && (
                      <AlertCircle className="w-4 h-4 text-red-500" />
                    )}
                    <span className="font-medium text-sm">{test.endpoint}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {test.responseTime !== undefined && (
                      <span className="text-xs text-slate-500">
                        {test.responseTime}ms
                      </span>
                    )}
                    {test.statusCode !== undefined && (
                      <Badge 
                        variant={test.status === 'success' ? 'default' : 'destructive'}
                        className="text-xs"
                      >
                        {test.statusCode}
                      </Badge>
                    )}
                  </div>
                </div>

                {test.error && (
                  <div className="mt-2">
                    {test.corsError && (
                      <div className="bg-amber-50 border border-amber-200 rounded p-2 mb-2">
                        <div className="text-xs font-medium text-amber-800 mb-1">
                          🔒 CORS Hatası Tespit Edildi
                        </div>
                        <div className="text-xs text-amber-700">
                          Backend CORS ayarları eksik veya yanlış yapılandırılmış.
                        </div>
                      </div>
                    )}
                    <div className="bg-red-50 border border-red-200 rounded p-2">
                      <div className="text-xs text-red-700 font-mono">
                        {test.error}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Diagnosis */}
          {tests.length > 0 && tests.every(t => t.status === 'error') && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mt-4">
              <div className="font-medium text-red-800 mb-2 flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                Tüm API Testleri Başarısız
              </div>
              <div className="text-sm text-red-700 space-y-2">
                <p className="font-medium">Olası Sebepler:</p>
                <ul className="list-disc list-inside space-y-1 ml-2">
                  <li>
                    <strong>CORS Hatası:</strong> Backend <code className="bg-red-100 px-1 rounded">Access-Control-Allow-Origin</code> header'ı göndermiyor
                  </li>
                  <li>
                    <strong>Backend Kapalı:</strong> <code className="bg-red-100 px-1 rounded">http://91.205.41.130:8000</code> adresi erişilebilir değil
                  </li>
                  <li>
                    <strong>Network Hatası:</strong> Firewall veya ağ bağlantısı engelliyor
                  </li>
                </ul>
                
                <div className="mt-4 p-4 bg-white rounded border border-red-300 space-y-3">
                  <p className="font-medium text-red-900">🔧 Backend Başlatma Adımları:</p>
                  
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700">1️⃣ Backend Klasörüne Gidin:</p>
                    <pre className="text-xs bg-slate-900 text-green-400 p-2 rounded overflow-x-auto">
cd /path/to/exfin-ops-backend
                    </pre>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700">2️⃣ Sanal Ortamı Aktifleştirin:</p>
                    <pre className="text-xs bg-slate-900 text-green-400 p-2 rounded overflow-x-auto">
{`# Windows
.venv\\Scripts\\activate

# Linux/Mac
source .venv/bin/activate`}
                    </pre>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700">3️⃣ CORS Middleware Ekleyin (main.py):</p>
                    <pre className="text-xs bg-slate-900 text-green-400 p-2 rounded overflow-x-auto">
{`from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Tüm originlere izin ver
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)`}
                    </pre>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700">4️⃣ Backend'i Başlatın:</p>
                    <pre className="text-xs bg-slate-900 text-green-400 p-2 rounded overflow-x-auto">
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
                    </pre>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-700">5️⃣ Test Edin (Yeni Terminal):</p>
                    <pre className="text-xs bg-slate-900 text-green-400 p-2 rounded overflow-x-auto">
curl http://91.205.41.130:8000/api/v1/health
                    </pre>
                    <p className="text-xs text-slate-600 italic">
                      Beklenen yanıt: {`{"status":"healthy"}`}
                    </p>
                  </div>

                  <div className="space-y-2 mt-3 pt-3 border-t border-red-200">
                    <p className="text-xs font-medium text-slate-700">6️⃣ Bu sayfada "Yeniden Test Et" butonuna tıklayın</p>
                    <p className="text-xs text-slate-600">
                      ✅ Başarılı olursa, yeşil tik işareti göreceksiniz ve fallback mode otomatik olarak kapanacak.
                    </p>
                  </div>
                </div>

                <div className="mt-3 p-3 bg-blue-50 rounded border border-blue-200">
                  <p className="font-medium text-blue-900 text-xs mb-2">💡 Backend Şu An Çalışmıyorsa:</p>
                  <p className="text-xs text-blue-800">
                    Sorun yok! Frontend <strong>Fallback Mode</strong> ile tamamen çalışır durumda. 
                    Veriler localStorage'da saklanıyor. Backend hazır olduğunda otomatik olarak bağlanacak.
                  </p>
                </div>
              </div>
            </div>
          )}

          {tests.length > 0 && tests.some(t => t.status === 'success') && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 mt-4">
              <div className="font-medium text-green-800 mb-1 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" />
                Backend Bağlantısı Başarılı!
              </div>
              <div className="text-sm text-green-700">
                API erişilebilir durumda. Fallback mode devre dışı bırakılabilir.
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}