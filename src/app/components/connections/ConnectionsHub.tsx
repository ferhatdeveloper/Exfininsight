/**
 * Birleşik API adresi + MSSQL bağlantı + LOGO kullanıcı / rapor yetkisi yönetimi.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Database,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
  KeyRound,
} from 'lucide-react';
import { Button } from '@/app/components/ui/button';
import { Input } from '@/app/components/ui/input';
import { Label } from '@/app/components/ui/label';
import { Badge } from '@/app/components/ui/badge';
import { Switch } from '@/app/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/components/ui/dialog';
import { cn } from '@/lib/utils';
import { exfinApi, type DBConnection } from '@/lib/exfin-api';
import {
  authClient,
  type ManagedUser,
  type ReportRole,
} from '@/lib/auth-client';
import { isReportAdmin } from '@/lib/report-permissions';
import {
  markLocalSetupCompleted,
  saveSetupDraft,
  loadSetupDraft,
  defaultSetupForm,
} from '@/lib/setup-client';
import { LOGO_CATEGORIES } from '@/data/logo-reports';

const CLIENT_API_KEY = 'exfin_client_api_url';
const DEFAULT_PWD = '142536';

function getStoredApiUrl(): string {
  return (
    localStorage.getItem(CLIENT_API_KEY) ||
    import.meta.env.VITE_EXFIN_API_URL ||
    'http://localhost:8000'
  ).replace(/\/$/, '');
}

type ConnForm = {
  name: string;
  type: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
};

const emptyConn = (): ConnForm => ({
  name: 'LOGO MSSQL',
  type: 'MSSQL',
  host: '127.0.0.1',
  port: 1433,
  database: '',
  username: 'sa',
  password: '',
});

export function ConnectionsHub() {
  const navigate = useNavigate();
  const me = authClient.getUser();
  const admin = isReportAdmin(me?.role) || authClient.bypassEnabled;

  // —— API URL ——
  const [apiUrl, setApiUrl] = useState(getStoredApiUrl);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<{
    ok: boolean;
    detail?: string;
    mssql?: boolean;
  } | null>(null);

  // —— Connections ——
  const [connections, setConnections] = useState<DBConnection[]>([]);
  const [connLoading, setConnLoading] = useState(false);
  const [form, setForm] = useState<ConnForm>(emptyConn);
  const [savingConn, setSavingConn] = useState(false);

  // —— Users ——
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [permUser, setPermUser] = useState<ManagedUser | null>(null);
  const [permCats, setPermCats] = useState<string[]>([]);
  const [permReports, setPermReports] = useState<string[]>([]);
  const [reportCatalog, setReportCatalog] = useState<
    { id: string; name: string; category: string }[]
  >([]);
  const [permSaving, setPermSaving] = useState(false);

  // —— Roles ——
  const [roles, setRoles] = useState<ReportRole[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [editRole, setEditRole] = useState<ReportRole | null>(null);
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [roleForm, setRoleForm] = useState({
    code: '',
    name: '',
    description: '',
    all_reports: false,
  });
  const [roleCats, setRoleCats] = useState<string[]>([]);
  const [roleReports, setRoleReports] = useState<string[]>([]);
  const [roleSaving, setRoleSaving] = useState(false);

  const categories = useMemo(() => {
    const fromLogo = LOGO_CATEGORIES.map((c) => c.name);
    const fromPool = [...new Set(reportCatalog.map((r) => r.category).filter(Boolean))];
    return [...new Set([...fromLogo, ...fromPool])].sort((a, b) => a.localeCompare(b, 'tr'));
  }, [reportCatalog]);

  const probe = async () => {
    setChecking(true);
    setHealth(null);
    const base = apiUrl.replace(/\/$/, '');
    try {
      const res = await fetch(`${base}/api/v1/health`, {
        signal: AbortSignal.timeout(5000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any)?.detail || res.statusText);
      setHealth({
        ok: true,
        detail: `v${(data as any).version || '?'} · ${(data as any).primary_path || 'mssql'}`,
        mssql: !!(data as any).mssql_configured,
      });
      toast.success('API erişilebilir');
    } catch (e: any) {
      setHealth({ ok: false, detail: e?.message || 'Bağlantı yok' });
      toast.error('API’ye ulaşılamadı');
    } finally {
      setChecking(false);
    }
  };

  const saveApiUrl = () => {
    const base = apiUrl.replace(/\/$/, '');
    localStorage.setItem(CLIENT_API_KEY, base);
    const draft = loadSetupDraft() || defaultSetupForm();
    draft.vite_exfin_api_url = base;
    saveSetupDraft(draft);
    markLocalSetupCompleted(true);
    void exfinApi.recheckHealth();
    toast.success('API adresi kaydedildi');
  };

  const loadConnections = useCallback(async () => {
    setConnLoading(true);
    try {
      const res = await exfinApi.getConnections();
      const list = (res.data as any)?.connections || (res as any)?.connections || [];
      setConnections(Array.isArray(list) ? list : []);
    } catch {
      setConnections([]);
    } finally {
      setConnLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    if (!admin) return;
    setUsersLoading(true);
    const res = await authClient.listUsers();
    if (res.error) toast.error(res.error);
    setUsers(res.users);
    setUsersLoading(false);
  }, [admin]);

  const loadRoles = useCallback(async () => {
    if (!admin) return;
    setRolesLoading(true);
    const res = await authClient.listReportRoles();
    if (res.error) toast.error(res.error);
    setRoles(res.roles);
    setRolesLoading(false);
  }, [admin]);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await exfinApi.listQueries();
      const rows = res.data?.data || [];
      setReportCatalog(
        rows.map((q: any) => ({
          id: String(q.id),
          name: String(q.name || q.id),
          category: String(q.category || 'Havuz'),
        })),
      );
    } catch {
      setReportCatalog([]);
    }
  }, []);

  useEffect(() => {
    void loadConnections();
    void loadUsers();
    void loadRoles();
    void loadCatalog();
  }, [loadConnections, loadUsers, loadRoles, loadCatalog]);

  const saveConnection = async () => {
    if (!form.name.trim() || !form.host.trim() || !form.database.trim()) {
      toast.error('Ad, host ve veritabanı zorunlu');
      return;
    }
    setSavingConn(true);
    try {
      const payload: Omit<DBConnection, 'id'> = {
        name: form.name.trim(),
        type: form.type || 'MSSQL',
        host: form.host.trim(),
        port: Number(form.port) || 1433,
        database: form.database.trim(),
        username: form.username,
        password: form.password,
      };
      const test = await exfinApi.testConnection(payload);
      if (!test.success && !(test.data as any)?.success) {
        toast.error((test as any).error || (test.data as any)?.error || 'Bağlantı testi başarısız');
        setSavingConn(false);
        return;
      }
      const saved = await exfinApi.saveConnection(payload);
      if (!saved.success) {
        toast.error(saved.error || 'Kayıt başarısız');
      } else {
        toast.success('Bağlantı kaydedildi');
        setForm(emptyConn());
        await loadConnections();
      }
    } finally {
      setSavingConn(false);
    }
  };

  const removeConnection = async (name: string) => {
    const res = await exfinApi.deleteConnection(name);
    if (res.success) {
      toast.success('Silindi');
      await loadConnections();
    } else {
      toast.error(res.error || 'Silinemedi');
    }
  };

  const syncLogo = async (resetPasswords = false) => {
    setSyncing(true);
    try {
      // Prefer client-side fetch then push — works even if auth EXFIN_API_URL unset
      const logoRes = await exfinApi.listLogoUsers();
      const remoteUsers = (logoRes.data as any)?.users || (logoRes as any)?.users;
      const result = await authClient.syncLogoUsers({
        users: Array.isArray(remoteUsers) ? remoteUsers : undefined,
        reset_passwords: resetPasswords,
      });
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(
          `Sync: ${result.created || 0} yeni (pasif), ${result.updated || 0} güncellendi · şifre ${DEFAULT_PWD}`,
        );
        await loadUsers();
      }
    } finally {
      setSyncing(false);
    }
  };

  const toggleActive = async (u: ManagedUser) => {
    const res = await authClient.patchUser(u.id, { is_active: !u.is_active });
    if (res.error) toast.error(res.error);
    else {
      toast.success(u.is_active ? 'Pasife alındı' : 'Aktif edildi');
      await loadUsers();
    }
  };

  const resetPwd = async (u: ManagedUser) => {
    const res = await authClient.patchUser(u.id, { reset_password: true });
    if (res.error) toast.error(res.error);
    else toast.success(`Şifre ${DEFAULT_PWD} olarak sıfırlandı`);
  };

  const openPerms = async (u: ManagedUser) => {
    setPermUser(u);
    const p = await authClient.getReportPermissions(u.id);
    setPermCats(p.allowed_categories || []);
    setPermReports(p.allowed_report_ids || []);
  };

  const assignRole = async (u: ManagedUser, roleId: string) => {
    const res = await authClient.patchUser(u.id, {
      report_role_id: roleId || null,
    });
    if (res.error) toast.error(res.error);
    else {
      toast.success('Rol atandı');
      await loadUsers();
    }
  };

  const openRoleEdit = (r: ReportRole) => {
    setEditRole(r);
    setRoleCats(r.allowed_categories || []);
    setRoleReports(r.allowed_report_ids || []);
  };

  const saveRoleEdit = async () => {
    if (!editRole) return;
    setRoleSaving(true);
    const res = await authClient.updateReportRole(editRole.id, {
      name: editRole.name,
      description: editRole.description || undefined,
      all_reports: editRole.all_reports,
      allowed_categories: roleCats,
      allowed_report_ids: roleReports,
    });
    setRoleSaving(false);
    if (res.error) toast.error(res.error);
    else {
      toast.success('Rol güncellendi');
      setEditRole(null);
      await loadRoles();
    }
  };

  const createRole = async () => {
    if (!roleForm.code.trim() || !roleForm.name.trim()) {
      toast.error('Kod ve ad zorunlu');
      return;
    }
    setRoleSaving(true);
    const res = await authClient.createReportRole({
      ...roleForm,
      allowed_categories: roleCats,
      allowed_report_ids: roleReports,
    });
    setRoleSaving(false);
    if (res.error) toast.error(res.error);
    else {
      toast.success('Rol oluşturuldu');
      setNewRoleOpen(false);
      setRoleForm({ code: '', name: '', description: '', all_reports: false });
      setRoleCats([]);
      setRoleReports([]);
      await loadRoles();
    }
  };

  const removeRole = async (r: ReportRole) => {
    if (r.is_system) {
      toast.error('Sistem rolü silinemez');
      return;
    }
    const res = await authClient.deleteReportRole(r.id);
    if (!res.ok) toast.error(res.error || 'Silinemedi');
    else {
      toast.success('Rol silindi');
      await loadRoles();
    }
  };

  const savePerms = async () => {
    if (!permUser) return;
    setPermSaving(true);
    const res = await authClient.setReportPermissions(permUser.id, {
      allowed_categories: permCats,
      allowed_report_ids: permReports,
    });
    setPermSaving(false);
    if (!res.ok) toast.error(res.error || 'Kaydedilemedi');
    else {
      toast.success('Kullanıcı override yetkileri kaydedildi');
      setPermUser(null);
    }
  };

  const reportsInCats = useMemo(() => {
    if (!permCats.length) return reportCatalog;
    const set = new Set(permCats.map((c) => c.toLowerCase()));
    return reportCatalog.filter((r) => set.has(r.category.toLowerCase()));
  }, [reportCatalog, permCats]);

  return (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-10">
        <header className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Yönetim
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            API, bağlantı ve kullanıcılar
          </h1>
          <p className="text-sm text-slate-500 max-w-2xl">
            Veri sunucusu API adresini kaydedin, MSSQL bağlantısını test edin, LOGO
            kullanıcılarını çekin. Yeni kullanıcılar pasif ve şifre {DEFAULT_PWD} ile gelir;
            admin aktif edip rapor yetkisi verir.
          </p>
        </header>

        {/* 1. API */}
        <section className="space-y-4 border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-slate-700" />
            <h2 className="text-sm font-semibold text-slate-900">1 · EXFIN API adresi</h2>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              className="font-mono text-sm h-10"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="http://192.168.1.50:8000"
            />
            <div className="flex gap-2 shrink-0">
              <Button type="button" variant="outline" disabled={checking} onClick={() => void probe()}>
                {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test'}
              </Button>
              <Button type="button" onClick={saveApiUrl}>
                Kaydet
              </Button>
            </div>
          </div>
          {health ? (
            <div
              className={cn(
                'flex flex-wrap items-center gap-2 text-sm px-3 py-2 border',
                health.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900',
              )}
            >
              {health.ok ? <CheckCircle2 className="h-4 w-4" /> : <Server className="h-4 w-4" />}
              <span>{health.detail}</span>
              {health.ok ? (
                <Badge variant="outline" className="text-[10px] bg-white">
                  MSSQL {health.mssql ? 'hazır' : 'boş'}
                </Badge>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* 2. Connections */}
        <section className="space-y-4 border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-slate-700" />
              <h2 className="text-sm font-semibold text-slate-900">2 · Veri bağlantıları</h2>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-8 md:w-auto p-0 md:px-3"
              onClick={() => void loadConnections()}
              disabled={connLoading}
              aria-label="Yenile"
              title="Yenile"
            >
              <RefreshCw className={cn('h-3.5 w-3.5 md:mr-1', connLoading && 'animate-spin')} />
              <span className="hidden md:inline">Yenile</span>
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label>Ad</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Host</Label>
              <Input
                value={form.host}
                onChange={(e) => setForm({ ...form, host: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Port</Label>
              <Input
                type="number"
                value={form.port}
                onChange={(e) => setForm({ ...form, port: Number(e.target.value) || 1433 })}
              />
            </div>
            <div className="space-y-1">
              <Label>Veritabanı</Label>
              <Input
                value={form.database}
                onChange={(e) => setForm({ ...form, database: e.target.value })}
                placeholder="LOGODB_001_01"
              />
            </div>
            <div className="space-y-1">
              <Label>Kullanıcı</Label>
              <Input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Şifre</Label>
              <Input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
          </div>
          <Button type="button" onClick={() => void saveConnection()} disabled={savingConn}>
            {savingConn ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
            Test et ve kaydet
          </Button>

          <div className="border-t border-slate-100 pt-3 space-y-2">
            {connections.length === 0 ? (
              <p className="text-sm text-slate-400">Kayıtlı bağlantı yok</p>
            ) : (
              connections.map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between gap-2 border border-slate-100 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 truncate">{c.name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {c.type} · {c.host}:{c.port} / {c.database}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-rose-600"
                    onClick={() => void removeConnection(c.name)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* 3. Roles */}
        <section className="space-y-4 border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-slate-700" />
              <h2 className="text-sm font-semibold text-slate-900">3 · Yetki rolleri</h2>
            </div>
            {admin ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setRoleForm({ code: '', name: '', description: '', all_reports: false });
                  setRoleCats([]);
                  setRoleReports([]);
                  setNewRoleOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Yeni rol
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">
            Roller kategori/rapor paketidir. Kullanıcıya rol atanır; isteğe bağlı kullanıcı
            override’ı birleşir. Sistem: izleyici, analist, yönetici, tam erişim.
          </p>
          {!admin ? (
            <p className="text-sm text-slate-500">Rol yönetimi yalnızca admin içindir.</p>
          ) : rolesLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {roles.map((r) => (
                <div
                  key={r.id}
                  className="border border-slate-100 px-3 py-2.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-slate-900 text-sm">{r.name}</span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {r.code}
                      </Badge>
                      {r.is_system ? (
                        <Badge variant="outline" className="text-[10px]">
                          sistem
                        </Badge>
                      ) : null}
                      {r.all_reports ? (
                        <Badge className="text-[10px] bg-slate-800">tüm raporlar</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {r.description ||
                        (r.all_reports
                          ? 'Tüm raporlara erişim'
                          : `${(r.allowed_categories || []).length} kategori · ${(r.allowed_report_ids || []).length} rapor`)}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => openRoleEdit(r)}
                    >
                      Düzenle
                    </Button>
                    {!r.is_system ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-rose-600"
                        onClick={() => void removeRole(r)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Users */}
        <section className="space-y-4 border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-700" />
              <h2 className="text-sm font-semibold text-slate-900">4 · Kullanıcılar ve yetkiler</h2>
            </div>
            {admin ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={syncing}
                  onClick={() => void syncLogo(false)}
                >
                  {syncing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 mr-1" />
                  )}
                  LOGO kullanıcılarını çek
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={syncing}
                  onClick={() => void syncLogo(true)}
                  title="Tüm sync edilenlerin BI şifresini 142536 yap"
                >
                  Şifreleri {DEFAULT_PWD} yap
                </Button>
              </div>
            ) : null}
          </div>

          {!admin ? (
            <p className="text-sm text-slate-500">Kullanıcı yönetimi yalnızca admin içindir.</p>
          ) : usersLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Yükleniyor…
            </div>
          ) : users.length === 0 ? (
            <p className="text-sm text-slate-400">
              Kullanıcı yok. LOGO sync veya manuel ekleme ile oluşturun (varsayılan pasif).
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-100">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Kullanıcı</th>
                    <th className="px-3 py-2 font-medium">LOGO kod</th>
                    <th className="px-3 py-2 font-medium">Yetki rolü</th>
                    <th className="px-3 py-2 font-medium">Durum</th>
                    <th className="px-3 py-2 font-medium text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-t border-slate-100">
                      <td className="px-3 py-2">
                        <div className="font-medium text-slate-900">{u.name || u.email}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">{u.logo_usercode || '—'}</td>
                      <td className="px-3 py-2">
                        <select
                          className="h-8 max-w-[160px] border border-slate-200 bg-white px-1.5 text-xs text-slate-800"
                          value={u.report_role_id || ''}
                          onChange={(e) => void assignRole(u, e.target.value)}
                        >
                          <option value="">— rol yok —</option>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={!!u.is_active}
                            onCheckedChange={() => void toggleActive(u)}
                          />
                          <span className="text-xs text-slate-500">
                            {u.is_active ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <UserCheck className="h-3 w-3" /> Aktif
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-700">
                                <UserX className="h-3 w-3" /> Pasif
                              </span>
                            )}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right space-x-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => void openPerms(u)}
                          title="Kullanıcıya özel override"
                        >
                          <Shield className="h-3 w-3 mr-1" />
                          Override
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => void resetPwd(u)}
                        >
                          Şifre sıfırla
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[11px] text-slate-400">
            Giriş kimliği e-posta (LOGO kod → kod@logo.local). Pasif kullanıcılar giriş yapamaz.
          </p>
        </section>

        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={() => navigate('/dashboards')}>
            Dashboard’a dön
          </Button>
        </div>
      </div>

      <Dialog open={!!permUser} onOpenChange={(o) => !o && setPermUser(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Rapor yetkisi · {permUser?.name || permUser?.email}
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-500">
            Bu ekran kullanıcıya özel override’dır; rol izinleriyle birleşir (union). Önce yetki
            rolü atayın; ek rapor gerekirse buradan seçin.
          </p>
          <div className="space-y-3">
            <div>
              <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1.5">
                Kategoriler
              </div>
              <div className="flex flex-wrap gap-2">
                {categories.map((cat) => {
                  const on = permCats.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        setPermCats((prev) =>
                          on ? prev.filter((c) => c !== cat) : [...prev, cat],
                        )
                      }
                      className={cn(
                        'px-2 py-1 text-xs border',
                        on
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-700 border-slate-200',
                      )}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1.5">
                Raporlar (override)
              </div>
              <div className="max-h-48 overflow-y-auto border border-slate-100 divide-y">
                {(permCats.length ? reportsInCats : reportCatalog).slice(0, 200).map((r) => {
                  const on = permReports.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className="flex items-center gap-2 px-2 py-1.5 text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          setPermReports((prev) =>
                            on ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                          )
                        }
                      />
                      <span className="truncate flex-1">{r.name}</span>
                      <span className="text-slate-400 shrink-0">{r.category}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setPermUser(null)}>
              İptal
            </Button>
            <Button type="button" disabled={permSaving} onClick={() => void savePerms()}>
              {permSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Kaydet'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editRole} onOpenChange={(o) => !o && setEditRole(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Rol düzenle · {editRole?.name}</DialogTitle>
          </DialogHeader>
          {editRole ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Ad</Label>
                <Input
                  value={editRole.name}
                  onChange={(e) => setEditRole({ ...editRole, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Açıklama</Label>
                <Input
                  value={editRole.description || ''}
                  onChange={(e) => setEditRole({ ...editRole, description: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!editRole.all_reports}
                  onChange={(e) =>
                    setEditRole({ ...editRole, all_reports: e.target.checked })
                  }
                />
                Tüm raporlara erişim
              </label>
              {!editRole.all_reports ? (
                <>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1.5">
                      Kategoriler
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {categories.map((cat) => {
                        const on = roleCats.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              setRoleCats((prev) =>
                                on ? prev.filter((c) => c !== cat) : [...prev, cat],
                              )
                            }
                            className={cn(
                              'px-2 py-1 text-xs border',
                              on
                                ? 'bg-slate-800 text-white border-slate-800'
                                : 'bg-white text-slate-700 border-slate-200',
                            )}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1.5">
                      Tekil raporlar
                    </div>
                    <div className="max-h-40 overflow-y-auto border border-slate-100 divide-y">
                      {reportCatalog.slice(0, 200).map((r) => {
                        const on = roleReports.includes(r.id);
                        return (
                          <label
                            key={r.id}
                            className="flex items-center gap-2 px-2 py-1.5 text-xs cursor-pointer hover:bg-slate-50"
                          >
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() =>
                                setRoleReports((prev) =>
                                  on ? prev.filter((x) => x !== r.id) : [...prev, r.id],
                                )
                              }
                            />
                            <span className="truncate flex-1">{r.name}</span>
                            <span className="text-slate-400 shrink-0">{r.category}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setEditRole(null)}>
              İptal
            </Button>
            <Button type="button" disabled={roleSaving} onClick={() => void saveRoleEdit()}>
              {roleSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Kaydet'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newRoleOpen} onOpenChange={setNewRoleOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Yeni yetki rolü</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Kod</Label>
                <Input
                  className="font-mono"
                  placeholder="sales_ops"
                  value={roleForm.code}
                  onChange={(e) => setRoleForm({ ...roleForm, code: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Ad</Label>
                <Input
                  placeholder="Saha satış"
                  value={roleForm.name}
                  onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Açıklama</Label>
              <Input
                value={roleForm.description}
                onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={roleForm.all_reports}
                onChange={(e) => setRoleForm({ ...roleForm, all_reports: e.target.checked })}
              />
              Tüm raporlara erişim
            </label>
            {!roleForm.all_reports ? (
              <div>
                <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1.5">
                  Kategoriler
                </div>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => {
                    const on = roleCats.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setRoleCats((prev) =>
                            on ? prev.filter((c) => c !== cat) : [...prev, cat],
                          )
                        }
                        className={cn(
                          'px-2 py-1 text-xs border',
                          on
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-white text-slate-700 border-slate-200',
                        )}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setNewRoleOpen(false)}>
              İptal
            </Button>
            <Button type="button" disabled={roleSaving} onClick={() => void createRole()}>
              {roleSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Oluştur'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
