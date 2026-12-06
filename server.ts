import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  db,
  findUserById,
  findUserByIdentifier,
  getExistingNormalizedQuestionSet,
  normalizeQuestionText,
  toSafeUser,
} from './server/db.ts';
import type {
  AuthLogRow,
  CoinTransactionRow,
  GameMode,
  InviteRow,
  LessonAttemptRow,
  LessonQuestionRow,
  LessonRow,
  UserInventoryRow,
  UserRole,
  UserRow,
} from './server/db.ts';
import { SHOP_CATALOG, findShopItemById } from './server/shopCatalog.ts';
import { seedSystemLessons } from './server/seedLessons.ts';
import { generateAiTutorReply, generateQuizQuestionsWithAi } from './server/aiTutor.ts';
import type { AiTutorMode } from './server/aiTutor.ts';
import { listPublicArenaRooms, setupArenaWebSocket } from './server/arenaWs.ts';
import {
  checkRateLimit,
  clearRateLimit,
  ensureDedicatedOwnerAccount,
  generateInviteCode,
  hashPassword,
  logAuthEvent,
  recordRateLimitFailure,
  revokeAuthToken,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
  verifyPrivilegedRoleCode,
} from './server/security.ts';

interface AuthenticatedRequest extends Request {
  authUser?: UserRow;
  tokenJti?: string;
  tokenExp?: number;
}

const VALID_ROLES = new Set<UserRole>(['OWNER', 'TEACHER', 'PARENT', 'STUDENT']);
const VALID_GAME_MODES = new Set<GameMode>([
  'WAYGROUND',
  'BLOOKET_GOLD',
  'TOWER_STUDY',
  'BATTLE_ROYALE',
  'CRYPTO_HACK',
  'SPEED_RUSH',
  'CAFE_BLITZ',
  'TOWER_DEFENSE',
  'FISHING_FRENZY',
  'FACTORY_TYCOON',
  'DECEPTIVE_DINOS',
  'MONSTER_BRAWL',
]);
const USERNAME_REGEX = /^[a-zA-Z0-9._@-]{3,80}$/;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getUserAgent(req: Request): string {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' && ua.length > 0 ? ua : 'unknown';
}

function formatRetryTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) {
    return `${mins} phút ${secs} giây`;
  }
  return `${secs} giây`;
}

function verifySameOriginOnMutation(_req: Request, _res: Response, next: NextFunction): void {
  // Authentication uses explicit in-memory Bearer tokens (never ambient cookies),
  // so mutations behind Cloud Run / iframe / preview reverse proxies are safe from CSRF.
  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã bị thu hồi.' });
    return;
  }

  // Always load authoritative user record & role directly from server database
  const user = findUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Tài khoản không tồn tại.' });
    return;
  }

  if (user.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Tài khoản đã bị tạm khóa bởi quản trị viên.' });
    return;
  }

  req.authUser = user;
  req.tokenJti = payload.jti;
  req.tokenExp = payload.exp;
  next();
}

function requireVerifiedOwner(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = req.authUser;
  if (!user) {
    res.status(401).json({ error: 'Chưa xác thực người dùng.' });
    return;
  }

  if (user.role !== 'OWNER' || user.is_verified !== 1 || user.verified_by_method !== 'OWNER_CODE') {
    logAuthEvent({
      eventType: 'UNAUTHORIZED_ADMIN_ACCESS',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: 'OWNER',
      outcome: 'BLOCKED',
      reason: `Tài khoản vai trò ${user.role} cố gắng truy cập vùng quản trị Owner.`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });
    res.status(403).json({
      error: 'Chỉ tài khoản Owner đã được xác thực hợp lệ mới có quyền quản trị toàn hệ thống.',
    });
    return;
  }

  next();
}

