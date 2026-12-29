import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_SECRET,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_SECONDS,
} from './config.ts';

export interface AuthUser {
  id: number;
  organization_id: number;
  organization_name: string;
  full_name: string;
  email: string;
  role: 'manager' | 'employee';
  is_active: number;
  token_version: number;
  created_at: string;
}

export interface JwtPayload {
  sub: number;
  org: number;
  role: 'manager' | 'employee';
  type: 'access' | 'refresh';
  ver: number;
  iat: number;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, original);
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const normalized = input.replaceAll('-', '+').replaceAll('_', '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signJwt(
  payload: Omit<JwtPayload, 'iat' | 'exp'>,
  ttlSeconds: number
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  return `${data}.${sig}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64')
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replaceAll('=', '');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

    const payload = JSON.parse(base64UrlDecode(body)) as JwtPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp <= now) return null;
    if (!payload.sub || !payload.type || !payload.ver) return null;
    return payload;
  } catch {
    return null;
  }
}

export function issueTokenPair(user: {
  id: number;
  organization_id: number;
  role: 'manager' | 'employee';
  token_version: number;
}) {
  const access = signJwt(
    {
      sub: user.id,
      org: user.organization_id,
      role: user.role,
      type: 'access',
      ver: user.token_version,
    },
    ACCESS_TOKEN_TTL_SECONDS
  );
  const refresh = signJwt(
    {
      sub: user.id,
      org: user.organization_id,
      role: user.role,
      type: 'refresh',
      ver: user.token_version,
    },
    REFRESH_TOKEN_TTL_SECONDS
  );
  return { access, refresh };
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(value);
  }
  return result;
}

export function setRefreshCookie(req: Request, res: Response, refreshToken: string): void {
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  const isHttps = String(proto).includes('https');
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
    'HttpOnly',
    'Path=/api/auth',
    `Max-Age=${REFRESH_TOKEN_TTL_SECONDS}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearRefreshCookie(req: Request, res: Response): void {
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  const isHttps = String(proto).includes('https');
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/api/auth',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function verifyCookieCsrf(req: Request): boolean {
  const hasCustomHeader = Boolean(req.headers['x-requested-with']);
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === host) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return hasCustomHeader;
}

export function loadUserById(db: DatabaseSync, userId: number): AuthUser | undefined {
  return db
    .prepare(
      `SELECT u.id, u.organization_id, o.name AS organization_name, u.full_name, u.email, u.role, u.is_active, u.token_version, u.created_at
       FROM users u
       INNER JOIN organizations o ON o.id = u.organization_id
       WHERE u.id = ? AND u.is_active = 1`
    )
    .get(userId) as AuthUser | undefined;
}

export function createRequireAuth(getDbFn: () => DatabaseSync) {
  return function requireAuth(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ detail: 'Authentication credentials were not provided.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyJwt(token);
    if (!payload || payload.type !== 'access') {
      res.status(401).json({ detail: 'Invalid or expired access token.' });
      return;
    }
    const user = loadUserById(getDbFn(), payload.sub);
    if (!user || user.token_version !== payload.ver || user.organization_id !== payload.org) {
      res.status(401).json({ detail: 'Session is no longer valid. Please sign in again.' });
      return;
    }
    req.user = user;
    next();
  };
}

export function requireManager(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ detail: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'manager') {
    res.status(403).json({ detail: 'Only managers are allowed to perform this action.' });
    return;
  }
  next();
}
