import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

interface TokenPayload {
  uid: string;
  exp: number;
}

export function signAuthToken(userId: string): string {
  const payload: TokenPayload = {
    uid: userId,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthUserRow {
  id: string;
  full_name: string;
  email: string;
  role: 'junior' | 'senior';
  is_coordinator: number;
  is_moderator: number;
  verification_status: 'unverified' | 'pending' | 'verified';
  verification_note: string;
  college_id: string | null;
  college_name: string;
  department: string;
  academic_year: string;
  semester: string;
  skills_json: string;
  bio: string;
  reward_points: number;
  thank_you_count: number;
  badges_json: string;
  profile_visibility: 'all_colleges' | 'my_college' | 'connections_only';
  allow_cross_college_dm: number;
  show_academic_details: number;
  show_portfolio: number;
  onboarding_completed: number;
  created_at: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserRow;
}

const COOKIE_NAME = 'pb_session';

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAge = 60 * 60 * 24 * 30; // 30 days
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function isSameOriginMutation(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'PeerBridge') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), viaCookie: false };
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    return { token: cookies[COOKIE_NAME], viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  if (
    viaCookie &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
    !isSameOriginMutation(req)
  ) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please create an account.' });
    return;
  }

  const user = db
    .prepare(
      `SELECT id, full_name, email, role, is_coordinator, is_moderator, verification_status, verification_note,
              college_id, college_name, department, academic_year, semester, skills_json, bio, reward_points,
              thank_you_count, badges_json,
              profile_visibility, allow_cross_college_dm, show_academic_details, show_portfolio, onboarding_completed, created_at
       FROM users WHERE id = ?`
    )
    .get(payload.uid) as AuthUserRow | undefined;

  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }

  req.user = user;
  next();
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const { token } = extractToken(req);
  if (token) {
    const payload = verifyAuthToken(token);
    if (payload) {
      const user = db
        .prepare(
          `SELECT id, full_name, email, role, is_coordinator, is_moderator, verification_status, verification_note,
                  college_id, college_name, department, academic_year, semester, skills_json, bio, reward_points,
                  thank_you_count, badges_json,
                  profile_visibility, allow_cross_college_dm, show_academic_details, show_portfolio, onboarding_completed, created_at
           FROM users WHERE id = ?`
        )
        .get(payload.uid) as AuthUserRow | undefined;
      if (user) {
        req.user = user;
      }
    }
  }
  next();
}

export function sanitizeHttpUrl(rawUrl: string | undefined | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}
