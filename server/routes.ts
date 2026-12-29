import express from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  clearRefreshCookie,
  createRequireAuth,
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  issueTokenPair,
  loadUserById,
  parseCookies,
  requireManager,
  setRefreshCookie,
  verifyCookieCsrf,
  verifyJwt,
  verifyPassword,
} from './auth.ts';
import {
  APPROVAL_STATUSES,
  EVENT_TYPES,
  FRONTEND_URL,
  LEAD_SOURCES,
  PASSWORD_RESET_TTL_SECONDS,
  REFRESH_COOKIE_NAME,
  SALES_STATUSES,
  USER_ROLES,
} from './config.ts';
import { nextLeadCode } from './db.ts';
import {
  calculateLeadScore,
  isOneOf,
  isValidEmail,
  validateLeadPayload,
} from './validation.ts';

interface LeadRow {
  id: number;
  organization_id: number;
  lead_code: string;
  customer_name: string;
  email: string;
  phone_number: string;
  event_type: string;
  requirements: string;
  event_date: string | null;
  location: string;
  full_address: string;
  expected_budget: number;
  quoted_amount: number;
  lead_source: string;
  customer_responsiveness: string;
  buying_intent: string;
  lead_score: number;
  priority_label: string;
  sales_status: string;
  approval_status: string;
  assigned_to_id: number | null;
  assigned_to_name: string | null;
  created_by_id: number | null;
  created_by_name: string | null;
  approved_by_id: number | null;
  approved_by_name: string | null;
  approval_date: string | null;
  rejection_reason: string;
  manager_comments: string;
  created_at: string;
  updated_at: string;
}

const LEAD_SELECT = `
  SELECT
    l.*,
    assigned.full_name AS assigned_to_name,
    creator.full_name AS created_by_name,
    approver.full_name AS approved_by_name
  FROM leads l
  LEFT JOIN users assigned ON assigned.id = l.assigned_to_id
  LEFT JOIN users creator ON creator.id = l.created_by_id
  LEFT JOIN users approver ON approver.id = l.approved_by_id
`;

function serializeUser(user: {
  id: number;
  organization_id: number;
  organization_name: string;
  full_name: string;
  email: string;
  role: string;
  is_active: number;
  created_at: string;
}) {
  return {
    id: user.id,
    organization_id: user.organization_id,
    organization_name: user.organization_name,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    is_active: Boolean(user.is_active),
    created_at: user.created_at,
  };
}