async function startServer(): Promise<void> {
  ensureDedicatedOwnerAccount();
  seedSystemLessons();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use('/api', verifySameOriginOnMutation);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'edu-lmt-auth' });
  });

  app.post('/api/auth/register', (req, res) => {
    const ipAddress = getClientIp(req);
    const userAgent = getUserAgent(req);

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Dữ liệu đăng ký không hợp lệ.' });
      return;
    }

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const usernameRaw =
      typeof body.username === 'string'
        ? body.username.trim()
        : typeof body.email === 'string'
        ? body.email.trim()
        : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const roleRaw = typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
    const verificationCode = typeof body.verificationCode === 'string' ? body.verificationCode.trim() : '';
    const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : '';

    if (!fullName || fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Họ và tên phải từ 2 đến 80 ký tự.' });
      return;
    }

    if (!USERNAME_REGEX.test(usernameRaw)) {
      res.status(400).json({
        error: 'Tên tài khoản hoặc email phải dài từ 3 đến 80 ký tự (chỉ gồm chữ không dấu, số, @, dấu chấm, gạch dưới hoặc gạch ngang).',
      });
      return;
    }

    const username = usernameRaw;

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Mật khẩu phải có độ dài từ 6 đến 128 ký tự.' });
      return;
    }

    if (!VALID_ROLES.has(roleRaw as UserRole)) {
      res.status(400).json({ error: 'Vai trò đăng ký không hợp lệ.' });
      return;
    }

    const role = roleRaw as UserRole;

    // Rate-limit verification attempts for code-gated roles (OWNER, TEACHER, or STUDENT when an invite code is supplied)
    const verifyRateKey = `reg_verify:${ipAddress}:${role}`;
    if (role === 'OWNER' || role === 'TEACHER' || (role === 'STUDENT' && inviteCode.length > 0)) {
      const rateStatus = checkRateLimit(verifyRateKey);
      if (!rateStatus.allowed) {
        logAuthEvent({
          eventType: 'REGISTER_RATE_LIMITED',
          actorEmail: username,
          targetRole: role,
          outcome: 'BLOCKED',
          reason: `Vượt quá giới hạn nhập sai mã cho vai trò ${role}. Tạm khóa ${rateStatus.retryAfterSeconds}s.`,
          ipAddress,
          userAgent,
        });
        res.status(429).json({
          error: `Bạn đã nhập sai mã quá số lần cho phép. Vui lòng thử lại sau ${formatRetryTime(rateStatus.retryAfterSeconds)}.`,
          retryAfterSeconds: rateStatus.retryAfterSeconds,
          remainingAttempts: 0,
        });
        return;
      }
    }

    const existing = findUserByIdentifier(username);
    if (existing) {
      logAuthEvent({
        eventType: 'REGISTER_DUPLICATE_ACCOUNT',
        actorEmail: username,
        targetRole: role,
        outcome: 'FAILED',
        reason: 'Tên tài khoản đã tồn tại trong hệ thống.',
        ipAddress,
        userAgent,
      });
      res.status(409).json({ error: 'Tên tài khoản này đã được đăng ký trước đó.' });
      return;
    }

    let verifiedByMethod = '';
    let invitedByUserId: string | null = null;
    let inviteCodeUsed: string | null = null;
    let matchedInvite: InviteRow | undefined;

    if (role === 'OWNER') {
      if (!verificationCode) {
        const failState = recordRateLimitFailure(verifyRateKey);
        logAuthEvent({
          eventType: 'REGISTER_FAILED_CODE',
          actorEmail: username,
          targetRole: 'OWNER',
          outcome: 'FAILED',
          reason: 'Thiếu mã xác nhận Owner.',
          ipAddress,
          userAgent,
        });
        res.status(failState.allowed ? 400 : 429).json({
          error: failState.allowed
            ? `Vui lòng nhập mã xác nhận Owner. Còn ${failState.remainingAttempts} lần thử.`
            : `Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau ${formatRetryTime(failState.retryAfterSeconds)}.`,
          remainingAttempts: failState.remainingAttempts,
          retryAfterSeconds: failState.retryAfterSeconds,
        });
        return;
      }

      if (!verifyPrivilegedRoleCode('OWNER', verificationCode)) {
        const failState = recordRateLimitFailure(verifyRateKey);
        logAuthEvent({
          eventType: 'REGISTER_FAILED_CODE',
          actorEmail: username,
          targetRole: 'OWNER',
          outcome: failState.allowed ? 'FAILED' : 'BLOCKED',
          reason: `Mã xác nhận Owner không chính xác (lần thử ${failState.attempts}/5).`,
          ipAddress,
          userAgent,
        });
        res.status(failState.allowed ? 400 : 429).json({
          error: failState.allowed
            ? `Mã xác nhận Owner không chính xác. Bạn còn ${failState.remainingAttempts} lần thử.`
            : `Nhập sai mã xác nhận Owner quá 5 lần. Tạm khóa trong ${formatRetryTime(failState.retryAfterSeconds)}.`,
          remainingAttempts: failState.remainingAttempts,
          retryAfterSeconds: failState.retryAfterSeconds,
        });
        return;
      }

      verifiedByMethod = 'OWNER_CODE';
      clearRateLimit(verifyRateKey);
    } else if (role === 'TEACHER') {
      if (!verificationCode) {
        const failState = recordRateLimitFailure(verifyRateKey);
        logAuthEvent({
          eventType: 'REGISTER_FAILED_CODE',
          actorEmail: username,
          targetRole: 'TEACHER',
          outcome: 'FAILED',
          reason: 'Thiếu mã xác nhận Giáo viên.',
          ipAddress,
          userAgent,
        });
        res.status(failState.allowed ? 400 : 429).json({
          error: failState.allowed
            ? `Vui lòng nhập mã xác nhận Giáo viên. Còn ${failState.remainingAttempts} lần thử.`
            : `Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau ${formatRetryTime(failState.retryAfterSeconds)}.`,
          remainingAttempts: failState.remainingAttempts,
          retryAfterSeconds: failState.retryAfterSeconds,
        });
        return;
      }

      if (!verifyPrivilegedRoleCode('TEACHER', verificationCode)) {
        const failState = recordRateLimitFailure(verifyRateKey);
        logAuthEvent({
          eventType: 'REGISTER_FAILED_CODE',
          actorEmail: username,
          targetRole: 'TEACHER',
          outcome: failState.allowed ? 'FAILED' : 'BLOCKED',
          reason: `Mã xác nhận Giáo viên không chính xác (lần thử ${failState.attempts}/5).`,
          ipAddress,
          userAgent,
        });
        res.status(failState.allowed ? 400 : 429).json({
          error: failState.allowed
            ? `Mã xác nhận Giáo viên không chính xác. Bạn còn ${failState.remainingAttempts} lần thử.`
            : `Nhập sai mã xác nhận Giáo viên quá 5 lần. Tạm khóa trong ${formatRetryTime(failState.retryAfterSeconds)}.`,
          remainingAttempts: failState.remainingAttempts,
          retryAfterSeconds: failState.retryAfterSeconds,
        });
        return;
      }

      verifiedByMethod = 'TEACHER_CODE';
      clearRateLimit(verifyRateKey);
    } else if (role === 'PARENT') {
      verifiedByMethod = 'STANDARD_PARENT';
    } else if (role === 'STUDENT') {
      if (!inviteCode) {
        verifiedByMethod = 'STANDARD_STUDENT';
      } else {
        const invite = db.prepare('SELECT * FROM invites WHERE code = ?').get(inviteCode) as unknown as
          | InviteRow
          | undefined;
        const nowIso = new Date().toISOString();
        const isExpired = invite?.expires_at ? invite.expires_at < nowIso : false;
        const isTargetMismatch = invite?.target_email
          ? invite.target_email.toLowerCase() !== username.toLowerCase()
          : false;

        if (!invite || invite.is_active !== 1 || invite.uses_count >= invite.max_uses || isExpired || isTargetMismatch) {
          const failState = recordRateLimitFailure(verifyRateKey);
          logAuthEvent({
            eventType: 'REGISTER_FAILED_INVITE',
            actorEmail: username,
            targetRole: 'STUDENT',
            outcome: failState.allowed ? 'FAILED' : 'BLOCKED',
            reason: isTargetMismatch
              ? `Mã lời mời ${inviteCode} chỉ dành cho tài khoản học sinh được chỉ định.`
              : `Mã tham gia ${inviteCode} không hợp lệ, đã hết lượt hoặc hết hạn.`,
            ipAddress,
            userAgent,
          });
          res.status(failState.allowed ? 400 : 429).json({
            error: failState.allowed
              ? isTargetMismatch
                ? `Mã lời mời này chỉ áp dụng cho tên tài khoản được chỉ định. Còn ${failState.remainingAttempts} lần thử.`
                : `Mã tham gia hoặc lời mời không hợp lệ hoặc đã hết hạn. Còn ${failState.remainingAttempts} lần thử.`
              : `Nhập sai mã tham gia quá 5 lần. Tạm khóa trong ${formatRetryTime(failState.retryAfterSeconds)}.`,
            remainingAttempts: failState.remainingAttempts,
            retryAfterSeconds: failState.retryAfterSeconds,
          });
          return;
        }

        matchedInvite = invite;
        verifiedByMethod = 'INVITE_CODE';
        invitedByUserId = invite.creator_id;
        inviteCodeUsed = invite.code;
        clearRateLimit(verifyRateKey);
      }
    }

    const userId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const passwordHash = hashPassword(password);

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO users (
          id, username, full_name, email, password_hash, role, is_verified,
          verified_by_method, invited_by_user_id, invite_code_used, status, created_at, last_login_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
      `).run(
        userId,
        username,
        fullName,
        passwordHash,
        role,
        1,
        verifiedByMethod,
        invitedByUserId,
        inviteCodeUsed,
        nowIso,
        nowIso
      );

      if (matchedInvite) {
        const nextUses = matchedInvite.uses_count + 1;
        const stillActive = nextUses < matchedInvite.max_uses ? 1 : 0;
        db.prepare('UPDATE invites SET uses_count = ?, is_active = ? WHERE id = ?').run(
          nextUses,
          stillActive,
          matchedInvite.id
        );
      }

      // Automatically provision a default student join code for newly registered Teachers & Parents
      if (role === 'TEACHER' || role === 'PARENT') {
        const autoInviteCode = generateInviteCode(role);
        const defaultLabel = role === 'TEACHER' ? `Lớp học của ${fullName}` : `Gia đình ${fullName}`;
        db.prepare(`
          INSERT INTO invites (
            id, code, label, creator_id, creator_role, target_email, max_uses, uses_count, is_active, expires_at, created_at
          ) VALUES (?, ?, ?, ?, ?, NULL, ?, 0, 1, NULL, ?)
        `).run(
          crypto.randomUUID(),
          autoInviteCode,
          defaultLabel,
          userId,
          role,
          role === 'TEACHER' ? 30 : 5,
          nowIso
        );
      }

      db.prepare(`
        INSERT INTO coin_transactions (id, user_id, amount, tx_type, source, description, created_at)
        VALUES (?, ?, 150, 'BONUS', 'WELCOME', 'Quà chào mừng thành viên mới TriThức Quest (+150 Xu)', ?)
      `).run(crypto.randomUUID(), userId, nowIso);

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const createdUser = findUserById(userId)!;
    const { token, expiresAt } = signAuthToken(userId);

    logAuthEvent({
      eventType: 'REGISTER_SUCCESS',
      actorUserId: userId,
      actorEmail: username,
      targetRole: role,
      outcome: 'SUCCESS',
      reason: `Đăng ký thành công vai trò ${role} qua phương thức ${verifiedByMethod}.`,
      ipAddress,
      userAgent,
    });

    res.status(201).json({
      token,
      expiresAt,
      user: toSafeUser(createdUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ipAddress = getClientIp(req);
    const userAgent = getUserAgent(req);

    const body = req.body as Record<string, unknown> | undefined;
    const rawIdentifier =
      typeof body?.identifier === 'string'
        ? body.identifier
        : typeof body?.email === 'string'
        ? body.email
        : '';
    const identifier = rawIdentifier.trim();
    const normalizedIdentifier = identifier.toLowerCase();
    const password = typeof body?.password === 'string' ? body.password : '';

    if (identifier.length < 2 || identifier.length > 120 || !password) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ email hoặc tên tài khoản và mật khẩu.' });
      return;
    }

    const loginRateKey = `login:${ipAddress}:${normalizedIdentifier}`;
    const rateStatus = checkRateLimit(loginRateKey);
    if (!rateStatus.allowed) {
      logAuthEvent({
        eventType: 'LOGIN_RATE_LIMITED',
        actorEmail: normalizedIdentifier,
        outcome: 'BLOCKED',
        reason: `Tài khoản tạm khóa đăng nhập do nhập sai quá nhiều lần (${rateStatus.retryAfterSeconds}s).`,
        ipAddress,
        userAgent,
      });
      res.status(429).json({
        error: `Bạn đã đăng nhập sai quá số lần cho phép. Vui lòng thử lại sau ${formatRetryTime(rateStatus.retryAfterSeconds)}.`,
        retryAfterSeconds: rateStatus.retryAfterSeconds,
      });
      return;
    }

    const user = findUserByIdentifier(identifier);
    if (!user || !verifyPassword(password, user.password_hash)) {
      const failState = recordRateLimitFailure(loginRateKey);
      logAuthEvent({
        eventType: 'LOGIN_FAILED',
        actorUserId: user?.id ?? null,
        actorEmail: user?.username ?? normalizedIdentifier,
        targetRole: user?.role ?? null,
        outcome: failState.allowed ? 'FAILED' : 'BLOCKED',
        reason: `Sai thông tin đăng nhập hoặc mật khẩu (lần thử ${failState.attempts}/5).`,
        ipAddress,
        userAgent,
      });
      res.status(failState.allowed ? 401 : 429).json({
        error: failState.allowed
          ? `Tài khoản hoặc mật khẩu không chính xác. Còn ${failState.remainingAttempts} lần thử.`
          : `Đăng nhập sai quá 5 lần. Tạm khóa trong ${formatRetryTime(failState.retryAfterSeconds)}.`,
        remainingAttempts: failState.remainingAttempts,
        retryAfterSeconds: failState.retryAfterSeconds,
      });
      return;
    }

    if (user.status !== 'ACTIVE') {
      logAuthEvent({
        eventType: 'LOGIN_BLOCKED_SUSPENDED',
        actorUserId: user.id,
        actorEmail: user.username,
        targetRole: user.role,
        outcome: 'BLOCKED',
        reason: 'Tài khoản đang ở trạng thái tạm khóa.',
        ipAddress,
        userAgent,
      });
      res.status(401).json({ error: 'Tài khoản của bạn đã bị tạm khóa bởi Owner.' });
      return;
    }

    clearRateLimit(loginRateKey);
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(nowIso, user.id);

    const updatedUser = findUserById(user.id)!;
    const { token, expiresAt } = signAuthToken(user.id);

    logAuthEvent({
      eventType: 'LOGIN_SUCCESS',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: user.role,
      outcome: 'SUCCESS',
      reason: `Đăng nhập thành công với vai trò ${user.role}.`,
      ipAddress,
      userAgent,
    });

    res.json({
      token,
      expiresAt,
      user: toSafeUser(updatedUser),
    });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.tokenJti && req.tokenExp) {
      revokeAuthToken(req.tokenJti, req.tokenExp);
    }
    if (req.authUser) {
      logAuthEvent({
        eventType: 'LOGOUT',
        actorUserId: req.authUser.id,
        actorEmail: req.authUser.username,
        targetRole: req.authUser.role,
        outcome: 'SUCCESS',
        reason: 'Người dùng đăng xuất và thu hồi token phiên.',
        ipAddress: getClientIp(req),
        userAgent: getUserAgent(req),
      });
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const recentLogs = db
      .prepare('SELECT * FROM auth_logs WHERE actor_user_id = ? OR LOWER(actor_email) = LOWER(?) ORDER BY id DESC LIMIT 12')
      .all(user.id, user.username) as unknown as AuthLogRow[];

    let inviter: { fullName: string; username: string; role: UserRole } | null = null;
    if (user.invited_by_user_id) {
      const inviterRow = findUserById(user.invited_by_user_id);
      if (inviterRow) {
        inviter = {
          fullName: inviterRow.full_name,
          username: inviterRow.username,
          role: inviterRow.role,
        };
      }
    }

    res.json({
      user: toSafeUser(user),
      inviter,
      recentLogs,
    });
  });

  // Explicitly block any self role modification / privilege escalation
  app.patch('/api/users/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Dữ liệu cập nhật không hợp lệ.' });
      return;
    }

    if (
      'role' in body ||
      'is_verified' in body ||
      'isVerified' in body ||
      'verified_by_method' in body ||
      'status' in body
    ) {
      logAuthEvent({
        eventType: 'PRIVILEGE_ESCALATION_BLOCKED',
        actorUserId: user.id,
        actorEmail: user.username,
        targetRole: typeof body.role === 'string' ? body.role : user.role,
        outcome: 'BLOCKED',
        reason: `Chặn hành vi tự thay đổi vai trò/quyền hạn từ ${user.role} (payload chứa trường nhạy cảm).`,
        ipAddress: getClientIp(req),
        userAgent: getUserAgent(req),
      });
      res.status(403).json({
        error: 'Bảo mật hệ thống: Không cho phép người dùng tự thay đổi vai trò hoặc nâng quyền thành Owner.',
      });
      return;
    }

    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    if (!fullName || fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Họ và tên phải từ 2 đến 80 ký tự.' });
      return;
    }

    db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(fullName, user.id);
    const updated = findUserById(user.id)!;
    res.json({ user: toSafeUser(updated) });
  });

  app.post('/api/users/role', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const requestedRole = typeof req.body?.role === 'string' ? req.body.role : 'UNKNOWN';

    logAuthEvent({
      eventType: 'PRIVILEGE_ESCALATION_BLOCKED',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: requestedRole,
      outcome: 'BLOCKED',
      reason: `Từ chối yêu cầu tự chuyển vai trò từ ${user.role} sang ${requestedRole}.`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });

    res.status(403).json({
      error: 'Không cho phép người dùng tự thay đổi vai trò thành Owner hoặc bất kỳ vai trò nào khác.',
    });
  });

  app.get('/api/invites', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'STUDENT') {
      res.status(403).json({ error: 'Tài khoản Học sinh không có quyền tạo hoặc quản lý mã mời.' });
      return;
    }

    const invites =
      user.role === 'OWNER'
        ? (db
            .prepare(`
              SELECT i.*, u.full_name as creator_name, u.username as creator_username
              FROM invites i
              JOIN users u ON i.creator_id = u.id
              ORDER BY i.created_at DESC
            `)
            .all() as unknown as Array<InviteRow & { creator_name: string; creator_username: string }>)
        : (db
            .prepare(`
              SELECT i.*, u.full_name as creator_name, u.username as creator_username
              FROM invites i
              JOIN users u ON i.creator_id = u.id
              WHERE i.creator_id = ?
              ORDER BY i.created_at DESC
            `)
            .all(user.id) as unknown as Array<InviteRow & { creator_name: string; creator_username: string }>);

    const students =
      user.role === 'OWNER'
        ? (db.prepare("SELECT * FROM users WHERE role = 'STUDENT' ORDER BY created_at DESC").all() as unknown as UserRow[]).map(
            toSafeUser
          )
        : (
            db
              .prepare("SELECT * FROM users WHERE role = 'STUDENT' AND invited_by_user_id = ? ORDER BY created_at DESC")
              .all(user.id) as unknown as UserRow[]
          ).map(toSafeUser);

    res.json({ invites, students });
  });

  app.post('/api/invites', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role === 'STUDENT') {
      res.status(403).json({ error: 'Tài khoản Học sinh không được phép tạo mã tham gia.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const label = typeof body?.label === 'string' ? body.label.trim() : '';
    const targetUsernameRaw =
      typeof body?.targetUsername === 'string'
        ? body.targetUsername.trim()
        : typeof body?.targetEmail === 'string'
        ? body.targetEmail.trim()
        : '';
    const maxUsesNum = Number(body?.maxUses ?? 1);
    const expiresDaysNum = Number(body?.expiresDays ?? 14);

    if (!label || label.length < 2 || label.length > 60) {
      res.status(400).json({ error: 'Tên lớp hoặc ghi chú lời mời phải từ 2 đến 60 ký tự.' });
      return;
    }

    if (targetUsernameRaw && !USERNAME_REGEX.test(targetUsernameRaw)) {
      res.status(400).json({ error: 'Tên tài khoản học sinh chỉ định không hợp lệ (3–40 ký tự).' });
      return;
    }

    const maxUses = Number.isFinite(maxUsesNum) ? Math.min(100, Math.max(1, Math.floor(maxUsesNum))) : 1;
    const expiresDays = Number.isFinite(expiresDaysNum)
      ? Math.min(365, Math.max(1, Math.floor(expiresDaysNum)))
      : 14;

    const code = generateInviteCode(user.role);
    const id = crypto.randomUUID();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + expiresDays * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
      INSERT INTO invites (
        id, code, label, creator_id, creator_role, target_email, max_uses, uses_count, is_active, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
    `).run(
      id,
      code,
      label,
      user.id,
      user.role,
      targetUsernameRaw || null,
      maxUses,
      expiresAt,
      now.toISOString()
    );

    logAuthEvent({
      eventType: 'INVITE_CREATED',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: 'STUDENT',
      outcome: 'SUCCESS',
      reason: `Tạo mã tham gia học sinh ${code} (${label}, tối đa ${maxUses} lượt).`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });

    const created = db.prepare('SELECT * FROM invites WHERE id = ?').get(id) as unknown as InviteRow;
    res.status(201).json({ invite: created });
  });

  app.delete('/api/invites/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const inviteId = req.params.id;
    const invite = db.prepare('SELECT * FROM invites WHERE id = ?').get(inviteId) as unknown as InviteRow | undefined;

    if (!invite) {
      res.status(404).json({ error: 'Không tìm thấy mã tham gia.' });
      return;
    }

    if (user.role !== 'OWNER' && invite.creator_id !== user.id) {
      res.status(403).json({ error: 'Bạn không có quyền thu hồi mã tham gia của người khác.' });
      return;
    }

    db.prepare('UPDATE invites SET is_active = 0 WHERE id = ?').run(invite.id);
    logAuthEvent({
      eventType: 'INVITE_REVOKED',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: 'STUDENT',
      outcome: 'SUCCESS',
      reason: `Thu hồi mã tham gia ${invite.code}.`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });

    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAuth, requireVerifiedOwner, (_req, res) => {
    const users = (db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as unknown as UserRow[]).map(
      toSafeUser
    );
    const logs = db.prepare('SELECT * FROM auth_logs ORDER BY id DESC LIMIT 120').all() as unknown as AuthLogRow[];
    const activeLocks = db
      .prepare('SELECT rate_key, attempts, locked_until FROM rate_limits WHERE locked_until > ?')
      .all(Date.now()) as Array<{ rate_key: string; attempts: number; locked_until: number }>;

    const countsByRole = {
      OWNER: users.filter((u) => u.role === 'OWNER').length,
      TEACHER: users.filter((u) => u.role === 'TEACHER').length,
      PARENT: users.filter((u) => u.role === 'PARENT').length,
      STUDENT: users.filter((u) => u.role === 'STUDENT').length,
    };

    const blockedEventsCount = (
      db.prepare("SELECT COUNT(*) as total FROM auth_logs WHERE outcome IN ('FAILED', 'BLOCKED')").get() as {
        total: number;
      }
    ).total;

    res.json({
      stats: {
        totalUsers: users.length,
        countsByRole,
        blockedEventsCount,
        activeLockoutsCount: activeLocks.length,
      },
      users,
      logs,
      activeLocks,
    });
  });

  app.patch('/api/admin/users/:id/status', requireAuth, requireVerifiedOwner, (req: AuthenticatedRequest, res) => {
    const admin = req.authUser!;
    const targetId = req.params.id;
    const nextStatus = typeof req.body?.status === 'string' ? req.body.status.toUpperCase() : '';

    if (nextStatus !== 'ACTIVE' && nextStatus !== 'SUSPENDED') {
      res.status(400).json({ error: 'Trạng thái tài khoản không hợp lệ.' });
      return;
    }

    if (targetId === admin.id) {
      res.status(400).json({ error: 'Không thể tự khóa tài khoản Owner đang đăng nhập.' });
      return;
    }

    const target = findUserById(targetId);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
      return;
    }

    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, target.id);
    logAuthEvent({
      eventType: 'USER_STATUS_CHANGED',
      actorUserId: admin.id,
      actorEmail: admin.username,
      targetRole: target.role,
      outcome: 'SUCCESS',
      reason: `Owner cập nhật trạng thái tài khoản ${target.username} thành ${nextStatus}.`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });

    res.json({ user: toSafeUser(findUserById(target.id)!) });
  });

  // ============================================================================
  // LESSONS, WAYGROUND / BLOOKET GAMEPLAY & LEADERBOARD ENDPOINTS
  // ============================================================================

  function fetchLessonLeaderboard(lessonId: string) {
    const rows = db
      .prepare(`
        SELECT
          a.id,
          a.user_id,
          u.full_name,
          u.username,
          u.role,
          a.game_mode,
          a.score,
          a.correct_count,
          a.total_questions,
          a.max_streak,
          a.created_at
        FROM lesson_attempts a
        JOIN users u ON a.user_id = u.id
        WHERE a.lesson_id = ?
        ORDER BY a.score DESC, a.correct_count DESC, a.created_at ASC
        LIMIT 10
      `)
      .all(lessonId) as unknown as Array<{
      id: string;
      user_id: string;
      full_name: string;
      username: string;
      role: UserRole;
      game_mode: GameMode;
      score: number;
      correct_count: number;
      total_questions: number;
      max_streak: number;
      created_at: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      fullName: row.full_name,
      username: row.username,
      role: row.role,
      gameMode: row.game_mode,
      score: row.score,
      correctCount: row.correct_count,
      totalQuestions: row.total_questions,
      maxStreak: row.max_streak,
      createdAt: row.created_at,
    }));
  }

  app.get('/api/lessons', (req, res) => {
    const subjectFilter = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
    const gradeFilter = typeof req.query.gradeLevel === 'string' ? req.query.gradeLevel.trim() : '';
    const searchFilter = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const rows = db
      .prepare(`
        SELECT
          l.*,
          u.full_name as creator_name,
          u.role as creator_role,
          (SELECT COUNT(*) FROM lesson_questions q WHERE q.lesson_id = l.id) as question_count,
          (SELECT COUNT(*) FROM lesson_attempts a WHERE a.lesson_id = l.id) as attempt_count,
          (SELECT COALESCE(MAX(a.score), 0) FROM lesson_attempts a WHERE a.lesson_id = l.id) as top_score
        FROM lessons l
        LEFT JOIN users u ON l.creator_id = u.id
        ORDER BY l.is_system DESC, l.created_at DESC
      `)
      .all() as unknown as Array<
      LessonRow & {
        creator_name: string | null;
        creator_role: UserRole | null;
        question_count: number;
        attempt_count: number;
        top_score: number;
      }
    >;

    const filtered = rows
      .filter((row) => {
        if (subjectFilter && subjectFilter !== 'ALL' && row.subject !== subjectFilter) {
          return false;
        }
        if (
          gradeFilter &&
          gradeFilter !== 'ALL' &&
          row.grade_level !== gradeFilter &&
          row.grade_level !== 'Tất cả các lớp'
        ) {
          return false;
        }
        if (searchFilter) {
          const matchesTitle = row.title.toLowerCase().includes(searchFilter);
          const matchesSubject = row.subject.toLowerCase().includes(searchFilter);
          const matchesGrade = row.grade_level.toLowerCase().includes(searchFilter);
          const matchesDesc = row.description.toLowerCase().includes(searchFilter);
          if (!matchesTitle && !matchesSubject && !matchesGrade && !matchesDesc) {
            return false;
          }
        }
        return true;
      })
      .map((row) => ({
        id: row.id,
        title: row.title,
        subject: row.subject,
        gradeLevel: row.grade_level,
        description: row.description,
        creatorId: row.creator_id,
        creatorName: row.creator_name ?? 'Ban chuyên môn EDU LMT',
        creatorRole: row.creator_role,
        isSystem: row.is_system === 1,
        questionCount: Number(row.question_count ?? 0),
        attemptCount: Number(row.attempt_count ?? 0),
        topScore: Number(row.top_score ?? 0),
        createdAt: row.created_at,
      }));

    res.json({ lessons: filtered });
  });

  app.get('/api/lessons/:id', (req, res) => {
    const lessonId = req.params.id;
    const lessonRow = db
      .prepare(`
        SELECT
          l.*,
          u.full_name as creator_name,
          u.role as creator_role
        FROM lessons l
        LEFT JOIN users u ON l.creator_id = u.id
        WHERE l.id = ?
      `)
      .get(lessonId) as unknown as
      | (LessonRow & { creator_name: string | null; creator_role: UserRole | null })
      | undefined;

    if (!lessonRow) {
      res.status(404).json({ error: 'Không tìm thấy bài học được yêu cầu.' });
      return;
    }

    const questionRows = db
      .prepare('SELECT * FROM lesson_questions WHERE lesson_id = ? ORDER BY sort_order ASC')
      .all(lessonId) as unknown as LessonQuestionRow[];

    const questions = questionRows.map((q) => {
      let options: string[] = [];
      try {
        const parsed = JSON.parse(q.options_json);
        if (Array.isArray(parsed)) {
          options = parsed.map((item) => String(item));
        }
      } catch {
        options = [];
      }
      return {
        id: q.id,
        lessonId: q.lesson_id,
        questionText: q.question_text,
        options,
        correctIndex: q.correct_index,
        explanation: q.explanation,
        sortOrder: q.sort_order,
      };
    });

    res.json({
      lesson: {
        id: lessonRow.id,
        title: lessonRow.title,
        subject: lessonRow.subject,
        gradeLevel: lessonRow.grade_level,
        description: lessonRow.description,
        creatorId: lessonRow.creator_id,
        creatorName: lessonRow.creator_name ?? 'Ban chuyên môn EDU LMT',
        creatorRole: lessonRow.creator_role,
        isSystem: lessonRow.is_system === 1,
        questionCount: questions.length,
        createdAt: lessonRow.created_at,
      },
      questions,
      leaderboard: fetchLessonLeaderboard(lessonId),
    });
  });

  app.post('/api/lessons', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'OWNER' && user.role !== 'TEACHER') {
      res.status(403).json({
        error: 'Chỉ tài khoản Owner hoặc Giáo viên mới có quyền tạo bài học mới.',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const gradeLevel = typeof body?.gradeLevel === 'string' ? body.gradeLevel.trim() : '';
    const description = typeof body?.description === 'string' ? body.description.trim() : '';
    const rawQuestions = Array.isArray(body?.questions) ? body.questions : [];

    if (title.length < 3 || title.length > 120) {
      res.status(400).json({ error: 'Tên bài học phải từ 3 đến 120 ký tự.' });
      return;
    }
    if (subject.length < 2 || subject.length > 40) {
      res.status(400).json({ error: 'Vui lòng chọn hoặc nhập tên môn học hợp lệ.' });
      return;
    }
    if (gradeLevel.length < 2 || gradeLevel.length > 40) {
      res.status(400).json({ error: 'Khối lớp phải từ 2 đến 40 ký tự.' });
      return;
    }
    if (description.length < 5 || description.length > 300) {
      res.status(400).json({ error: 'Mô tả bài học phải từ 5 đến 300 ký tự.' });
      return;
    }
    if (rawQuestions.length < 1 || rawQuestions.length > 50) {
      res.status(400).json({ error: 'Bài học cần có từ 1 đến 50 câu hỏi.' });
      return;
    }

    const validatedQuestions: Array<{
      questionText: string;
      options: [string, string, string, string];
      correctIndex: number;
      explanation: string;
    }> = [];

    for (let i = 0; i < rawQuestions.length; i += 1) {
      const q = rawQuestions[i] as Record<string, unknown> | undefined;
      const questionText = typeof q?.questionText === 'string' ? q.questionText.trim() : '';
      const rawOptions = Array.isArray(q?.options) ? q.options : [];
      const correctIndex = Number(q?.correctIndex);
      const explanation = typeof q?.explanation === 'string' ? q.explanation.trim().slice(0, 400) : '';

      if (questionText.length < 3 || questionText.length > 400) {
        res.status(400).json({ error: `Câu hỏi số ${i + 1} phải từ 3 đến 400 ký tự.` });
        return;
      }
      if (rawOptions.length !== 4) {
        res.status(400).json({ error: `Câu hỏi số ${i + 1} cần đủ 4 đáp án lựa chọn.` });
        return;
      }
      const cleanedOptions = rawOptions.map((opt) => (typeof opt === 'string' ? opt.trim() : ''));
      if (cleanedOptions.some((opt) => opt.length < 1 || opt.length > 200)) {
        res.status(400).json({ error: `Mỗi đáp án ở câu hỏi số ${i + 1} phải từ 1 đến 200 ký tự.` });
        return;
      }
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        res.status(400).json({ error: `Đáp án đúng ở câu hỏi số ${i + 1} không hợp lệ.` });
        return;
      }

      validatedQuestions.push({
        questionText,
        options: [cleanedOptions[0], cleanedOptions[1], cleanedOptions[2], cleanedOptions[3]],
        correctIndex,
        explanation: explanation || 'Hãy xem lại đáp án chính xác để ghi nhớ kiến thức trọng tâm.',
      });
    }

    // Strict non-duplicate enforcement across batch and database
    const existingSet = getExistingNormalizedQuestionSet();
    const payloadSeen = new Set<string>();
    for (let i = 0; i < validatedQuestions.length; i += 1) {
      const norm = normalizeQuestionText(validatedQuestions[i].questionText);
      if (payloadSeen.has(norm)) {
        res.status(409).json({
          error: `Câu hỏi số ${i + 1} bị trùng nội dung với một câu hỏi khác trong cùng bài học. Vui lòng giữ mỗi câu hỏi duy nhất.`,
        });
        return;
      }
      if (existingSet.has(norm)) {
        res.status(409).json({
          error: `Câu hỏi số ${i + 1} ("${validatedQuestions[i].questionText.slice(0, 60)}...") đã tồn tại trong ngân hàng câu hỏi EDU LMT. Không cho phép câu hỏi trùng lặp.`,
        });
        return;
      }
      payloadSeen.add(norm);
    }

    const lessonId = `lesson-${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO lessons (id, title, subject, grade_level, description, creator_id, is_system, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
      `).run(lessonId, title, subject, gradeLevel, description, user.id, nowIso);

      const insertQ = db.prepare(`
        INSERT INTO lesson_questions (id, lesson_id, question_text, options_json, correct_index, explanation, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      validatedQuestions.forEach((q, idx) => {
        insertQ.run(
          `${lessonId}-q${idx + 1}`,
          lessonId,
          q.questionText,
          JSON.stringify(q.options),
          q.correctIndex,
          q.explanation,
          idx + 1
        );
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      const errMsg = err instanceof Error ? err.message : '';
      if (errMsg.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'Phát hiện câu hỏi trùng lặp trong ngân hàng dữ liệu.' });
        return;
      }
      throw err;
    }

    logAuthEvent({
      eventType: 'LESSON_CREATED',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: user.role,
      outcome: 'SUCCESS',
      reason: `Tạo bài học "${title}" (${subject}) với ${validatedQuestions.length} câu hỏi không trùng lặp.`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });

    res.status(201).json({
      lesson: {
        id: lessonId,
        title,
        subject,
        gradeLevel,
        description,
        creatorId: user.id,
        creatorName: user.full_name,
        creatorRole: user.role,
        isSystem: false,
        questionCount: validatedQuestions.length,
        attemptCount: 0,
        topScore: 0,
        createdAt: nowIso,
      },
    });
  });

  app.post('/api/lessons/:id/questions', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'OWNER' && user.role !== 'TEACHER') {
      res.status(403).json({ error: 'Chỉ tài khoản Owner hoặc Giáo viên mới có quyền thêm câu hỏi.' });
      return;
    }

    const lessonId = req.params.id;
    const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId) as unknown as LessonRow | undefined;
    if (!lesson) {
      res.status(404).json({ error: 'Không tìm thấy bài học để thêm câu hỏi.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const rawQuestions = Array.isArray(body?.questions) ? body.questions : [];
    const skipDuplicates = body?.skipDuplicates === true;

    if (rawQuestions.length < 1 || rawQuestions.length > 50) {
      res.status(400).json({ error: 'Vui lòng gửi từ 1 đến 50 câu hỏi mỗi lần thêm.' });
      return;
    }

    const existingSet = getExistingNormalizedQuestionSet();
    const toInsert: Array<{
      questionText: string;
      options: [string, string, string, string];
      correctIndex: number;
      explanation: string;
    }> = [];
    let skippedCount = 0;

    for (let i = 0; i < rawQuestions.length; i += 1) {
      const q = rawQuestions[i] as Record<string, unknown> | undefined;
      const questionText = typeof q?.questionText === 'string' ? q.questionText.trim() : '';
      const rawOptions = Array.isArray(q?.options) ? q.options : [];
      const correctIndex = Number(q?.correctIndex);
      const explanation = typeof q?.explanation === 'string' ? q.explanation.trim().slice(0, 400) : '';

      if (questionText.length < 3 || questionText.length > 400) {
        res.status(400).json({ error: `Câu hỏi số ${i + 1} phải từ 3 đến 400 ký tự.` });
        return;
      }
      if (rawOptions.length !== 4) {
        res.status(400).json({ error: `Câu hỏi số ${i + 1} cần đủ 4 đáp án lựa chọn.` });
        return;
      }
      const cleanedOptions = rawOptions.map((opt) => (typeof opt === 'string' ? opt.trim() : ''));
      if (cleanedOptions.some((opt) => opt.length < 1 || opt.length > 200)) {
        res.status(400).json({ error: `Mỗi đáp án ở câu hỏi số ${i + 1} phải từ 1 đến 200 ký tự.` });
        return;
      }
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        res.status(400).json({ error: `Đáp án đúng ở câu hỏi số ${i + 1} không hợp lệ.` });
        return;
      }

      const norm = normalizeQuestionText(questionText);
      if (existingSet.has(norm)) {
        if (!skipDuplicates) {
          res.status(409).json({
            error: `Câu hỏi số ${i + 1} ("${questionText.slice(0, 60)}...") bị trùng với câu hỏi đã có trong hệ thống.`,
          });
          return;
        }
        skippedCount += 1;
        continue;
      }

      existingSet.add(norm);
      toInsert.push({
        questionText,
        options: [cleanedOptions[0], cleanedOptions[1], cleanedOptions[2], cleanedOptions[3]],
        correctIndex,
        explanation: explanation || 'Hãy xem lại đáp án chính xác để ghi nhớ kiến thức trọng tâm.',
      });
    }

    if (toInsert.length === 0) {
      res.status(409).json({
        error: 'Toàn bộ câu hỏi vừa gửi đều đã tồn tại trong ngân hàng câu hỏi (không cho phép trùng lặp).',
      });
      return;
    }

    const maxOrderRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) as max_order FROM lesson_questions WHERE lesson_id = ?')
      .get(lessonId) as unknown as { max_order: number };
    let nextOrder = Number(maxOrderRow?.max_order ?? 0) + 1;

    db.exec('BEGIN');
    try {
      const insertQ = db.prepare(`
        INSERT INTO lesson_questions (id, lesson_id, question_text, options_json, correct_index, explanation, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const q of toInsert) {
        insertQ.run(
          `${lessonId}-q-${crypto.randomUUID().slice(0, 8)}`,
          lessonId,
          q.questionText,
          JSON.stringify(q.options),
          q.correctIndex,
          q.explanation,
          nextOrder
        );
        nextOrder += 1;
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      const errMsg = err instanceof Error ? err.message : '';
      if (errMsg.includes('UNIQUE constraint failed')) {
        res.status(409).json({ error: 'Phát hiện câu hỏi trùng lặp trong cơ sở dữ liệu.' });
        return;
      }
      throw err;
    }

    logAuthEvent({
      eventType: 'LESSON_QUESTIONS_ADDED',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: user.role,
      outcome: 'SUCCESS',
      reason: `Thêm ${toInsert.length} câu hỏi mới (bỏ qua ${skippedCount} câu trùng) vào bài "${lesson.title}".`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });

    const updatedRows = db
      .prepare('SELECT * FROM lesson_questions WHERE lesson_id = ? ORDER BY sort_order ASC')
      .all(lessonId) as unknown as LessonQuestionRow[];

    const questions = updatedRows.map((q) => {
      let options: string[] = [];
      try {
        const parsed = JSON.parse(q.options_json);
        if (Array.isArray(parsed)) options = parsed.map(String);
      } catch {
        options = [];
      }
      return {
        id: q.id,
        lessonId: q.lesson_id,
        questionText: q.question_text,
        options,
        correctIndex: q.correct_index,
        explanation: q.explanation,
        sortOrder: q.sort_order,
      };
    });

    res.status(201).json({
      addedCount: toInsert.length,
      skippedCount,
      questions,
    });
  });

  app.delete('/api/lessons/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const lessonId = req.params.id;
    const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId) as unknown as LessonRow | undefined;

    if (!lesson) {
      res.status(404).json({ error: 'Không tìm thấy bài học.' });
      return;
    }

    if (lesson.is_system === 1) {
      res.status(400).json({ error: 'Không thể xóa bài học chuẩn thuộc kho chương trình TriThức Quest.' });
      return;
    }

    if (user.role !== 'OWNER' && lesson.creator_id !== user.id) {
      res.status(403).json({ error: 'Bạn không có quyền xóa bài học của giảng viên khác.' });
      return;
    }

    db.prepare('DELETE FROM lessons WHERE id = ?').run(lesson.id);
    logAuthEvent({
      eventType: 'LESSON_DELETED',
      actorUserId: user.id,
      actorEmail: user.username,
      targetRole: user.role,
      outcome: 'SUCCESS',
      reason: `Xóa bài học "${lesson.title}" (${lesson.subject}).`,
      ipAddress: getClientIp(req),
      userAgent: getUserAgent(req),
    });

    res.json({ ok: true });
  });

  app.post('/api/lessons/:id/attempt', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const lessonId = req.params.id;
    const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId) as unknown as LessonRow | undefined;

    if (!lesson) {
      res.status(404).json({ error: 'Không tìm thấy bài học.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const gameModeRaw = typeof body?.gameMode === 'string' ? body.gameMode.trim().toUpperCase() : '';
    if (!VALID_GAME_MODES.has(gameModeRaw as GameMode)) {
      res.status(400).json({ error: 'Chế độ chơi không hợp lệ.' });
      return;
    }
    const gameMode = gameModeRaw as GameMode;

    const questionRows = db
      .prepare('SELECT id, correct_index FROM lesson_questions WHERE lesson_id = ? ORDER BY sort_order ASC')
      .all(lessonId) as unknown as Array<{ id: string; correct_index: number }>;

    if (questionRows.length === 0) {
      res.status(400).json({ error: 'Bài học chưa có câu hỏi nào.' });
      return;
    }

    const questionRowMap = new Map<string, number>();
    questionRows.forEach((q) => {
      questionRowMap.set(q.id, q.correct_index);
    });

    const rawAnswers = Array.isArray(body?.answers) ? body.answers : [];
    const answerByQuestionId = new Map<string, number>();
    for (const item of rawAnswers) {
      if (item && typeof item === 'object') {
        const qId = typeof (item as Record<string, unknown>).questionId === 'string'
          ? ((item as Record<string, unknown>).questionId as string)
          : '';
        const selected = Number((item as Record<string, unknown>).selectedIndex);
        if (qId && questionRowMap.has(qId) && Number.isInteger(selected)) {
          answerByQuestionId.set(qId, selected);
        }
      }
    }

    let serverCorrectCount = 0;
    answerByQuestionId.forEach((selected, qId) => {
      if (questionRowMap.get(qId) === selected) {
        serverCorrectCount += 1;
      }
    });

    const effectiveTotalQuestions =
      answerByQuestionId.size > 0 ? answerByQuestionId.size : questionRows.length;

    const rawScore = Number(body?.score ?? 0);
    const score = Number.isFinite(rawScore) ? Math.min(1000000, Math.max(0, Math.round(rawScore))) : 0;
    const rawStreak = Number(body?.maxStreak ?? 0);
    const maxStreak = Number.isFinite(rawStreak)
      ? Math.min(effectiveTotalQuestions, Math.max(0, Math.round(rawStreak)))
      : 0;

    const attemptId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO lesson_attempts (
        id, lesson_id, user_id, game_mode, score, correct_count, total_questions, max_streak, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      attemptId,
      lessonId,
      user.id,
      gameMode,
      score,
      serverCorrectCount,
      effectiveTotalQuestions,
      maxStreak,
      nowIso
    );

    const baseCoins =
      serverCorrectCount > 0 || score > 0
        ? serverCorrectCount * 5 + 10 + (serverCorrectCount === effectiveTotalQuestions ? 15 : 0)
        : 0;

    const payout =
      baseCoins > 0
        ? awardUserCoins({
            userId: user.id,
            baseCoins,
            source: `QUIZ_${gameMode}`,
            description: `Hoàn thành bài "${lesson.title}" (${serverCorrectCount}/${effectiveTotalQuestions} câu đúng)`,
          })
        : { finalCoins: 0, doubled: false, coinsBalance: user.coins };

    const createdAttempt = db
      .prepare('SELECT * FROM lesson_attempts WHERE id = ?')
      .get(attemptId) as unknown as LessonAttemptRow;

    res.status(201).json({
      attempt: {
        id: createdAttempt.id,
        lessonId: createdAttempt.lesson_id,
        gameMode: createdAttempt.game_mode,
        score: createdAttempt.score,
        correctCount: createdAttempt.correct_count,
        totalQuestions: createdAttempt.total_questions,
        maxStreak: createdAttempt.max_streak,
        createdAt: createdAttempt.created_at,
      },
      leaderboard: fetchLessonLeaderboard(lessonId),
      coinsEarned: payout.finalCoins,
      doubledByBooster: payout.doubled,
      coinsBalance: payout.coinsBalance,
    });
  });

  app.get('/api/lessons-stats', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const myRows = db
      .prepare(`
        SELECT a.*, l.title as lesson_title, l.subject as lesson_subject
        FROM lesson_attempts a
        JOIN lessons l ON a.lesson_id = l.id
        WHERE a.user_id = ?
        ORDER BY a.created_at DESC
        LIMIT 20
      `)
      .all(user.id) as unknown as Array<LessonAttemptRow & { lesson_title: string; lesson_subject: string }>;

    const myAttempts = myRows.map((row) => ({
      id: row.id,
      lessonId: row.lesson_id,
      lessonTitle: row.lesson_title,
      lessonSubject: row.lesson_subject,
      gameMode: row.game_mode,
      score: row.score,
      correctCount: row.correct_count,
      totalQuestions: row.total_questions,
      maxStreak: row.max_streak,
      createdAt: row.created_at,
    }));

    let recentStudentAttempts: Array<{
      id: string;
      studentName: string;
      studentUsername: string;
      lessonTitle: string;
      lessonSubject: string;
      gameMode: GameMode;
      score: number;
      correctCount: number;
      totalQuestions: number;
      maxStreak: number;
      createdAt: string;
    }> = [];

    if (user.role === 'OWNER' || user.role === 'TEACHER' || user.role === 'PARENT') {
      const studentRows =
        user.role === 'OWNER'
          ? (db
              .prepare(`
                SELECT
                  a.*,
                  u.full_name as student_name,
                  u.username as student_username,
                  l.title as lesson_title,
                  l.subject as lesson_subject
                FROM lesson_attempts a
                JOIN users u ON a.user_id = u.id
                JOIN lessons l ON a.lesson_id = l.id
                WHERE u.role = 'STUDENT'
                ORDER BY a.created_at DESC
                LIMIT 20
              `)
              .all() as unknown as Array<
              LessonAttemptRow & {
                student_name: string;
                student_username: string;
                lesson_title: string;
                lesson_subject: string;
              }
            >)
          : (db
              .prepare(`
                SELECT
                  a.*,
                  u.full_name as student_name,
                  u.username as student_username,
                  l.title as lesson_title,
                  l.subject as lesson_subject
                FROM lesson_attempts a
                JOIN users u ON a.user_id = u.id
                JOIN lessons l ON a.lesson_id = l.id
                WHERE u.role = 'STUDENT' AND u.invited_by_user_id = ?
                ORDER BY a.created_at DESC
                LIMIT 20
              `)
              .all(user.id) as unknown as Array<
              LessonAttemptRow & {
                student_name: string;
                student_username: string;
                lesson_title: string;
                lesson_subject: string;
              }
            >);

      recentStudentAttempts = studentRows.map((row) => ({
        id: row.id,
        studentName: row.student_name,
        studentUsername: row.student_username,
        lessonTitle: row.lesson_title,
        lessonSubject: row.lesson_subject,
        gameMode: row.game_mode,
        score: row.score,
        correctCount: row.correct_count,
        totalQuestions: row.total_questions,
        maxStreak: row.max_streak,
        createdAt: row.created_at,
      }));
    }

    res.json({ myAttempts, recentStudentAttempts });
  });

  // ============================================================================
  // AI TUTOR (GEMINI SERVER-SIDE) ENDPOINT
  // ============================================================================
  const VALID_TUTOR_MODES = new Set<AiTutorMode>([
    'EXPLAIN',
    'CODING_LAB',
    'ROBOTICS_GUIDE',
    'QUIZ_COACH',
  ]);
  const tutorIpBuckets = new Map<string, { count: number; resetAt: number }>();

  app.post('/api/ai-tutor/chat', async (req, res) => {
    const ipAddress = getClientIp(req);
    const now = Date.now();
    const bucket = tutorIpBuckets.get(ipAddress);
    if (!bucket || bucket.resetAt <= now) {
      tutorIpBuckets.set(ipAddress, { count: 1, resetAt: now + 5 * 60 * 1000 });
    } else if (bucket.count >= 25) {
      res.status(429).json({
        error: 'Bạn đang hỏi Gia sư AI quá nhanh. Vui lòng chờ vài phút rồi thử lại.',
      });
      return;
    } else {
      bucket.count += 1;
    }

    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Dữ liệu gửi tới Gia sư AI không hợp lệ.' });
      return;
    }

    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 60) : 'Coding & Lập trình';
    const gradeLevel = typeof body.gradeLevel === 'string' ? body.gradeLevel.trim().slice(0, 40) : 'ALL';
    const modeRaw = typeof body.mode === 'string' ? body.mode.trim().toUpperCase() : 'EXPLAIN';
    const mode: AiTutorMode = VALID_TUTOR_MODES.has(modeRaw as AiTutorMode)
      ? (modeRaw as AiTutorMode)
      : 'EXPLAIN';
    const codeSnippet = typeof body.codeSnippet === 'string' ? body.codeSnippet.slice(0, 4000) : undefined;

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const cleanedMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (const item of rawMessages.slice(-10)) {
      if (!item || typeof item !== 'object') continue;
      const role = (item as Record<string, unknown>).role === 'assistant' ? 'assistant' : 'user';
      const rawContent = (item as Record<string, unknown>).content;
      const content = typeof rawContent === 'string' ? rawContent.trim().slice(0, 2000) : '';
      if (content) {
        cleanedMessages.push({ role, content });
      }
    }

    if (cleanedMessages.length === 0 || cleanedMessages[cleanedMessages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Vui lòng nhập câu hỏi hoặc đoạn mã bạn muốn Gia sư AI giải thích.' });
      return;
    }

    try {
      const result = await generateAiTutorReply({
        subject,
        gradeLevel,
        mode,
        messages: cleanedMessages,
        codeSnippet,
      });
      res.json(result);
    } catch (err) {
      const statusCode =
        typeof (err as { statusCode?: unknown; status?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const rawMsg = err instanceof Error ? err.message : 'Không thể kết nối Gia sư AI.';

      if (statusCode === 403 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error: 'Khóa GEMINI_API_KEY chưa hợp lệ hoặc chưa có quyền truy cập. Vui lòng kiểm tra trong mục Settings > Secrets.',
        });
        return;
      }
      if (statusCode === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Gia sư AI đang quá tải giới hạn lượt gọi. Vui lòng thử lại sau giây lát.',
        });
        return;
      }
      if (statusCode === 503 || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand')) {
        res.status(503).json({
          error: 'Máy chủ Gia sư AI đang có lượng truy cập cao tạm thời. Vui lòng thử gửi lại sau vài giây.',
        });
        return;
      }

      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
        error: rawMsg || 'Không thể nhận phản hồi từ Gia sư AI.',
      });
    }
  });

  app.post('/api/ai-tutor/generate-questions', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'OWNER' && user.role !== 'TEACHER') {
      res.status(403).json({ error: 'Chỉ Owner hoặc Giáo viên mới được dùng trình sinh câu hỏi AI.' });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const subject = typeof body?.subject === 'string' ? body.subject.trim().slice(0, 60) : 'Coding & Lập trình';
    const gradeLevel = typeof body?.gradeLevel === 'string' ? body.gradeLevel.trim().slice(0, 40) : 'Tất cả các lớp';
    const topic = typeof body?.topic === 'string' ? body.topic.trim().slice(0, 200) : '';
    const countNum = Number(body?.count ?? 5);
    const draftExisting = Array.isArray(body?.existingQuestions)
      ? body.existingQuestions.map((x) => (typeof x === 'string' ? x : '')).filter(Boolean)
      : [];

    if (topic.length < 3) {
      res.status(400).json({ error: 'Vui lòng nhập chủ đề cụ thể (tối thiểu 3 ký tự) để AI sinh câu hỏi.' });
      return;
    }

    const dbExisting = (
      db.prepare('SELECT question_text FROM lesson_questions').all() as unknown as Array<{ question_text: string }>
    ).map((r) => r.question_text);
    const allExisting = [...dbExisting, ...draftExisting];

    try {
      const result = await generateQuizQuestionsWithAi({
        subject,
        gradeLevel,
        topic,
        count: Number.isFinite(countNum) ? countNum : 5,
        existingQuestions: allExisting,
      });
      res.json(result);
    } catch (err) {
      const statusCode =
        typeof (err as { statusCode?: unknown; status?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const rawMsg = err instanceof Error ? err.message : 'Không thể sinh câu hỏi bằng AI.';

      if (statusCode === 403 || rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error: 'Khóa GEMINI_API_KEY chưa hợp lệ hoặc chưa có quyền truy cập. Vui lòng kiểm tra trong mục Settings > Secrets.',
        });
        return;
      }
      if (statusCode === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'Trình tạo câu hỏi AI đang quá tải giới hạn lượt gọi. Vui lòng thử lại sau giây lát.',
        });
        return;
      }
      if (statusCode === 503 || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand')) {
        res.status(503).json({
          error: 'Máy chủ AI đang có lượng truy cập cao tạm thời. Vui lòng thử nhấn tạo lại sau vài giây hoặc dùng chế độ Nhập thủ công / Nhập hàng loạt.',
        });
        return;
      }

      res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({ error: rawMsg });
    }
  });

  app.get('/api/arena/rooms', (_req, res) => {
    res.json({ rooms: listPublicArenaRooms() });
  });

  // ============================================================================
  // COIN ECONOMY, MINI-GAME REWARDS & STOREFRONT ENDPOINTS
  // ============================================================================
  function buildWalletSnapshot(userId: string) {
    const freshUser = findUserById(userId)!;
    const invRows = db
      .prepare('SELECT item_id, quantity, armed, acquired_at FROM user_inventory WHERE user_id = ? AND quantity > 0')
      .all(userId) as unknown as Array<Pick<UserInventoryRow, 'item_id' | 'quantity' | 'armed' | 'acquired_at'>>;
    const txRows = db
      .prepare('SELECT id, amount, tx_type, source, description, created_at FROM coin_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 25')
      .all(userId) as unknown as Array<Omit<CoinTransactionRow, 'user_id'>>;

    return {
      user: toSafeUser(freshUser),
      coins: freshUser.coins,
      inventory: invRows.map((row) => ({
        itemId: row.item_id,
        quantity: row.quantity,
        armed: row.armed === 1,
        acquiredAt: row.acquired_at,
      })),
      transactions: txRows.map((tx) => ({
        id: tx.id,
        amount: tx.amount,
        txType: tx.tx_type,
        source: tx.source,
        description: tx.description,
        createdAt: tx.created_at,
      })),
    };
  }

  function awardUserCoins(params: {
    userId: string;
    baseCoins: number;
    source: string;
    description: string;
    txType?: 'EARN' | 'BONUS';
  }): { finalCoins: number; doubled: boolean; coinsBalance: number } {
    const safeBase = Math.max(0, Math.round(params.baseCoins));
    if (safeBase === 0) {
      const current = findUserById(params.userId)!;
      return { finalCoins: 0, doubled: false, coinsBalance: current.coins };
    }

    let finalCoins = safeBase;
    let doubled = false;
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      const armedBooster = db
        .prepare("SELECT id, quantity FROM user_inventory WHERE user_id = ? AND item_id = 'boost_double_coins' AND armed = 1 AND quantity > 0")
        .get(params.userId) as { id: string; quantity: number } | undefined;

      if (armedBooster) {
        finalCoins = safeBase * 2;
        doubled = true;
        const nextQty = armedBooster.quantity - 1;
        if (nextQty <= 0) {
          db.prepare('DELETE FROM user_inventory WHERE id = ?').run(armedBooster.id);
        } else {
          db.prepare('UPDATE user_inventory SET quantity = ?, armed = 0 WHERE id = ?').run(
            nextQty,
            armedBooster.id
          );
        }
      }

      db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(finalCoins, params.userId);
      const txDesc = doubled ? `${params.description} (x2 Thẻ Nhân Đôi Xu)` : params.description;
      db.prepare(`
        INSERT INTO coin_transactions (id, user_id, amount, tx_type, source, description, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        crypto.randomUUID(),
        params.userId,
        finalCoins,
        params.txType ?? 'EARN',
        params.source,
        txDesc,
        nowIso
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const updatedUser = findUserById(params.userId)!;
    return { finalCoins, doubled, coinsBalance: updatedUser.coins };
  }

  app.get('/api/shop/items', (_req, res) => {
    res.json({ items: SHOP_CATALOG });
  });

  app.get('/api/wallet', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(buildWalletSnapshot(req.authUser!.id));
  });

  app.post('/api/shop/buy', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
    const item = findShopItemById(itemId);

    if (!item) {
      res.status(404).json({ error: 'Không tìm thấy vật phẩm trong cửa hàng EDU LMT.' });
      return;
    }

    if (item.isDefaultUnlocked || item.price === 0) {
      res.status(400).json({ error: 'Vật phẩm này đã được mở khóa miễn phí mặc định.' });
      return;
    }

    const nowIso = new Date().toISOString();
    let openedChestCoins: number | null = null;

    db.exec('BEGIN');
    try {
      const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as unknown as UserRow;
      if (fresh.coins < item.price) {
        db.exec('ROLLBACK');
        res.status(400).json({
          error: `Bạn cần ${item.price} Xu để mua "${item.name}" (hiện có ${fresh.coins} Xu).`,
        });
        return;
      }

      const existingInv = db
        .prepare('SELECT * FROM user_inventory WHERE user_id = ? AND item_id = ?')
        .get(user.id, item.id) as unknown as UserInventoryRow | undefined;

      if (!item.consumable && existingInv && existingInv.quantity > 0) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: `Bạn đã sở hữu "${item.name}" trong kho đồ rồi.` });
        return;
      }

      db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(item.price, user.id);
      db.prepare(`
        INSERT INTO coin_transactions (id, user_id, amount, tx_type, source, description, created_at)
        VALUES (?, ?, ?, 'SPEND', 'SHOP_BUY', ?, ?)
      `).run(crypto.randomUUID(), user.id, -item.price, `Mua vật phẩm "${item.name}"`, nowIso);

      if (item.id === 'boost_fortune_chest') {
        const chestOptions = [35, 55, 75, 95, 120, 160];
        const rolled = chestOptions[crypto.randomInt(0, chestOptions.length)];
        openedChestCoins = rolled;
        db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(rolled, user.id);
        db.prepare(`
          INSERT INTO coin_transactions (id, user_id, amount, tx_type, source, description, created_at)
          VALUES (?, ?, ?, 'BONUS', 'FORTUNE_CHEST', ?, ?)
        `).run(
          crypto.randomUUID(),
          user.id,
          rolled,
          `Mở Rương Kho Báu Bí Ẩn EDU nhận +${rolled} Xu`,
          nowIso
        );
      } else if (existingInv) {
        db.prepare('UPDATE user_inventory SET quantity = quantity + 1, acquired_at = ? WHERE id = ?').run(
          nowIso,
          existingInv.id
        );
      } else {
        db.prepare(`
          INSERT INTO user_inventory (id, user_id, item_id, quantity, armed, acquired_at)
          VALUES (?, ?, ?, 1, 0, ?)
        `).run(crypto.randomUUID(), user.id, item.id, nowIso);
      }

      // Auto-equip newly bought cosmetics (Themes, Frames, Titles, Mascots) for instant satisfaction
      if (item.category === 'THEME') {
        db.prepare('UPDATE users SET active_theme_id = ? WHERE id = ?').run(item.id, user.id);
      } else if (item.category === 'FRAME') {
        db.prepare('UPDATE users SET active_frame_id = ? WHERE id = ?').run(item.id, user.id);
      } else if (item.category === 'TITLE') {
        db.prepare('UPDATE users SET active_title_id = ? WHERE id = ?').run(item.id, user.id);
      } else if (item.category === 'MASCOT') {
        db.prepare('UPDATE users SET active_mascot_id = ? WHERE id = ?').run(item.id, user.id);
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const message =
      openedChestCoins !== null
        ? `Chúc mừng! Mở Rương Kho Báu Bí Ẩn EDU nhận được +${openedChestCoins} Xu!`
        : `Đã mua thành công "${item.name}"!`;

    res.status(201).json({
      message,
      openedChestCoins,
      ...buildWalletSnapshot(user.id),
    });
  });

  app.post('/api/shop/equip', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId.trim() : '';
    const equipFlag = req.body?.equip !== false;
    const item = findShopItemById(itemId);

    if (!item) {
      res.status(404).json({ error: 'Vật phẩm không tồn tại.' });
      return;
    }

    if (!item.isDefaultUnlocked) {
      const owned = db
        .prepare('SELECT * FROM user_inventory WHERE user_id = ? AND item_id = ? AND quantity > 0')
        .get(user.id, item.id) as unknown as UserInventoryRow | undefined;

      if (!owned) {
        res.status(403).json({ error: `Bạn chưa sở hữu "${item.name}".` });
        return;
      }

      if (item.id === 'boost_double_coins') {
        db.prepare('UPDATE user_inventory SET armed = ? WHERE id = ?').run(equipFlag ? 1 : 0, owned.id);
        res.json({
          message: equipFlag
            ? 'Đã kích hoạt Thẻ Nhân Đôi Xu (x2) cho lượt học hoặc chơi game kế tiếp!'
            : 'Đã tạm tắt Thẻ Nhân Đôi Xu.',
          ...buildWalletSnapshot(user.id),
        });
        return;
      }
    }

    if (item.category === 'THEME') {
      db.prepare('UPDATE users SET active_theme_id = ? WHERE id = ?').run(item.id, user.id);
    } else if (item.category === 'FRAME') {
      db.prepare('UPDATE users SET active_frame_id = ? WHERE id = ?').run(equipFlag ? item.id : null, user.id);
    } else if (item.category === 'TITLE') {
      db.prepare('UPDATE users SET active_title_id = ? WHERE id = ?').run(equipFlag ? item.id : null, user.id);
    } else if (item.category === 'MASCOT') {
      db.prepare('UPDATE users SET active_mascot_id = ? WHERE id = ?').run(equipFlag ? item.id : null, user.id);
    }

    res.json({
      message: equipFlag ? `Đã trang bị "${item.name}".` : `Đã gỡ trang bị "${item.name}".`,
      ...buildWalletSnapshot(user.id),
    });
  });

  const gameRewardCooldown = new Map<string, { lastAt: number; count: number; resetAt: number }>();
  const VALID_MINI_GAMES = new Set(['GOMOKU', 'MEMORY_MATCH', 'PUZZLE_2048', 'REFLEX_DROP']);

  app.post('/api/games/reward', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const now = Date.now();
    const bucket = gameRewardCooldown.get(user.id);
    if (!bucket || bucket.resetAt <= now) {
      gameRewardCooldown.set(user.id, { lastAt: now, count: 1, resetAt: now + 10 * 60 * 1000 });
    } else {
      if (now - bucket.lastAt < 4000) {
        res.status(429).json({ error: 'Vui lòng hoàn thành trọn vẹn ván chơi trước khi nhận thưởng Xu tiếp theo.' });
        return;
      }
      if (bucket.count >= 25) {
        res.status(429).json({ error: 'Bạn đã đạt giới hạn nhận thưởng mini-game trong 10 phút qua.' });
        return;
      }
      bucket.lastAt = now;
      bucket.count += 1;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const gameId = typeof body?.gameId === 'string' ? body.gameId.trim().toUpperCase() : '';
    const outcome = typeof body?.outcome === 'string' ? body.outcome.trim().toUpperCase() : 'COMPLETE';
    const rawScore = Number(body?.score ?? 0);
    const score = Number.isFinite(rawScore) ? Math.min(200000, Math.max(0, Math.round(rawScore))) : 0;
    const difficulty = typeof body?.difficulty === 'string' ? body.difficulty.trim().toUpperCase() : 'NORMAL';

    if (!VALID_MINI_GAMES.has(gameId)) {
      res.status(400).json({ error: 'Mã trò chơi không hợp lệ.' });
      return;
    }

    let baseCoins = 8;
    let gameLabel = 'Trò chơi EDU LMT';

    if (gameId === 'GOMOKU') {
      gameLabel = 'Cờ Caro Trí Tuệ 15x15';
      if (outcome === 'WIN') {
        baseCoins = difficulty === 'HARD' ? 45 : 35;
      } else if (outcome === 'DRAW') {
        baseCoins = 16;
      } else {
        baseCoins = 8;
      }
    } else if (gameId === 'MEMORY_MATCH') {
      gameLabel = 'Lật Thẻ Nhớ STEM';
      baseCoins = outcome === 'WIN' ? Math.min(45, 22 + Math.floor(score / 40)) : 8;
    } else if (gameId === 'PUZZLE_2048') {
      gameLabel = '2048 Học Viện Số';
      if (outcome === 'WIN') {
        baseCoins = 60;
      } else {
        baseCoins = Math.min(48, Math.max(8, Math.floor(score / 120)));
      }
    } else if (gameId === 'REFLEX_DROP') {
      gameLabel = 'Thợ Săn Công Thức';
      baseCoins = Math.min(45, Math.max(8, Math.floor(score / 35)));
    }

    const payout = awardUserCoins({
      userId: user.id,
      baseCoins,
      source: `GAME_${gameId}`,
      description: `Thưởng ${gameLabel} (Điểm: ${score.toLocaleString('vi-VN')})`,
    });

    db.prepare(`
      INSERT INTO game_scores (id, user_id, game_id, outcome, score, coins_earned, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), user.id, gameId, outcome, score, payout.finalCoins, new Date().toISOString());

    res.status(201).json({
      coinsEarned: payout.finalCoins,
      doubledByBooster: payout.doubled,
      ...buildWalletSnapshot(user.id),
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Không tìm thấy đường dẫn API.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Máy chủ gặp sự cố khi xử lý yêu cầu. Vui lòng thử lại.',
      });
    }
  });

  const distCandidates = [
    path.resolve(import.meta.dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  const distDir =
    distCandidates.find((candidate) => fs.existsSync(path.join(candidate, 'index.html'))) ??
    distCandidates[0];
  const distIndexFile = path.join(distDir, 'index.html');
  const isDevCommand =
    process.env.npm_lifecycle_event === 'dev' ||
    process.env.NODE_ENV === 'development';

  const mountStaticDist = (): boolean => {
    if (!fs.existsSync(distIndexFile)) {
      return false;
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexFile);
    });
    return true;
  };

  const mountViteDev = async (): Promise<void> => {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  };

  if (process.env.NODE_ENV === 'production' || (!isDevCommand && fs.existsSync(distIndexFile))) {
    if (!mountStaticDist()) {
      try {
        await mountViteDev();
      } catch {
        app.get('*', (_req, res) => {
          res.status(503).send('Bản dựng chưa sẵn sàng. Hãy chạy "npm run build" trước khi khởi động.');
        });
      }
    }
  } else {
    try {
      await mountViteDev();
    } catch (viteErr) {
      if (!mountStaticDist()) {
        throw viteErr;
      }
    }
  }

  const PORT = resolveServerPort();
  const httpServer = http.createServer(app);
  setupArenaWebSocket(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`TriThức Quest server + WebSocket arena listening on http://0.0.0.0:${PORT}`);
  });
}

function resolveServerPort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice(7));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  if (Number.isInteger(envPort) && envPort > 0) {
    // Inside AI Studio IDE container, nginx already occupies NGINX_PORT and proxies to DEFAULT_APP_PORT
    if (Number.isInteger(nginxPort) && nginxPort > 0 && envPort === nginxPort) {
      return defaultPort;
    }
    return envPort;
  }

  return defaultPort;
}

startServer().catch((err) => {
  console.error('Failed to start TriThức Quest server:', err);
  process.exit(1);
});
