import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type UserRole = 'OWNER' | 'TEACHER' | 'PARENT' | 'STUDENT';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';
export type LogOutcome = 'SUCCESS' | 'FAILED' | 'BLOCKED';
export type GameMode =
  | 'WAYGROUND'
  | 'BLOOKET_GOLD'
  | 'TOWER_STUDY'
  | 'BATTLE_ROYALE'
  | 'CRYPTO_HACK'
  | 'SPEED_RUSH'
  | 'CAFE_BLITZ'
  | 'TOWER_DEFENSE'
  | 'FISHING_FRENZY'
  | 'FACTORY_TYCOON'
  | 'DECEPTIVE_DINOS'
  | 'MONSTER_BRAWL';

export function normalizeQuestionText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface UserRow {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  password_hash: string;
  role: UserRole;
  is_verified: number;
  verified_by_method: string;
  invited_by_user_id: string | null;
  invite_code_used: string | null;
  status: UserStatus;
  coins: number;
  active_theme_id: string;
  active_frame_id: string | null;
  active_title_id: string | null;
  active_mascot_id: string | null;
  created_at: string;
  last_login_at: string | null;
}

export interface SafeUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  role: UserRole;
  isVerified: boolean;
  verifiedByMethod: string;
  invitedByUserId: string | null;
  inviteCodeUsed: string | null;
  status: UserStatus;
  coins: number;
  activeThemeId: string;
  activeFrameId: string | null;
  activeTitleId: string | null;
  activeMascotId: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface UserInventoryRow {
  id: string;
  user_id: string;
  item_id: string;
  quantity: number;
  armed: number;
  acquired_at: string;
}

export interface CoinTransactionRow {
  id: string;
  user_id: string;
  amount: number;
  tx_type: 'EARN' | 'SPEND' | 'BONUS';
  source: string;
  description: string;
  created_at: string;
}

export interface InviteRow {
  id: string;
  code: string;
  label: string;
  creator_id: string;
  creator_role: UserRole;
  target_email: string | null;
  max_uses: number;
  uses_count: number;
  is_active: number;
  expires_at: string | null;
  created_at: string;
}

export interface AuthLogRow {
  id: number;
  event_type: string;
  actor_user_id: string | null;
  actor_email: string | null;
  target_role: string | null;
  outcome: LogOutcome;
  reason: string;
  ip_address: string;
  user_agent: string;
  created_at: string;
}

export interface RateLimitRow {
  rate_key: string;
  attempts: number;
  window_start: number;
  locked_until: number;
}

export interface LessonRow {
  id: string;
  title: string;
  subject: string;
  grade_level: string;
  description: string;
  creator_id: string | null;
  is_system: number;
  created_at: string;
}

export interface LessonQuestionRow {
  id: string;
  lesson_id: string;
  question_text: string;
  options_json: string;
  correct_index: number;
  explanation: string;
  sort_order: number;
}

export interface LessonAttemptRow {
  id: string;
  lesson_id: string;
  user_id: string;
  game_mode: GameMode;
  score: number;
  correct_count: number;
  total_questions: number;
  max_streak: number;
  created_at: string;
}

function resolveDbPath(): string {
  const envPath = process.env.DB_PATH?.trim();
  if (envPath) {
    const resolvedEnvPath = path.resolve(envPath);
    fs.mkdirSync(path.dirname(resolvedEnvPath), { recursive: true });
    return resolvedEnvPath;
  }

  const primaryPath = path.resolve(import.meta.dirname, '..', 'edulmt.db');
  try {
    fs.accessSync(path.dirname(primaryPath), fs.constants.W_OK);
    if (fs.existsSync(primaryPath)) {
      fs.accessSync(primaryPath, fs.constants.W_OK);
    }
    return primaryPath;
  } catch {
    return path.join(os.tmpdir(), 'trithuc-quest-edulmt.db');
  }
}

