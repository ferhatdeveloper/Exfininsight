import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router';
import { Toaster } from 'sonner';
import { LoginPage } from '@/app/components/auth/LoginPage';
import { DashboardManager } from '@/app/components/dashboard/DashboardManager';
import { DashboardBuilder } from '@/app/components/dashboard/DashboardBuilder';
import { SQLLab } from '@/app/components/sql-lab/SQLLab';
import { AIChat } from '@/app/components/ai-chat/AIChat';
import { SupersetTopbar } from '@/app/components/superset/SupersetTopbar';
import { I18nProvider } from '@/i18n';
import { AIChatPanel } from '@/app/components/ai-chat/AIChatPanel';
import { SettingsPage } from '@/app/components/settings/SettingsPage';
import { ChartBuilder } from '@/app/components/chart/ChartBuilder';
import { ApiSetupWizard } from '@/app/components/setup/ApiSetupWizard';
import { ConnectionManager } from '@/app/components/connections/ConnectionManager';
import { authClient, AuthUser } from '@/lib/auth-client';
import { FirmPeriodProvider } from '@/contexts/FirmPeriodContext';
import { dashboardMenuPath, type DashboardMenuKey } from '@/lib/dashboard-menu';

const AUTH_BYPASS = String(import.meta.env.VITE_AUTH_BYPASS || 'false') === 'true';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(AUTH_BYPASS);
  const [accessToken, setAccessToken] = useState<string | null>(
    AUTH_BYPASS ? 'bypass_token' : authClient.getToken()
  );
  const [user, setUser] = useState<AuthUser | any>(
    AUTH_BYPASS
      ? {
          id: '00000000-0000-0000-0000-000000000001',
          email: 'admin@exfin.com',
          name: 'Admin User',
          role: 'admin',
          firm_no: '001',
        }
      : authClient.getUser()
  );
  const [isLoading, setIsLoading] = useState(!AUTH_BYPASS);

  useEffect(() => {
    if (AUTH_BYPASS) {
      authClient.setSession('bypass_token', {
        id: '00000000-0000-0000-0000-000000000001',
        email: 'admin@exfin.com',
        name: 'Admin User',
        role: 'admin',
        firm_no: '001',
      });
      setIsLoading(false);
      return;
    }

    (async () => {
      const me = await authClient.me();
      if (me) {
        setUser(me);
        setAccessToken(authClient.getToken());
        setIsAuthenticated(true);
      } else {
        setIsAuthenticated(false);
      }
      setIsLoading(false);
    })();
  }, []);

  const handleLoginSuccess = (token: string, userData: any) => {
    setAccessToken(token);
    setUser(userData);
    setIsAuthenticated(true);
    authClient.setSession(token, userData);
  };

  const handleLogout = () => {
    if (AUTH_BYPASS) {
      console.log('[AUTH BYPASS] Logout ignored');
      return;
    }
    authClient.logout();
    setIsAuthenticated(false);
    setAccessToken(null);
    setUser(null);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-600">Yükleniyor…</div>
      </div>
    );
  }

  return (
    <I18nProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors offset={{ top: '72px', right: '16px' }} />
        {!isAuthenticated ? (
          <LoginPage onLoginSuccess={handleLoginSuccess} />
        ) : (
          <FirmPeriodProvider>
            <AuthenticatedApp onLogout={handleLogout} user={user} accessToken={accessToken} />
          </FirmPeriodProvider>
        )}
      </BrowserRouter>
    </I18nProvider>
  );
}

function AuthenticatedApp({
  onLogout,
  user,
  accessToken,
}: {
  onLogout: () => void;
  user: any;
  accessToken: string | null;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isAIPanelOpen, setIsAIPanelOpen] = useState(false);
  const onSetupRoute = location.pathname.startsWith('/setup');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {!onSetupRoute && (
        <SupersetTopbar
          onDashboardMenuClick={(menu: DashboardMenuKey) => navigate(dashboardMenuPath(menu))}
          onSQLLabClick={() => navigate('/sqllab')}
          onAIChatClick={() => setIsAIPanelOpen(true)}
          onSettingsClick={() => navigate('/settings')}
          onApiSetupClick={() => navigate('/setup')}
          onConnectionsClick={() => navigate('/connections')}
          onLogout={onLogout}
          currentPath={location.pathname}
          currentSearch={location.search}
          user={user}
        />
      )}

      <main className="flex-1 overflow-auto">
        <Routes>
          <Route path="/" element={<Navigate to="/dashboards" replace />} />
          <Route path="/setup" element={<ApiSetupWizard force />} />
          <Route
            path="/connections"
            element={
              <ConnectionManager onBack={() => navigate('/dashboards')} />
            }
          />
          <Route path="/dashboards" element={<DashboardManager />} />
          <Route path="/dashboard/create" element={<DashboardBuilder />} />
          <Route path="/dashboard/:id" element={<DashboardBuilder />} />
          <Route path="/dashboard/:id/edit" element={<DashboardBuilder />} />
          <Route path="/explore" element={<Navigate to="/dashboards" replace />} />
          <Route path="/chart/create" element={<ChartBuilder />} />
          <Route path="/chart/:id/edit" element={<ChartBuilder />} />
          {/* Eski Superset menüleri — ERP havuzu / SQL Lab ile gereksiz */}
          <Route path="/datasets" element={<Navigate to="/sqllab" replace />} />
          <Route path="/datasources" element={<Navigate to="/setup" replace />} />
          <Route path="/sqllab" element={<SQLLab />} />
          <Route path="/aichat" element={<AIChat />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      <AIChatPanel isOpen={isAIPanelOpen} onClose={() => setIsAIPanelOpen(false)} />
    </div>
  );
}

function NotFound() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-slate-300 mb-4">404</h1>
        <h2 className="text-2xl font-semibold mb-2">Sayfa Bulunamadı</h2>
        <p className="text-slate-600 mb-6">Aradığınız sayfa mevcut değil.</p>
        <button
          onClick={() => navigate('/dashboards')}
          className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Dashboardlara Dön
        </button>
      </div>
    </div>
  );
}
