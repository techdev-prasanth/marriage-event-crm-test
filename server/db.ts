import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATABASE_PATH } from './config.ts';

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (customPath) {
    return initDatabase(customPath);
  }
  if (!dbInstance) {
    dbInstance = initDatabase(DATABASE_PATH);
  }
  return dbInstance;
}

export function initDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      lead_sequence INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('manager', 'employee')),
      is_active INTEGER NOT NULL DEFAULT 1,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_users_org ON users(organization_id);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_reset_token_hash ON password_reset_tokens(token_hash);

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      lead_code TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone_number TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK (
        event_type IN ('wedding', 'engagement', 'birthday', 'corporate_event', 'shop_opening', 'college_function', 'other')
      ),
      requirements TEXT NOT NULL DEFAULT '',
      event_date TEXT,
      location TEXT NOT NULL DEFAULT '',
      full_address TEXT NOT NULL DEFAULT '',
      expected_budget REAL NOT NULL DEFAULT 0 CHECK (expected_budget >= 0),
      quoted_amount REAL NOT NULL DEFAULT 0 CHECK (quoted_amount >= 0),
      lead_source TEXT NOT NULL CHECK (
        lead_source IN ('website', 'instagram', 'facebook', 'referral', 'phone_call', 'walk_in')
      ),
      customer_responsiveness TEXT NOT NULL DEFAULT 'moderate' CHECK (
        customer_responsiveness IN ('responsive', 'moderate', 'unresponsive')
      ),
      buying_intent TEXT NOT NULL DEFAULT 'medium' CHECK (
        buying_intent IN ('high', 'medium', 'low')
      ),
      lead_score INTEGER NOT NULL DEFAULT 0 CHECK (lead_score >= 0 AND lead_score <= 100),
      priority_label TEXT NOT NULL DEFAULT 'low' CHECK (priority_label IN ('high', 'medium', 'low')),
      sales_status TEXT NOT NULL DEFAULT 'new' CHECK (
        sales_status IN ('new', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost')
      ),
      approval_status TEXT NOT NULL DEFAULT 'draft' CHECK (
        approval_status IN ('draft', 'pending_approval', 'approved', 'rejected', 'changes_requested')
      ),
      assigned_to_id INTEGER,
      created_by_id INTEGER,
      approved_by_id INTEGER,
      approval_date TEXT,
      rejection_reason TEXT NOT NULL DEFAULT '',
      manager_comments TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (organization_id, lead_code),
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_to_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (created_by_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (approved_by_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_leads_org ON leads(organization_id);
    CREATE INDEX IF NOT EXISTS idx_leads_org_sales ON leads(organization_id, sales_status);
    CREATE INDEX IF NOT EXISTS idx_leads_org_approval ON leads(organization_id, approval_status);
    CREATE INDEX IF NOT EXISTS idx_leads_org_score ON leads(organization_id, lead_score);
    CREATE INDEX IF NOT EXISTS idx_leads_org_event_date ON leads(organization_id, event_date);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      organization_id INTEGER NOT NULL,
      lead_id INTEGER,
      lead_id_snapshot INTEGER NOT NULL,
      lead_code_snapshot TEXT NOT NULL,
      customer_name_snapshot TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL CHECK (
        action IN (
          'lead_created',
          'lead_updated',
          'lead_deleted',
          'lead_submitted',
          'lead_approved',
          'lead_rejected',
          'changes_requested',
          'lead_resubmitted'
        )
      ),
      actor_id INTEGER,
      actor_name_snapshot TEXT NOT NULL DEFAULT '',
      actor_role_snapshot TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_audit_org_created ON audit_logs(organization_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_lead_snapshot ON audit_logs(organization_id, lead_id_snapshot);
  `);

  return db;
}

export function nextLeadCode(db: DatabaseSync, organizationId: number): string {
  db.prepare(
    `UPDATE organizations SET lead_sequence = lead_sequence + 1, updated_at = datetime('now') WHERE id = ?`
  ).run(organizationId);
  const row = db
    .prepare(`SELECT lead_sequence FROM organizations WHERE id = ?`)
    .get(organizationId) as { lead_sequence: number } | undefined;
  const seq = row ? row.lead_sequence : 1;
  return `LD-${String(seq).padStart(4, '0')}`;
}
