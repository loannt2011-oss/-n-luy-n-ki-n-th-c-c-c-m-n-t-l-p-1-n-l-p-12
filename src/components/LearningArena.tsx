import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Anchor,
  ArrowLeft,
  Award,
  BookOpen,
  Castle,
  CheckCircle2,
  Clock,
  Coffee,
  Coins,
  Factory,
  Fish,
  Flame,
  Gamepad2,
  Gauge,
  Heart,
  KeyRound,
  Layers,
  ListPlus,
  Pickaxe,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Sword,
  Swords,
  Trash2,
  Trophy,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useNoCopyPasteGuard } from '../lib/noCopyPaste';
import {
  ApiError,
  createLesson,
  deleteLesson,
  fetchLessonDetail,
  fetchLessons,
  submitLessonAttempt,
} from '../lib/api';
import type {
  GameMode,
  LeaderboardEntry,
  LessonDetailData,
  LessonQuestion,
  LessonSummary,
  QuestionInputDraft,
  SafeUser,
} from '../types';
import BlooketGamePanels, {
  BRAWL_BOSSES,
  MENU_LABELS,
  createInitialCafeState,
  createInitialDinoState,
  createInitialFactoryState,
  createInitialFishingState,
  createInitialMonsterBrawlState,
  createInitialTowerDefenseState,
  createRandomCafeCustomer,
  drawDinoSites,
  drawFactoryDrafts,
  getBlooketModeBadgeText,
  rollOceanCatch,
} from './BlooketGamePanels';
import type {
  CafeState,
  DinoState,
  FactoryState,
  FactoryWorker,
  FishingState,
  MonsterBrawlState,
  TowerDefenseState,
} from './BlooketGamePanels';
import OnlineArenaView from './OnlineArenaView';
import {
  AddQuestionsModal,
  QuestionModesEditor,
  createEmptyQuestionDraft,
  normalizeTextClient,
} from './QuestionModesEditor';

export const EDU_SUBJECTS = [
  'Coding & Lập trình',
  'Robotics & IoT',
  'Trí tuệ nhân tạo (AI)',
  'Toán học',
  'Ngữ văn',
  'Tiếng Anh',
  'Vật lý',
  'Hóa học',
  'Sinh học',
  'Lịch sử',
  'Địa lý',
  'Tin học',
  'GDCD & Kinh tế',
] as const;

export const EDU_GRADES = [
  'Lớp 1',
  'Lớp 2',
  'Lớp 3',
  'Lớp 4',
  'Lớp 5',
  'Lớp 6',
  'Lớp 7',
  'Lớp 8',
  'Lớp 9',
  'Lớp 10',
  'Lớp 11',
  'Lớp 12',
] as const;

export type AgeTierId = 'ALL' | 'MAM_NON' | 'TIEU_HOC' | 'THCS' | 'THPT' | 'NGUOI_LON';

export const AGE_TIERS: Array<{ id: AgeTierId; label: string; shortLabel: string }> = [
  { id: 'ALL', label: 'Tất cả lứa tuổi', shortLabel: 'Mọi lứa tuổi' },
  { id: 'MAM_NON', label: 'Mầm non (3–5 tuổi)', shortLabel: 'Mầm non (3–5t)' },
  { id: 'TIEU_HOC', label: 'Tiểu học (Lớp 1–5)', shortLabel: 'Tiểu học (6–10t)' },
  { id: 'THCS', label: 'THCS (Lớp 6–9)', shortLabel: 'THCS (11–14t)' },
  { id: 'THPT', label: 'THPT (Lớp 10–12)', shortLabel: 'THPT (15–18t)' },
  { id: 'NGUOI_LON', label: 'Sinh viên & Người lớn (18+)', shortLabel: 'Người lớn (18+)' },
];

function matchesAgeTier(gradeLevel: string, tier: AgeTierId): boolean {
  if (tier === 'ALL') return true;
  if (gradeLevel === 'Tất cả các lớp' || gradeLevel === 'Mọi lứa tuổi') return true;
  if (tier === 'MAM_NON') return gradeLevel.includes('Mầm non');
  if (tier === 'TIEU_HOC') {
    return ['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4', 'Lớp 5'].includes(gradeLevel) || gradeLevel.includes('Tiểu học');
  }
  if (tier === 'THCS') {
    return ['Lớp 6', 'Lớp 7', 'Lớp 8', 'Lớp 9'].includes(gradeLevel) || gradeLevel.includes('THCS');
  }
  if (tier === 'THPT') {
    return ['Lớp 10', 'Lớp 11', 'Lớp 12'].includes(gradeLevel) || gradeLevel.includes('THPT');
  }
  return gradeLevel.includes('Người lớn') || gradeLevel.includes('18+') || gradeLevel.includes('Sinh viên');
}