function serializeLead(row: LeadRow) {
  const breakdown = calculateLeadScore({
    expected_budget: row.expected_budget,
    quoted_amount: row.quoted_amount,
    event_date: row.event_date,
    requirements: row.requirements,
    customer_responsiveness: row.customer_responsiveness,
    buying_intent: row.buying_intent,
  });

  return {
    id: row.id,
    organization_id: row.organization_id,
    lead_code: row.lead_code,
    customer_name: row.customer_name,
    email: row.email,
    phone_number: row.phone_number,
    event_type: row.event_type,
    requirements: row.requirements,
    event_date: row.event_date,
    location: row.location,
    full_address: row.full_address,
    expected_budget: Number(row.expected_budget),
    quoted_amount: Number(row.quoted_amount),
    lead_source: row.lead_source,
    customer_responsiveness: row.customer_responsiveness,
    buying_intent: row.buying_intent,
    lead_score: Number(row.lead_score),
    priority_label: row.priority_label,
    score_breakdown: breakdown.rules,
    sales_status: row.sales_status,
    approval_status: row.approval_status,
    assigned_to_id: row.assigned_to_id,
    assigned_to_name: row.assigned_to_name,
    created_by_id: row.created_by_id,
    created_by_name: row.created_by_name,
    approved_by_id: row.approved_by_id,
    approved_by_name: row.approved_by_name,
    approval_date: row.approval_date,
    rejection_reason: row.rejection_reason,
    manager_comments: row.manager_comments,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function recordAudit(
  db: DatabaseSync,
  params: {
    organizationId: number;
    leadId: number | null;
    leadIdSnapshot: number;
    leadCodeSnapshot: string;
    customerNameSnapshot: string;
    action:
      | 'lead_created'
      | 'lead_updated'
      | 'lead_deleted'
      | 'lead_submitted'
      | 'lead_approved'
      | 'lead_rejected'
      | 'changes_requested'
      | 'lead_resubmitted';
    actorId: number | null;
    actorName: string;
    actorRole: string;
    details: string;
  }
) {
  db.prepare(
    `INSERT INTO audit_logs (
       organization_id, lead_id, lead_id_snapshot, lead_code_snapshot,
       customer_name_snapshot, action, actor_id, actor_name_snapshot,
       actor_role_snapshot, details
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.organizationId,
    params.leadId,
    params.leadIdSnapshot,
    params.leadCodeSnapshot,
    params.customerNameSnapshot,
    params.action,
    params.actorId,
    params.actorName,
    params.actorRole,
    params.details
  );
}

function getLeadForOrg(db: DatabaseSync, leadId: number, orgId: number): LeadRow | undefined {
  return db
    .prepare(`${LEAD_SELECT} WHERE l.id = ? AND l.organization_id = ?`)
    .get(leadId, orgId) as LeadRow | undefined;
}

function canEmployeeEditLead(userId: number, lead: LeadRow): boolean {
  return lead.created_by_id === userId || lead.assigned_to_id === userId;
}

export function createApiRouter(getDbFn: () => DatabaseSync) {
  const router = express.Router();
  const requireAuth = createRequireAuth(getDbFn);

  // Health endpoint
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // ---------------------------------------------------------------------------
  // Authentication & Account Management
  // ---------------------------------------------------------------------------

  // POST /api/auth/signup/
  router.post('/auth/signup', (req, res) => {
    const db = getDbFn();
    const body = (req.body || {}) as Record<string, unknown>;
    const businessName =
      typeof body.business_name === 'string' ? body.business_name.trim() : '';
    const fullName =
      typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const confirmPassword =
      typeof body.confirm_password === 'string' ? body.confirm_password : '';

    const errors: Record<string, string> = {};
    if (!businessName || businessName.length < 2) {
      errors.business_name = 'Business name must be at least 2 characters.';
    }
    if (!fullName || fullName.length < 2) {
      errors.full_name = 'Full name must be at least 2 characters.';
    }
    if (!email || !isValidEmail(email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!password || password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    }
    if (password !== confirmPassword) {
      errors.confirm_password = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json({ detail: 'Please correct the highlighted fields.', errors });
      return;
    }

    const existing = db
      .prepare(`SELECT id FROM users WHERE lower(email) = ?`)
      .get(email) as { id: number } | undefined;
    if (existing) {
      res.status(409).json({
        detail: 'An account with this email already exists.',
        errors: { email: 'An account with this email already exists.' },
      });
      return;
    }

    // Signup always creates a new business workspace and assigns the creator as manager.
    // Employees cannot self-register as managers into an existing business workspace.
    const passwordHash = hashPassword(password);
    let createdUserId = 0;

    try {
      db.exec('BEGIN IMMEDIATE;');
      const orgResult = db
        .prepare(`INSERT INTO organizations (name) VALUES (?)`)
        .run(businessName);
      const orgId = Number(orgResult.lastInsertRowid);

      const userResult = db
        .prepare(
          `INSERT INTO users (organization_id, full_name, email, password_hash, role)
           VALUES (?, ?, ?, ?, 'manager')`
        )
        .run(orgId, fullName, email, passwordHash);
      createdUserId = Number(userResult.lastInsertRowid);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const user = loadUserById(db, createdUserId);
    if (!user) {
      res.status(500).json({ detail: 'Could not load newly created user.' });
      return;
    }

    const tokens = issueTokenPair(user);
    setRefreshCookie(req, res, tokens.refresh);
    res.status(201).json({
      access: tokens.access,
      refresh: tokens.refresh,
      user: serializeUser(user),
    });
  });

  // POST /api/auth/token/
  router.post('/auth/token', (req, res) => {
    const db = getDbFn();
    const body = (req.body || {}) as Record<string, unknown>;
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      res.status(400).json({ detail: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT id, organization_id, full_name, email, password_hash, role, is_active, token_version
         FROM users WHERE lower(email) = ?`
      )
      .get(email) as
      | {
          id: number;
          organization_id: number;
          full_name: string;
          email: string;
          password_hash: string;
          role: 'manager' | 'employee';
          is_active: number;
          token_version: number;
        }
      | undefined;

    if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ detail: 'Invalid email or password.' });
      return;
    }

    const user = loadUserById(db, row.id);
    if (!user) {
      res.status(401).json({ detail: 'Account is disabled.' });
      return;
    }

    const tokens = issueTokenPair(user);
    setRefreshCookie(req, res, tokens.refresh);
    res.json({
      access: tokens.access,
      refresh: tokens.refresh,
      user: serializeUser(user),
    });
  });

  // POST /api/auth/token/refresh/
  router.post('/auth/token/refresh', (req, res) => {
    const db = getDbFn();
    const body = (req.body || {}) as Record<string, unknown>;
    const bodyRefresh = typeof body.refresh === 'string' ? body.refresh.trim() : '';
    const cookies = parseCookies(req.headers.cookie);
    const cookieRefresh = cookies[REFRESH_COOKIE_NAME] || '';

    let rawRefresh = bodyRefresh;
    if (!rawRefresh && cookieRefresh) {
      if (!verifyCookieCsrf(req)) {
        res.status(403).json({ detail: 'CSRF verification failed for refresh request.' });
        return;
      }
      rawRefresh = cookieRefresh;
    }

    if (!rawRefresh) {
      res.status(401).json({ detail: 'Refresh token is required.' });
      return;
    }

    const payload = verifyJwt(rawRefresh);
    if (!payload || payload.type !== 'refresh') {
      clearRefreshCookie(req, res);
      res.status(401).json({ detail: 'Invalid or expired refresh token.' });
      return;
    }

    const user = loadUserById(db, payload.sub);
    if (!user || user.token_version !== payload.ver || user.organization_id !== payload.org) {
      clearRefreshCookie(req, res);
      res.status(401).json({ detail: 'Session expired. Please sign in again.' });
      return;
    }

    const tokens = issueTokenPair(user);
    setRefreshCookie(req, res, tokens.refresh);
    res.json({
      access: tokens.access,
      refresh: tokens.refresh,
      user: serializeUser(user),
    });
  });

  // POST /api/auth/logout/
  router.post('/auth/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[REFRESH_COOKIE_NAME] && !verifyCookieCsrf(req)) {
      res.status(403).json({ detail: 'CSRF verification failed.' });
      return;
    }
    clearRefreshCookie(req, res);
    res.json({ detail: 'Signed out successfully.' });
  });

  // GET /api/auth/me/
  router.get('/auth/me', requireAuth, (req, res) => {
    res.json(serializeUser(req.user!));
  });

  // PATCH /api/auth/me/
  router.patch('/auth/me', requireAuth, (req, res) => {
    const db = getDbFn();
    const body = (req.body || {}) as Record<string, unknown>;
    const fullName =
      typeof body.full_name === 'string' ? body.full_name.trim() : '';

    if (!fullName || fullName.length < 2 || fullName.length > 120) {
      res.status(400).json({
        detail: 'Full name must be between 2 and 120 characters.',
        errors: { full_name: 'Full name must be between 2 and 120 characters.' },
      });
      return;
    }

    db.prepare(
      `UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ? AND organization_id = ?`
    ).run(fullName, req.user!.id, req.user!.organization_id);

    const updated = loadUserById(db, req.user!.id);
    res.json(serializeUser(updated!));
  });

  // POST /api/auth/password-reset/
  router.post('/auth/password-reset', (req, res) => {
    const db = getDbFn();
    const body = (req.body || {}) as Record<string, unknown>;
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

    if (!email || !isValidEmail(email)) {
      res.status(400).json({
        detail: 'Enter a valid email address.',
        errors: { email: 'Enter a valid email address.' },
      });
      return;
    }

    const user = db
      .prepare(`SELECT id, email, full_name FROM users WHERE lower(email) = ? AND is_active = 1`)
      .get(email) as { id: number; email: string; full_name: string } | undefined;

    if (user) {
      const rawToken = generateOpaqueToken();
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_SECONDS * 1000).toISOString();

      db.prepare(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`
      ).run(user.id, tokenHash, expiresAt);

      const resetLink = `${FRONTEND_URL.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;
      // Console email backend for local development (mirrors Django console email backend).
      console.info(
        `\n[PASSWORD RESET EMAIL]\nTo: ${user.email}\nSubject: Reset your Verdant Events CRM password\nHi ${user.full_name},\nUse this link within 1 hour to reset your password:\n${resetLink}\nToken: ${rawToken}\n`
      );
    }

    // Always return the same generic message to avoid revealing registered emails.
    res.json({
      detail:
        'If an account exists for that email address, password reset instructions have been written to the server console.',
    });
  });

  // POST /api/auth/password-reset/confirm/
  router.post('/auth/password-reset/confirm', (req, res) => {
    const db = getDbFn();
    const body = (req.body || {}) as Record<string, unknown>;
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body.new_password === 'string' ? body.new_password : '';
    const confirmPassword =
      typeof body.confirm_password === 'string' ? body.confirm_password : '';

    const errors: Record<string, string> = {};
    if (!token) {
      errors.token = 'Reset token is required.';
    }
    if (!newPassword || newPassword.length < 8) {
      errors.new_password = 'New password must be at least 8 characters long.';
    }
    if (confirmPassword && newPassword !== confirmPassword) {
      errors.confirm_password = 'Passwords do not match.';
    }
    if (Object.keys(errors).length > 0) {
      res.status(400).json({ detail: 'Please correct the highlighted fields.', errors });
      return;
    }

    const tokenHash = hashOpaqueToken(token);
    const record = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?`
      )
      .get(tokenHash) as
      | { id: number; user_id: number; expires_at: string; used_at: string | null }
      | undefined;

    if (!record || record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
      res.status(400).json({ detail: 'This password reset link is invalid or has expired.' });
      return;
    }

    const newHash = hashPassword(newPassword);
    try {
      db.exec('BEGIN IMMEDIATE;');
      db.prepare(
        `UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = datetime('now') WHERE id = ?`
      ).run(newHash, record.user_id);
      db.prepare(
        `UPDATE password_reset_tokens SET used_at = datetime('now') WHERE user_id = ? AND used_at IS NULL`
      ).run(record.user_id);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({ detail: 'Password has been reset. Please sign in with your new password.' });
  });

  // ---------------------------------------------------------------------------
  // Team Management (Managers Only)
  // ---------------------------------------------------------------------------

  // GET /api/team/
  router.get('/team', requireAuth, requireManager, (req, res) => {
    const db = getDbFn();
    const members = db
      .prepare(
        `SELECT u.id, u.organization_id, o.name AS organization_name, u.full_name, u.email, u.role, u.is_active, u.created_at,
                (SELECT COUNT(*) FROM leads l WHERE l.assigned_to_id = u.id AND l.organization_id = u.organization_id) AS assigned_leads_count
         FROM users u
         INNER JOIN organizations o ON o.id = u.organization_id
         WHERE u.organization_id = ?
         ORDER BY CASE u.role WHEN 'manager' THEN 0 ELSE 1 END, u.full_name ASC`
      )
      .all(req.user!.organization_id) as Array<{
      id: number;
      organization_id: number;
      organization_name: string;
      full_name: string;
      email: string;
      role: string;
      is_active: number;
      created_at: string;
      assigned_leads_count: number;
    }>;

    res.json(
      members.map((m) => ({
        ...serializeUser(m),
        assigned_leads_count: Number(m.assigned_leads_count),
      }))
    );
  });

  // Lightweight member directory for assignment dropdowns & filters (scoped to org)
  router.get('/team/directory', requireAuth, (req, res) => {
    const db = getDbFn();
    const members = db
      .prepare(
        `SELECT id, full_name, role FROM users WHERE organization_id = ? AND is_active = 1 ORDER BY full_name ASC`
      )
      .all(req.user!.organization_id) as Array<{
      id: number;
      full_name: string;
      role: string;
    }>;
    res.json(members);
  });

  // POST /api/team/
  router.post('/team', requireAuth, requireManager, (req, res) => {
    const db = getDbFn();
    const body = (req.body || {}) as Record<string, unknown>;
    const fullName =
      typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = typeof body.role === 'string' ? body.role : 'employee';

    const errors: Record<string, string> = {};
    if (!fullName || fullName.length < 2) {
      errors.full_name = 'Full name must be at least 2 characters.';
    }
    if (!email || !isValidEmail(email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!password || password.length < 8) {
      errors.password = 'Temporary password must be at least 8 characters long.';
    }
    if (!isOneOf(USER_ROLES, role)) {
      errors.role = 'Role must be either manager or employee.';
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json({ detail: 'Please correct the highlighted fields.', errors });
      return;
    }

    const existing = db
      .prepare(`SELECT id FROM users WHERE lower(email) = ?`)
      .get(email) as { id: number } | undefined;
    if (existing) {
      res.status(409).json({
        detail: 'A user with this email already exists.',
        errors: { email: 'A user with this email already exists.' },
      });
      return;
    }

    const passwordHash = hashPassword(password);
    const result = db
      .prepare(
        `INSERT INTO users (organization_id, full_name, email, password_hash, role)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(req.user!.organization_id, fullName, email, passwordHash, role);

    const created = loadUserById(db, Number(result.lastInsertRowid));
    res.status(201).json({
      ...serializeUser(created!),
      assigned_leads_count: 0,
    });
  });

  // ---------------------------------------------------------------------------
  // Dashboard Statistics (Real DB Queries Only)
  // ---------------------------------------------------------------------------

  // GET /api/dashboard/
  router.get('/dashboard', requireAuth, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const isManager = user.role === 'manager';

    // Managers see organization-wide stats; employees see leads permitted to their workspace scope.
    const scopeSql = isManager
      ? `l.organization_id = ?`
      : `l.organization_id = ? AND (l.created_by_id = ? OR l.assigned_to_id = ?)`;
    const scopeParams = isManager
      ? [user.organization_id]
      : [user.organization_id, user.id, user.id];

    const summary = db
      .prepare(
        `SELECT
           COUNT(*) AS total_leads,
           SUM(CASE WHEN l.sales_status = 'new' THEN 1 ELSE 0 END) AS new_leads,
           SUM(CASE WHEN l.approval_status = 'pending_approval' THEN 1 ELSE 0 END) AS pending_approvals,
           SUM(CASE WHEN l.approval_status = 'approved' THEN 1 ELSE 0 END) AS approved_leads,
           SUM(CASE WHEN l.sales_status = 'won' THEN 1 ELSE 0 END) AS won_leads,
           SUM(CASE WHEN l.sales_status = 'lost' THEN 1 ELSE 0 END) AS lost_leads,
           COALESCE(SUM(l.quoted_amount), 0) AS total_quoted_amount,
           SUM(CASE WHEN l.priority_label = 'high' THEN 1 ELSE 0 END) AS high_priority_count,
           SUM(CASE WHEN l.priority_label = 'medium' THEN 1 ELSE 0 END) AS medium_priority_count,
           SUM(CASE WHEN l.priority_label = 'low' THEN 1 ELSE 0 END) AS low_priority_count
         FROM leads l
         WHERE ${scopeSql}`
      )
      .get(...scopeParams) as Record<string, number | null>;

    const statusRows = db
      .prepare(
        `SELECT l.sales_status, COUNT(*) AS count
         FROM leads l
         WHERE ${scopeSql}
         GROUP BY l.sales_status`
      )
      .all(...scopeParams) as Array<{ sales_status: string; count: number }>;

    const statusCounts: Record<string, number> = {};
    for (const s of SALES_STATUSES) {
      statusCounts[s] = 0;
    }
    for (const row of statusRows) {
      statusCounts[row.sales_status] = Number(row.count);
    }

    const recentRows = db
      .prepare(
        `${LEAD_SELECT}
         WHERE ${scopeSql}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT 6`
      )
      .all(...scopeParams) as unknown as LeadRow[];

    const highPriorityRows = db
      .prepare(
        `${LEAD_SELECT}
         WHERE ${scopeSql} AND l.priority_label = 'high'
         ORDER BY l.lead_score DESC, l.event_date ASC
         LIMIT 5`
      )
      .all(...scopeParams) as unknown as LeadRow[];

    const pendingApprovalRows = isManager
      ? (db
          .prepare(
            `${LEAD_SELECT}
             WHERE l.organization_id = ? AND l.approval_status = 'pending_approval'
             ORDER BY l.updated_at ASC, l.id ASC
             LIMIT 6`
          )
          .all(user.organization_id) as unknown as LeadRow[])
      : [];

    res.json({
      scope: isManager ? 'organization' : 'assigned',
      summary: {
        total_leads: Number(summary.total_leads || 0),
        new_leads: Number(summary.new_leads || 0),
        pending_approvals: Number(summary.pending_approvals || 0),
        approved_leads: Number(summary.approved_leads || 0),
        won_leads: Number(summary.won_leads || 0),
        lost_leads: Number(summary.lost_leads || 0),
        total_quoted_amount: Number(summary.total_quoted_amount || 0),
        priority_breakdown: {
          high: Number(summary.high_priority_count || 0),
          medium: Number(summary.medium_priority_count || 0),
          low: Number(summary.low_priority_count || 0),
        },
      },
      status_breakdown: SALES_STATUSES.map((status) => ({
        status,
        count: statusCounts[status] || 0,
      })),
      recent_leads: recentRows.map(serializeLead),
      high_priority_leads: highPriorityRows.map(serializeLead),
      pending_approval_list: pendingApprovalRows.map(serializeLead),
    });
  });

  // ---------------------------------------------------------------------------
  // Leads CRUD + Server-side Filtering, Sorting, Pagination
  // ---------------------------------------------------------------------------

  // GET /api/leads/
  router.get('/leads', requireAuth, (req, res) => {
    const db = getDbFn();
    const orgId = req.user!.organization_id;

    const whereClauses: string[] = ['l.organization_id = ?'];
    const params: Array<string | number> = [orgId];

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(
        `(l.lead_code LIKE ? OR l.customer_name LIKE ? OR l.phone_number LIKE ? OR l.email LIKE ? OR l.event_type LIKE ? OR l.location LIKE ?)`
      );
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const salesStatus = typeof req.query.sales_status === 'string' ? req.query.sales_status : '';
    if (salesStatus && isOneOf(SALES_STATUSES, salesStatus)) {
      whereClauses.push('l.sales_status = ?');
      params.push(salesStatus);
    }

    const approvalStatus =
      typeof req.query.approval_status === 'string' ? req.query.approval_status : '';
    if (approvalStatus && isOneOf(APPROVAL_STATUSES, approvalStatus)) {
      whereClauses.push('l.approval_status = ?');
      params.push(approvalStatus);
    }

    const eventType = typeof req.query.event_type === 'string' ? req.query.event_type : '';
    if (eventType && isOneOf(EVENT_TYPES, eventType)) {
      whereClauses.push('l.event_type = ?');
      params.push(eventType);
    }

    const leadSource = typeof req.query.lead_source === 'string' ? req.query.lead_source : '';
    if (leadSource && isOneOf(LEAD_SOURCES, leadSource)) {
      whereClauses.push('l.lead_source = ?');
      params.push(leadSource);
    }

    const assignedTo = typeof req.query.assigned_to === 'string' ? req.query.assigned_to : '';
    if (assignedTo === 'unassigned') {
      whereClauses.push('l.assigned_to_id IS NULL');
    } else if (assignedTo && /^\d+$/.test(assignedTo)) {
      whereClauses.push('l.assigned_to_id = ?');
      params.push(Number(assignedTo));
    }

    const priority = typeof req.query.priority === 'string' ? req.query.priority : '';
    if (priority === 'high' || priority === 'medium' || priority === 'low') {
      whereClauses.push('l.priority_label = ?');
      params.push(priority);
    }

    const minScore = typeof req.query.min_score === 'string' ? req.query.min_score : '';
    if (minScore !== '' && /^\d+$/.test(minScore)) {
      whereClauses.push('l.lead_score >= ?');
      params.push(Math.min(100, Math.max(0, Number(minScore))));
    }

    const maxScore = typeof req.query.max_score === 'string' ? req.query.max_score : '';
    if (maxScore !== '' && /^\d+$/.test(maxScore)) {
      whereClauses.push('l.lead_score <= ?');
      params.push(Math.min(100, Math.max(0, Number(maxScore))));
    }

    const sortMap: Record<string, string> = {
      created_at: 'l.created_at ASC, l.id ASC',
      '-created_at': 'l.created_at DESC, l.id DESC',
      event_date: 'l.event_date IS NULL, l.event_date ASC, l.id DESC',
      '-event_date': 'l.event_date IS NULL, l.event_date DESC, l.id DESC',
      quoted_amount: 'l.quoted_amount ASC, l.id DESC',
      '-quoted_amount': 'l.quoted_amount DESC, l.id DESC',
      expected_budget: 'l.expected_budget ASC, l.id DESC',
      '-expected_budget': 'l.expected_budget DESC, l.id DESC',
      lead_score: 'l.lead_score ASC, l.id DESC',
      '-lead_score': 'l.lead_score DESC, l.id DESC',
    };
    const orderingKey = typeof req.query.ordering === 'string' ? req.query.ordering : '-created_at';
    const orderBy = sortMap[orderingKey] || sortMap['-created_at'];

    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(
      50,
      Math.max(1, Number.parseInt(String(req.query.page_size || '10'), 10) || 10)
    );
    const offset = (page - 1) * pageSize;

    const whereSql = whereClauses.join(' AND ');
    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM leads l WHERE ${whereSql}`)
      .get(...params) as { total: number };
    const total = Number(countRow.total || 0);

    const rows = db
      .prepare(`${LEAD_SELECT} WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .all(...params, pageSize, offset) as unknown as LeadRow[];

    res.json({
      count: total,
      page,
      page_size: pageSize,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
      results: rows.map(serializeLead),
    });
  });

  // POST /api/leads/
  router.post('/leads', requireAuth, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const body = (req.body || {}) as Record<string, unknown>;
    const { errors, data } = validateLeadPayload(body, { partial: false });

    let assignedToId: number | null = user.id;
    if (user.role === 'manager' && 'assigned_to_id' in data) {
      if (data.assigned_to_id === null) {
        assignedToId = null;
      } else if (typeof data.assigned_to_id === 'number') {
        const assignee = db
          .prepare(
            `SELECT id FROM users WHERE id = ? AND organization_id = ? AND is_active = 1`
          )
          .get(data.assigned_to_id, user.organization_id) as { id: number } | undefined;
        if (!assignee) {
          errors.assigned_to_id = 'Assigned employee does not belong to your business.';
        } else {
          assignedToId = assignee.id;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json({ detail: 'Please correct the highlighted fields.', errors });
      return;
    }

    // Score is ALWAYS computed on the backend; client-supplied score or approval fields are ignored.
    const score = calculateLeadScore({
      expected_budget: data.expected_budget ?? 0,
      quoted_amount: data.quoted_amount ?? 0,
      event_date: data.event_date,
      requirements: data.requirements ?? '',
      customer_responsiveness: data.customer_responsiveness ?? 'moderate',
      buying_intent: data.buying_intent ?? 'medium',
    });

    let createdLeadId = 0;
    let leadCode = '';

    try {
      db.exec('BEGIN IMMEDIATE;');
      leadCode = nextLeadCode(db, user.organization_id);
      const result = db
        .prepare(
          `INSERT INTO leads (
             organization_id, lead_code, customer_name, email, phone_number,
             event_type, requirements, event_date, location, full_address,
             expected_budget, quoted_amount, lead_source, customer_responsiveness,
             buying_intent, lead_score, priority_label, sales_status, approval_status,
             assigned_to_id, created_by_id
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`
        )
        .run(
          user.organization_id,
          leadCode,
          data.customer_name!,
          data.email ?? '',
          data.phone_number!,
          data.event_type!,
          data.requirements ?? '',
          data.event_date ?? null,
          data.location ?? '',
          data.full_address ?? '',
          data.expected_budget ?? 0,
          data.quoted_amount ?? 0,
          data.lead_source!,
          data.customer_responsiveness ?? 'moderate',
          data.buying_intent ?? 'medium',
          score.total,
          score.priority_label,
          data.sales_status ?? 'new',
          assignedToId,
          user.id
        );

      createdLeadId = Number(result.lastInsertRowid);
      recordAudit(db, {
        organizationId: user.organization_id,
        leadId: createdLeadId,
        leadIdSnapshot: createdLeadId,
        leadCodeSnapshot: leadCode,
        customerNameSnapshot: data.customer_name!,
        action: 'lead_created',
        actorId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        details: `Created lead ${leadCode} as Draft (score ${score.total}/100, ${score.priority_label} priority).`,
      });
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const created = getLeadForOrg(db, createdLeadId, user.organization_id);
    res.status(201).json(serializeLead(created!));
  });

  // GET /api/leads/:id/
  router.get('/leads/:id', requireAuth, (req, res) => {
    const leadId = Number(req.params.id);
    if (!Number.isInteger(leadId) || leadId <= 0) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }
    const lead = getLeadForOrg(getDbFn(), leadId, req.user!.organization_id);
    if (!lead) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }
    res.json(serializeLead(lead));
  });

  // PATCH /api/leads/:id/
  router.patch('/leads/:id', requireAuth, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const leadId = Number(req.params.id);
    if (!Number.isInteger(leadId) || leadId <= 0) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    const existing = getLeadForOrg(db, leadId, user.organization_id);
    if (!existing) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    if (user.role !== 'manager' && !canEmployeeEditLead(user.id, existing)) {
      res.status(403).json({
        detail: 'You do not have permission to edit this lead.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const { errors, data } = validateLeadPayload(body, { partial: true });

    let nextAssignedId = existing.assigned_to_id;
    if ('assigned_to_id' in data) {
      if (user.role !== 'manager') {
        if (data.assigned_to_id !== existing.assigned_to_id) {
          res.status(403).json({ detail: 'Only managers can reassign leads.' });
          return;
        }
      } else if (data.assigned_to_id === null) {
        nextAssignedId = null;
      } else if (typeof data.assigned_to_id === 'number') {
        const assignee = db
          .prepare(
            `SELECT id FROM users WHERE id = ? AND organization_id = ? AND is_active = 1`
          )
          .get(data.assigned_to_id, user.organization_id) as { id: number } | undefined;
        if (!assignee) {
          errors.assigned_to_id = 'Assigned employee does not belong to your business.';
        } else {
          nextAssignedId = assignee.id;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      res.status(400).json({ detail: 'Please correct the highlighted fields.', errors });
      return;
    }

    const merged = {
      customer_name: data.customer_name ?? existing.customer_name,
      email: data.email ?? existing.email,
      phone_number: data.phone_number ?? existing.phone_number,
      event_type: data.event_type ?? existing.event_type,
      requirements: data.requirements ?? existing.requirements,
      event_date: 'event_date' in data ? data.event_date ?? null : existing.event_date,
      location: data.location ?? existing.location,
      full_address: data.full_address ?? existing.full_address,
      expected_budget: data.expected_budget ?? existing.expected_budget,
      quoted_amount: data.quoted_amount ?? existing.quoted_amount,
      lead_source: data.lead_source ?? existing.lead_source,
      customer_responsiveness:
        data.customer_responsiveness ?? existing.customer_responsiveness,
      buying_intent: data.buying_intent ?? existing.buying_intent,
      sales_status: data.sales_status ?? existing.sales_status,
      assigned_to_id: nextAssignedId,
    };

    const score = calculateLeadScore(merged);

    const changedFields: string[] = [];
    const compareField = (label: string, before: unknown, after: unknown) => {
      if (String(before ?? '') !== String(after ?? '')) {
        changedFields.push(`${label}: "${String(before ?? '—')}" -> "${String(after ?? '—')}"`);
      }
    };
    compareField('Customer', existing.customer_name, merged.customer_name);
    compareField('Email', existing.email, merged.email);
    compareField('Phone', existing.phone_number, merged.phone_number);
    compareField('Event type', existing.event_type, merged.event_type);
    compareField('Event date', existing.event_date, merged.event_date);
    compareField('Location', existing.location, merged.location);
    compareField('Budget', existing.expected_budget, merged.expected_budget);
    compareField('Quoted', existing.quoted_amount, merged.quoted_amount);
    compareField('Source', existing.lead_source, merged.lead_source);
    compareField('Responsiveness', existing.customer_responsiveness, merged.customer_responsiveness);
    compareField('Buying intent', existing.buying_intent, merged.buying_intent);
    compareField('Sales status', existing.sales_status, merged.sales_status);
    compareField('Score', existing.lead_score, score.total);
    compareField('Assigned to', existing.assigned_to_id, merged.assigned_to_id);
    if (existing.requirements !== merged.requirements) {
      changedFields.push('Requirements updated');
    }
    if (existing.full_address !== merged.full_address) {
      changedFields.push('Full address updated');
    }

    try {
      db.exec('BEGIN IMMEDIATE;');
      db.prepare(
        `UPDATE leads SET
           customer_name = ?, email = ?, phone_number = ?, event_type = ?,
           requirements = ?, event_date = ?, location = ?, full_address = ?,
           expected_budget = ?, quoted_amount = ?, lead_source = ?,
           customer_responsiveness = ?, buying_intent = ?, lead_score = ?,
           priority_label = ?, sales_status = ?, assigned_to_id = ?,
           updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      ).run(
        merged.customer_name,
        merged.email,
        merged.phone_number,
        merged.event_type,
        merged.requirements,
        merged.event_date,
        merged.location,
        merged.full_address,
        merged.expected_budget,
        merged.quoted_amount,
        merged.lead_source,
        merged.customer_responsiveness,
        merged.buying_intent,
        score.total,
        score.priority_label,
        merged.sales_status,
        merged.assigned_to_id,
        leadId,
        user.organization_id
      );

      recordAudit(db, {
        organizationId: user.organization_id,
        leadId,
        leadIdSnapshot: leadId,
        leadCodeSnapshot: existing.lead_code,
        customerNameSnapshot: merged.customer_name,
        action: 'lead_updated',
        actorId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        details:
          changedFields.length > 0
            ? changedFields.join('; ')
            : 'Saved lead without field value changes.',
      });
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updated = getLeadForOrg(db, leadId, user.organization_id);
    res.json(serializeLead(updated!));
  });

  // DELETE /api/leads/:id/ (Managers Only, preserves audit history)
  router.delete('/leads/:id', requireAuth, requireManager, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const leadId = Number(req.params.id);
    if (!Number.isInteger(leadId) || leadId <= 0) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    const existing = getLeadForOrg(db, leadId, user.organization_id);
    if (!existing) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    try {
      db.exec('BEGIN IMMEDIATE;');
      recordAudit(db, {
        organizationId: user.organization_id,
        leadId: existing.id,
        leadIdSnapshot: existing.id,
        leadCodeSnapshot: existing.lead_code,
        customerNameSnapshot: existing.customer_name,
        action: 'lead_deleted',
        actorId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        details: `Deleted lead ${existing.lead_code} for ${existing.customer_name} (quoted ${existing.quoted_amount}, status ${existing.sales_status}, approval ${existing.approval_status}).`,
      });
      db.prepare(`DELETE FROM leads WHERE id = ? AND organization_id = ?`).run(
        leadId,
        user.organization_id
      );
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    res.json({ detail: `Lead ${existing.lead_code} deleted.` });
  });

  // ---------------------------------------------------------------------------
  // Approval Workflow
  // ---------------------------------------------------------------------------

  // POST /api/leads/:id/submit/
  router.post('/leads/:id/submit', requireAuth, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const leadId = Number(req.params.id);
    const existing = getLeadForOrg(db, leadId, user.organization_id);
    if (!existing) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    if (user.role !== 'manager' && !canEmployeeEditLead(user.id, existing)) {
      res.status(403).json({
        detail: 'You do not have permission to submit this lead for approval.',
      });
      return;
    }

    if (
      existing.approval_status !== 'draft' &&
      existing.approval_status !== 'changes_requested'
    ) {
      res.status(400).json({
        detail:
          'Only leads in Draft or Changes Requested status can be submitted for approval.',
      });
      return;
    }

    const isResubmission = existing.approval_status === 'changes_requested';
    const note =
      typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 1000) : '';

    try {
      db.exec('BEGIN IMMEDIATE;');
      db.prepare(
        `UPDATE leads SET approval_status = 'pending_approval', updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      ).run(leadId, user.organization_id);

      recordAudit(db, {
        organizationId: user.organization_id,
        leadId,
        leadIdSnapshot: leadId,
        leadCodeSnapshot: existing.lead_code,
        customerNameSnapshot: existing.customer_name,
        action: isResubmission ? 'lead_resubmitted' : 'lead_submitted',
        actorId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        details: isResubmission
          ? `Resubmitted lead for manager approval.${note ? ` Note: ${note}` : ''}`
          : `Submitted lead for manager approval.${note ? ` Note: ${note}` : ''}`,
      });
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updated = getLeadForOrg(db, leadId, user.organization_id);
    res.json(serializeLead(updated!));
  });

  // POST /api/leads/:id/approve/ (Managers Only)
  router.post('/leads/:id/approve', requireAuth, requireManager, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const leadId = Number(req.params.id);
    const existing = getLeadForOrg(db, leadId, user.organization_id);
    if (!existing) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    if (existing.approval_status !== 'pending_approval') {
      res.status(400).json({ detail: 'Only pending leads can be approved.' });
      return;
    }

    const comment =
      typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 1000) : '';
    const approvalDate = new Date().toISOString();

    try {
      db.exec('BEGIN IMMEDIATE;');
      db.prepare(
        `UPDATE leads SET
           approval_status = 'approved',
           approved_by_id = ?,
           approval_date = ?,
           rejection_reason = '',
           manager_comments = ?,
           updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      ).run(user.id, approvalDate, comment, leadId, user.organization_id);

      recordAudit(db, {
        organizationId: user.organization_id,
        leadId,
        leadIdSnapshot: leadId,
        leadCodeSnapshot: existing.lead_code,
        customerNameSnapshot: existing.customer_name,
        action: 'lead_approved',
        actorId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        details: comment
          ? `Approved by manager. Comment: ${comment}`
          : 'Approved by manager.',
      });
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updated = getLeadForOrg(db, leadId, user.organization_id);
    res.json(serializeLead(updated!));
  });

  // POST /api/leads/:id/reject/ (Managers Only, Reason Required)
  router.post('/leads/:id/reject', requireAuth, requireManager, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const leadId = Number(req.params.id);
    const existing = getLeadForOrg(db, leadId, user.organization_id);
    if (!existing) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    if (existing.approval_status !== 'pending_approval') {
      res.status(400).json({ detail: 'Only pending leads can be rejected.' });
      return;
    }

    const reason =
      typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 1000) : '';
    if (!reason) {
      res.status(400).json({
        detail: 'A rejection reason is required.',
        errors: { reason: 'Please provide a reason for rejecting this lead.' },
      });
      return;
    }

    const approvalDate = new Date().toISOString();

    try {
      db.exec('BEGIN IMMEDIATE;');
      db.prepare(
        `UPDATE leads SET
           approval_status = 'rejected',
           approved_by_id = ?,
           approval_date = ?,
           rejection_reason = ?,
           manager_comments = ?,
           updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      ).run(user.id, approvalDate, reason, reason, leadId, user.organization_id);

      recordAudit(db, {
        organizationId: user.organization_id,
        leadId,
        leadIdSnapshot: leadId,
        leadCodeSnapshot: existing.lead_code,
        customerNameSnapshot: existing.customer_name,
        action: 'lead_rejected',
        actorId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        details: `Rejected by manager. Reason: ${reason}`,
      });
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updated = getLeadForOrg(db, leadId, user.organization_id);
    res.json(serializeLead(updated!));
  });

  // POST /api/leads/:id/request-changes/ (Managers Only, Comment Required)
  router.post('/leads/:id/request-changes', requireAuth, requireManager, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const leadId = Number(req.params.id);
    const existing = getLeadForOrg(db, leadId, user.organization_id);
    if (!existing) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    if (existing.approval_status !== 'pending_approval') {
      res.status(400).json({
        detail: 'Changes can only be requested for leads in Pending Approval status.',
      });
      return;
    }

    const comment =
      typeof req.body?.comment === 'string'
        ? req.body.comment.trim().slice(0, 1000)
        : typeof req.body?.reason === 'string'
          ? req.body.reason.trim().slice(0, 1000)
          : '';
    if (!comment) {
      res.status(400).json({
        detail: 'A comment describing the requested changes is required.',
        errors: { comment: 'Please describe the changes needed.' },
      });
      return;
    }

    try {
      db.exec('BEGIN IMMEDIATE;');
      db.prepare(
        `UPDATE leads SET
           approval_status = 'changes_requested',
           manager_comments = ?,
           updated_at = datetime('now')
         WHERE id = ? AND organization_id = ?`
      ).run(comment, leadId, user.organization_id);

      recordAudit(db, {
        organizationId: user.organization_id,
        leadId,
        leadIdSnapshot: leadId,
        leadCodeSnapshot: existing.lead_code,
        customerNameSnapshot: existing.customer_name,
        action: 'changes_requested',
        actorId: user.id,
        actorName: user.full_name,
        actorRole: user.role,
        details: `Changes requested by manager. Comment: ${comment}`,
      });
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    const updated = getLeadForOrg(db, leadId, user.organization_id);
    res.json(serializeLead(updated!));
  });

  // ---------------------------------------------------------------------------
  // Audit History
  // ---------------------------------------------------------------------------

  // GET /api/leads/:id/history/
  router.get('/leads/:id/history', requireAuth, (req, res) => {
    const db = getDbFn();
    const user = req.user!;
    const leadId = Number(req.params.id);
    if (!Number.isInteger(leadId) || leadId <= 0) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    const lead = getLeadForOrg(db, leadId, user.organization_id);
    const logs = db
      .prepare(
        `SELECT id, organization_id, lead_id, lead_id_snapshot, lead_code_snapshot,
                customer_name_snapshot, action, actor_id, actor_name_snapshot,
                actor_role_snapshot, details, created_at
         FROM audit_logs
         WHERE organization_id = ? AND lead_id_snapshot = ?
         ORDER BY created_at ASC, id ASC`
      )
      .all(user.organization_id, leadId);

    if (!lead && (logs.length === 0 || user.role !== 'manager')) {
      res.status(404).json({ detail: 'Lead not found.' });
      return;
    }

    res.json(logs);
  });

  // GET /api/audit-logs/ (Managers Only - includes deleted lead records)
  router.get('/audit-logs', requireAuth, requireManager, (req, res) => {
    const db = getDbFn();
    const limit = Math.min(200, Math.max(1, Number.parseInt(String(req.query.limit || '100'), 10) || 100));
    const logs = db
      .prepare(
        `SELECT id, organization_id, lead_id, lead_id_snapshot, lead_code_snapshot,
                customer_name_snapshot, action, actor_id, actor_name_snapshot,
                actor_role_snapshot, details, created_at
         FROM audit_logs
         WHERE organization_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .all(req.user!.organization_id, limit);

    res.json(logs);
  });

  return router;
}
