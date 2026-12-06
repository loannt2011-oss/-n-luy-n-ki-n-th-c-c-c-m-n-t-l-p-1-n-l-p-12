import type {
  AdminOverviewData,
  AiTutorMessage,
  AiTutorMode,
  AiTutorResponse,
  AuthLogItem,
  CreateLessonPayload,
  GameMode,
  InviteItem,
  InviterSummary,
  LeaderboardEntry,
  LessonAttemptSummary,
  LessonDetailData,
  LessonQuestion,
  LessonSummary,
  MiniGameId,
  PublicArenaRoomSummary,
  QuestionInputDraft,
  SafeUser,
  ShopItem,
  StudentAttemptFeedItem,
  UserRole,
  UserStatus,
  WalletSnapshot,
} from '../types';

export class ApiError extends Error {
  status: number;
  remainingAttempts?: number;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    extra?: { remainingAttempts?: number; retryAfterSeconds?: number }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.remainingAttempts = extra?.remainingAttempts;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    let fallbackMessage = 'Đã xảy ra lỗi khi kết nối máy chủ.';
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      fallbackMessage = 'Máy chủ đang khởi động lại, vui lòng thử lại sau vài giây.';
    } else if (response.status === 403) {
      fallbackMessage = 'Yêu cầu chưa được phép (HTTP 403). Vui lòng tải lại trang và thử lại.';
    }
    const message =
      typeof data.error === 'string' && data.error.length > 0
        ? data.error
        : fallbackMessage;
    throw new ApiError(message, response.status, {
      remainingAttempts: typeof data.remainingAttempts === 'number' ? data.remainingAttempts : undefined,
      retryAfterSeconds: typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
    });
  }

  return data as T;
}

export interface AuthResponse {
  token: string;
  expiresAt: number;
  user: SafeUser;
}

export function registerAccount(payload: {
  fullName: string;
  username: string;
  password: string;
  role: UserRole;
  verificationCode?: string;
  inviteCode?: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export function loginAccount(payload: { identifier: string; password: string }): Promise<AuthResponse> {
  return request<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export function logoutAccount(token: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    token,
  });
}

export function fetchCurrentSession(token: string): Promise<{
  user: SafeUser;
  inviter: InviterSummary | null;
  recentLogs: AuthLogItem[];
}> {
  return request('/api/auth/me', { token });
}

export function updateProfileName(token: string, fullName: string): Promise<{ user: SafeUser }> {
  return request('/api/users/me', {
    method: 'PATCH',
    token,
    body: { fullName },
  });
}

export function attemptRoleEscalationGuardCheck(token: string, role: UserRole): Promise<never> {
  return request('/api/users/role', {
    method: 'POST',
    token,
    body: { role },
  });
}

export function fetchInvites(token: string): Promise<{ invites: InviteItem[]; students: SafeUser[] }> {
  return request('/api/invites', { token });
}

export function createInvite(
  token: string,
  payload: { label: string; targetUsername?: string; maxUses: number; expiresDays: number }
): Promise<{ invite: InviteItem }> {
  return request('/api/invites', {
    method: 'POST',
    token,
    body: payload,
  });
}

export function revokeInvite(token: string, inviteId: string): Promise<{ ok: boolean }> {
  return request(`/api/invites/${encodeURIComponent(inviteId)}`, {
    method: 'DELETE',
    token,
  });
}

export function fetchAdminOverview(token: string): Promise<AdminOverviewData> {
  return request('/api/admin/overview', { token });
}

export function updateUserStatus(
  token: string,
  userId: string,
  status: UserStatus
): Promise<{ user: SafeUser }> {
  return request(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    token,
    body: { status },
  });
}

export function fetchLessons(params?: {
  subject?: string;
  gradeLevel?: string;
  q?: string;
}): Promise<{ lessons: LessonSummary[] }> {
  const searchParams = new URLSearchParams();
  if (params?.subject && params.subject !== 'ALL') {
    searchParams.set('subject', params.subject);
  }
  if (params?.gradeLevel && params.gradeLevel !== 'ALL') {
    searchParams.set('gradeLevel', params.gradeLevel);
  }
  if (params?.q && params.q.trim()) {
    searchParams.set('q', params.q.trim());
  }
  const qs = searchParams.toString();
  return request(`/api/lessons${qs ? `?${qs}` : ''}`);
}