const GAME_MODES: Array<{
  mode: GameMode;
  name: string;
  tag: string;
  isBlooket: boolean;
  description: string;
  accentBg: string;
  accentText: string;
}> = [
  {
    mode: 'BLOOKET_GOLD',
    name: 'Blooket Săn Kho Báu (Gold Quest)',
    tag: 'Blooket · Mở rương Vàng',
    isBlooket: true,
    description:
      'Mỗi câu trả lời đúng mở ra 3 rương kho báu bí mật: nhận thêm vàng, nhân đôi tổng vàng hoặc tránh rương bẫy.',
    accentBg: 'bg-amber-50 border-amber-200',
    accentText: 'text-amber-800',
  },
  {
    mode: 'CAFE_BLITZ',
    name: 'Blooket Quán Cà Phê (Café)',
    tag: 'Blooket · Phục vụ khách',
    isBlooket: true,
    description:
      'Trả lời đúng để thêm nguyên liệu pha chế, phục vụ đơn hàng cho khách hàng tại quầy và nâng cấp bếp thu tiền thưởng.',
    accentBg: 'bg-orange-50 border-orange-200',
    accentText: 'text-orange-800',
  },
  {
    mode: 'TOWER_DEFENSE',
    name: 'Blooket Thủ Thành (Tower Defense)',
    tag: 'Blooket · Chiến thuật tháp',
    isBlooket: true,
    description:
      'Tích lũy Mana từ câu trả lời đúng để xây dựng và nâng cấp 3 loại tháp pháo bảo vệ Thành trì Tri thức EDU.',
    accentBg: 'bg-sky-50 border-sky-200',
    accentText: 'text-sky-800',
  },
  {
    mode: 'FISHING_FRENZY',
    name: 'Blooket Câu Cá Đại Dương',
    tag: 'Blooket · Thả câu săn cá',
    isBlooket: true,
    description:
      'Mỗi câu đúng được thả cần câu một lần! Câu trúng cá ngừ, bạch tuộc, cá mập hoàng kim nặng ký và nâng cấp cần.',
    accentBg: 'bg-cyan-50 border-cyan-200',
    accentText: 'text-cyan-800',
  },
  {
    mode: 'FACTORY_TYCOON',
    name: 'Blooket Nhà Máy Tỷ Phú (Factory)',
    tag: 'Blooket · Dây chuyền Blook',
    isBlooket: true,
    description:
      'Tuyển dụng và nâng cấp công nhân Robot, Mèo Coder, Cú R&D vào 4 ô nhà máy để tự động sinh lợi nhuận mỗi vòng.',
    accentBg: 'bg-emerald-50 border-emerald-200',
    accentText: 'text-emerald-800',
  },
  {
    mode: 'CRYPTO_HACK',
    name: 'Blooket Giải Mã Crypto Hack',
    tag: 'Blooket · Mật mã số',
    isBlooket: true,
    description:
      'Trả lời đúng để giải mã hộp dữ liệu Crypto bí ẩn: nhận Crypto thưởng cao, tăng +35% ví hoặc vượt tường lửa.',
    accentBg: 'bg-indigo-50 border-indigo-200',
    accentText: 'text-indigo-800',
  },
  {
    mode: 'DECEPTIVE_DINOS',
    name: 'Blooket Khủng Long Hóa Thạch',
    tag: 'Blooket · Khai quật mạo hiểm',
    isBlooket: true,
    description:
      'Khám phá 3 địa điểm khai quật hổ phách & xương T-Rex sau mỗi câu đúng, tăng hệ số nhân điểm lên tới x3.0.',
    accentBg: 'bg-amber-50 border-orange-200',
    accentText: 'text-orange-900',
  },
  {
    mode: 'MONSTER_BRAWL',
    name: 'Blooket Đấu Trường Quái Vật',
    tag: 'Blooket · Nhập vai Boss',
    isBlooket: true,
    description:
      'Tích XP thăng cấp Anh hùng và tung 3 tuyệt chiêu Kiếm Ánh Sáng, Bão Sấm Sét hạ gục làn sóng Boss Quái vật.',
    accentBg: 'bg-violet-50 border-violet-200',
    accentText: 'text-violet-800',
  },
  {
    mode: 'WAYGROUND',
    name: 'Đấu trường Wayground',
    tag: 'Wayground · Tốc độ & Combo',
    isBlooket: false,
    description:
      'Đếm ngược 20 giây mỗi câu, thưởng điểm theo tốc độ, nhân hệ số chuỗi đúng và dùng thẻ trợ giúp 50/50 hoặc x2 điểm.',
    accentBg: 'bg-blue-50 border-blue-200',
    accentText: 'text-blue-800',
  },
  {
    mode: 'BATTLE_ROYALE',
    name: 'Sinh Tồn 1v1 (Đấu Bot)',
    tag: 'Đối kháng HP',
    isBlooket: false,
    description:
      'Giao chiến trực diện với EDU-Bot (100 HP). Trả lời đúng và nhanh để gây sát thương lên đối thủ; trả lời sai bị trừ HP.',
    accentBg: 'bg-rose-50 border-rose-200',
    accentText: 'text-rose-800',
  },
  {
    mode: 'SPEED_RUSH',
    name: 'Chạy Đua Tăng Tốc 12s',
    tag: 'Phản xạ siêu tốc',
    isBlooket: false,
    description:
      'Áp lực thời gian 12 giây mỗi câu hỏi. Phản xạ càng nhanh, hệ số thưởng điểm tăng tốc càng cao.',
    accentBg: 'bg-sky-50 border-sky-200',
    accentText: 'text-sky-800',
  },
  {
    mode: 'TOWER_STUDY',
    name: 'Tháp Tri Thức',
    tag: 'Tự luyện không áp lực',
    isBlooket: false,
    description:
      'Không giới hạn thời gian suy nghĩ. Phù hợp mọi lứa tuổi từ Mầm non đến Người lớn đọc giải thích kỹ từng câu.',
    accentBg: 'bg-slate-50 border-slate-200',
    accentText: 'text-slate-800',
  },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const WAYGROUND_SECONDS = 20;
const SPEED_RUSH_SECONDS = 12;

interface ChestOutcome {
  label: string;
  detail: string;
  apply: (currentGold: number) => number;
  tone: 'gold' | 'boost' | 'risk';
}

const CHEST_POOL: ChestOutcome[] = [
  {
    label: '+200 Vàng',
    detail: 'Nhặt được túi vàng lấp lánh!',
    apply: (g) => g + 200,
    tone: 'gold',
  },
  {
    label: '+350 Vàng',
    detail: 'Mở trúng rương châu báu!',
    apply: (g) => g + 350,
    tone: 'gold',
  },
  {
    label: '+500 Vàng',
    detail: 'Kho báu hiếm của nhà thám hiểm!',
    apply: (g) => g + 500,
    tone: 'boost',
  },
  {
    label: 'Nhân đôi x2 Vàng',
    detail: 'Tổng số vàng hiện có được nhân đôi!',
    apply: (g) => Math.max(250, g * 2),
    tone: 'boost',
  },
  {
    label: '+25% Kho báu',
    detail: 'Tăng thêm 25% trên tổng vàng đang giữ!',
    apply: (g) => g + Math.max(120, Math.round(g * 0.25)),
    tone: 'gold',
  },
  {
    label: 'Cướp biển -15% Vàng',
    detail: 'Rương bẫy! Mất 15% số vàng hiện tại.',
    apply: (g) => Math.max(0, Math.round(g * 0.85)),
    tone: 'risk',
  },
  {
    label: '+80 Vàng an ủi',
    detail: 'Rương gỗ nhỏ chứa ít xu vàng.',
    apply: (g) => g + 80,
    tone: 'gold',
  },
];

const CRYPTO_POOL: ChestOutcome[] = [
  {
    label: '+320 Crypto',
    detail: 'Giải mã thành công khối dữ liệu bảo mật!',
    apply: (g) => g + 320,
    tone: 'boost',
  },
  {
    label: '+450 Crypto',
    detail: 'Mở khóa ví lượng tử hiếm!',
    apply: (g) => g + 450,
    tone: 'boost',
  },
  {
    label: 'Tăng +35% Crypto',
    detail: 'Thuật toán bội tăng tài sản số!',
    apply: (g) => g + Math.max(150, Math.round(g * 0.35)),
    tone: 'gold',
  },
  {
    label: 'Tường lửa -10% Crypto',
    detail: 'Chạm tường lửa, hao hụt nhẹ 10% Crypto.',
    apply: (g) => Math.max(0, Math.round(g * 0.9)),
    tone: 'risk',
  },
];

function drawThreeOutcomes(pool: ChestOutcome[]): [ChestOutcome, ChestOutcome, ChestOutcome] {
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return [shuffled[0], shuffled[1], shuffled[2]];
}

function getGameModeLabel(mode: GameMode): string {
  return getBlooketModeBadgeText(mode);
}

interface AnswerRecord {
  questionId: string;
  selectedIndex: number;
  isCorrect: boolean;
  pointsDelta: number;
}

interface LearningArenaProps {
  token: string | null;
  user: SafeUser | null;
  onRequestLogin?: () => void;
  onLessonCompleted?: () => void;
  onAskAiTutor?: (context: { subject: string; gradeLevel: string; prompt?: string }) => void;
}

type ArenaStage = 'catalog' | 'lobby' | 'playing' | 'results' | 'online-arena';

export default function LearningArena({
  token,
  user,
  onRequestLogin,
  onLessonCompleted,
  onAskAiTutor,
}: LearningArenaProps) {
  const canCreateLessons = Boolean(token && user && (user.role === 'OWNER' || user.role === 'TEACHER'));

  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [selectedAgeTier, setSelectedAgeTier] = useState<AgeTierId>('ALL');
  const [selectedGrade, setSelectedGrade] = useState<string>('ALL');
  const [showGradeList, setShowGradeList] = useState(true);
  const [questionLimit, setQuestionLimit] = useState<5 | 8 | 10 | 'ALL'>('ALL');
  const [quickGameMode, setQuickGameMode] = useState<GameMode>('BLOOKET_GOLD');
  const [lobbyModeGroup, setLobbyModeGroup] = useState<'ALL' | 'BLOOKET' | 'OTHER'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Active lesson & stage
  const [stage, setStage] = useState<ArenaStage>('catalog');
  const [activeDetail, setActiveDetail] = useState<LessonDetailData | null>(null);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [selectedMode, setSelectedMode] = useState<GameMode>('BLOOKET_GOLD');

  // Gameplay state (strictly non-duplicate question draws)
  const seenQuestionIdsRef = useRef<Set<string>>(new Set());
  const [playQuestions, setPlayQuestions] = useState<LessonQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [playerHp, setPlayerHp] = useState(100);
  const [botHp, setBotHp] = useState(100);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(WAYGROUND_SECONDS);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [questionLocked, setQuestionLocked] = useState(false);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [lastPointsEarned, setLastPointsEarned] = useState(0);

  // Wayground power-ups
  const [fiftyFiftyUsed, setFiftyFiftyUsed] = useState(false);
  const [doubleUsed, setDoubleUsed] = useState(false);
  const [doubleArmed, setDoubleArmed] = useState(false);
  const [eliminatedIndices, setEliminatedIndices] = useState<number[]>([]);

  // Blooket Gold / Crypto Hack pick
  const [chestChoices, setChestChoices] = useState<[ChestOutcome, ChestOutcome, ChestOutcome] | null>(null);
  const [pickedChestIndex, setPickedChestIndex] = useState<number | null>(null);

  // 6 Expanded Blooket game sub-states
  const [cafeState, setCafeState] = useState<CafeState>(() => createInitialCafeState());
  const cafeCustSeedRef = useRef(10);
  const [tdState, setTdState] = useState<TowerDefenseState>(() => createInitialTowerDefenseState());
  const [fishingState, setFishingState] = useState<FishingState>(() => createInitialFishingState());
  const [factoryState, setFactoryState] = useState<FactoryState>(() => createInitialFactoryState());
  const [dinoState, setDinoState] = useState<DinoState>(() => createInitialDinoState());
  const [brawlState, setBrawlState] = useState<MonsterBrawlState>(() => createInitialMonsterBrawlState());

  // Results & leaderboard
  const [submittingAttempt, setSubmittingAttempt] = useState(false);
  const [attemptSaved, setAttemptSaved] = useState(false);
  const [lastCoinsEarned, setLastCoinsEarned] = useState<number>(0);
  const [lastCoinsDoubled, setLastCoinsDoubled] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Add Questions Modal (for existing lesson) + Create Lesson Modal
  const [addQuestionsTarget, setAddQuestionsTarget] = useState<LessonDetailData | null>(null);
  const [lessonNotice, setLessonNotice] = useState<string | null>(null);
  const [onlineLessonId, setOnlineLessonId] = useState<string | undefined>(undefined);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubject, setDraftSubject] = useState<string>(EDU_SUBJECTS[0]);
  const [draftGrade, setDraftGrade] = useState<string>('Tất cả các lớp');
  const [draftCustomGrade, setDraftCustomGrade] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<QuestionInputDraft[]>([
    createEmptyQuestionDraft(),
    createEmptyQuestionDraft(),
  ]);
  const [creatingLesson, setCreatingLesson] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const { guardWarning, elementGuardProps, blockSelectProps } = useNoCopyPasteGuard(
    (stage === 'playing' || stage === 'results') && !showCreateModal && !addQuestionsTarget
  );

  const loadLessons = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const res = await fetchLessons();
      setLessons(res.lessons);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Không thể tải danh sách bài học.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadLessons();
  }, [loadLessons]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lessons.filter((item) => {
      if (selectedSubject !== 'ALL' && item.subject !== selectedSubject) {
        return false;
      }
      if (!matchesAgeTier(item.gradeLevel, selectedAgeTier)) {
        return false;
      }
      if (
        selectedGrade !== 'ALL' &&
        item.gradeLevel !== selectedGrade &&
        item.gradeLevel !== 'Tất cả các lớp'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.gradeLevel.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [lessons, selectedSubject, selectedAgeTier, selectedGrade, searchQuery]);

  const subjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lessons) {
      map.set(l.subject, (map.get(l.subject) ?? 0) + 1);
    }
    return map;
  }, [lessons]);

  const gradeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const grade of EDU_GRADES) {
      map.set(
        grade,
        lessons.filter((l) => l.gradeLevel === grade || l.gradeLevel === 'Tất cả các lớp').length
      );
    }
    return map;
  }, [lessons]);

  async function openLessonLobby(lessonId: string) {
    setLoadingLesson(true);
    setCatalogError(null);
    setLessonNotice(null);
    try {
      const detail = await fetchLessonDetail(lessonId);
      setActiveDetail(detail);
      setLeaderboard(detail.leaderboard);
      setStage('lobby');
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Không thể tải nội dung bài học.');
    } finally {
      setLoadingLesson(false);
    }
  }

  async function openAddQuestionsForLesson(lessonId: string) {
    setLoadingLesson(true);
    setCatalogError(null);
    try {
      const detail = await fetchLessonDetail(lessonId);
      setAddQuestionsTarget(detail);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Không thể tải câu hỏi của bài học.');
    } finally {
      setLoadingLesson(false);
    }
  }

  function buildNonDuplicatePlayOrder(
    questions: LessonQuestion[],
    limit: 5 | 8 | 10 | 'ALL' = questionLimit
  ): LessonQuestion[] {
    const seenNorm = new Set<string>();
    const uniquePool: LessonQuestion[] = [];
    for (const q of questions) {
      const norm = normalizeTextClient(q.questionText);
      if (seenNorm.has(norm)) continue;
      seenNorm.add(norm);
      uniquePool.push(q);
    }

    const unseen = uniquePool
      .filter((q) => !seenQuestionIdsRef.current.has(q.id))
      .sort(() => Math.random() - 0.5);
    const seen = uniquePool
      .filter((q) => seenQuestionIdsRef.current.has(q.id))
      .sort(() => Math.random() - 0.5);

    if (unseen.length === 0) {
      uniquePool.forEach((q) => seenQuestionIdsRef.current.delete(q.id));
    }

    const ordered = [...unseen, ...seen];
    const selectedSlice = limit === 'ALL' ? ordered : ordered.slice(0, Math.min(limit, ordered.length));
    selectedSlice.forEach((q) => seenQuestionIdsRef.current.add(q.id));
    return selectedSlice;
  }

  function startMatch(mode: GameMode, overrideDetail?: LessonDetailData) {
    const targetDetail = overrideDetail ?? activeDetail;
    if (!targetDetail || targetDetail.questions.length === 0) return;
    const orderedQuestions = buildNonDuplicatePlayOrder(targetDetail.questions, questionLimit);
    const roundSec = mode === 'SPEED_RUSH' ? SPEED_RUSH_SECONDS : WAYGROUND_SECONDS;

    setPlayQuestions(orderedQuestions);
    setSelectedMode(mode);
    setCurrentIndex(0);
    setScore(mode === 'BLOOKET_GOLD' || mode === 'CRYPTO_HACK' || mode === 'CAFE_BLITZ' ? 100 : 0);
    setPlayerHp(100);
    setBotHp(100);
    setStreak(0);
    setMaxStreak(0);
    setTimeLeft(roundSec);
    setSelectedOption(null);
    setQuestionLocked(false);
    setAnswers([]);
    setLastPointsEarned(0);
    setFiftyFiftyUsed(false);
    setDoubleUsed(false);
    setDoubleArmed(false);
    setEliminatedIndices([]);
    setChestChoices(null);
    setPickedChestIndex(null);
    setCafeState(createInitialCafeState());
    setTdState(createInitialTowerDefenseState());
    setFishingState(createInitialFishingState());
    setFactoryState(createInitialFactoryState());
    setDinoState(createInitialDinoState());
    setBrawlState(createInitialMonsterBrawlState());
    setAttemptSaved(false);
    setStage('playing');
  }

  async function handleQuickLaunchGame(lessonIdOverride?: string, modeOverride?: GameMode) {
    const chosenLesson =
      (lessonIdOverride ? lessons.find((l) => l.id === lessonIdOverride) : filteredLessons[0] ?? lessons[0]) ??
      lessons[0];
    if (!chosenLesson) return;

    setLoadingLesson(true);
    setCatalogError(null);
    try {
      const detail = await fetchLessonDetail(chosenLesson.id);
      setActiveDetail(detail);
      setLeaderboard(detail.leaderboard);
      startMatch(modeOverride ?? quickGameMode, detail);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Không thể mở trò chơi cho bài học này.');
    } finally {
      setLoadingLesson(false);
    }
  }

  const currentQuestion: LessonQuestion | undefined = playQuestions[currentIndex];
  const activeRoundDuration = selectedMode === 'SPEED_RUSH' ? SPEED_RUSH_SECONDS : WAYGROUND_SECONDS;
  const usesCountdown =
    selectedMode === 'WAYGROUND' || selectedMode === 'SPEED_RUSH' || selectedMode === 'BATTLE_ROYALE';

  const handleSelectAnswer = useCallback(
    (optionIdx: number) => {
      if (!currentQuestion || questionLocked) return;

      const isTimedOut = optionIdx === -1;
      const isCorrect = !isTimedOut && optionIdx === currentQuestion.correctIndex;
      const nextStreak = isCorrect ? streak + 1 : 0;
      const nextMaxStreak = Math.max(maxStreak, nextStreak);

      let pointsDelta = 0;
      if (isCorrect) {
        if (selectedMode === 'WAYGROUND') {
          const speedBonus = Math.round((timeLeft / WAYGROUND_SECONDS) * 150);
          const streakMultiplier = Math.min(3, 1 + (nextStreak - 1) * 0.5);
          const doubleMultiplier = doubleArmed ? 2 : 1;
          pointsDelta = Math.round((200 + speedBonus) * streakMultiplier * doubleMultiplier);
        } else if (selectedMode === 'SPEED_RUSH') {
          const speedBonus = Math.round((timeLeft / SPEED_RUSH_SECONDS) * 260);
          pointsDelta = Math.round(280 + speedBonus + nextStreak * 45);
        } else if (selectedMode === 'BATTLE_ROYALE') {
          const speedBonus = Math.round((timeLeft / WAYGROUND_SECONDS) * 120);
          pointsDelta = 240 + speedBonus + nextStreak * 30;
          const damage = Math.round(22 + (timeLeft / WAYGROUND_SECONDS) * 12 + nextStreak * 3);
          setBotHp((prev) => Math.max(0, prev - damage));
        } else if (selectedMode === 'TOWER_STUDY') {
          pointsDelta = 200 + nextStreak * 25;
        } else if (selectedMode === 'CAFE_BLITZ') {
          pointsDelta = 90 + nextStreak * 20;
          const keys: Array<'coffee' | 'tea' | 'cake' | 'matcha'> = ['coffee', 'tea', 'cake', 'matcha'];
          const k1 = keys[Math.floor(Math.random() * keys.length)];
          const k2 = keys[Math.floor(Math.random() * keys.length)];
          setCafeState((prev) => ({
            ...prev,
            stock: {
              ...prev.stock,
              [k1]: prev.stock[k1] + 2,
              [k2]: prev.stock[k2] + 1,
            },
          }));
        } else if (selectedMode === 'TOWER_DEFENSE') {
          const towerDmg =
            tdState.towers.lightning * 45 + tdState.towers.ice * 40 + tdState.towers.cannon * 70;
          pointsDelta = 120 + towerDmg;
          setTdState((prev) => {
            const nextStep = prev.towers.ice > 0 ? Math.max(0, prev.enemyStep - 1) : prev.enemyStep;
            return {
              ...prev,
              mana: prev.mana + 90,
              waveNumber: prev.waveNumber + 1,
              enemyStep: nextStep,
              lastLog: `Các tháp pháo khai hỏa (+${towerDmg}đ) & nhận +90 Mana!`,
            };
          });
        } else if (selectedMode === 'FISHING_FRENZY') {
          pointsDelta = 100;
          setFishingState((prev) => ({ ...prev, awaitingCast: true }));
        } else if (selectedMode === 'FACTORY_TYCOON') {
          const passiveIncome = factoryState.slots.reduce(
            (acc, w) => acc + (w ? w.outputPerRound * w.level : 0),
            0
          );
          pointsDelta = 110 + passiveIncome;
          setFactoryState((prev) => ({
            ...prev,
            draftChoices: drawFactoryDrafts(),
            lastIncome: passiveIncome,
          }));
        } else if (selectedMode === 'DECEPTIVE_DINOS') {
          pointsDelta = 100;
          setDinoState((prev) => ({
            ...prev,
            sites: drawDinoSites(),
            pickedIndex: null,
          }));
        } else if (selectedMode === 'MONSTER_BRAWL') {
          pointsDelta = 120;
          setBrawlState((prev) => {
            const nextXp = prev.heroXp + 45;
            const leveledUp = nextXp >= 100;
            return {
              ...prev,
              heroLv: leveledUp ? Math.min(5, prev.heroLv + 1) : prev.heroLv,
              heroXp: leveledUp ? nextXp - 100 : nextXp,
              awaitingSkill: true,
              lastCombatLog: leveledUp
                ? `Thăng cấp Lv.${Math.min(5, prev.heroLv + 1)}! Chọn tuyệt chiêu tấn công Boss!`
                : 'Chọn 1 tuyệt chiêu bên trên để tấn công Boss!',
            };
          });
        } else {
          // Blooket Gold or Crypto Hack base reward before chest pick
          pointsDelta = 120;
        }
      } else {
        if (selectedMode === 'BATTLE_ROYALE') {
          setPlayerHp((prev) => Math.max(0, prev - 15));
        } else if (selectedMode === 'TOWER_DEFENSE') {
          setTdState((prev) => {
            const nextStep = Math.min(5, prev.enemyStep + 1);
            const hit = nextStep >= 5 ? 14 : 5;
            return {
              ...prev,
              citadelHp: Math.max(0, prev.citadelHp - hit),
              enemyStep: nextStep >= 5 ? 2 : nextStep,
              lastLog: `Quái vật áp sát Thành EDU (-${hit} HP)!`,
            };
          });
        } else if (selectedMode === 'FACTORY_TYCOON') {
          const passiveIncome = factoryState.slots.reduce(
            (acc, w) => acc + (w ? Math.round((w.outputPerRound * w.level) / 2) : 0),
            0
          );
          pointsDelta = passiveIncome;
          setFactoryState((prev) => ({ ...prev, draftChoices: null, lastIncome: passiveIncome }));
        }
      }

      setSelectedOption(optionIdx);
      setQuestionLocked(true);
      setStreak(nextStreak);
      setMaxStreak(nextMaxStreak);
      setLastPointsEarned(pointsDelta);
      setScore((prev) => prev + pointsDelta);
      setDoubleArmed(false);

      setAnswers((prev) => [
        ...prev,
        {
          questionId: currentQuestion.id,
          selectedIndex: optionIdx,
          isCorrect,
          pointsDelta,
        },
      ]);

      if ((selectedMode === 'BLOOKET_GOLD' || selectedMode === 'CRYPTO_HACK') && isCorrect) {
        setChestChoices(
          drawThreeOutcomes(selectedMode === 'CRYPTO_HACK' ? CRYPTO_POOL : CHEST_POOL)
        );
        setPickedChestIndex(null);
      } else {
        setChestChoices(null);
      }
    },
    [
      currentQuestion,
      doubleArmed,
      factoryState.slots,
      maxStreak,
      questionLocked,
      selectedMode,
      streak,
      tdState.towers.cannon,
      tdState.towers.ice,
      tdState.towers.lightning,
      timeLeft,
    ]
  );

  // Per-question countdown timer for timed modes
  useEffect(() => {
    if (stage !== 'playing' || !usesCountdown || questionLocked) {
      return;
    }
    if (timeLeft <= 0) {
      handleSelectAnswer(-1);
      return;
    }
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage, usesCountdown, questionLocked, timeLeft, handleSelectAnswer]);

  function handleActivateFiftyFifty() {
    if (!currentQuestion || questionLocked || fiftyFiftyUsed || selectedMode !== 'WAYGROUND') return;
    const wrongIndices = [0, 1, 2, 3].filter((idx) => idx !== currentQuestion.correctIndex);
    const chosenToHide = wrongIndices.sort(() => Math.random() - 0.5).slice(0, 2);
    setEliminatedIndices(chosenToHide);
    setFiftyFiftyUsed(true);
  }

  function handleActivateDouble() {
    if (questionLocked || doubleUsed || selectedMode !== 'WAYGROUND') return;
    setDoubleUsed(true);
    setDoubleArmed(true);
  }

  function handlePickChest(idx: number) {
    if (!chestChoices || pickedChestIndex !== null) return;
    const outcome = chestChoices[idx];
    setPickedChestIndex(idx);
    setScore((prev) => outcome.apply(prev));
  }

  function handleServeCafeCustomer(custIdx: number) {
    const cust = cafeState.customers[custIdx];
    if (!cust || cafeState.stock[cust.wantedKey] < cust.qty) return;
    const pay = Math.round(cust.reward * (1 + (cafeState.dishLevel - 1) * 0.45));
    cafeCustSeedRef.current += 1;
    const replacement = createRandomCafeCustomer(cafeCustSeedRef.current);
    setCafeState((prev) => ({
      ...prev,
      stock: {
        ...prev.stock,
        [cust.wantedKey]: prev.stock[cust.wantedKey] - cust.qty,
      },
      customers: prev.customers.map((c, idx) => (idx === custIdx ? replacement : c)),
      servedCount: prev.servedCount + 1,
    }));
    setScore((prev) => prev + pay);
    void MENU_LABELS;
  }

  function handleUpgradeCafeKitchen() {
    const cost = 180 * cafeState.dishLevel;
    if (score < cost) return;
    setScore((prev) => Math.max(0, prev - cost));
    setCafeState((prev) => ({ ...prev, dishLevel: prev.dishLevel + 1 }));
  }

  function handleUpgradeTower(kind: 'lightning' | 'ice' | 'cannon') {
    const costMap = {
      lightning: 80 + tdState.towers.lightning * 60,
      ice: 90 + tdState.towers.ice * 65,
      cannon: 110 + tdState.towers.cannon * 75,
    };
    const cost = costMap[kind];
    if (tdState.mana < cost || tdState.towers[kind] >= 4) return;
    setTdState((prev) => ({
      ...prev,
      mana: prev.mana - cost,
      towers: { ...prev.towers, [kind]: prev.towers[kind] + 1 },
      lastLog: `Đã nâng cấp tháp lên Lv.${prev.towers[kind] + 1}!`,
    }));
  }

  function handleCastFishingRod() {
    if (!fishingState.awaitingCast) return;
    const caught = rollOceanCatch(fishingState.rodLevel);
    setFishingState((prev) => {
      const nextKg = prev.totalKg + caught.kg;
      const nextRod: 1 | 2 | 3 = nextKg >= 110 ? 3 : nextKg >= 40 ? 2 : 1;
      return {
        totalKg: nextKg,
        rodLevel: nextRod,
        awaitingCast: false,
        lastCatch: caught,
        catchesCount: prev.catchesCount + 1,
      };
    });
    setScore((prev) => prev + caught.points);
  }

  function handleHireFactoryWorker(worker: Omit<FactoryWorker, 'level'>) {
    if (!factoryState.draftChoices) return;
    setFactoryState((prev) => {
      const nextSlots = [...prev.slots];
      const matchIdx = nextSlots.findIndex((s) => s && s.id === worker.id);
      if (matchIdx >= 0 && nextSlots[matchIdx]) {
        const current = nextSlots[matchIdx]!;
        nextSlots[matchIdx] = { ...current, level: current.level + 1 };
      } else {
        const emptyIdx = nextSlots.findIndex((s) => s === null);
        if (emptyIdx >= 0) {
          nextSlots[emptyIdx] = { ...worker, level: 1 };
        } else {
          // Replace lowest-level slot
          nextSlots[0] = { ...worker, level: 1 };
        }
      }
      return { ...prev, slots: nextSlots, draftChoices: null };
    });
    setScore((prev) => prev + worker.outputPerRound);
  }

  function handlePickDinoSite(idx: number) {
    if (!dinoState.sites || dinoState.pickedIndex !== null) return;
    const chosen = dinoState.sites[idx];
    if (!chosen) return;
    if (chosen.isRisk) {
      setScore((prev) => Math.max(0, Math.round(prev * 0.9)));
      setDinoState((prev) => ({
        ...prev,
        pickedIndex: idx,
        lastSummary: `${chosen.name}: ${chosen.detail}`,
      }));
    } else {
      const bonus = Math.round(chosen.pointsDelta * dinoState.multiplier);
      setScore((prev) => prev + bonus);
      setDinoState((prev) => ({
        ...prev,
        multiplier: Math.min(3, prev.multiplier + (chosen.multChange ?? 0)),
        pickedIndex: idx,
        lastSummary: `${chosen.name}: Nhận +${bonus} điểm hóa thạch!`,
      }));
    }
  }

  function handleCastBrawlSkill(skill: 'SLASH' | 'THUNDER' | 'HEAL') {
    if (!brawlState.awaitingSkill) return;
    const baseMult = 1 + (brawlState.heroLv - 1) * 0.25;
    const dmg = skill === 'THUNDER' ? Math.round(68 * baseMult) : skill === 'SLASH' ? Math.round(54 * baseMult) : Math.round(32 * baseMult);
    const pts = skill === 'THUNDER' ? 230 : skill === 'SLASH' ? 180 : 150;
    const extraXp = skill === 'HEAL' ? 35 : 15;

    setScore((prev) => prev + pts);
    setBrawlState((prev) => {
      const remHp = prev.bossHp - dmg;
      let nextLv = prev.heroLv;
      let nextXp = prev.heroXp + extraXp;
      if (nextXp >= 100) {
        nextLv = Math.min(5, nextLv + 1);
        nextXp -= 100;
      }
      if (remHp <= 0) {
        const nextWaves = prev.wavesCleared + 1;
        const nextBoss = BRAWL_BOSSES[nextWaves % BRAWL_BOSSES.length];
        setScore((s) => s + 250);
        return {
          heroLv: nextLv,
          heroXp: nextXp,
          bossName: nextBoss.name,
          bossHp: nextBoss.maxHp + nextWaves * 25,
          bossMaxHp: nextBoss.maxHp + nextWaves * 25,
          wavesCleared: nextWaves,
          awaitingSkill: false,
          lastCombatLog: `Hạ gục ${prev.bossName}! +250đ thưởng Wave & xuất hiện ${nextBoss.name}!`,
        };
      }
      return {
        ...prev,
        heroLv: nextLv,
        heroXp: nextXp,
        bossHp: remHp,
        awaitingSkill: false,
        lastCombatLog: `Gây ${dmg} sát thương lên ${prev.bossName} (+${pts}đ)!`,
      };
    });
  }

  async function finalizeMatch(finalScore: number, finalMaxStreak: number, finalAnswers: AnswerRecord[]) {
    setStage('results');
    setLastCoinsEarned(0);
    setLastCoinsDoubled(false);
    if (!token || !activeDetail) return;

    setSubmittingAttempt(true);
    try {
      const res = await submitLessonAttempt(token, activeDetail.lesson.id, {
        gameMode: selectedMode,
        score: finalScore,
        maxStreak: finalMaxStreak,
        answers: finalAnswers.map((a) => ({
          questionId: a.questionId,
          selectedIndex: a.selectedIndex,
        })),
      });
      setLeaderboard(res.leaderboard);
      setAttemptSaved(true);
      if (typeof res.coinsEarned === 'number') {
        setLastCoinsEarned(res.coinsEarned);
        setLastCoinsDoubled(Boolean(res.doubledByBooster));
      }
      await loadLessons();
      onLessonCompleted?.();
    } catch {
      // Even if saving fails transiently, keep the results view readable
    } finally {
      setSubmittingAttempt(false);
    }
  }

  function handleNextQuestion() {
    if (!activeDetail) return;
    const nextIdx = currentIndex + 1;
    const battleEndedEarly = selectedMode === 'BATTLE_ROYALE' && (botHp <= 0 || playerHp <= 0);
    if (battleEndedEarly || nextIdx >= playQuestions.length) {
      void finalizeMatch(score, maxStreak, answers);
      return;
    }
    setCurrentIndex(nextIdx);
    setSelectedOption(null);
    setQuestionLocked(false);
    setTimeLeft(activeRoundDuration);
    setEliminatedIndices([]);
    setChestChoices(null);
    setPickedChestIndex(null);
    setLastPointsEarned(0);
  }

  async function handleDeleteCustomLesson(lessonId: string) {
    if (!token) return;
    setDeletingId(lessonId);
    try {
      await deleteLesson(token, lessonId);
      setConfirmDeleteId(null);
      await loadLessons();
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Không thể xóa bài học.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleCreateLessonSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token) return;
    setCreateError(null);
    const resolvedGrade = draftGrade === 'CUSTOM' ? draftCustomGrade.trim() : draftGrade.trim();
    if (resolvedGrade.length < 2) {
      setCreateError('Vui lòng chọn khối lớp hoặc nhập tên lớp hợp lệ.');
      return;
    }

    setCreatingLesson(true);

    try {
      await createLesson(token, {
        title: draftTitle.trim(),
        subject: draftSubject,
        gradeLevel: resolvedGrade,
        description: draftDesc.trim(),
        questions: draftQuestions.map((q) => ({
          questionText: q.questionText.trim(),
          options: q.options.map((opt) => opt.trim()) as [string, string, string, string],
          correctIndex: q.correctIndex,
          explanation: q.explanation.trim(),
        })),
      });

      setShowCreateModal(false);
      setDraftTitle('');
      setDraftDesc('');
      setDraftCustomGrade('');
      setDraftGrade('Tất cả các lớp');
      setDraftQuestions([createEmptyQuestionDraft(), createEmptyQuestionDraft()]);
      setLessonNotice('Đã tạo bài học mới với bộ câu hỏi không trùng lặp.');
      await loadLessons();
    } catch (err) {
      if (err instanceof ApiError) {
        setCreateError(err.message);
      } else {
        setCreateError('Không thể tạo bài học. Vui lòng kiểm tra lại dữ liệu.');
      }
    } finally {
      setCreatingLesson(false);
    }
  }

  if (stage === 'online-arena') {
    return (
      <OnlineArenaView
        token={token}
        user={user}
        lessons={lessons}
        initialLessonId={onlineLessonId}
        onExitArena={() => {
          setStage('catalog');
          setOnlineLessonId(undefined);
        }}
        onMatchFinished={() => {
          void loadLessons();
          onLessonCompleted?.();
        }}
      />
    );
  }

  // ============================================================================
  // RENDER: CATALOG VIEW
  // ============================================================================
  if (stage === 'catalog') {
    return (
      <div className="space-y-6">
        <div className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-blue-700 tracking-wide">
              Học Tập Qua Trò Chơi Blooket & Wayground · TriThức Quest
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              12 Chế độ Game Học tập cho Mọi Môn & Mọi Lứa tuổi
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
              Kết hợp học mọi môn từ Mầm non (3–5 tuổi), Lớp 1–12 đến Người lớn (18+) trực tiếp trong 8 trò chơi Blooket (Quán Cà Phê, Thủ Thành, Câu Cá, Nhà Máy, Khủng Long, Quái Vật, Kho Báu, Crypto) và Đấu trường Online.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOnlineLessonId(undefined);
                setStage('online-arena');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Swords className="w-4 h-4 text-amber-300" />
              Đấu trường Online (30s Bot)
            </button>

            {canCreateLessons && (
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setShowCreateModal(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tạo bài học mới
              </button>
            )}
          </div>
        </div>

        {/* Instant Game-in-Learning Launcher Bar (All Ages x All Subjects x 8 Blooket Modes) */}
        <div className="bg-slate-900 text-white rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5">
              <Gamepad2 className="w-4 h-4" />
              Chế độ Học qua Trò chơi Blooket (Vào chơi ngay 1 chạm)
            </p>
            <p className="text-sm font-bold text-white">
              Chọn trò chơi Blooket yêu thích rồi vào học ngay bài phù hợp với lứa tuổi & môn đang chọn
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              aria-label="Chọn trò chơi học tập"
              value={quickGameMode}
              onChange={(e) => setQuickGameMode(e.target.value as GameMode)}
              className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-900 bg-white rounded-lg border border-slate-200 focus:outline-none"
            >
              {GAME_MODES.map((gm) => (
                <option key={gm.mode} value={gm.mode}>
                  {gm.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Số câu hỏi mỗi lượt chơi"
              value={String(questionLimit)}
              onChange={(e) => {
                const val = e.target.value;
                setQuestionLimit(val === 'ALL' ? 'ALL' : (Number(val) as 5 | 8 | 10));
              }}
              className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-900 bg-white rounded-lg border border-slate-200 focus:outline-none"
            >
              <option value="ALL">Tất cả câu</option>
              <option value="10">10 câu / lượt</option>
              <option value="8">8 câu / lượt</option>
              <option value="5">5 câu / lượt</option>
            </select>

            <button
              type="button"
              disabled={loadingLesson || (filteredLessons.length === 0 && lessons.length === 0)}
              onClick={() => void handleQuickLaunchGame(undefined, quickGameMode)}
              className="min-h-[40px] px-4 py-2 text-xs font-bold text-slate-950 bg-amber-300 rounded-lg hover:bg-amber-200 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Chơi & Học ngay ({filteredLessons.length > 0 ? filteredLessons[0].subject : 'Tất cả môn'})
            </button>
          </div>
        </div>

        {lessonNotice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between gap-3">
            <span>{lessonNotice}</span>
            <button
              type="button"
              onClick={() => setLessonNotice(null)}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Search, Age Tier (All Ages), Grade (Lớp 1–12) & Subject Filter Controls */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm bài học theo môn, lứa tuổi (Mầm non, 18+...) hoặc chủ đề..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:bg-white"
              />
            </div>

            <span className="text-xs font-medium text-slate-500 tabular-nums">
              Đang hiển thị {filteredLessons.length} / {lessons.length} bộ bài học
            </span>
          </div>

          {/* Age Tier Selector: All Ages from Preschool to Adult */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">Chọn theo lứa tuổi & trình độ (Tất cả mọi người)</p>
              <button
                type="button"
                onClick={() => setShowGradeList((v) => !v)}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                {showGradeList ? 'Ẩn lọc từng Lớp 1–12' : 'Chọn chi tiết từng Lớp 1–12'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {AGE_TIERS.map((tier) => {
                const isSelected = selectedAgeTier === tier.id;
                const count = lessons.filter((l) => matchesAgeTier(l.gradeLevel, tier.id)).length;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => {
                      setSelectedAgeTier(tier.id);
                      setSelectedGrade('ALL');
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tier.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Fine-grained Grade Selector: Lớp 1 -> Lớp 12 */}
          {showGradeList && (
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700">Lọc nhanh theo khối lớp (Lớp 1 – Lớp 12)</p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedGrade('ALL')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedGrade === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Tất cả các lớp ({lessons.length})
                </button>
                {EDU_GRADES.map((grade) => {
                  const count = gradeCounts.get(grade) ?? 0;
                  const isSelected = selectedGrade === grade;
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => {
                        setSelectedGrade(grade);
                        setSelectedAgeTier('ALL');
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {grade} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Interactive Subject Selector */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700">Chọn môn học (Tất cả {EDU_SUBJECTS.length} môn)</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedSubject('ALL')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSubject === 'ALL'
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Tất cả {EDU_SUBJECTS.length} môn ({lessons.length})
              </button>
              {EDU_SUBJECTS.map((subj) => {
                const count = subjectCounts.get(subj) ?? 0;
                const isSelected = selectedSubject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {subj} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {catalogError && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {catalogError}
          </div>
        )}

        {loadingCatalog ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div key={idx} className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredLessons.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              Chưa có bài học nào khớp với lựa chọn hiện tại. Hãy nhấn nút dưới để xem toàn bộ {lessons.length} bài học cho mọi lứa tuổi.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedAgeTier('ALL');
                setSelectedGrade('ALL');
                setSelectedSubject('ALL');
                setSearchQuery('');
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
            >
              Hiển thị tất cả lứa tuổi & môn học
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredLessons.map((lesson) => {
              const canDelete =
                !lesson.isSystem &&
                Boolean(user && (user.role === 'OWNER' || lesson.creatorId === user.id));

              return (
                <article
                  key={lesson.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-blue-300 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-blue-700">
                        {lesson.subject} · {lesson.gradeLevel}
                      </span>
                      <span className="text-slate-400 whitespace-nowrap">
                        {lesson.isSystem ? 'Chuẩn TriThức Quest' : `GV: ${lesson.creatorName}`}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-base font-bold text-slate-900 leading-snug">
                      {lesson.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 line-clamp-2">
                      {lesson.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>{lesson.questionCount} câu hỏi</span>
                      <span>
                        {lesson.attemptCount} lượt chơi
                        {lesson.topScore > 0 ? ` · Kỷ lục ${lesson.topScore.toLocaleString('vi-VN')}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={loadingLesson}
                        onClick={() => void openLessonLobby(lesson.id)}
                        className="flex-1 min-h-[38px] px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        Chọn chế độ chơi
                      </button>

                      {canCreateLessons && (
                        <button
                          type="button"
                          disabled={loadingLesson}
                          onClick={() => void openAddQuestionsForLesson(lesson.id)}
                          title="Thêm câu hỏi vào bài học"
                          aria-label={`Thêm câu hỏi vào ${lesson.title}`}
                          className="inline-flex items-center gap-1 px-2.5 min-h-[38px] text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer"
                        >
                          <ListPlus className="w-4 h-4" />
                          <span className="hidden sm:inline">Thêm câu</span>
                        </button>
                      )}

                      {canDelete && (
                        confirmDeleteId === lesson.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={deletingId === lesson.id}
                              onClick={() => void handleDeleteCustomLesson(lesson.id)}
                              className="px-2.5 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
                            >
                              Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(lesson.id)}
                            aria-label={`Xóa bài học ${lesson.title}`}
                            className="p-2 text-slate-500 border border-slate-200 rounded-lg hover:text-red-700 hover:border-red-200 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Create Custom Lesson Modal (Teacher & Owner) */}
        {showCreateModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tạo bài học trắc nghiệm mới"
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">Tạo bài học tương tác mới</h3>
                  <p className="text-xs text-slate-500">
                    Học sinh có thể chơi ngay bài học này theo cả 3 chế độ Wayground, Blooket và Tháp Tri Thức.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  aria-label="Đóng cửa sổ tạo bài học"
                  className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateLessonSubmit} className="p-6 overflow-y-auto space-y-5">
                {createError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                    {createError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="draftTitle" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tên bài học
                    </label>
                    <input
                      id="draftTitle"
                      type="text"
                      required
                      minLength={3}
                      maxLength={120}
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      placeholder="Ví dụ: Ôn tập Tích phân & Hình không gian"
                      className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div>
                    <label htmlFor="draftSubject" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Môn học
                    </label>
                    <select
                      id="draftSubject"
                      value={draftSubject}
                      onChange={(e) => setDraftSubject(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      {EDU_SUBJECTS.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="draftGrade" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Khối lớp áp dụng
                    </label>
                    <select
                      id="draftGrade"
                      value={draftGrade}
                      onChange={(e) => setDraftGrade(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                    >
                      <option value="Mọi lứa tuổi">Mọi lứa tuổi</option>
                      <option value="Mầm non (3–5 tuổi)">Mầm non (3–5 tuổi)</option>
                      <option value="Tất cả các lớp">Tất cả các lớp (Lớp 1–12)</option>
                      {EDU_GRADES.map((grade) => (
                        <option key={grade} value={grade}>
                          {grade}
                        </option>
                      ))}
                      <option value="Người lớn (18+)">Sinh viên & Người lớn (18+)</option>
                      <option value="CUSTOM">Tự nhập tên lớp khác...</option>
                    </select>
                    {draftGrade === 'CUSTOM' && (
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={40}
                        value={draftCustomGrade}
                        onChange={(e) => setDraftCustomGrade(e.target.value)}
                        placeholder="Ví dụ: Lớp 9A1"
                        className="mt-2 w-full min-h-[38px] px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="draftDesc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Mô tả ngắn
                    </label>
                    <input
                      id="draftDesc"
                      type="text"
                      required
                      minLength={5}
                      maxLength={300}
                      value={draftDesc}
                      onChange={(e) => setDraftDesc(e.target.value)}
                      placeholder="Tóm tắt nội dung kiến thức cần ôn luyện..."
                      className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>
                </div>

                {token && (
                  <div className="pt-2 border-t border-slate-200">
                    <QuestionModesEditor
                      token={token}
                      subject={draftSubject}
                      gradeLevel={draftGrade === 'CUSTOM' ? draftCustomGrade || 'Tất cả các lớp' : draftGrade}
                      questions={draftQuestions}
                      onChangeQuestions={setDraftQuestions}
                      minRequired={1}
                    />
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={creatingLesson}
                    className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 cursor-pointer"
                  >
                    {creatingLesson ? 'Đang lưu bài học...' : 'Xuất bản bài học'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {addQuestionsTarget && token && (
          <AddQuestionsModal
            token={token}
            lessonId={addQuestionsTarget.lesson.id}
            lessonTitle={addQuestionsTarget.lesson.title}
            subject={addQuestionsTarget.lesson.subject}
            gradeLevel={addQuestionsTarget.lesson.gradeLevel}
            existingQuestions={addQuestionsTarget.questions}
            onClose={() => setAddQuestionsTarget(null)}
            onQuestionsAdded={(updatedQuestions, summaryText) => {
              setAddQuestionsTarget(null);
              setLessonNotice(summaryText);
              if (activeDetail && activeDetail.lesson.id === addQuestionsTarget.lesson.id) {
                setActiveDetail({
                  ...activeDetail,
                  questions: updatedQuestions,
                  lesson: { ...activeDetail.lesson, questionCount: updatedQuestions.length },
                });
              }
              void loadLessons();
            }}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // RENDER: LOBBY VIEW (SELECT WAYGROUND / BLOOKET / TOWER MODE)
  // ============================================================================
  if (stage === 'lobby' && activeDetail) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setStage('catalog');
              setActiveDetail(null);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại kho 13 môn học
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-medium text-slate-500">
              {activeDetail.lesson.subject} · {activeDetail.lesson.gradeLevel} · {activeDetail.questions.length} câu hỏi không trùng
            </span>
            {canCreateLessons && (
              <button
                type="button"
                onClick={() => setAddQuestionsTarget(activeDetail)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
              >
                <ListPlus className="w-3.5 h-3.5" />
                Thêm câu hỏi
              </button>
            )}
          </div>
        </div>

        {lessonNotice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {lessonNotice}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-blue-700">{activeDetail.lesson.subject}</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">{activeDetail.lesson.title}</h2>
              <p className="mt-2 text-sm text-slate-600 max-w-2xl">{activeDetail.lesson.description}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                setOnlineLessonId(activeDetail.lesson.id);
                setStage('online-arena');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Swords className="w-4 h-4 text-amber-300" />
              Đấu Online bài này (Bot sau 30s)
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setLobbyModeGroup('ALL')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  lobbyModeGroup === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Tất cả chế độ ({GAME_MODES.length})
              </button>
              <button
                type="button"
                onClick={() => setLobbyModeGroup('BLOOKET')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  lobbyModeGroup === 'BLOOKET' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Trò chơi Blooket (8)
              </button>
              <button
                type="button"
                onClick={() => setLobbyModeGroup('OTHER')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  lobbyModeGroup === 'OTHER' ? 'bg-white text-blue-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Wayground & Tự luyện (4)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Số câu hỏi mỗi lượt:</span>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {([5, 8, 10, 'ALL'] as const).map((opt) => {
                  const totalAvail = activeDetail.questions.length;
                  const label = opt === 'ALL' ? `Tất cả (${totalAvail})` : `${opt} câu`;
                  const isActive = questionLimit === opt;
                  return (
                    <button
                      key={String(opt)}
                      type="button"
                      onClick={() => setQuestionLimit(opt)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                        isActive ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {GAME_MODES.filter((gm) =>
              lobbyModeGroup === 'ALL'
                ? true
                : lobbyModeGroup === 'BLOOKET'
                ? gm.isBlooket
                : !gm.isBlooket
            ).map((gm) => (
              <div
                key={gm.mode}
                className={`border rounded-xl p-5 flex flex-col justify-between gap-5 ${gm.accentBg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${gm.accentText}`}>{gm.tag}</span>
                    {gm.mode === 'WAYGROUND' && <Zap className="w-4 h-4 text-blue-700" />}
                    {gm.mode === 'BLOOKET_GOLD' && <Coins className="w-4 h-4 text-amber-700" />}
                    {gm.mode === 'BATTLE_ROYALE' && <Swords className="w-4 h-4 text-rose-700" />}
                    {gm.mode === 'CRYPTO_HACK' && <KeyRound className="w-4 h-4 text-indigo-700" />}
                    {gm.mode === 'SPEED_RUSH' && <Gauge className="w-4 h-4 text-sky-700" />}
                    {gm.mode === 'TOWER_STUDY' && <Layers className="w-4 h-4 text-emerald-700" />}
                    {gm.mode === 'CAFE_BLITZ' && <Coffee className="w-4 h-4 text-orange-700" />}
                    {gm.mode === 'TOWER_DEFENSE' && <Castle className="w-4 h-4 text-sky-800" />}
                    {gm.mode === 'FISHING_FRENZY' && <Fish className="w-4 h-4 text-cyan-800" />}
                    {gm.mode === 'FACTORY_TYCOON' && <Factory className="w-4 h-4 text-emerald-800" />}
                    {gm.mode === 'DECEPTIVE_DINOS' && <Pickaxe className="w-4 h-4 text-orange-800" />}
                    {gm.mode === 'MONSTER_BRAWL' && <Sword className="w-4 h-4 text-violet-800" />}
                  </div>
                  <h3 className="mt-2 font-display text-lg font-bold text-slate-900">{gm.name}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{gm.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => startMatch(gm.mode)}
                  className="w-full min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Chơi ngay (
                  {questionLimit === 'ALL'
                    ? activeDetail.questions.length
                    : Math.min(questionLimit, activeDetail.questions.length)}{' '}
                  câu)
                </button>
              </div>
            ))}
          </div>
        </div>

        {addQuestionsTarget && token && (
          <AddQuestionsModal
            token={token}
            lessonId={addQuestionsTarget.lesson.id}
            lessonTitle={addQuestionsTarget.lesson.title}
            subject={addQuestionsTarget.lesson.subject}
            gradeLevel={addQuestionsTarget.lesson.gradeLevel}
            existingQuestions={addQuestionsTarget.questions}
            onClose={() => setAddQuestionsTarget(null)}
            onQuestionsAdded={(updatedQuestions, summaryText) => {
              setAddQuestionsTarget(null);
              setLessonNotice(summaryText);
              setActiveDetail({
                ...activeDetail,
                questions: updatedQuestions,
                lesson: { ...activeDetail.lesson, questionCount: updatedQuestions.length },
              });
              void loadLessons();
            }}
          />
        )}

        {/* Leaderboard Preview */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-600" />
              <h3 className="font-display text-base font-bold text-slate-900">Bảng xếp hạng bài học</h3>
            </div>
            <span className="text-xs text-slate-500">Top 10 thành tích cao nhất</span>
          </div>

          {leaderboard.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Chưa có lượt thi đấu được lưu. Hãy là người đầu tiên ghi danh lên bảng xếp hạng!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="py-3 px-4">Hạng</th>
                    <th className="py-3 px-4">Thành viên</th>
                    <th className="py-3 px-4">Chế độ</th>
                    <th className="py-3 px-4 text-right">Đúng</th>
                    <th className="py-3 px-4 text-right">Chuỗi</th>
                    <th className="py-3 px-4 text-right">Điểm / Vàng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {leaderboard.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 tabular-nums">#{idx + 1}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{row.fullName}</p>
                        <p className="font-mono text-slate-500">@{row.username}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{getGameModeLabel(row.gameMode)}</td>
                      <td className="py-3 px-4 font-mono text-right text-slate-700 tabular-nums">
                        {row.correctCount}/{row.totalQuestions}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-slate-700 tabular-nums">{row.maxStreak}</td>
                      <td className="py-3 px-4 font-mono font-bold text-right text-blue-700 tabular-nums">
                        {row.score.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: ACTIVE GAMEPLAY STAGE
  // ============================================================================
  if (stage === 'playing' && activeDetail && currentQuestion) {
    const totalQuestions = playQuestions.length;
    const progressPercent = Math.round(((currentIndex + (questionLocked ? 1 : 0)) / totalQuestions) * 100);
    const timerPercent = Math.round((timeLeft / activeRoundDuration) * 100);
    const awaitingChestPick =
      (selectedMode === 'BLOOKET_GOLD' || selectedMode === 'CRYPTO_HACK') &&
      chestChoices !== null &&
      pickedChestIndex === null;
    const awaitingSubgameAction =
      awaitingChestPick ||
      (selectedMode === 'FISHING_FRENZY' && fishingState.awaitingCast) ||
      (selectedMode === 'FACTORY_TYCOON' && Boolean(factoryState.draftChoices)) ||
      (selectedMode === 'DECEPTIVE_DINOS' && Boolean(dinoState.sites) && dinoState.pickedIndex === null) ||
      (selectedMode === 'MONSTER_BRAWL' && brawlState.awaitingSkill);

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Top Gameplay HUD */}
        <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStage('lobby')}
                className="px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/10 rounded-lg hover:bg-white/20 cursor-pointer"
              >
                Thoát trận
              </button>
              <div>
                <p className="text-xs text-slate-300">
                  {activeDetail.lesson.subject} · {getGameModeLabel(selectedMode)}
                </p>
                <p className="font-display text-sm font-bold text-white truncate max-w-xs sm:max-w-md">
                  {activeDetail.lesson.title}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-5 tabular-nums">
              <div className="text-right">
                <p className="text-[11px] text-slate-400">Chuỗi đúng</p>
                <p className="font-mono text-base font-bold text-amber-300 inline-flex items-center gap-1">
                  <Flame className="w-4 h-4" />
                  x{streak}
                </p>
              </div>

              <div className="text-right">
                <p className="text-[11px] text-slate-400">
                  {selectedMode === 'BLOOKET_GOLD'
                    ? 'Kho vàng'
                    : selectedMode === 'CRYPTO_HACK'
                    ? 'Ví Crypto'
                    : 'Điểm số'}
                </p>
                <p className="font-mono text-lg font-bold text-emerald-300">
                  {score.toLocaleString('vi-VN')}
                </p>
              </div>
            </div>
          </div>

          {selectedMode === 'BATTLE_ROYALE' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="bg-white/10 rounded-xl p-2.5 space-y-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold text-blue-200 inline-flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5 text-rose-400" />
                    HP của bạn
                  </span>
                  <span className="font-mono font-bold">{playerHp}/100</span>
                </div>
                <div className="h-2 bg-white/15 rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-400 transition-all duration-300" style={{ width: `${playerHp}%` }} />
                </div>
              </div>

              <div className="bg-white/10 rounded-xl p-2.5 space-y-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold text-amber-200 inline-flex items-center gap-1">
                    <Swords className="w-3.5 h-3.5 text-amber-300" />
                    EDU-Bot Đấu trường
                  </span>
                  <span className="font-mono font-bold">{botHp}/100</span>
                </div>
                <div className="h-2 bg-white/15 rounded-full overflow-hidden">
                  <div className="h-full bg-rose-400 transition-all duration-300" style={{ width: `${botHp}%` }} />
                </div>
              </div>
            </div>
          )}

          {/* Progress & Timer */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
              <span>
                Câu {currentIndex + 1} / {totalQuestions} (Không trùng lặp)
              </span>
              {usesCountdown ? (
                <span
                  className={`font-mono font-bold inline-flex items-center gap-1 ${
                    timeLeft <= 5 ? 'text-rose-300' : 'text-blue-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {timeLeft} giây
                </span>
              ) : (
                <span>Tiến độ {progressPercent}%</span>
              )}
            </div>

            <div className="h-2 w-full bg-white/15 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  usesCountdown
                    ? timeLeft <= 5
                      ? 'bg-rose-400'
                      : 'bg-blue-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${usesCountdown ? timerPercent : progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Wayground Power-Up Bar */}
        {selectedMode === 'WAYGROUND' && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
            <span className="text-xs font-semibold text-slate-600">Thẻ trợ giúp trận đấu (mỗi thẻ 1 lần):</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={fiftyFiftyUsed || questionLocked}
                onClick={handleActivateFiftyFifty}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-700" />
                50/50 (Loại 2 đáp án)
              </button>
              <button
                type="button"
                disabled={doubleUsed || questionLocked}
                onClick={handleActivateDouble}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer disabled:cursor-not-allowed ${
                  doubleArmed
                    ? 'bg-amber-100 border-amber-400 text-amber-900'
                    : 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200 disabled:opacity-45'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-amber-700" />
                {doubleArmed ? 'Đang kích hoạt x2' : 'Nhân đôi x2'}
              </button>
            </div>
          </div>
        )}

        <BlooketGamePanels
          mode={selectedMode}
          score={score}
          questionLocked={questionLocked}
          cafe={cafeState}
          onServeCafeCustomer={handleServeCafeCustomer}
          onUpgradeCafeKitchen={handleUpgradeCafeKitchen}
          td={tdState}
          onUpgradeTower={handleUpgradeTower}
          fishing={fishingState}
          onCastFishingRod={handleCastFishingRod}
          factory={factoryState}
          onHireFactoryWorker={handleHireFactoryWorker}
          dino={dinoState}
          onPickDinoSite={handlePickDinoSite}
          brawl={brawlState}
          onCastBrawlSkill={handleCastBrawlSkill}
        />

        {guardWarning && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{guardWarning}</span>
          </div>
        )}

        {/* Question Card */}
        <div
          {...elementGuardProps}
          {...blockSelectProps}
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 edulmt-no-copy select-none"
        >
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-snug">
            {currentQuestion.questionText}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {currentQuestion.options.map((optText, idx) => {
              const isEliminated = eliminatedIndices.includes(idx);
              const isSelected = selectedOption === idx;
              const isCorrectOption = idx === currentQuestion.correctIndex;

              let buttonStyle =
                'bg-slate-50 border-slate-200 text-slate-900 hover:border-blue-600 hover:bg-blue-50/60';
              if (isEliminated) {
                buttonStyle = 'bg-slate-100 border-slate-200 text-slate-400 opacity-40 line-through';
              } else if (questionLocked) {
                if (isCorrectOption) {
                  buttonStyle = 'bg-emerald-50 border-emerald-600 text-emerald-950 font-semibold';
                } else if (isSelected) {
                  buttonStyle = 'bg-red-50 border-red-500 text-red-900';
                } else {
                  buttonStyle = 'bg-slate-50 border-slate-200 text-slate-500 opacity-70';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={questionLocked || isEliminated}
                  onClick={() => handleSelectAnswer(idx)}
                  className={`min-h-[58px] px-4 py-3.5 text-left border-2 rounded-xl flex items-center gap-3 transition-colors cursor-pointer disabled:cursor-default ${buttonStyle}`}
                >
                  <span className="w-7 h-7 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 flex items-center justify-center shrink-0">
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="text-sm leading-snug flex-1">{optText}</span>
                  {questionLocked && isCorrectOption && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  )}
                  {questionLocked && isSelected && !isCorrectOption && (
                    <XCircle className="w-5 h-5 text-red-700 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Blooket Gold or Crypto Hack Picker after correct answer */}
          {(selectedMode === 'BLOOKET_GOLD' || selectedMode === 'CRYPTO_HACK') && chestChoices && (
            <div
              className={`rounded-xl border p-5 space-y-4 ${
                selectedMode === 'CRYPTO_HACK'
                  ? 'border-indigo-200 bg-indigo-50'
                  : 'border-amber-200 bg-amber-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                  {selectedMode === 'CRYPTO_HACK' ? (
                    <KeyRound className="w-4 h-4 text-indigo-700" />
                  ) : (
                    <Coins className="w-4 h-4 text-amber-700" />
                  )}
                  {selectedMode === 'CRYPTO_HACK'
                    ? 'Chính xác! Chọn 1 trong 3 Khối Dữ Liệu Crypto'
                    : 'Chính xác! Chọn 1 trong 3 Rương Kho Báu bí mật'}
                </h4>
                <span className="text-xs text-slate-700">
                  {pickedChestIndex === null
                    ? 'Nhấn để mở'
                    : selectedMode === 'CRYPTO_HACK'
                    ? 'Đã giải mã'
                    : 'Đã mở kho báu'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {chestChoices.map((chest, idx) => {
                  const isPicked = pickedChestIndex === idx;
                  const isRevealed = pickedChestIndex !== null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isRevealed}
                      onClick={() => handlePickChest(idx)}
                      className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer disabled:cursor-default ${
                        !isRevealed
                          ? 'bg-white border-amber-300 hover:border-amber-600 hover:-translate-y-0.5'
                          : isPicked
                          ? chest.tone === 'risk'
                            ? 'bg-red-50 border-red-500'
                            : 'bg-emerald-50 border-emerald-600'
                          : 'bg-white/70 border-slate-200 opacity-65'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-800">
                        {selectedMode === 'CRYPTO_HACK' ? `Khối #${idx + 1}` : `Rương #${idx + 1}`}
                      </p>
                      {isRevealed ? (
                        <div className="mt-1.5">
                          <p className="font-display text-sm font-bold text-slate-900">{chest.label}</p>
                          <p className="mt-0.5 text-xs text-slate-600">{chest.detail}</p>
                        </div>
                      ) : (
                        <p className="mt-1.5 text-xs font-semibold text-slate-700">Chạm để mở thưởng</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Answer Feedback & Next Action */}
          {questionLocked && (
            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 flex-1">
                <p
                  className={`text-sm font-bold ${
                    selectedOption === currentQuestion.correctIndex ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {selectedOption === -1
                    ? 'Hết thời gian suy nghĩ!'
                    : selectedOption === currentQuestion.correctIndex
                    ? `Chính xác! +${lastPointsEarned.toLocaleString('vi-VN')} ${
                        selectedMode === 'BLOOKET_GOLD'
                          ? 'Vàng'
                          : selectedMode === 'CRYPTO_HACK'
                          ? 'Crypto'
                          : 'điểm'
                      }`
                    : 'Chưa chính xác!'}
                </p>
                <p className="text-xs leading-relaxed text-slate-600">{currentQuestion.explanation}</p>
              </div>

              <button
                type="button"
                disabled={awaitingSubgameAction}
                onClick={handleNextQuestion}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {awaitingSubgameAction
                  ? 'Hãy hoàn tất thao tác Blooket ở trên trước'
                  : currentIndex + 1 >= totalQuestions
                  ? 'Hoàn thành & Xem kết quả'
                  : 'Câu tiếp theo'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER: RESULTS & LEADERBOARD VIEW
  // ============================================================================
  if (stage === 'results' && activeDetail) {
    const correctCount = answers.filter((a) => a.isCorrect).length;
    const totalQuestions = Math.max(answers.length, playQuestions.length);
    const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-blue-700">
                Tổng kết · {activeDetail.lesson.subject} · {getGameModeLabel(selectedMode)}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {activeDetail.lesson.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => startMatch(selectedMode)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Chơi lại (Không trùng câu)
              </button>
              <button
                type="button"
                onClick={() => setStage('lobby')}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Đổi chế độ chơi
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage('catalog');
                  setActiveDetail(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Môn học khác
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-xs text-slate-500">
                {selectedMode === 'BLOOKET_GOLD'
                  ? 'Tổng Vàng đạt được'
                  : selectedMode === 'CRYPTO_HACK'
                  ? 'Tổng Crypto'
                  : 'Tổng điểm'}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-700">
                {score.toLocaleString('vi-VN')}
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-xs text-slate-500">Tỉ lệ chính xác</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">{accuracy}%</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-xs text-slate-500">Số câu đúng</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {correctCount}/{totalQuestions}
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <p className="text-xs text-slate-500">Chuỗi đúng dài nhất</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-700">{maxStreak}</p>
            </div>
          </div>

          {!token ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-900">
              <span>
                Bạn đang trải nghiệm nhanh không cần đăng nhập. Đăng nhập hoặc tạo tài khoản Học sinh để lưu điểm lên Bảng xếp hạng TriThức Quest.
              </span>
              {onRequestLogin && (
                <button
                  type="button"
                  onClick={onRequestLogin}
                  className="px-3.5 py-2 font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Đăng nhập / Đăng ký lưu điểm
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              {submittingAttempt
                ? 'Đang lưu kết quả & cộng Xu lên máy chủ...'
                : attemptSaved
                ? `Kết quả đã được ghi nhận vào Bảng xếp hạng TriThức Quest${
                    lastCoinsEarned > 0
                      ? ` · Nhận +${lastCoinsEarned} Xu${lastCoinsDoubled ? ' (x2 Thẻ Xu!)' : ''}`
                      : ''
                  }.`
                : 'Đã hoàn thành lượt luyện tập.'}
            </p>
          )}
        </div>

        {guardWarning && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{guardWarning}</span>
          </div>
        )}

        {/* Review Answers */}
        <div
          {...elementGuardProps}
          {...blockSelectProps}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 edulmt-no-copy select-none"
        >
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-base font-bold text-slate-900">Xem lại đáp án & giải thích</h3>
          </div>

          <div className="space-y-3">
            {playQuestions.slice(0, answers.length).map((q, idx) => {
              const rec = answers[idx];
              const isCorrect = rec?.isCorrect ?? false;
              const pickedLabel =
                rec && rec.selectedIndex >= 0 ? q.options[rec.selectedIndex] : 'Hết giờ / Chưa chọn';
              return (
                <div key={q.id} className="p-4 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900">
                      Câu {idx + 1}: {q.questionText}
                    </p>
                    <span
                      className={`text-xs font-bold whitespace-nowrap ${
                        isCorrect ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {isCorrect ? 'Đúng' : 'Sai'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Bạn chọn: <span className="font-medium text-slate-800">{pickedLabel}</span> · Đáp án đúng:{' '}
                    <span className="font-semibold text-emerald-700">{q.options[q.correctIndex]}</span>
                  </p>
                  <p className="text-xs text-slate-500">{q.explanation}</p>
                  {onAskAiTutor && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onAskAiTutor({
                            subject: activeDetail.lesson.subject,
                            gradeLevel: activeDetail.lesson.gradeLevel,
                            prompt: `Giải thích kỹ hơn giúp mình câu hỏi này và cách làm đúng: "${q.questionText}" (Đáp án đúng: "${q.options[q.correctIndex]}").`,
                          })
                        }
                        className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Hỏi Gia sư AI giải thích sâu câu này
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Leaderboard */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-600" />
              <h3 className="font-display text-base font-bold text-slate-900">Bảng xếp hạng cập nhật</h3>
            </div>
            <span className="text-xs text-slate-500">Top 10</span>
          </div>
          {leaderboard.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">Chưa có lượt lưu điểm nào.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="py-3 px-4">Hạng</th>
                    <th className="py-3 px-4">Thành viên</th>
                    <th className="py-3 px-4">Chế độ</th>
                    <th className="py-3 px-4 text-right">Đúng</th>
                    <th className="py-3 px-4 text-right">Điểm / Vàng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {leaderboard.map((row, idx) => (
                    <tr key={row.id}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 tabular-nums">#{idx + 1}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{row.fullName}</p>
                        <p className="font-mono text-slate-500">@{row.username}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{getGameModeLabel(row.gameMode)}</td>
                      <td className="py-3 px-4 font-mono text-right text-slate-700 tabular-nums">
                        {row.correctCount}/{row.totalQuestions}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold text-right text-blue-700 tabular-nums">
                        {row.score.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
