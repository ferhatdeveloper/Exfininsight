/**
 * Entegrasyonlar — multi-dataset (firm_connections) + kullanıcı / lisans yönetimi.
 * Referans: Setup Entegrasyonlar tablosu; EXFIN navy marka.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Eye,
  Info,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Server,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
  XCircle,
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
import {
  exfinApi,
  type FirmConnectionPublic,
  type FirmConnectionUpsert,
} from '@/lib/exfin-api';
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
import {
  fetchTenantRegistryRow,
  getStoredServerCode,
} from '@/lib/merkez-tenant';

const CLIENT_API_KEY = 'exfin_client_api_url';
const DEFAULT_PWD = '142536';
const NAVY = '#1e3a8a';
const TEAL_HEADER = '#c5e4e8';

type HubTab = 'integrations' | 'users' | 'settings';

type ConnForm = {
  id?: string;
  tenant_code: string;
  name: string;
  description: string;
  integration_type: string;
  language: string;
  db_type: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  is_active: boolean;
};

const emptyConn = (): ConnForm => ({
  tenant_code: '',
  name: '',
  description: '',
  integration_type: 'TigerWings',
  language: 'Turkish',
  db_type: 'SqlServer',
  host: '',
  port: 1433,
  database: '',
  username: 'sa',
  password: '',
  is_active: true,
});

function getStoredApiUrl(): string {
  return (
    localStorage.getItem(CLIENT_API_KEY) ||
    import.meta.env.VITE_EXFIN_API_URL ||
    'http://localhost:8000'
  ).replace(/\/$/, '');
}

function fmtTs(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 19).replace('T', ' ');
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function nextReloadHint(last?: string | null): string {
  if (!last) return '—';
  const d = new Date(last);
  if (Number.isNaN(d.getTime())) return '—';
  d.setHours(d.getHours() + 6);
  return fmtTs(d.toISOString());
}

function langLabel(code: string): string {
  const c = (code || '').toLowerCase();
  if (c.startsWith('tr') || c === 'turkish') return 'Turkish';
  if (c.startsWith('en') || c === 'english') return 'English';
  if (c.startsWith('ar')) return 'Arabic';
  return code || 'Turkish';
}

function mapFirmToForm(c: FirmConnectionPublic): ConnForm {
  const opts = (c.mssql_options || {}) as Record<string, unknown>;
  return {
    id: c.id,
    tenant_code: c.tenant_code || '',
    name: c.name || c.tenant_code || '',
    description: String(opts.description || c.name || c.tenant_code || ''),
    integration_type: String(opts.integration_type || 'TigerWings'),
    language: String(opts.language || 'Turkish'),
    db_type: String(opts.db_type || 'SqlServer'),
    host: c.mssql_host || '',
    port: c.mssql_port || 1433,
    database: c.mssql_database || '',
    username: c.mssql_user || 'sa',
    password: '',
    is_active: c.is_active !== false,
  };
}

export function ConnectionsHub() {
  const navigate = useNavigate();
  const me = authClient.getUser();
  const admin = isReportAdmin(me?.role) || authClient.bypassEnabled;

  const [tab, setTab] = useState<HubTab>('integrations');

  // —— API URL ——
  const [apiUrl, setApiUrl] = useState(getStoredApiUrl);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<{
    ok: boolean;
    detail?: string;
    mssql?: boolean;
  } | null>(null);

  // —— Firm connections ——
  const [firms, setFirms] = useState<FirmConnectionPublic[]>([]);
  const [connLoading, setConnLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit' | 'detail'>('add');
  const [form, setForm] = useState<ConnForm>(emptyConn);
  const [savingConn, setSavingConn] = useState(false);
  const [testingConn, setTestingConn] = useState(false);

  // —— Users / license ——
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [maxUsers, setMaxUsers] = useState<number | null>(null);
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

  const selected = useMemo(
    () => firms.find((f) => f.id === selectedId) || null,
    [firms, selectedId],
  );

  const activeUserCount = useMemo(
    () => users.filter((u) => u.is_active).length,
    [users],
  );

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
      const res = await exfinApi.listFirmConnections(true);
      const list =
        (res.data as any)?.connections || (res as any)?.connections || [];
      const rows: FirmConnectionPublic[] = Array.isArray(list) ? list : [];
      setFirms(rows);
      setSelectedId((prev) =>
        prev && rows.some((c) => c.id === prev) ? prev : null,
      );
    } catch {
      setFirms([]);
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

  const loadLicense = useCallback(async () => {
    const code = getStoredServerCode() || authClient.getTenant()?.code || '';
    if (!code) {
      setMaxUsers(null);
      return;
    }
    try {
      const row = await fetchTenantRegistryRow(code);
      setMaxUsers(
        typeof row.max_users === 'number' && row.max_users > 0 ? row.max_users : null,
      );
    } catch {
      setMaxUsers(null);
    }
  }, []);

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
    void loadLicense();
  }, [loadConnections, loadUsers, loadRoles, loadCatalog, loadLicense]);

  const openAdd = () => {
    setForm(emptyConn());
    setModalMode('add');
    setModalOpen(true);
  };

  const openEdit = () => {
    if (!selected) {
      toast.message('Önce bir satır seçin');
      return;
    }
    setForm(mapFirmToForm(selected));
    setModalMode('edit');
    setModalOpen(true);
  };

  const openDetail = () => {
    if (!selected) {
      toast.message('Önce bir satır seçin');
      return;
    }
    setForm(mapFirmToForm(selected));
    setModalMode('detail');
    setModalOpen(true);
  };

  const buildPayload = (): FirmConnectionUpsert => {
    const code =
      form.tenant_code.trim().toUpperCase().replace(/\s+/g, '_') ||
      form.name.trim().toUpperCase().replace(/\s+/g, '_') ||
      'DATASET';
    return {
      tenant_code: code,
      name: form.name.trim() || code,
      mssql_host: form.host.trim(),
      mssql_port: Number(form.port) || 1433,
      mssql_database: form.database.trim(),
      mssql_user: form.username,
      mssql_password: form.password,
      is_active: form.is_active,
      is_default: false,
      mssql_options: {
        description: form.description.trim() || form.name.trim(),
        integration_type: form.integration_type || 'TigerWings',
        language: form.language || 'Turkish',
        db_type: form.db_type || 'SqlServer',
      },
    };
  };

  const runTest = async (): Promise<boolean> => {
    if (!form.host.trim() || !form.database.trim()) {
      toast.error('Server ve veritabanı zorunlu');
      return false;
    }
    setTestingConn(true);
    try {
      const res = await exfinApi.testFirmConnection({
        connection_id: form.id,
        mssql_host: form.host.trim(),
        mssql_port: Number(form.port) || 1433,
        mssql_database: form.database.trim(),
        mssql_user: form.username,
        mssql_password: form.password || undefined,
      });
      const ok = res.success && (res.data as any)?.success !== false;
      if (!ok) {
        toast.error((res.data as any)?.error || res.error || 'Bağlantı testi başarısız');
        return false;
      }
      toast.success('Bağlantı testi başarılı');
      return true;
    } finally {
      setTestingConn(false);
    }
  };

  const saveConnection = async () => {
    if (!form.name.trim() || !form.host.trim() || !form.database.trim()) {
      toast.error('Ad, server ve veritabanı zorunlu');
      return;
    }
    setSavingConn(true);
    try {
      const payload = buildPayload();
      const tested = await runTest();
      if (!tested) {
        setSavingConn(false);
        return;
      }
      let res;
      if (modalMode === 'edit' && form.id) {
        const { tenant_code: _tc, ...patch } = payload;
        res = await exfinApi.updateFirmConnection(form.id, patch);
      } else {
        res = await exfinApi.createFirmConnection(payload);
      }
      if (!res.success) {
        toast.error(res.error || 'Kayıt başarısız');
      } else {
        toast.success(modalMode === 'edit' ? 'Entegrasyon güncellendi' : 'Entegrasyon kaydedildi');
        setModalOpen(false);
        setForm(emptyConn());
        await loadConnections();
      }
    } finally {
      setSavingConn(false);
    }
  };

  const removeSelected = async () => {
    if (!selected) {
      toast.message('Önce bir satır seçin');
      return;
    }
    if (!window.confirm(`“${selected.name || selected.tenant_code}” silinsin mi?`)) return;
    const res = await exfinApi.deleteFirmConnection(selected.id);
    if (res.success) {
      toast.success('Silindi');
      setSelectedId(null);
      await loadConnections();
    } else {
      toast.error(res.error || 'Silinemedi');
    }
  };

  const reloadSelected = async () => {
    if (!selected) {
      toast.message('Önce bir satır seçin');
      return;
    }
    setTestingConn(true);
    try {
      const res = await exfinApi.testFirmConnection({ connection_id: selected.id });
      const ok = res.success && (res.data as any)?.success !== false;
      if (!ok) toast.error((res.data as any)?.error || 'Yenileme başarısız');
      else toast.success('Veri bağlantısı yenilendi');
      await loadConnections();
    } finally {
      setTestingConn(false);
    }
  };

  const syncLogo = async (resetPasswords = false) => {
    setSyncing(true);
    try {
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
    if (!u.is_active && maxUsers != null && activeUserCount >= maxUsers) {
      toast.error(`Lisans limiti: en fazla ${maxUsers} aktif kullanıcı`);
      return;
    }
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

  const readOnlyModal = modalMode === 'detail';

  const tabs: { id: HubTab; label: string; icon: typeof Server }[] = [
    { id: 'integrations', label: 'Entegrasyonlar', icon: Server },
    { id: 'users', label: 'Kullanıcılar', icon: Users },
    { id: 'settings', label: 'API & Roller', icon: KeyRound },
  ];

  return (
    <div className="flex min-h-full flex-col bg-[#f4f6f8]">
      {/* Sub-header */}
      <div
        className="flex h-11 shrink-0 items-center justify-between px-4 text-white"
        style={{ background: `linear-gradient(90deg, ${NAVY} 0%, #0f2744 100%)` }}
      >
        <div className="flex items-center gap-3">
          <h1 className="text-sm font-semibold tracking-wide">Entegrasyonlar</h1>
          <span className="hidden text-[11px] text-white/60 sm:inline">
            Multi-dataset · firm_connections
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0 text-white/80 hover:bg-white/10 hover:text-white"
          onClick={() => {
            void loadConnections();
            void loadUsers();
            void loadLicense();
          }}
          disabled={connLoading}
          aria-label="Yenile"
          title="Yenile"
        >
          <RefreshCw className={cn('h-4 w-4', connLoading && 'animate-spin')} />
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex shrink-0 gap-1 border-b border-slate-200 bg-white px-3 pt-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const on = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors',
                on
                  ? 'border-[#1e3a8a] text-[#1e3a8a]'
                  : 'border-transparent text-slate-500 hover:text-slate-800',
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
              {t.id === 'users' && maxUsers != null ? (
                <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                  {activeUserCount}/{maxUsers}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex min-h-0 flex-1 flex-col">
        {tab === 'integrations' ? (
          <>
            <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-4">
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] text-left text-sm">
                    <thead>
                      <tr style={{ backgroundColor: TEAL_HEADER }}>
                        {[
                          'Entegrasyon adı',
                          'Açıklama',
                          'Tip',
                          'Dil',
                          'DB tipi',
                          'Yenileme',
                          'Son yenileme',
                          'Sonraki',
                          'Aktif',
                        ].map((h) => (
                          <th
                            key={h}
                            className="whitespace-nowrap px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {connLoading ? (
                        <tr>
                          <td colSpan={9} className="px-3 py-10 text-center text-slate-500">
                            <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
                            Yükleniyor…
                          </td>
                        </tr>
                      ) : firms.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-3 py-12 text-center text-slate-400">
                            Kayıtlı entegrasyon yok. Alt çubuktan Ekle ile MSSQL dataset ekleyin.
                          </td>
                        </tr>
                      ) : (
                        firms.map((c) => {
                          const opts = (c.mssql_options || {}) as Record<string, unknown>;
                          const on = selectedId === c.id;
                          const st = (c.last_test_status || '').toLowerCase();
                          const ok = st === 'ok' || st === 'success' || st === 'successful';
                          return (
                            <tr
                              key={c.id}
                              onClick={() => setSelectedId(c.id)}
                              onDoubleClick={() => {
                                setSelectedId(c.id);
                                setForm(mapFirmToForm(c));
                                setModalMode('edit');
                                setModalOpen(true);
                              }}
                              className={cn(
                                'cursor-pointer border-t border-slate-100 transition-colors',
                                on ? 'bg-[#1e3a8a]/[0.08]' : 'hover:bg-slate-50',
                              )}
                            >
                              <td className="px-3 py-2.5 font-medium text-slate-900">
                                {c.name || c.tenant_code}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">
                                {String(opts.description || c.name || c.tenant_code)}
                              </td>
                              <td className="px-3 py-2.5 font-medium text-[#334155]">
                                {String(opts.integration_type || 'TigerWings')}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">
                                {langLabel(String(opts.language || 'Turkish'))}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">
                                {String(opts.db_type || 'SqlServer')}
                              </td>
                              <td className="px-3 py-2.5">
                                {ok ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Successful
                                  </span>
                                ) : c.last_test_status ? (
                                  <span className="inline-flex items-center gap-1 text-amber-700">
                                    <XCircle className="h-3.5 w-3.5" />
                                    {c.last_test_status}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-slate-600">
                                {fmtTs(c.last_test_at)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-slate-600">
                                {nextReloadHint(c.last_test_at)}
                              </td>
                              <td className="px-3 py-2.5">
                                {c.is_active !== false ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Yes
                                  </span>
                                ) : (
                                  <span className="text-slate-400">No</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Bottom toolbar */}
            <div
              className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-slate-700 px-3 py-2"
              style={{ background: '#2d3748' }}
            >
              {(
                [
                  { label: 'Ekle', icon: Plus, onClick: openAdd, primary: true },
                  { label: 'Düzenle', icon: Pencil, onClick: openEdit },
                  { label: 'Sil', icon: Trash2, onClick: () => void removeSelected() },
                  {
                    label: 'Veriyi Yenile',
                    icon: RefreshCw,
                    onClick: () => void reloadSelected(),
                    busy: testingConn,
                  },
                  { label: 'Detay', icon: Eye, onClick: openDetail },
                ] as const
              ).map((b) => (
                <Button
                  key={b.label}
                  type="button"
                  size="sm"
                  variant={b.primary ? 'default' : 'secondary'}
                  className={cn(
                    'h-8 gap-1.5 text-xs',
                    b.primary
                      ? 'bg-[#1e3a8a] text-white hover:bg-[#1e3a8a]/90'
                      : 'bg-slate-600 text-white hover:bg-slate-500',
                  )}
                  onClick={b.onClick}
                  disabled={'busy' in b && b.busy}
                >
                  {'busy' in b && b.busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <b.icon className="h-3.5 w-3.5" />
                  )}
                  {b.label}
                </Button>
              ))}
              <div className="ml-auto hidden text-[11px] text-slate-400 sm:block">
                {firms.length} entegrasyon
              </div>
            </div>
          </>
        ) : null}

        {tab === 'users' ? (
          <div className="flex-1 space-y-4 overflow-auto p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Kullanıcılar ve yetkiler</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Lisans:{' '}
                  {maxUsers != null ? (
                    <span className="font-mono text-[#1e3a8a]">
                      {activeUserCount} / {maxUsers} aktif
                    </span>
                  ) : (
                    <span className="text-slate-400">merkezden okunamadı</span>
                  )}
                </p>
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
                      <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1 h-3.5 w-3.5" />
                    )}
                    LOGO kullanıcılarını çek
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={syncing}
                    onClick={() => void syncLogo(true)}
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
                Kullanıcı yok. LOGO sync ile oluşturun (varsayılan pasif).
              </p>
            ) : (
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ backgroundColor: TEAL_HEADER }}>
                      {['Kullanıcı', 'LOGO kod', 'Yetki rolü', 'Durum', 'İşlem'].map((h) => (
                        <th
                          key={h}
                          className={cn(
                            'px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700',
                            h === 'İşlem' && 'text-right',
                          )}
                        >
                          {h}
                        </th>
                      ))}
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
                        <td className="space-x-1 px-3 py-2 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => void openPerms(u)}
                          >
                            <Shield className="mr-1 h-3 w-3" />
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
          </div>
        ) : null}

        {tab === 'settings' ? (
          <div className="flex-1 space-y-6 overflow-auto p-4 sm:p-6">
            <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#1e3a8a]" />
                <h2 className="text-sm font-semibold text-slate-900">EXFIN API adresi</h2>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  className="h-10 font-mono text-sm"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="http://192.168.1.50:8000"
                />
                <div className="flex shrink-0 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={checking}
                    onClick={() => void probe()}
                  >
                    {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Test'}
                  </Button>
                  <Button
                    type="button"
                    className="bg-[#1e3a8a] hover:bg-[#1e3a8a]/90"
                    onClick={saveApiUrl}
                  >
                    Kaydet
                  </Button>
                </div>
              </div>
              {health ? (
                <div
                  className={cn(
                    'flex flex-wrap items-center gap-2 border px-3 py-2 text-sm',
                    health.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900',
                  )}
                >
                  {health.ok ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Server className="h-4 w-4" />
                  )}
                  <span>{health.detail}</span>
                  {health.ok ? (
                    <Badge variant="outline" className="bg-white text-[10px]">
                      MSSQL {health.mssql ? 'hazır' : 'boş'}
                    </Badge>
                  ) : null}
                </div>
              ) : null}
            </section>

            <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#1e3a8a]" />
                  <h2 className="text-sm font-semibold text-slate-900">Yetki rolleri</h2>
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
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Yeni rol
                  </Button>
                ) : null}
              </div>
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
                      className="flex items-start justify-between gap-2 border border-slate-100 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">{r.name}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {r.code}
                          </Badge>
                          {r.is_system ? (
                            <Badge variant="outline" className="text-[10px]">
                              sistem
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {r.description ||
                            (r.all_reports
                              ? 'Tüm raporlara erişim'
                              : `${(r.allowed_categories || []).length} kategori`)}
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

            <div className="flex justify-end">
              <Button type="button" variant="outline" onClick={() => navigate('/dashboards')}>
                Dashboard’a dön
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Integration modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#1e3a8a]">
              <Info className="h-4 w-4" />
              {modalMode === 'add'
                ? 'Entegrasyon bilgisi'
                : modalMode === 'edit'
                  ? 'Entegrasyonu düzenle'
                  : 'Entegrasyon detayı'}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label>Entegrasyon adı</Label>
              <Input
                disabled={readOnlyModal}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Açıklama</Label>
              <Input
                disabled={readOnlyModal}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Dataset kodu</Label>
              <Input
                className="font-mono"
                disabled={readOnlyModal || modalMode === 'edit'}
                value={form.tenant_code}
                placeholder={form.name || 'LOGO'}
                onChange={(e) => setForm({ ...form, tenant_code: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Tip</Label>
              <select
                disabled={readOnlyModal}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={form.integration_type}
                onChange={(e) => setForm({ ...form, integration_type: e.target.value })}
              >
                <option value="TigerWings">Tiger / Tiger Wings</option>
                <option value="GO">GO</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Dil</Label>
              <select
                disabled={readOnlyModal}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
              >
                <option value="Turkish">Turkish</option>
                <option value="English">English</option>
                <option value="Arabic">Arabic</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>DB tipi</Label>
              <select
                disabled={readOnlyModal}
                className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={form.db_type}
                onChange={(e) => setForm({ ...form, db_type: e.target.value })}
              >
                <option value="SqlServer">SQL Server</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Server adresi</Label>
              <Input
                disabled={readOnlyModal}
                value={form.host}
                placeholder="192.168.1.10"
                onChange={(e) => setForm({ ...form, host: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Port</Label>
              <Input
                type="number"
                disabled={readOnlyModal}
                value={form.port}
                onChange={(e) => setForm({ ...form, port: Number(e.target.value) || 1433 })}
              />
            </div>
            <div className="space-y-1">
              <Label>Ana veritabanı</Label>
              <Input
                disabled={readOnlyModal}
                value={form.database}
                placeholder="LOGO"
                onChange={(e) => setForm({ ...form, database: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Kullanıcı</Label>
              <Input
                disabled={readOnlyModal}
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Şifre</Label>
              <Input
                type="password"
                disabled={readOnlyModal}
                value={form.password}
                placeholder={modalMode === 'edit' ? '(değiştirmek için yazın)' : ''}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-2">
            {!readOnlyModal ? (
              <Button
                type="button"
                variant="outline"
                disabled={testingConn || savingConn}
                onClick={() => void runTest()}
              >
                {testingConn ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : null}
                Test Connection
              </Button>
            ) : null}
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              {readOnlyModal ? 'Kapat' : 'Cancel'}
            </Button>
            {!readOnlyModal ? (
              <Button
                type="button"
                className="bg-[#1e3a8a] hover:bg-[#1e3a8a]/90"
                disabled={savingConn}
                onClick={() => void saveConnection()}
              >
                {savingConn ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                Save
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!permUser} onOpenChange={(o) => !o && setPermUser(null)}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Rapor yetkisi · {permUser?.name || permUser?.email}
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-slate-500">
            Kullanıcıya özel override; rol izinleriyle birleşir.
          </p>
          <div className="space-y-3">
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase text-slate-500">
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
                        'border px-2 py-1 text-xs',
                        on
                          ? 'border-[#1e3a8a] bg-[#1e3a8a] text-white'
                          : 'border-slate-200 bg-white text-slate-700',
                      )}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-[11px] font-semibold uppercase text-slate-500">
                Raporlar (override)
              </div>
              <div className="max-h-48 divide-y overflow-y-auto border border-slate-100">
                {(permCats.length ? reportsInCats : reportCatalog).slice(0, 200).map((r) => {
                  const on = permReports.includes(r.id);
                  return (
                    <label
                      key={r.id}
                      className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs hover:bg-slate-50"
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
                      <span className="flex-1 truncate">{r.name}</span>
                      <span className="shrink-0 text-slate-400">{r.category}</span>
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
            <Button
              type="button"
              className="bg-[#1e3a8a] hover:bg-[#1e3a8a]/90"
              disabled={permSaving}
              onClick={() => void savePerms()}
            >
              {permSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Kaydet'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editRole} onOpenChange={(o) => !o && setEditRole(null)}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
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
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase text-slate-500">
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
                            'border px-2 py-1 text-xs',
                            on
                              ? 'border-[#1e3a8a] bg-[#1e3a8a] text-white'
                              : 'border-slate-200 bg-white text-slate-700',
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
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setEditRole(null)}>
              İptal
            </Button>
            <Button
              type="button"
              className="bg-[#1e3a8a] hover:bg-[#1e3a8a]/90"
              disabled={roleSaving}
              onClick={() => void saveRoleEdit()}
            >
              {roleSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Kaydet'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newRoleOpen} onOpenChange={setNewRoleOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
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
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setNewRoleOpen(false)}>
              İptal
            </Button>
            <Button
              type="button"
              className="bg-[#1e3a8a] hover:bg-[#1e3a8a]/90"
              disabled={roleSaving}
              onClick={() => void createRole()}
            >
              {roleSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Oluştur'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
