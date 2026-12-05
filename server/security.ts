import crypto from 'node:crypto';
import { db } from './db.ts';
import type { LogOutcome, RateLimitRow, UserRole } from './db.ts';

const OWNER_CODE_DIGEST =
  '5ec9079d3ae5e152e36ff852047c74f5:7caa71e07a211f94cec23883ef83a10dd8b0ff225d0417fd5e65bad593e89cd79a4a5a31ebee301c9be7549f6e3ca6c78bac3f4d81df048d6e4f572822ae70cc';
const TEACHER_CODE_DIGEST =
  'a56a534e03d2dc940f87a4ed9b078b12:610a09136f6659bf05833d8d079b23b8a3d0d4d9a01c2fe7cc265c407600bc07c2511f1fed46af68ed09b93aff97c470e5fb95392265b8aa63bcfbefbdd8f5df';
const DEDICATED_OWNER_PASSWORD_DIGEST =
  '1d4abe1cf95d8351d86c08ba956f76e4:3aeee73207e861010353b4e390f85d0cec97d7f874911efe6ed7d3ed66051ee2b9cc2d7a69fab875eaf83f42ed1007f461a100ca6b09f192d503817881f5cfed';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 32
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

export const MAX_VERIFY_ATTEMPTS = 5;
export const VERIFY_WINDOW_MS = 15 * 60 * 1000;
export const VERIFY_LOCK_MS = 15 * 60 * 1000;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyPrivilegedRoleCode(role: 'OWNER' | 'TEACHER', submittedCode: string): boolean {
  const normalized = submittedCode.trim();
  if (!normalized) return false;

  if (role === 'OWNER') {
    const envCode = process.env.OWNER_VERIFICATION_CODE?.trim();
    if (envCode) {
      return timingSafeCompareStrings(normalized, envCode);
    }
    return verifyPassword(normalized, OWNER_CODE_DIGEST);
  }

  const envCode = process.env.TEACHER_VERIFICATION_CODE?.trim();
  if (envCode) {
    return timingSafeCompareStrings(normalized, envCode);
  }
  return verifyPassword(normalized, TEACHER_CODE_DIGEST);
}

export interface TokenPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

export function signAuthToken(userId: string): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: TokenPayload = {
    sub: userId,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: payload.exp,
  };
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.jti !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) {
      return null;
    }
    const revoked = db.prepare('SELECT jti FROM revoked_tokens WHERE jti = ?').get(parsed.jti);
    if (revoked) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeAuthToken(jti: string, expiresAt: number): void {
  db.prepare('INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)').run(jti, expiresAt);
  db.prepare('DELETE FROM revoked_tokens WHERE expires_at < ?').run(Date.now());
}

export interface RateLimitStatus {
  allowed: boolean;
  attempts: number;
  remainingAttempts: number;
  retryAfterSeconds: number;
  lockedUntil: number;
}

export function checkRateLimit(rateKey: string): RateLimitStatus {
  const now = Date.now();
  const row = db.prepare('SELECT * FROM rate_limits WHERE rate_key = ?').get(rateKey) as unknown as
    | RateLimitRow
    | undefined;

  if (!row) {
    return {
      allowed: true,
      attempts: 0,
      remainingAttempts: MAX_VERIFY_ATTEMPTS,
      retryAfterSeconds: 0,
      lockedUntil: 0,
    };
  }

  if (row.locked_until > now) {
    return {
      allowed: false,
      attempts: row.attempts,
      remainingAttempts: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((row.locked_until - now) / 1000)),
      lockedUntil: row.locked_until,
    };
  }

  if (now - row.window_start > VERIFY_WINDOW_MS) {
    db.prepare('DELETE FROM rate_limits WHERE rate_key = ?').run(rateKey);
    return {
      allowed: true,
      attempts: 0,
      remainingAttempts: MAX_VERIFY_ATTEMPTS,
      retryAfterSeconds: 0,
      lockedUntil: 0,
    };
  }

  return {
    allowed: true,
    attempts: row.attempts,
    remainingAttempts: Math.max(0, MAX_VERIFY_ATTEMPTS - row.attempts),
    retryAfterSeconds: 0,
    lockedUntil: 0,
  };
}

