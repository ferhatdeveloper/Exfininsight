import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

const PORT = Number(process.env.PORT || 3001);
const JWT_SECRET = process.env.JWT_SECRET || 'exfin-dev-jwt-secret-change-me-in-production-32chars';
const LOGO_REST_URL = (process.env.LOGO_REST_URL || '').replace(/\/$/, '');
const EXFIN_API_URL = (process.env.EXFIN_API_URL || '').replace(/\/$/, '');
const MAX_CONCURRENT = Number(process.env.LOGO_MAX_CONCURRENT || 3);
const CACHE_TTL_SEC = Number(process.env.QUERY_CACHE_TTL_SEC || 300);
const NL_SQL_TABLE_LIMIT = Number(process.env.AI_NL_SQL_TABLE_LIMIT || 80);
const NL_SQL_COLS_PER_TABLE = Number(process.env.AI_NL_SQL_COLS_PER_TABLE || 24);

const OBJECT_CATALOG_CANDIDATES = [
  path.join(REPO_ROOT, 'services/exfin-api/config/object/object_dll_catalog.json'),
  path.join(REPO_ROOT, 'db/seed/logo_object/object_dll_catalog.json'),
];

const REST_CATALOG_CANDIDATES = [
  path.join(REPO_ROOT, 'services/exfin-api/config/logo-rest/logo_rest_catalog.json'),
  path.join(REPO_ROOT, 'db/seed/logo_rest/logo_rest_catalog.json'),
];

function loadJsonCatalog(candidates, fallbackTitle) {
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const data = JSON.parse(fs.readFileSync(p, 'utf8'));
        data._loaded_from = p;
        return data;
      }
    } catch {
      /* try next */
    }
  }
  return {
    title: fallbackTitle,
    error: 'catalog file not found',
    policy: { nl_to_sql: 'Do not inject into report SQL prompts', primary_read: 'mssql' },
  };
}

function loadObjectDllCatalog() {
  return loadJsonCatalog(OBJECT_CATALOG_CANDIDATES, 'Logo Object DLL catalog');
}

function loadLogoRestCatalog() {
  return loadJsonCatalog(REST_CATALOG_CANDIDATES, 'Logo REST catalog');
}