export function fetchLessonDetail(lessonId: string): Promise<LessonDetailData> {
  return request(`/api/lessons/${encodeURIComponent(lessonId)}`);
}

export function createLesson(token: string, payload: CreateLessonPayload): Promise<{ lesson: LessonSummary }> {
  return request('/api/lessons', {
    method: 'POST',
    token,
    body: payload,
  });
}

export function deleteLesson(token: string, lessonId: string): Promise<{ ok: boolean }> {
  return request(`/api/lessons/${encodeURIComponent(lessonId)}`, {
    method: 'DELETE',
    token,
  });
}

export function submitLessonAttempt(
  token: string,
  lessonId: string,
  payload: {
    gameMode: GameMode;
    score: number;
    maxStreak: number;
    answers: Array<{ questionId: string; selectedIndex: number }>;
  }
): Promise<{
  attempt: LessonAttemptSummary;
  leaderboard: LeaderboardEntry[];
  coinsEarned?: number;
  doubledByBooster?: boolean;
  coinsBalance?: number;
}> {
  return request(`/api/lessons/${encodeURIComponent(lessonId)}/attempt`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export function fetchLessonStats(token: string): Promise<{
  myAttempts: LessonAttemptSummary[];
  recentStudentAttempts: StudentAttemptFeedItem[];
}> {
  return request('/api/lessons-stats', { token });
}

export function askAiTutor(payload: {
  subject: string;
  gradeLevel: string;
  mode: AiTutorMode;
  messages: AiTutorMessage[];
  codeSnippet?: string;
}): Promise<AiTutorResponse> {
  return request<AiTutorResponse>('/api/ai-tutor/chat', {
    method: 'POST',
    body: payload,
  });
}

export function addQuestionsToLesson(
  token: string,
  lessonId: string,
  payload: { questions: QuestionInputDraft[]; skipDuplicates?: boolean }
): Promise<{ addedCount: number; skippedCount: number; questions: LessonQuestion[] }> {
  return request(`/api/lessons/${encodeURIComponent(lessonId)}/questions`, {
    method: 'POST',
    token,
    body: payload,
  });
}

export function generateQuestionsWithAi(
  token: string,
  payload: {
    subject: string;
    gradeLevel: string;
    topic: string;
    count: number;
    existingQuestions?: string[];
  }
): Promise<{ questions: QuestionInputDraft[]; skippedDuplicates: number; model: string }> {
  return request('/api/ai-tutor/generate-questions', {
    method: 'POST',
    token,
    body: payload,
  });
}

export function fetchArenaRooms(): Promise<{ rooms: PublicArenaRoomSummary[] }> {
  return request('/api/arena/rooms');
}

export function fetchShopItems(): Promise<{ items: ShopItem[] }> {
  return request('/api/shop/items');
}

export function fetchWallet(token: string): Promise<WalletSnapshot> {
  return request('/api/wallet', { token });
}

export function buyShopItem(
  token: string,
  itemId: string
): Promise<WalletSnapshot & { message: string; openedChestCoins: number | null }> {
  return request('/api/shop/buy', {
    method: 'POST',
    token,
    body: { itemId },
  });
}

export function equipShopItem(
  token: string,
  itemId: string,
  equip = true
): Promise<WalletSnapshot & { message: string }> {
  return request('/api/shop/equip', {
    method: 'POST',
    token,
    body: { itemId, equip },
  });
}

export function claimMiniGameReward(
  token: string,
  payload: {
    gameId: MiniGameId;
    outcome: 'WIN' | 'DRAW' | 'COMPLETE';
    score: number;
    difficulty?: string;
  }
): Promise<WalletSnapshot & { coinsEarned: number; doubledByBooster: boolean }> {
  return request('/api/games/reward', {
    method: 'POST',
    token,
    body: payload,
  });
}



