import crypto from 'node:crypto';
import path from 'node:path';

/**
 * Runtime configuration for the live preview backend.
 * Sensitive signing keys read from process.env with a safe random in-memory fallback.
 */
export const PORT = Number(process.env.PORT || 3000);
export const DATABASE_PATH = path.resolve(
  process.env.DATABASE_PATH || './data/crm.sqlite'
);
export const FRONTEND_URL =
  process.env.APP_URL || process.env.FRONTEND_URL || `http://localhost:${PORT}`;

// Never hardcode signing secrets; rotate automatically per boot if unset in env.
export const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export const ACCESS_TOKEN_TTL_SECONDS = 30 * 60; // 30 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const PASSWORD_RESET_TTL_SECONDS = 60 * 60; // 1 hour

export const REFRESH_COOKIE_NAME = 'verdant_refresh';

/**
 * Configurable Lead Scoring Rules (Total = 100 points).
 * Adjust weights or thresholds here without touching route or UI code.
 */
export const SCORING_RULES = {
  BUDGET_COVERS_QUOTE_POINTS: 30,
  EVENT_DATE_PROVIDED_POINTS: 20,
  DETAILED_REQUIREMENTS_POINTS: 20,
  DETAILED_REQUIREMENTS_MIN_LENGTH: 30,
  CUSTOMER_RESPONSIVE_POINTS: 15,
  HIGH_BUYING_INTENT_POINTS: 15,
  HIGH_PRIORITY_THRESHOLD: 70,
  MEDIUM_PRIORITY_THRESHOLD: 40,
} as const;

export const EVENT_TYPES = [
  'wedding',
  'engagement',
  'birthday',
  'corporate_event',
  'shop_opening',
  'college_function',
  'other',
] as const;

export const LEAD_SOURCES = [
  'website',
  'instagram',
  'facebook',
  'referral',
  'phone_call',
  'walk_in',
] as const;

export const SALES_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'proposal_sent',
  'won',
  'lost',
] as const;

export const APPROVAL_STATUSES = [
  'draft',
  'pending_approval',
  'approved',
  'rejected',
  'changes_requested',
] as const;

export const RESPONSIVENESS_LEVELS = [
  'responsive',
  'moderate',
  'unresponsive',
] as const;

export const BUYING_INTENT_LEVELS = ['high', 'medium', 'low'] as const;

export const USER_ROLES = ['manager', 'employee'] as const;