function scoreTableForQuery(table, queryText) {
  const q = String(queryText || '').toLowerCase();
  if (!q) return 0;
  let score = 0;
  const name = String(table.name || '').toLowerCase();
  const mod = String(table.module || '').toLowerCase();
  const desc = String(table.description_tr || '').toLowerCase();
  const tokens = q.split(/[^a-z0-9çğıöşü_+]+/i).filter((t) => t.length >= 3);
  for (const t of tokens) {
    if (name.includes(t)) score += 8;
    if (mod.includes(t)) score += 5;
    if (desc.includes(t)) score += 3;
  }
  // domain hints
  const hints = [
    ['cari', 'clc', 'müşteri', 'musteri', 'borç', 'borc', 'alacak'],
    ['stok', 'malzeme', 'item', 'ambar', 'envanter'],
    ['fatura', 'invoice', 'satış', 'satis', 'alış', 'alis'],
    ['sipariş', 'siparis', 'order'],
    ['banka', 'havale'],
    ['kasa', 'nakit'],
    ['çek', 'cek', 'senet'],
    ['muhasebe', 'mizan', 'hesap'],
    ['üretim', 'uretim', 'reçete', 'recete'],
  ];
  for (const group of hints) {
    if (group.some((h) => q.includes(h)) && group.some((h) => name.includes(h) || mod.includes(h) || desc.includes(h))) {
      score += 6;
    }
  }
  return score;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

let inFlight = 0;
const queue = [];
const metrics = {
  logo_calls_total: 0,
  logo_errors_total: 0,
  logo_in_flight: 0,
  ai_calls_total: 0,
  cache_hits_total: 0,
  cache_misses_total: 0,
};

function bumpMetric(key, n = 1) {
  metrics[key] = (metrics[key] || 0) + n;
}

async function withLogoSlot(fn) {
  if (inFlight >= MAX_CONCURRENT) {
    await new Promise((resolve) => queue.push(resolve));
  }
  inFlight += 1;
  metrics.logo_in_flight = inFlight;
  try {
    return await fn();
  } finally {
    inFlight -= 1;
    metrics.logo_in_flight = inFlight;
    const next = queue.shift();
    if (next) next();
  }
}

function mapDbRoleToJwtRole(appRole) {
  if (appRole === 'platform_superadmin' || appRole === 'tenant_admin' || appRole === 'admin') {
    return 'exfin_admin';
  }
  return 'exfin_user';
}

function normalizeFirmCode(code) {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

const DEFAULT_BI_PASSWORD = '142536';

function isAdminRole(appRole, jwtRole) {
  return (
    ['tenant_admin', 'platform_superadmin', 'admin'].includes(appRole || '') ||
    jwtRole === 'exfin_admin'
  );
}

function requireAdmin(req, res) {
  const appRole = req.user.app_role || '';
  const sub = String(req.user.sub || '').trim().toUpperCase();
  // Hub JWT: Logo ADMIN hesabı
  if (sub === 'ADMIN') return true;
  if (!isAdminRole(appRole, req.user.role)) {
    res.status(403).json({ error: 'Admin only' });
    return false;
  }
  return true;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Hub JWT tenant_id bazen connection_id olur — firm_code ile PG tenants çöz. */
async function resolveTenantIdForRequest(req) {
  const raw = String(req.user.tenant_id || '').trim();
  if (raw && UUID_RE.test(raw)) {
    const { rows } = await pool.query(`SELECT id FROM tenants WHERE id = $1::uuid`, [raw]);
    if (rows[0]) return rows[0].id;
  }
  const code = normalizeFirmCode(
    req.headers['x-tenant-code'] || req.headers['x-firm-code'] || req.user.firm_code || ''
  );
  if (!code) return null;
  const existing = await loadTenantByCode(code);
  if (existing) return existing.id;
  const { rows } = await pool.query(
    `INSERT INTO tenants (code, name, status, logo_firm_no, default_period, plan)
     VALUES ($1, $2, 'active', $3, '01', 'standard')
     ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [code, code, req.user.firm_no || '001']
  );
  return rows[0]?.id || null;
}

function normalizeLogoEmail(usercode, email) {
  const raw = String(email || '').trim().toLowerCase();
  if (raw && raw.includes('@')) return raw;
  const code = String(usercode || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_');
  return `${code || 'user'}@logo.local`;
}

function publicUser(row, tenant, extras = {}) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    firm_no: row.firm_no || tenant?.logo_firm_no || '001',
    tenant_id: row.tenant_id,
    firm_code: tenant?.code || row.firm_code || null,
    tenant_name: tenant?.name || row.tenant_name || null,
    is_active: row.is_active !== false,
    logo_usercode: row.logo_usercode || null,
    source: row.source || 'manual',
    report_role_id: row.report_role_id || null,
    report_role_code: row.report_role_code || null,
    report_role_name: row.report_role_name || null,
    ...extras,
  };
}

function uniqStrings(arr) {
  return [...new Set((arr || []).map(String).filter(Boolean))];
}

async function ensureTenantReportRoles(tenantId) {
  const seeds = [
    ['viewer', 'İzleyici', 'Sınırlı görünüm', false],
    ['analyst', 'Analist', 'Operasyonel raporlar', false],
    ['manager', 'Yönetici (rapor)', 'Geniş kategori erişimi', false],
    ['full', 'Tam erişim', 'Tüm raporlar', true],
  ];
  for (const [code, name, description, allReports] of seeds) {
    await pool.query(
      `INSERT INTO report_roles (tenant_id, code, name, description, all_reports, is_system)
       VALUES ($1, $2, $3, $4, $5, true)
       ON CONFLICT (tenant_id, code) DO NOTHING`,
      [tenantId, code, name, description, allReports]
    );
  }
  await pool.query(
    `INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids)
     SELECT r.id, ARRAY['Cari','Stok','Satış','Kasa/Banka']::text[], '{}'::text[]
     FROM report_roles r
     WHERE r.tenant_id = $1 AND r.code = 'analyst'
     ON CONFLICT (role_id) DO NOTHING`,
    [tenantId]
  );
  await pool.query(
    `INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids)
     SELECT r.id,
       ARRAY['Cari','Stok','Satış','Satın Alma','Kasa/Banka','Muhasebe','Finans','Yönetici']::text[],
       '{}'::text[]
     FROM report_roles r
     WHERE r.tenant_id = $1 AND r.code = 'manager'
     ON CONFLICT (role_id) DO NOTHING`,
    [tenantId]
  );
  await pool.query(
    `INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids)
     SELECT r.id, '{}'::text[], '{}'::text[]
     FROM report_roles r
     WHERE r.tenant_id = $1 AND r.code IN ('viewer','full')
     ON CONFLICT (role_id) DO NOTHING`,
    [tenantId]
  );
}

async function resolveEffectivePermissions(userId, appRole) {
  if (isAdminRole(appRole, mapDbRoleToJwtRole(appRole))) {
    return {
      allowed_categories: [],
      allowed_report_ids: [],
      all_reports: true,
      from_role: null,
      from_user_override: false,
    };
  }

  const { rows } = await pool.query(
    `SELECT u.report_role_id,
            rr.code AS report_role_code,
            rr.name AS report_role_name,
            rr.all_reports AS role_all_reports,
            COALESCE(rrp.allowed_categories, '{}') AS role_categories,
            COALESCE(rrp.allowed_report_ids, '{}') AS role_report_ids,
            COALESCE(urp.allowed_categories, '{}') AS user_categories,
            COALESCE(urp.allowed_report_ids, '{}') AS user_report_ids
     FROM users u
     LEFT JOIN report_roles rr ON rr.id = u.report_role_id
     LEFT JOIN report_role_permissions rrp ON rrp.role_id = rr.id
     LEFT JOIN user_report_permissions urp ON urp.user_id = u.id
     WHERE u.id = $1`,
    [userId]
  );
  const row = rows[0];
  if (!row) {
    return {
      allowed_categories: [],
      allowed_report_ids: [],
      all_reports: false,
      from_role: null,
      from_user_override: false,
    };
  }
  if (row.role_all_reports) {
    return {
      allowed_categories: [],
      allowed_report_ids: [],
      all_reports: true,
      from_role: row.report_role_code
        ? { id: row.report_role_id, code: row.report_role_code, name: row.report_role_name }
        : null,
      from_user_override: false,
    };
  }
  const cats = uniqStrings([...(row.role_categories || []), ...(row.user_categories || [])]);
  const ids = uniqStrings([...(row.role_report_ids || []), ...(row.user_report_ids || [])]);
  return {
    allowed_categories: cats,
    allowed_report_ids: ids,
    all_reports: false,
    from_role: row.report_role_code
      ? { id: row.report_role_id, code: row.report_role_code, name: row.report_role_name }
      : null,
    from_user_override: (row.user_categories || []).length + (row.user_report_ids || []).length > 0,
  };
}

function signToken(user, tenant) {
  const appRole = user.role === 'admin' ? 'tenant_admin' : user.role;
  const role = mapDbRoleToJwtRole(appRole);
  return jwt.sign(
    {
      role,
      app_role: appRole,
      sub: user.id,
      email: user.email,
      firm_no: user.firm_no || tenant?.logo_firm_no || '001',
      tenant_id: user.tenant_id,
      firm_code: tenant?.code || user.firm_code || null,
    },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

async function loadTenantByCode(code) {
  const firmCode = normalizeFirmCode(code);
  if (!firmCode) return null;
  const { rows } = await pool.query(
    `SELECT id, code, name, status, logo_firm_no, default_period, plan, limits
     FROM tenants WHERE lower(code) = lower($1)`,
    [firmCode]
  );
  return rows[0] || null;
}

async function loadUserInTenant(email, tenantId) {
  const { rows } = await pool.query(
    `SELECT u.*, t.code AS firm_code, t.name AS tenant_name, t.logo_firm_no, t.default_period
     FROM users u
     JOIN tenants t ON t.id = u.tenant_id
     WHERE lower(u.email) = lower($1) AND u.tenant_id = $2 AND u.is_active = true`,
    [email, tenantId]
  );
  return rows[0] || null;
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    logo_rest: Boolean(LOGO_REST_URL),
    exfin_api: Boolean(EXFIN_API_URL),
    max_concurrent: MAX_CONCURRENT,
  });
});

app.get('/metrics', (_req, res) => {
  const lines = [
    '# HELP exfin_logo_calls_total LOGO REST calls',
    '# TYPE exfin_logo_calls_total counter',
    `exfin_logo_calls_total ${metrics.logo_calls_total}`,
    '# HELP exfin_logo_errors_total LOGO REST errors',
    '# TYPE exfin_logo_errors_total counter',
    `exfin_logo_errors_total ${metrics.logo_errors_total}`,
    '# HELP exfin_logo_in_flight Current LOGO calls',
    '# TYPE exfin_logo_in_flight gauge',
    `exfin_logo_in_flight ${metrics.logo_in_flight}`,
    '# HELP exfin_ai_calls_total AI provider calls',
    '# TYPE exfin_ai_calls_total counter',
    `exfin_ai_calls_total ${metrics.ai_calls_total}`,
    '# HELP exfin_cache_hits_total Query cache hits',
    '# TYPE exfin_cache_hits_total counter',
    `exfin_cache_hits_total ${metrics.cache_hits_total}`,
    '# HELP exfin_cache_misses_total Query cache misses',
    '# TYPE exfin_cache_misses_total counter',
    `exfin_cache_misses_total ${metrics.cache_misses_total}`,
  ];
  res.type('text/plain').send(lines.join('\n') + '\n');
});

app.post('/auth/login', async (req, res) => {
  const { email, password, firm_code: firmCodeRaw } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password required' });
  }
  if (!firmCodeRaw) {
    return res.status(400).json({ error: 'firm_code required' });
  }

  const tenant = await loadTenantByCode(firmCodeRaw);
  if (!tenant) return res.status(401).json({ error: 'Invalid firm code or credentials' });
  if (tenant.status === 'suspended') {
    return res.status(403).json({ error: 'Tenant suspended' });
  }

  const user = await loadUserInTenant(email, tenant.id);
  if (!user) return res.status(401).json({ error: 'Invalid firm code or credentials' });

  // Dev convenience for seeded accounts
  const seededOk =
    (tenant.code === 'DEMO' && email.toLowerCase() === 'admin@exfin.com' && password === 'admin123') ||
    (tenant.code === 'ACME' && email.toLowerCase() === 'admin@acme.com' && password === 'admin123');
  const ok = seededOk || (await bcrypt.compare(password, user.password_hash).catch(() => false));
  if (!ok) return res.status(401).json({ error: 'Invalid firm code or credentials' });

  const token = signToken(user, tenant);
  res.json({
    access_token: token,
    token_type: 'bearer',
    user: publicUser(user, tenant),
    tenant: {
      id: tenant.id,
      code: tenant.code,
      name: tenant.name,
      logo_firm_no: tenant.logo_firm_no,
      default_period: tenant.default_period,
      plan: tenant.plan,
    },
  });
});

/** Minimal SaaS onboarding: create tenant + first tenant_admin */
app.post('/auth/register-tenant', async (req, res) => {
  const {
    firm_code: firmCodeRaw,
    firm_name: firmName,
    email,
    password,
    name,
    logo_firm_no: logoFirmNo,
    default_period: defaultPeriod,
    plan,
  } = req.body || {};

  const firmCode = normalizeFirmCode(firmCodeRaw);
  if (!firmCode || firmCode.length < 2) {
    return res.status(400).json({ error: 'firm_code required (min 2 chars)' });
  }
  if (!firmName || !email || !password) {
    return res.status(400).json({ error: 'firm_name, email and password required' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'password must be at least 6 characters' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT id FROM tenants WHERE lower(code) = lower($1)', [
      firmCode,
    ]);
    if (existing.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Firm code already exists' });
    }

    const tenantIns = await client.query(
      `INSERT INTO tenants (code, name, status, logo_firm_no, default_period, plan)
       VALUES ($1, $2, 'active', $3, $4, $5)
       RETURNING id, code, name, status, logo_firm_no, default_period, plan`,
      [
        firmCode,
        String(firmName).trim(),
        String(logoFirmNo || '001').padStart(3, '0').slice(0, 3),
        String(defaultPeriod || '01').padStart(2, '0').slice(0, 2),
        plan || 'standard',
      ]
    );
    const tenant = tenantIns.rows[0];
    const passwordHash = await bcrypt.hash(password, 10);
    const userIns = await client.query(
      `INSERT INTO users (email, password_hash, name, role, firm_no, tenant_id, is_active)
       VALUES ($1, $2, $3, 'tenant_admin', $4, $5, true)
       RETURNING id, email, name, role, firm_no, tenant_id`,
      [
        String(email).trim().toLowerCase(),
        passwordHash,
        name || firmName,
        tenant.logo_firm_no,
        tenant.id,
      ]
    );
    const user = userIns.rows[0];
    await client.query(
      `INSERT INTO user_preferences (user_id, language, theme)
       VALUES ($1, 'tr', 'light')
       ON CONFLICT (user_id) DO NOTHING`,
      [user.id]
    );
    await client.query('COMMIT');

    const token = signToken(user, tenant);
    res.status(201).json({
      access_token: token,
      token_type: 'bearer',
      user: publicUser(user, tenant),
      tenant,
    });
  } catch (e) {
    await client.query('ROLLBACK');
    if (e.code === '23505') {
      return res.status(409).json({ error: 'Firm code or email already exists' });
    }
    console.error('[register-tenant]', e);
    res.status(500).json({ error: e.message || 'Registration failed' });
  } finally {
    client.release();
  }
});

/** Tenant admin: list users in own tenant */
app.get('/auth/users', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  let tenantId = req.user.tenant_id;
  try {
    tenantId = (await resolveTenantIdForRequest(req)) || tenantId;
  } catch (e) {
    return res.status(500).json({ error: e.message || 'tenant resolve failed' });
  }
  if (!tenantId) return res.status(400).json({ error: 'tenant_id missing in token' });
  try {
    await ensureTenantReportRoles(tenantId);
    const { rows } = await pool.query(
      `SELECT u.id, u.email, u.name, u.role, u.firm_no, u.tenant_id, u.is_active,
              u.logo_usercode, u.source, u.report_role_id, u.created_at, u.updated_at,
              rr.code AS report_role_code, rr.name AS report_role_name
       FROM users u
       LEFT JOIN report_roles rr ON rr.id = u.report_role_id
       WHERE u.tenant_id = $1
       ORDER BY u.is_active DESC, u.name NULLS LAST, u.email`,
      [tenantId]
    );
    res.json({ users: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** Tenant admin: create user — default inactive + password 142536 */
app.post('/auth/users', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const appRole = req.user.app_role || '';

  const {
    email,
    password,
    name,
    role = 'user',
    firm_no: firmNo,
    logo_usercode: logoUsercode,
    is_active: isActive,
    source = 'manual',
  } = req.body || {};
  if (!email) return res.status(400).json({ error: 'email required' });

  const allowedRoles = ['user', 'tenant_admin'];
  if (appRole === 'platform_superadmin') allowedRoles.push('platform_superadmin');
  if (!allowedRoles.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${allowedRoles.join(', ')}` });
  }

  const tenantId = req.user.tenant_id;
  if (!tenantId) return res.status(400).json({ error: 'tenant_id missing in token' });

  const pwd = password && String(password).length ? String(password) : DEFAULT_BI_PASSWORD;
  const active = isActive === true; // default passive

  try {
    const passwordHash = await bcrypt.hash(pwd, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (
         email, password_hash, name, role, firm_no, tenant_id, is_active, logo_usercode, source
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, email, name, role, firm_no, tenant_id, is_active, logo_usercode, source, created_at`,
      [
        String(email).trim().toLowerCase(),
        passwordHash,
        name || null,
        role,
        firmNo || req.user.firm_no || '001',
        tenantId,
        active,
        logoUsercode ? String(logoUsercode).trim() : null,
        source === 'logo_sync' ? 'logo_sync' : 'manual',
      ]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email already exists in this firm' });
    res.status(500).json({ error: e.message });
  }
});

/** Patch user: is_active, name, role, reset password */
app.patch('/auth/users/:id', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const tenantId = req.user.tenant_id;
  const userId = req.params.id;
  const { is_active, name, role, reset_password, report_role_id: reportRoleId } = req.body || {};

  const sets = [];
  const vals = [];
  let i = 1;
  if (typeof is_active === 'boolean') {
    sets.push(`is_active = $${i++}`);
    vals.push(is_active);
  }
  if (name !== undefined) {
    sets.push(`name = $${i++}`);
    vals.push(name || null);
  }
  if (role) {
    const allowed = ['user', 'tenant_admin'];
    if (req.user.app_role === 'platform_superadmin') allowed.push('platform_superadmin');
    if (!allowed.includes(role)) return res.status(400).json({ error: 'Invalid role' });
    sets.push(`role = $${i++}`);
    vals.push(role);
  }
  if (reportRoleId !== undefined) {
    if (reportRoleId === null || reportRoleId === '') {
      sets.push(`report_role_id = $${i++}`);
      vals.push(null);
    } else {
      const ok = await pool.query(
        `SELECT id FROM report_roles WHERE id = $1 AND tenant_id = $2`,
        [reportRoleId, tenantId]
      );
      if (!ok.rows[0]) return res.status(400).json({ error: 'Invalid report_role_id' });
      sets.push(`report_role_id = $${i++}`);
      vals.push(reportRoleId);
    }
  }
  if (reset_password === true) {
    const hash = await bcrypt.hash(DEFAULT_BI_PASSWORD, 10);
    sets.push(`password_hash = $${i++}`);
    vals.push(hash);
  }
  if (!sets.length) return res.status(400).json({ error: 'No fields to update' });
  sets.push('updated_at = NOW()');
  vals.push(userId, tenantId);

  try {
    const { rows } = await pool.query(
      `UPDATE users SET ${sets.join(', ')}
       WHERE id = $${i++} AND tenant_id = $${i}
       RETURNING id, email, name, role, firm_no, tenant_id, is_active, logo_usercode, source, report_role_id`,
      vals
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** Sync LOGO users → PG (new = inactive + password 142536) */
app.post('/auth/users/sync-logo', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  let tenantId = req.user.tenant_id;
  try {
    tenantId = (await resolveTenantIdForRequest(req)) || tenantId;
  } catch (e) {
    return res.status(500).json({ error: e.message || 'tenant resolve failed' });
  }
  if (!tenantId) return res.status(400).json({ error: 'tenant_id missing in token' });

  let logoUsers = Array.isArray(req.body?.users) ? req.body.users : null;
  const resetPasswords = req.body?.reset_passwords === true;

  if (!logoUsers) {
    try {
      const base = EXFIN_API_URL;
      if (!base) {
        return res.status(503).json({
          error: 'EXFIN_API_URL not set on auth service — pass users[] or configure EXFIN_API_URL',
        });
      }
      const headers = {
        Authorization: req.headers.authorization || '',
        'Content-Type': 'application/json',
      };
      if (req.headers['x-tenant-code']) headers['X-Tenant-Code'] = req.headers['x-tenant-code'];
      if (req.headers['x-firm-code']) headers['X-Firm-Code'] = req.headers['x-firm-code'];
      if (req.user.firm_code) headers['X-Tenant-Code'] = headers['X-Tenant-Code'] || req.user.firm_code;
      const remote = await fetch(`${base}/api/v1/logo/users`, {
        headers,
        signal: AbortSignal.timeout(60000),
      });
      const data = await remote.json().catch(() => ({}));
      if (!remote.ok) {
        return res.status(remote.status).json({
          error: data.detail || data.error || data.message || 'LOGO users fetch failed',
        });
      }
      logoUsers = data.users || [];
    } catch (e) {
      return res.status(502).json({ error: e.message || 'Failed to fetch LOGO users' });
    }
  }

  // Oturumdaki Logo kullanıcısını (ADMIN) listeye ekle
  const sessionCode = String(req.user.sub || req.user.logo_usercode || '').trim();
  if (sessionCode) {
    const codes = new Set(
      (logoUsers || []).map((u) => String(u.usercode || u.code || '').trim().toLowerCase())
    );
    if (!codes.has(sessionCode.toLowerCase())) {
      logoUsers = [
        { usercode: sessionCode, name: req.user.name || sessionCode, email: '' },
        ...(logoUsers || []),
      ];
    }
  }

  const passwordHash = await bcrypt.hash(DEFAULT_BI_PASSWORD, 10);
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const results = [];

  for (const u of logoUsers) {
    const code = String(u.usercode || u.code || '').trim();
    if (!code) {
      skipped += 1;
      continue;
    }
    const email = normalizeLogoEmail(code, u.email);
    const name = String(u.name || code).trim();
    const isAdminCode = code.toUpperCase() === 'ADMIN';
    const role = isAdminCode ? 'tenant_admin' : 'user';
    const active = isAdminCode; // ADMIN aktif; diğerleri pasif
    try {
      const existing = await pool.query(
        `SELECT id, logo_usercode FROM users
         WHERE tenant_id = $1 AND (
           lower(logo_usercode) = lower($2)
           OR lower(email) = lower($3)
         )
         LIMIT 1`,
        [tenantId, code, email]
      );
      if (existing.rows[0]) {
        const sets = [
          'name = $1',
          'logo_usercode = $2',
          "source = 'logo_sync'",
          'updated_at = NOW()',
        ];
        const vals = [name, code];
        let n = 3;
        if (isAdminCode) {
          sets.push(`role = $${n++}`);
          vals.push('tenant_admin');
        }
        if (resetPasswords) {
          sets.push(`password_hash = $${n++}`);
          vals.push(passwordHash);
        }
        vals.push(existing.rows[0].id, tenantId);
        await pool.query(
          `UPDATE users SET ${sets.join(', ')}
           WHERE id = $${n++} AND tenant_id = $${n}`,
          vals
        );
        updated += 1;
        results.push({ usercode: code, action: 'updated', id: existing.rows[0].id });
      } else {
        const { rows } = await pool.query(
          `INSERT INTO users (
             email, password_hash, name, role, firm_no, tenant_id, is_active, logo_usercode, source
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'logo_sync')
           RETURNING id`,
          [email, passwordHash, name, role, req.user.firm_no || '001', tenantId, active, code]
        );
        created += 1;
        results.push({
          usercode: code,
          action: 'created',
          id: rows[0].id,
          is_active: active,
        });
      }
    } catch (e) {
      skipped += 1;
      results.push({ usercode: code, action: 'error', error: e.message });
    }
  }

  res.json({
    success: true,
    created,
    updated,
    skipped,
    default_password: DEFAULT_BI_PASSWORD,
    note: 'Yeni kullanıcılar pasif; admin aktif etmeli. Varsayılan şifre 142536.',
    results,
  });
});

app.get('/auth/users/:id/report-permissions', authMiddleware, async (req, res) => {
  const self = req.user.sub === req.params.id;
  if (!self && !isAdminRole(req.user.app_role, req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  try {
    const { rows } = await pool.query(
      `SELECT allowed_categories, allowed_report_ids, updated_at
       FROM user_report_permissions WHERE user_id = $1`,
      [req.params.id]
    );
    if (!rows[0]) {
      return res.json({
        allowed_categories: [],
        allowed_report_ids: [],
        updated_at: null,
      });
    }
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/auth/users/:id/report-permissions', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const tenantId = req.user.tenant_id;
  const userId = req.params.id;
  const categories = Array.isArray(req.body?.allowed_categories)
    ? req.body.allowed_categories.map(String)
    : [];
  const reportIds = Array.isArray(req.body?.allowed_report_ids)
    ? req.body.allowed_report_ids.map(String)
    : [];

  try {
    const own = await pool.query(
      `SELECT id FROM users WHERE id = $1 AND tenant_id = $2`,
      [userId, tenantId]
    );
    if (!own.rows[0]) return res.status(404).json({ error: 'User not found' });

    const { rows } = await pool.query(
      `INSERT INTO user_report_permissions (user_id, allowed_categories, allowed_report_ids, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         allowed_categories = EXCLUDED.allowed_categories,
         allowed_report_ids = EXCLUDED.allowed_report_ids,
         updated_at = NOW()
       RETURNING allowed_categories, allowed_report_ids, updated_at`,
      [userId, categories, reportIds]
    );
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/** List report roles for tenant */
app.get('/auth/report-roles', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const tenantId = req.user.tenant_id;
  try {
    await ensureTenantReportRoles(tenantId);
    const { rows } = await pool.query(
      `SELECT r.id, r.code, r.name, r.description, r.all_reports, r.is_system, r.created_at, r.updated_at,
              COALESCE(p.allowed_categories, '{}') AS allowed_categories,
              COALESCE(p.allowed_report_ids, '{}') AS allowed_report_ids
       FROM report_roles r
       LEFT JOIN report_role_permissions p ON p.role_id = r.id
       WHERE r.tenant_id = $1
       ORDER BY r.is_system DESC, r.name`,
      [tenantId]
    );
    res.json({ roles: rows });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/auth/report-roles', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const tenantId = req.user.tenant_id;
  const {
    code,
    name,
    description,
    all_reports: allReports = false,
    allowed_categories: categories = [],
    allowed_report_ids: reportIds = [],
  } = req.body || {};
  if (!code || !name) return res.status(400).json({ error: 'code and name required' });
  const safeCode = String(code)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_');
  try {
    const { rows } = await pool.query(
      `INSERT INTO report_roles (tenant_id, code, name, description, all_reports, is_system)
       VALUES ($1, $2, $3, $4, $5, false)
       RETURNING id, code, name, description, all_reports, is_system`,
      [tenantId, safeCode, String(name).trim(), description || null, !!allReports]
    );
    const role = rows[0];
    await pool.query(
      `INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids)
       VALUES ($1, $2, $3)`,
      [role.id, uniqStrings(categories), uniqStrings(reportIds)]
    );
    res.status(201).json({
      ...role,
      allowed_categories: uniqStrings(categories),
      allowed_report_ids: uniqStrings(reportIds),
    });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Role code already exists' });
    res.status(500).json({ error: e.message });
  }
});

app.put('/auth/report-roles/:id', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const tenantId = req.user.tenant_id;
  const roleId = req.params.id;
  const {
    name,
    description,
    all_reports: allReports,
    allowed_categories: categories,
    allowed_report_ids: reportIds,
  } = req.body || {};
  try {
    const sets = ['updated_at = NOW()'];
    const vals = [];
    let i = 1;
    if (name !== undefined) {
      sets.push(`name = $${i++}`);
      vals.push(String(name).trim());
    }
    if (description !== undefined) {
      sets.push(`description = $${i++}`);
      vals.push(description || null);
    }
    if (typeof allReports === 'boolean') {
      sets.push(`all_reports = $${i++}`);
      vals.push(allReports);
    }
    vals.push(roleId, tenantId);
    const { rows } = await pool.query(
      `UPDATE report_roles SET ${sets.join(', ')}
       WHERE id = $${i++} AND tenant_id = $${i}
       RETURNING id, code, name, description, all_reports, is_system`,
      vals
    );
    if (!rows[0]) return res.status(404).json({ error: 'Role not found' });

    if (categories !== undefined || reportIds !== undefined) {
      const cur = await pool.query(
        `SELECT allowed_categories, allowed_report_ids FROM report_role_permissions WHERE role_id = $1`,
        [roleId]
      );
      const nextCats =
        categories !== undefined
          ? uniqStrings(categories)
          : cur.rows[0]?.allowed_categories || [];
      const nextIds =
        reportIds !== undefined ? uniqStrings(reportIds) : cur.rows[0]?.allowed_report_ids || [];
      await pool.query(
        `INSERT INTO report_role_permissions (role_id, allowed_categories, allowed_report_ids, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (role_id) DO UPDATE SET
           allowed_categories = EXCLUDED.allowed_categories,
           allowed_report_ids = EXCLUDED.allowed_report_ids,
           updated_at = NOW()`,
        [roleId, nextCats, nextIds]
      );
      return res.json({
        ...rows[0],
        allowed_categories: nextCats,
        allowed_report_ids: nextIds,
      });
    }
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/auth/report-roles/:id', authMiddleware, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const tenantId = req.user.tenant_id;
  try {
    const { rows } = await pool.query(
      `DELETE FROM report_roles
       WHERE id = $1 AND tenant_id = $2 AND is_system = false
       RETURNING id`,
      [req.params.id, tenantId]
    );
    if (!rows[0]) {
      return res.status(404).json({ error: 'Role not found or system role cannot be deleted' });
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/auth/me', authMiddleware, async (req, res) => {
  const result = await pool.query(
    `SELECT u.id, u.email, u.name, u.role, u.firm_no, u.tenant_id, u.is_active,
            u.logo_usercode, u.source, u.report_role_id,
            rr.code AS report_role_code, rr.name AS report_role_name,
            t.code AS firm_code, t.name AS tenant_name, t.logo_firm_no, t.default_period, t.plan
     FROM users u
     JOIN tenants t ON t.id = u.tenant_id
     LEFT JOIN report_roles rr ON rr.id = u.report_role_id
     WHERE u.id = $1 AND u.is_active = true`,
    [req.user.sub]
  );
  const row = result.rows[0];
  if (!row) return res.json(null);

  const permissions = await resolveEffectivePermissions(row.id, row.role);

  res.json(
    publicUser(
      row,
      {
        code: row.firm_code,
        name: row.tenant_name,
        logo_firm_no: row.logo_firm_no,
      },
      { report_permissions: permissions }
    )
  );
});

async function callLogo(path, options = {}) {
  const base = EXFIN_API_URL || LOGO_REST_URL;
  if (!base) {
    const err = new Error('LOGO REST / EXFIN API URL not configured');
    err.status = 503;
    throw err;
  }
  bumpMetric('logo_calls_total');
  return withLogoSlot(async () => {
    try {
      const url = path.startsWith('http') ? path : `${base}${path}`;
      const response = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        bumpMetric('logo_errors_total');
        const err = new Error(data.detail || data.message || `LOGO HTTP ${response.status}`);
        err.status = response.status;
        throw err;
      }
      return data;
    } catch (e) {
      bumpMetric('logo_errors_total');
      throw e;
    }
  });
}

app.get('/logo/queries', authMiddleware, async (_req, res) => {
  const { rows } = await pool.query(
    'SELECT id, code, name, category, subcategory, table_name, description_tr, sql_template, parameters FROM logo_query_catalog ORDER BY category, code'
  );
  res.json({ source: 'postgres_memory', data: rows });
});

app.get('/logo/schema', authMiddleware, async (req, res) => {
  const module = req.query.module;
  const tablesQ = module
    ? await pool.query('SELECT * FROM logo_tables WHERE module = $1 ORDER BY sort_order', [module])
    : await pool.query('SELECT * FROM logo_tables ORDER BY sort_order');
  const columnsQ = await pool.query('SELECT * FROM logo_columns ORDER BY table_name, column_name');
  const relationsQ = await pool.query('SELECT * FROM logo_relations');
  res.json({
    tables: tablesQ.rows,
    columns: columnsQ.rows,
    relations: relationsQ.rows,
    source: 'postgres_logo_memory',
    note:
      'MSSQL tablo hafızası (ugurozpinar/Logo seed). Object: GET /logo/object-schema · REST: GET /logo/rest-schema',
  });
});

/** Object yazma şeması — NL→SQL birincil kaynak değil; write/hibrit AI context. */
app.get('/logo/object-schema', authMiddleware, async (req, res) => {
  const compact = String(req.query.compact ?? '1') !== '0';
  const catalog = loadObjectDllCatalog();
  if (EXFIN_API_URL) {
    try {
      const remote = await callLogo(
        `/api/v1/logo/object/schema?compact=${compact ? 'true' : 'false'}`
      ).catch(() => null);
      if (remote?.catalog) {
        return res.json({
          source: 'exfin_api',
          for_nl_to_sql: false,
          catalog: remote.catalog,
        });
      }
    } catch {
      /* fall through to local file */
    }
  }
  const payload = compact
    ? {
        title: catalog.title,
        purpose: catalog.purpose,
        policy: catalog.policy,
        document_types_allowlist: catalog.document_types_allowlist,
        create_document_payload: catalog.create_document_payload,
        write_from_query: catalog.write_from_query,
        script_api: catalog.script_api,
        get_table: catalog.get_table,
        endpoints: catalog.endpoints,
        fixture_document_types: Object.keys(catalog.fixtures || {}),
        _loaded_from: catalog._loaded_from,
      }
    : catalog;
  res.json({ source: 'object_dll_catalog_file', for_nl_to_sql: false, catalog: payload });
});

/** Logo REST / Tiger REST catalog — NL→SQL birincil kaynak değil. */
app.get('/logo/rest-schema', authMiddleware, async (req, res) => {
  const compact = String(req.query.compact ?? '1') !== '0';
  const catalog = loadLogoRestCatalog();
  if (EXFIN_API_URL) {
    try {
      const remote = await callLogo(
        `/api/v1/logo/rest/schema?compact=${compact ? 'true' : 'false'}`
      ).catch(() => null);
      if (remote?.catalog) {
        return res.json({
          source: 'exfin_api',
          for_nl_to_sql: false,
          catalog: remote.catalog,
        });
      }
    } catch {
      /* fall through */
    }
  }
  const payload = compact
    ? {
        title: catalog.title,
        purpose: catalog.purpose,
        policy: catalog.policy,
        upstream_service: catalog.upstream_service,
        exfin_proxy: {
          prefix: catalog.exfin_proxy?.prefix,
          endpoints: (catalog.exfin_proxy?.endpoints || []).map((e) => ({
            method: e.method,
            path: e.path,
          })),
        },
        crud_pattern: catalog.crud_pattern,
        resources_sample: (catalog.resources || []).slice(0, 40).map((r) => ({
          rest_path: r.rest_path,
          xml_root: r.xml_root,
          description_tr: r.description_tr,
          path_pattern: r.path_pattern,
        })),
        resources_stats: catalog.resources_stats,
        unknowns: catalog.unknowns,
        attribution: catalog.attribution,
        _loaded_from: catalog._loaded_from,
      }
    : catalog;
  res.json({ source: 'logo_rest_catalog_file', for_nl_to_sql: false, catalog: payload });
});

app.post('/logo/schema/refresh', authMiddleware, async (req, res) => {
  if (req.user.role !== 'exfin_admin') return res.status(403).json({ error: 'Admin only' });
  // Rare refresh: if LOGO exposes metadata, pull; otherwise re-affirm seed and log
  let upserted = 0;
  try {
    if (LOGO_REST_URL || EXFIN_API_URL) {
      const meta = await callLogo('/api/v1/database/tables?schema=dbo').catch(() => null);
      if (meta?.data || Array.isArray(meta)) {
        const tables = meta.data || meta;
        for (const t of tables) {
          const name = t.name || t.table_name;
          if (!name) continue;
          await pool.query(
            `INSERT INTO logo_tables (name, module, description_tr, is_period_table)
             VALUES ($1, COALESCE($2,'genel'), $3, true)
             ON CONFLICT (name) DO UPDATE SET description_tr = EXCLUDED.description_tr, updated_at = NOW()`,
            [name, t.module || 'genel', t.description || name]
          );
          upserted += 1;
        }
      }
    }
    await pool.query(
      `INSERT INTO logo_schema_refresh_log (triggered_by, status, tables_upserted, message)
       VALUES ($1, 'ok', $2, $3)`,
      [req.user.sub, upserted, upserted ? 'Refreshed from LOGO/EXFIN' : 'No remote metadata; memory unchanged']
    );
    res.json({ success: true, tables_upserted: upserted });
  } catch (e) {
    await pool.query(
      `INSERT INTO logo_schema_refresh_log (triggered_by, status, tables_upserted, message)
       VALUES ($1, 'error', 0, $2)`,
      [req.user.sub, e.message]
    );
    res.status(e.status || 500).json({ error: e.message });
  }
});

app.post('/logo/execute', authMiddleware, async (req, res) => {
  const { sql, cache_key, force_refresh, database_type } = req.body || {};
  if (!sql) return res.status(400).json({ error: 'sql required' });

  const tenant = req.user.tenant_id || 'default';
  const key = cache_key || Buffer.from(sql).toString('base64url').slice(0, 120);

  if (!force_refresh) {
    const cached = await pool.query(
      `SELECT result_json, row_count FROM query_result_cache
       WHERE tenant_id = $1 AND cache_key = $2 AND expires_at > NOW()`,
      [tenant, key]
    );
    if (cached.rows[0]) {
      bumpMetric('cache_hits_total');
      return res.json({
        source: 'cache',
        data: cached.rows[0].result_json,
        row_count: cached.rows[0].row_count,
      });
    }
  }

  bumpMetric('cache_misses_total');
  try {
    const path = EXFIN_API_URL
      ? '/api/v1/database/execute'
      : '/execute';
    const payload = EXFIN_API_URL
      ? { database_type: database_type || 'MSSQLDatabase', query: sql }
      : { sql };

    const data = await callLogo(path, { method: 'POST', body: JSON.stringify(payload) });
    const rows = data.data || data.rows || data.result || [];
    const rowCount = data.row_count ?? rows.length;

    await pool.query(
      `INSERT INTO query_result_cache (tenant_id, cache_key, sql_text, result_json, row_count, expires_at)
       VALUES ($1, $2, $3, $4::jsonb, $5, NOW() + ($6 || ' seconds')::interval)
       ON CONFLICT (tenant_id, cache_key) DO UPDATE SET
         result_json = EXCLUDED.result_json,
         row_count = EXCLUDED.row_count,
         sql_text = EXCLUDED.sql_text,
         expires_at = EXCLUDED.expires_at`,
      [tenant, key, sql, JSON.stringify(rows), rowCount, String(CACHE_TTL_SEC)]
    );

    res.json({ source: 'logo', data: rows, row_count: rowCount });
  } catch (e) {
    res.status(e.status || 503).json({ error: e.message });
  }
});

/** Key var mı / kaynağı (değer döndürmez). Env fallback: OPENAI_API_KEY / OPENROUTER_API_KEY */
app.get('/ai/status', authMiddleware, async (req, res) => {
  try {
    const settings = await pool.query(
      `SELECT provider, model, enabled, is_default,
              (api_key_encrypted IS NOT NULL AND length(trim(api_key_encrypted)) > 0) AS has_stored_key
       FROM ai_provider_settings
       WHERE tenant_id = $2
         AND (user_id = $1 OR user_id IS NULL)`,
      [req.user.sub, req.user.tenant_id]
    );
    const env = {
      openai: Boolean(process.env.OPENAI_API_KEY),
      openrouter: Boolean(process.env.OPENROUTER_API_KEY),
    };
    const providers = ['openai', 'openrouter'].map((provider) => {
      const row = settings.rows.find((r) => r.provider === provider);
      const hasStored = Boolean(row?.has_stored_key);
      const hasEnv = env[provider];
      return {
        provider,
        model: row?.model || (provider === 'openai' ? 'gpt-4o' : 'openai/gpt-4o'),
        enabled: row ? Boolean(row.enabled) : provider === 'openai',
        is_default: row ? Boolean(row.is_default) : provider === 'openai',
        has_stored_key: hasStored,
        has_env_key: hasEnv,
        key_source: hasStored ? 'stored' : hasEnv ? 'env' : 'none',
      };
    });
    res.json({ success: true, providers, env_fallback: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/ai/nl-to-sql', authMiddleware, async (req, res) => {
  const { query, language = 'tr', module } = req.body || {};
  if (!query) return res.status(400).json({ error: 'query required' });

  const settings = await pool.query(
    `SELECT provider, model, api_key_encrypted, base_url, enabled
     FROM ai_provider_settings
     WHERE tenant_id = $2
       AND (user_id = $1 OR user_id IS NULL)
       AND enabled = true
     ORDER BY is_default DESC NULLS LAST
     LIMIT 1`,
    [req.user.sub, req.user.tenant_id]
  );
  const cfg = settings.rows[0];
  if (!cfg) return res.status(400).json({ error: 'No AI provider enabled' });

  // Logo GitHub / seed tablo hafızası — Object catalog NL→SQL prompt'una eklenmez
  const tablesAll = await pool.query(
    module
      ? 'SELECT name, module, description_tr, firm_period_pattern, sort_order FROM logo_tables WHERE module = $1 ORDER BY sort_order'
      : 'SELECT name, module, description_tr, firm_period_pattern, sort_order FROM logo_tables ORDER BY sort_order',
    module ? [module] : []
  );
  const ranked = [...tablesAll.rows]
    .map((t) => ({ ...t, _score: scoreTableForQuery(t, query) }))
    .sort((a, b) => b._score - a._score || (a.sort_order || 0) - (b.sort_order || 0));
  const tables = {
    rows: ranked.slice(0, Math.max(20, NL_SQL_TABLE_LIMIT)),
  };
  const tableNames = tables.rows.map((t) => t.name);
  const columns = tableNames.length
    ? await pool.query(
        `SELECT table_name, column_name, data_type, description_tr, is_pk, is_fk
         FROM logo_columns WHERE table_name = ANY($1)`,
        [tableNames]
      )
    : { rows: [] };
  const relations = await pool.query(
    'SELECT from_table, from_column, to_table, to_column, description_tr FROM logo_relations LIMIT 80'
  );
  const catalog = await pool.query(
    `SELECT code, name, category, sql_template FROM logo_query_catalog
     WHERE name ILIKE $1 OR description_tr ILIKE $1 OR category ILIKE $1
     LIMIT 8`,
    [`%${query.split(/\s+/).slice(0, 2).join('%')}%`]
  );

  const schemaText = tables.rows
    .map((t) => {
      const allCols = columns.rows.filter((c) => c.table_name === t.name);
      const preferred = [
        ...allCols.filter((c) => c.is_pk || c.is_fk),
        ...allCols.filter((c) => !c.is_pk && !c.is_fk),
      ];
      const seen = new Set();
      const cols = preferred
        .filter((c) => {
          if (seen.has(c.column_name)) return false;
          seen.add(c.column_name);
          return true;
        })
        .slice(0, NL_SQL_COLS_PER_TABLE)
        .map((c) => `  - ${c.column_name} ${c.data_type || ''} ${c.description_tr || ''}`)
        .join('\n');
      const more =
        allCols.length > NL_SQL_COLS_PER_TABLE
          ? `\n  … +${allCols.length - NL_SQL_COLS_PER_TABLE} kolon (tam liste: GET /logo/schema)`
          : '';
      return `Table ${t.name} (${t.module}): ${t.description_tr}\nPattern: ${t.firm_period_pattern}\n${cols}${more}`;
    })
    .join('\n\n');

  const system = `Sen LOGO ERP (Tiger/GO) uzmanı bir SQL asistanısın. MSSQL T-SQL üret.
Kurallar:
- Tablo adlarında firma/dönem: LG_{FirmNo}_{Period}_* veya LG_{FirmNo}_* kalıbını kullan.
- Yalnızca verilen MSSQL şema (logo_tables/logo_columns) ve katalog bilgisine dayan.
- Logo Object / COM belge tipleri SQL üretmez; Object yazma şeması bu prompt'ta yoktur.
- JSON döndür: {"sql":"...","explanation":"...","confidence":0.0}
Dil: ${language}`;

  const userPrompt = `Kullanıcı sorusu: ${query}

ŞEMA HAFIZASI (Logo GitHub / Postgres logo_* seed):
${schemaText}

İLİŞKİLER:
${relations.rows.map((r) => `${r.from_table}.${r.from_column} -> ${r.to_table}.${r.to_column}`).join('\n')}

BENZER KATALOG SORGULARI:
${catalog.rows.map((c) => `${c.code} ${c.name}:\n${c.sql_template}`).join('\n\n')}`;

  const provider = cfg.provider;
  const apiKey =
    cfg.api_key_encrypted ||
    (provider === 'openai' ? process.env.OPENAI_API_KEY : process.env.OPENROUTER_API_KEY);

  if (!apiKey) {
    // Offline fallback: pick closest catalog template
    const fallback = catalog.rows[0] || (
      await pool.query('SELECT sql_template, name FROM logo_query_catalog LIMIT 1')
    ).rows[0];
    return res.json({
      success: true,
      provider: 'memory_fallback',
      sql: fallback?.sql_template || 'SELECT TOP 100 * FROM LG_{FirmNo}_{Period}_CLCARD',
      explanation: 'API key yok; katalog hafızasından şablon döndürüldü.',
      confidence: 0.4,
    });
  }

  const baseUrl =
    cfg.base_url ||
    (provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : 'https://api.openai.com/v1');

  bumpMetric('ai_calls_total');
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(provider === 'openrouter'
          ? { 'HTTP-Referer': 'https://exfin.com', 'X-Title': 'EXFIN Insight' }
          : {}),
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.1,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(60000),
    });
    const data = await response.json();
    if (!response.ok) {
      return res.status(502).json({ error: data.error?.message || 'AI provider error', raw: data });
    }
    const content = data.choices?.[0]?.message?.content || '';
    let parsed;
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);
    } catch {
      parsed = { sql: content, explanation: 'Ham model çıktısı', confidence: 0.5 };
    }
    res.json({
      success: true,
      provider,
      model: cfg.model,
      sql: parsed.sql,
      explanation: parsed.explanation,
      confidence: parsed.confidence ?? 0.7,
    });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`[exfin-auth-gateway] listening on :${PORT}`);
});