export function recordRateLimitFailure(rateKey: string): RateLimitStatus {
  const now = Date.now();
  const row = db.prepare('SELECT * FROM rate_limits WHERE rate_key = ?').get(rateKey) as unknown as
    | RateLimitRow
    | undefined;

  let attempts = 1;
  let windowStart = now;
  let lockedUntil = 0;

  if (row && now - row.window_start <= VERIFY_WINDOW_MS) {
    attempts = row.attempts + 1;
    windowStart = row.window_start;
  }

  if (attempts >= MAX_VERIFY_ATTEMPTS) {
    lockedUntil = now + VERIFY_LOCK_MS;
  }

  db.prepare(`
    INSERT INTO rate_limits (rate_key, attempts, window_start, locked_until)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(rate_key) DO UPDATE SET
      attempts = excluded.attempts,
      window_start = excluded.window_start,
      locked_until = excluded.locked_until
  `).run(rateKey, attempts, windowStart, lockedUntil);

  return {
    allowed: lockedUntil === 0,
    attempts,
    remainingAttempts: Math.max(0, MAX_VERIFY_ATTEMPTS - attempts),
    retryAfterSeconds: lockedUntil > now ? Math.ceil((lockedUntil - now) / 1000) : 0,
    lockedUntil,
  };
}

export function clearRateLimit(rateKey: string): void {
  db.prepare('DELETE FROM rate_limits WHERE rate_key = ?').run(rateKey);
}

export function logAuthEvent(params: {
  eventType: string;
  actorUserId?: string | null;
  actorEmail?: string | null;
  targetRole?: UserRole | string | null;
  outcome: LogOutcome;
  reason: string;
  ipAddress: string;
  userAgent: string;
}): void {
  db.prepare(`
    INSERT INTO auth_logs (
      event_type, actor_user_id, actor_email, target_role, outcome, reason, ip_address, user_agent, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.eventType,
    params.actorUserId ?? null,
    params.actorEmail ?? null,
    params.targetRole ?? null,
    params.outcome,
    params.reason,
    params.ipAddress,
    params.userAgent.slice(0, 240),
    new Date().toISOString()
  );
}

export function generateInviteCode(creatorRole: 'OWNER' | 'TEACHER' | 'PARENT'): string {
  const prefix = creatorRole === 'TEACHER' ? 'GV' : creatorRole === 'PARENT' ? 'PH' : 'AD';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let randomPart = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i += 1) {
    randomPart += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${randomPart}`;
}

export function ensureDedicatedOwnerAccount(): void {
  const ownerUsername = process.env.OWNER_ACCOUNT_USERNAME?.trim() || 'EDULMT123';
  const envPassword = process.env.OWNER_ACCOUNT_PASSWORD?.trim();
  const passwordHash = envPassword ? hashPassword(envPassword) : DEDICATED_OWNER_PASSWORD_DIGEST;

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)')
    .get(ownerUsername) as { id: string } | undefined;

  if (!existing) {
    db.prepare(`
      INSERT INTO users (
        id, username, full_name, email, password_hash, role, is_verified,
        verified_by_method, invited_by_user_id, invite_code_used, status, created_at, last_login_at
      ) VALUES (?, ?, ?, NULL, ?, 'OWNER', 1, 'OWNER_CODE', NULL, NULL, 'ACTIVE', ?, NULL)
    `).run(
      crypto.randomUUID(),
      ownerUsername,
      'Quản trị viên Owner TriThức Quest',
      passwordHash,
      new Date().toISOString()
    );
  } else {
    db.prepare('UPDATE users SET email = NULL, role = ?, is_verified = 1 WHERE id = ?').run('OWNER', existing.id);
    if (envPassword) {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, existing.id);
    }
  }
}
