export type UserRole = 'OWNER' | 'TEACHER' | 'PARENT' | 'STUDENT';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';
export type LogOutcome = 'SUCCESS' | 'FAILED' | 'BLOCKED';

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

export interface InviteItem {
  id: string;
  code: string;
  label: string;
  creator_id: string;
  creator_role: UserRole;
  creator_name?: string;
  creator_email?: string;
  target_email: string | null;
  max_uses: number;
  uses_count: number;
  is_active: number;
  expires_at: string | null;
  created_at: string;
}

export interface AuthLogItem {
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

export interface InviterSummary {
  fullName: string;
  username: string;
  role: UserRole;
}

export interface ActiveLockItem {
  rate_key: string;
  attempts: number;
  locked_until: number;
}

export interface AdminOverviewData {
  stats: {
    totalUsers: number;
    countsByRole: Record<UserRole, number>;
    blockedEventsCount: number;
    activeLockoutsCount: number;
  };
  users: SafeUser[];
  logs: AuthLogItem[];
  activeLocks: ActiveLockItem[];
}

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

export interface QuestionInputDraft {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface PublicArenaRoomSummary {
  id: string;
  lessonId: string;
  lessonTitle: string;
  subject: string;
  gradeLevel: string;
  gameMode: GameMode;
  status: 'WAITING' | 'ACTIVE' | 'FINISHED';
  playerCount: number;
  humanCount: number;
  waitingSeconds: number;
  hostName: string;
}

export interface ArenaPlayerSnapshot {
  id: string;
  name: string;
  roleLabel: string;
  isBot: boolean;
  connected: boolean;
  score: number;
  hp: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  answeredCurrentRound: boolean;
  lastSelectedIndex: number | null;
  lastAnswerCorrect: boolean | null;
  lastEventNote: string | null;
  isSelf: boolean;
}

export interface OnlineArenaRoomSnapshot {
  id: string;
  lessonId: string;
  lessonTitle: string;
  subject: string;
  gradeLevel: string;
  gameMode: GameMode;
  status: 'WAITING' | 'ACTIVE' | 'FINISHED';
  isBotMatch: boolean;
  waitingSeconds: number;
  questionTimeLeft: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  roundResolved: boolean;
  currentQuestion: {
    id: string;
    questionText: string;
    options: string[];
    correctIndex: number | null;
    explanation: string | null;
  } | null;
  players: ArenaPlayerSnapshot[];
}

export interface LessonSummary {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string;
  description: string;
  creatorId: string | null;
  creatorName: string;
  creatorRole: UserRole | null;
  isSystem: boolean;
  questionCount: number;
  attemptCount: number;
  topScore: number;
  createdAt: string;
}

export interface LessonQuestion {
  id: string;
  lessonId: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sortOrder: number;
}

export interface LeaderboardEntry {
  id: string;
  userId: string;
  fullName: string;
  username: string;
  role: UserRole;
  gameMode: GameMode;
  score: number;
  correctCount: number;
  totalQuestions: number;
  maxStreak: number;
  createdAt: string;
}

export interface LessonDetailData {
  lesson: Omit<LessonSummary, 'attemptCount' | 'topScore'>;
  questions: LessonQuestion[];
  leaderboard: LeaderboardEntry[];
}

export interface LessonAttemptSummary {
  id: string;
  lessonId: string;
  lessonTitle?: string;
  lessonSubject?: string;
  gameMode: GameMode;
  score: number;
  correctCount: number;
  totalQuestions: number;
  maxStreak: number;
  createdAt: string;
}

export interface StudentAttemptFeedItem {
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
}

export interface CreateLessonPayload {
  title: string;
  subject: string;
  gradeLevel: string;
  description: string;
  questions: QuestionInputDraft[];
}

export type AiTutorMode = 'EXPLAIN' | 'CODING_LAB' | 'ROBOTICS_GUIDE' | 'QUIZ_COACH';

export interface AiTutorMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiTutorResponse {
  reply: string;
  model: string;
}

export type ShopItemCategory = 'THEME' | 'FRAME' | 'TITLE' | 'MASCOT' | 'BOOSTER';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopItemCategory;
  price: number;
  rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
  description: string;
  effectLabel: string;
  isDefaultUnlocked?: boolean;
  consumable?: boolean;
  imageUrl?: string;
}

export interface InventoryItem {
  itemId: string;
  quantity: number;
  armed: boolean;
  acquiredAt: string;
}

export interface CoinTransaction {
  id: string;
  amount: number;
  txType: 'EARN' | 'SPEND' | 'BONUS';
  source: string;
  description: string;
  createdAt: string;
}

export interface WalletSnapshot {
  user: SafeUser;
  coins: number;
  inventory: InventoryItem[];
  transactions: CoinTransaction[];
}

export type MiniGameId = 'GOMOKU' | 'MEMORY_MATCH' | 'PUZZLE_2048' | 'REFLEX_DROP';



