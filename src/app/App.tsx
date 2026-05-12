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
import { DataSourceList } from '@/app/components/data-sources/DataSourceList';
import { ExploreData } from '@/app/components/explore/ExploreData';
import { ChartBuilder } from '@/app/components/chart/ChartBuilder';
import { DatasetManager } from '@/app/components/dataset/DatasetManager';

export default function App() {
  // ============================================
  // AUTH BYPASS MODE - Development
  // ============================================
  const [isAuthenticated, setIsAuthenticated] = useState(true); // Always authenticated
  const [accessToken, setAccessToken] = useState<string | null>('bypass_token');
  const [user, setUser] = useState<any>({
    id: 1,
    email: 'admin@exfin.com',
    name: 'Admin User',
    role: 'admin'
  });
  const [isLoading, setIsLoading] = useState(false); // No loading needed

  const handleLoginSuccess = (token: string, userData: any) => {
    setAccessToken(token);
    setUser(userData);
    setIsAuthenticated(true);
    
    // Save to localStorage for persistence
    localStorage.setItem('exfin_access_token', token);
    localStorage.setItem('exfin_user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    // Keep authenticated even on logout (bypass mode)
    console.log('[AUTH BYPASS] Logout called but staying authenticated');
  };

  // No need to check session - always authenticated
  useEffect(() => {
    // Set bypass token
    localStorage.setItem('exfin_access_token', 'bypass_token');
    localStorage.setItem('exfin_user', JSON.stringify({
      id: 1,
      email: 'admin@exfin.com',
      name: 'Admin User',
      role: 'admin'
    }));
  }, []);

  // No loading state needed
  // Always show authenticated app
  return (
    <I18nProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <AuthenticatedApp onLogout={handleLogout} user={user} accessToken={accessToken} />
      </BrowserRouter>
    </I18nProvider>
  );
}

// Authenticated App with Routing
function AuthenticatedApp({ onLogout, user, accessToken }: { onLogout: () => void; user: any; accessToken: string | null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isAIPanelOpen, setIsAIPanelOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <SupersetTopbar 
        onDashboardClick={() => navigate('/dashboards')}
        onExploreClick={() => navigate('/explore')}
        onDatasetsClick={() => navigate('/datasets')}
        onSQLLabClick={() => navigate('/sqllab')}
        onAIChatClick={() => setIsAIPanelOpen(true)}
        onDataSourcesClick={() => navigate('/datasources')}
        onSettingsClick={() => navigate('/settings')}
        onLogout={onLogout}
        currentPath={location.pathname}
        user={user}
      />
      
      <main className="flex-1 overflow-auto">
        <Routes>
          {/* Default route */}
          <Route path="/" element={<Navigate to="/dashboards" replace />} />
          
          {/* Dashboard routes */}
          <Route path="/dashboards" element={<DashboardManager />} />
          <Route path="/dashboard/create" element={<DashboardBuilder />} />
          <Route path="/dashboard/:id" element={<DashboardBuilder />} />
          <Route path="/dashboard/:id/edit" element={<DashboardBuilder />} />
          
          {/* Explore & Chart routes */}
          <Route path="/explore" element={<ExploreData />} />
          <Route path="/chart/create" element={<ChartBuilder />} />
          <Route path="/chart/:id/edit" element={<ChartBuilder />} />
          
          {/* Dataset routes */}
          <Route path="/datasets" element={<DatasetManager />} />
          
          {/* SQL Lab */}
          <Route path="/sqllab" element={<SQLLab />} />
          
          {/* AI Chat */}
          <Route path="/aichat" element={<AIChat />} />
          
          {/* Data Sources */}
          <Route path="/datasources" element={<DataSourceList />} />
          
          {/* Settings */}
          <Route path="/settings" element={<SettingsPage />} />
          
          {/* 404 - Not Found */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      
      {/* Global AI Panel */}
      <AIChatPanel
        isOpen={isAIPanelOpen}
        onClose={() => setIsAIPanelOpen(false)}
      />
    </div>
  );
}

// 404 Not Found Component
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
          Dashboard'a Dön
        </button>
      </div>
    </div>
  );
}