const dbPath = resolveDbPath();
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('OWNER', 'TEACHER', 'PARENT', 'STUDENT')),
    is_verified INTEGER NOT NULL DEFAULT 0,
    verified_by_method TEXT NOT NULL,
    invited_by_user_id TEXT,
    invite_code_used TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'SUSPENDED')),
    coins INTEGER NOT NULL DEFAULT 150,
    active_theme_id TEXT NOT NULL DEFAULT 'bg_k12_tieuhoc',
    active_frame_id TEXT,
    active_title_id TEXT,
    active_mascot_id TEXT,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );

  CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL,
    creator_id TEXT NOT NULL,
    creator_role TEXT NOT NULL CHECK(creator_role IN ('OWNER', 'TEACHER', 'PARENT')),
    target_email TEXT,
    max_uses INTEGER NOT NULL DEFAULT 1,
    uses_count INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS rate_limits (
    rate_key TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL DEFAULT 0,
    window_start INTEGER NOT NULL,
    locked_until INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS auth_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    actor_user_id TEXT,
    actor_email TEXT,
    target_role TEXT,
    outcome TEXT NOT NULL CHECK(outcome IN ('SUCCESS', 'FAILED', 'BLOCKED')),
    reason TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    user_agent TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS revoked_tokens (
    jti TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subject TEXT NOT NULL,
    grade_level TEXT NOT NULL,
    description TEXT NOT NULL,
    creator_id TEXT,
    is_system INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS lesson_questions (
    id TEXT PRIMARY KEY,
    lesson_id TEXT NOT NULL,
    question_text TEXT NOT NULL,
    options_json TEXT NOT NULL,
    correct_index INTEGER NOT NULL,
    explanation TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS lesson_attempts (
    id TEXT PRIMARY KEY,
    lesson_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    game_mode TEXT NOT NULL CHECK(game_mode IN ('WAYGROUND', 'BLOOKET_GOLD', 'TOWER_STUDY', 'BATTLE_ROYALE', 'CRYPTO_HACK', 'SPEED_RUSH', 'CAFE_BLITZ', 'TOWER_DEFENSE', 'FISHING_FRENZY', 'FACTORY_TYCOON', 'DECEPTIVE_DINOS', 'MONSTER_BRAWL')),
    score INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    total_questions INTEGER NOT NULL,
    max_streak INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_inventory (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    armed INTEGER NOT NULL DEFAULT 0,
    acquired_at TEXT NOT NULL,
    UNIQUE(user_id, item_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS coin_transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    amount INTEGER NOT NULL,
    tx_type TEXT NOT NULL CHECK(tx_type IN ('EARN', 'SPEND', 'BONUS')),
    source TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS game_scores (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    outcome TEXT NOT NULL,
    score INTEGER NOT NULL,
    coins_earned INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Safely migrate legacy users table if email was NOT NULL or username/wallet columns were missing
const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{
  name: string;
  notnull: number;
}>;
const emailCol = userColumns.find((col) => col.name === 'email');
const usernameCol = userColumns.find((col) => col.name === 'username');

if ((emailCol && emailCol.notnull === 1) || !usernameCol) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN;');
  try {
    db.exec(`
      CREATE TABLE users_migrated (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        email TEXT,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('OWNER', 'TEACHER', 'PARENT', 'STUDENT')),
        is_verified INTEGER NOT NULL DEFAULT 0,
        verified_by_method TEXT NOT NULL,
        invited_by_user_id TEXT,
        invite_code_used TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'SUSPENDED')),
        coins INTEGER NOT NULL DEFAULT 150,
        active_theme_id TEXT NOT NULL DEFAULT 'bg_k12_tieuhoc',
        active_frame_id TEXT,
        active_title_id TEXT,
        active_mascot_id TEXT,
        created_at TEXT NOT NULL,
        last_login_at TEXT
      );
    `);

    db.exec(`
      INSERT INTO users_migrated (
        id, username, full_name, email, password_hash, role, is_verified,
        verified_by_method, invited_by_user_id, invite_code_used, status, created_at, last_login_at
      )
      SELECT
        id, COALESCE(username, email, id), full_name, email, password_hash, role, is_verified,
        verified_by_method, invited_by_user_id, invite_code_used, status, created_at, last_login_at
      FROM users;
    `);

    db.exec('DROP TABLE users;');
    db.exec('ALTER TABLE users_migrated RENAME TO users;');
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

// Safely add wallet/cosmetic columns if users table existed before coin shop update
const refreshedUserCols = new Set(
  (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name)
);
if (!refreshedUserCols.has('coins')) {
  db.exec('ALTER TABLE users ADD COLUMN coins INTEGER NOT NULL DEFAULT 150;');
}
if (!refreshedUserCols.has('active_theme_id')) {
  db.exec("ALTER TABLE users ADD COLUMN active_theme_id TEXT NOT NULL DEFAULT 'bg_k12_tieuhoc';");
}
if (!refreshedUserCols.has('active_frame_id')) {
  db.exec('ALTER TABLE users ADD COLUMN active_frame_id TEXT;');
}
if (!refreshedUserCols.has('active_title_id')) {
  db.exec('ALTER TABLE users ADD COLUMN active_title_id TEXT;');
}
if (!refreshedUserCols.has('active_mascot_id')) {
  db.exec('ALTER TABLE users ADD COLUMN active_mascot_id TEXT;');
}

// Safely migrate lesson_attempts CHECK constraint to support expanded game modes
const attemptsTableMeta = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'lesson_attempts'")
  .get() as unknown as { sql: string } | undefined;

if (attemptsTableMeta && (!attemptsTableMeta.sql.includes("'BATTLE_ROYALE'") || !attemptsTableMeta.sql.includes("'CAFE_BLITZ'"))) {
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN;');
  try {
    db.exec(`
      CREATE TABLE lesson_attempts_migrated (
        id TEXT PRIMARY KEY,
        lesson_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        game_mode TEXT NOT NULL CHECK(game_mode IN ('WAYGROUND', 'BLOOKET_GOLD', 'TOWER_STUDY', 'BATTLE_ROYALE', 'CRYPTO_HACK', 'SPEED_RUSH', 'CAFE_BLITZ', 'TOWER_DEFENSE', 'FISHING_FRENZY', 'FACTORY_TYCOON', 'DECEPTIVE_DINOS', 'MONSTER_BRAWL')),
        score INTEGER NOT NULL,
        correct_count INTEGER NOT NULL,
        total_questions INTEGER NOT NULL,
        max_streak INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);

    db.exec(`
      INSERT INTO lesson_attempts_migrated (
        id, lesson_id, user_id, game_mode, score, correct_count, total_questions, max_streak, created_at
      )
      SELECT
        id, lesson_id, user_id, game_mode, score, correct_count, total_questions, max_streak, created_at
      FROM lesson_attempts;
    `);

    db.exec('DROP TABLE lesson_attempts;');
    db.exec('ALTER TABLE lesson_attempts_migrated RENAME TO lesson_attempts;');
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

// Ensure existing lesson_questions contain zero duplicate question texts before creating unique index
{
  const existingRows = db
    .prepare('SELECT id, question_text FROM lesson_questions ORDER BY rowid ASC')
    .all() as unknown as Array<{ id: string; question_text: string }>;
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  for (const row of existingRows) {
    const norm = normalizeQuestionText(row.question_text);
    const trimLower = row.question_text.trim().toLowerCase();
    if (seen.has(norm) || seen.has(trimLower)) {
      duplicateIds.push(row.id);
    } else {
      seen.add(norm);
      seen.add(trimLower);
    }
  }
  if (duplicateIds.length > 0) {
    const deleteDup = db.prepare('DELETE FROM lesson_questions WHERE id = ?');
    for (const dupId of duplicateIds) {
      deleteDup.run(dupId);
    }
  }
}

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_ci ON users(LOWER(username));
  CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
  CREATE INDEX IF NOT EXISTS idx_invites_creator ON invites(creator_id);
  CREATE INDEX IF NOT EXISTS idx_invites_code ON invites(code);
  CREATE INDEX IF NOT EXISTS idx_auth_logs_created ON auth_logs(created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_auth_logs_outcome ON auth_logs(outcome);
  CREATE INDEX IF NOT EXISTS idx_lessons_subject ON lessons(subject);
  CREATE INDEX IF NOT EXISTS idx_lesson_questions_lesson ON lesson_questions(lesson_id, sort_order);
  CREATE UNIQUE INDEX IF NOT EXISTS idx_lesson_questions_unique_text ON lesson_questions(LOWER(TRIM(question_text)));
  CREATE INDEX IF NOT EXISTS idx_lesson_attempts_lesson ON lesson_attempts(lesson_id, score DESC);
  CREATE INDEX IF NOT EXISTS idx_lesson_attempts_user ON lesson_attempts(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_user_inventory_user ON user_inventory(user_id);
  CREATE INDEX IF NOT EXISTS idx_coin_tx_user ON coin_transactions(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_game_scores_user ON game_scores(user_id, created_at DESC);
`);

export function getExistingNormalizedQuestionSet(): Set<string> {
  const rows = db.prepare('SELECT question_text FROM lesson_questions').all() as unknown as Array<{
    question_text: string;
  }>;
  const set = new Set<string>();
  for (const row of rows) {
    set.add(normalizeQuestionText(row.question_text));
  }
  return set;
}

export function toSafeUser(row: UserRow): SafeUser {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    email: row.email ?? null,
    role: row.role,
    isVerified: row.is_verified === 1,
    verifiedByMethod: row.verified_by_method,
    invitedByUserId: row.invited_by_user_id,
    inviteCodeUsed: row.invite_code_used,
    status: row.status,
    coins: typeof row.coins === 'number' ? row.coins : 150,
    activeThemeId: row.active_theme_id || 'bg_k12_tieuhoc',
    activeFrameId: row.active_frame_id ?? null,
    activeTitleId: row.active_title_id ?? null,
    activeMascotId: row.active_mascot_id ?? null,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export function findUserByIdentifier(identifier: string): UserRow | undefined {
  const normalized = identifier.trim();
  const stmt = db.prepare(
    'SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR (email IS NOT NULL AND LOWER(email) = LOWER(?))'
  );
  return stmt.get(normalized, normalized) as unknown as UserRow | undefined;
}

export function findUserById(id: string): UserRow | undefined {
  const stmt = db.prepare('SELECT * FROM users WHERE id = ?');
  return stmt.get(id) as unknown as UserRow | undefined;
}
