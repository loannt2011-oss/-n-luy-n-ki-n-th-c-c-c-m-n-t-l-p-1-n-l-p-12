import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  RefreshCw,
  ShieldAlert,
  Swords,
  Trophy,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { useNoCopyPasteGuard } from '../lib/noCopyPaste';
import type {
  GameMode,
  LessonSummary,
  OnlineArenaRoomSnapshot,
  PublicArenaRoomSummary,
  SafeUser,
} from '../types';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const ARENA_MODES: Array<{ mode: GameMode; label: string; desc: string }> = [
  {
    mode: 'BATTLE_ROYALE',
    label: 'Sinh tồn 1v1 (Trừ HP)',
    desc: 'Trả lời đúng và nhanh để tấn công thanh HP đối thủ; sai bị mất 12 HP.',
  },
  {
    mode: 'WAYGROUND',
    label: 'Wayground Đấu trường Tốc độ',
    desc: 'Tính điểm theo tốc độ phản xạ và hệ số chuỗi đúng liên tiếp.',
  },
  {
    mode: 'BLOOKET_GOLD',
    label: 'Blooket Kho Báu Vàng',
    desc: 'Mở thưởng vàng tự động sau mỗi câu đúng để tranh top kho báu.',
  },
  {
    mode: 'CRYPTO_HACK',
    label: 'Giải mã Crypto Hack',
    desc: 'Tích lũy Crypto và có cơ hội hack 12% Crypto từ người dẫn đầu.',
  },
  {
    mode: 'CAFE_BLITZ',
    label: 'Blooket Quán Cà Phê (Café)',
    desc: 'Trả lời đúng để phục vụ khách hàng và tích lũy tiền thưởng Café.',
  },
  {
    mode: 'TOWER_DEFENSE',
    label: 'Blooket Thủ Thành Tri Thức',
    desc: 'Tích Mana phòng thủ và triển khai tháp pháo bảo vệ thành trì.',
  },
  {
    mode: 'FISHING_FRENZY',
    label: 'Blooket Câu Cá Đại Dương',
    desc: 'Thả cần câu trúng cá hiếm nặng ký sau mỗi câu trả lời chính xác.',
  },
  {
    mode: 'FACTORY_TYCOON',
    label: 'Blooket Nhà Máy Tỷ Phú',
    desc: 'Mở rộng dây chuyền công nhân Blook sinh lợi qua từng vòng hỏi.',
  },
  {
    mode: 'DECEPTIVE_DINOS',
    label: 'Blooket Khủng Long Hóa Thạch',
    desc: 'Khai quật hóa thạch cổ đại và nhân bội điểm thưởng mạo hiểm.',
  },
  {
    mode: 'MONSTER_BRAWL',
    label: 'Blooket Đấu Trường Quái Vật',
    desc: 'Tiêu diệt làn sóng quái vật bằng tốc độ giải câu hỏi chuẩn xác.',
  },
  {
    mode: 'SPEED_RUSH',
    label: 'Chạy đua Tăng tốc 12s',
    desc: 'Nhịp độ siêu nhanh 12 giây mỗi câu, thưởng điểm phản xạ tối đa.',
  },
];

function getArenaModeTitle(mode: GameMode): string {
  return ARENA_MODES.find((m) => m.mode === mode)?.label ?? mode;
}

interface OnlineArenaViewProps {
  token: string | null;
  user: SafeUser | null;
  lessons: LessonSummary[];
  initialLessonId?: string;
  onExitArena: () => void;
  onMatchFinished?: () => void;
}

export default function OnlineArenaView({
  token,
  user,
  lessons,
  initialLessonId,
  onExitArena,
  onMatchFinished,
}: OnlineArenaViewProps) {
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsError, setWsError] = useState<string | null>(null);

  const [publicRooms, setPublicRooms] = useState<PublicArenaRoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<OnlineArenaRoomSnapshot | null>(null);

  const [playerName, setPlayerName] = useState(user?.fullName ?? '');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [selectedLessonId, setSelectedLessonId] = useState(
    initialLessonId || lessons[0]?.id || ''
  );
  const [selectedMode, setSelectedMode] = useState<GameMode>('BATTLE_ROYALE');
  const [submittedRoundIdx, setSubmittedRoundIdx] = useState<number | null>(null);
  const notifiedFinishedRef = useRef(false);

  const { guardWarning, elementGuardProps, blockSelectProps } = useNoCopyPasteGuard(
    Boolean(activeRoom && activeRoom.status === 'ACTIVE')
  );

  const gradeOptions = useMemo(() => {
    const order = [
      'Mầm non (3–5 tuổi)',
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
      'Người lớn (18+)',
      'Tất cả các lớp',
      'Mọi lứa tuổi',
    ];
    const unique = Array.from(new Set(lessons.map((l) => l.gradeLevel)));
    return unique.sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return a.localeCompare(b, 'vi');
    });
  }, [lessons]);

  const subjectOptions = useMemo(
    () => Array.from(new Set(lessons.map((l) => l.subject))),
    [lessons]
  );

  const filteredArenaLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (gradeFilter !== 'ALL' && l.gradeLevel !== gradeFilter) return false;
      if (subjectFilter !== 'ALL' && l.subject !== subjectFilter) return false;
      return true;
    });
  }, [lessons, gradeFilter, subjectFilter]);

  useEffect(() => {
    if (filteredArenaLessons.length > 0 && !filteredArenaLessons.some((l) => l.id === selectedLessonId)) {
      setSelectedLessonId(filteredArenaLessons[0].id);
    }
  }, [filteredArenaLessons, selectedLessonId]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/arena`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      setWsError(null);
      ws.send(JSON.stringify({ type: 'list_rooms' }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        if (msg.type === 'rooms_list' && Array.isArray(msg.rooms)) {
          setPublicRooms(msg.rooms as PublicArenaRoomSummary[]);
        } else if (msg.type === 'room_state' && msg.room) {
          const roomSnap = msg.room as OnlineArenaRoomSnapshot;
          setActiveRoom(roomSnap);
          setWsError(null);
          if (roomSnap.status === 'FINISHED' && !notifiedFinishedRef.current) {
            notifiedFinishedRef.current = true;
            onMatchFinished?.();
          }
          if (roomSnap.status !== 'FINISHED') {
            notifiedFinishedRef.current = false;
          }
        } else if (msg.type === 'left_room') {
          setActiveRoom(null);
          setSubmittedRoundIdx(null);
        } else if (msg.type === 'error' && typeof msg.error === 'string') {
          setWsError(msg.error);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      setWsError('Không thể kết nối máy chủ Đấu trường Online. Vui lòng thử tải lại.');
    };

    ws.onclose = () => {
      setWsConnected(false);
    };

    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'leave_room' }));
      }
      ws.close();
      wsRef.current = null;
    };
  }, [onMatchFinished]);

  function sendWs(payload: unknown) {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setWsError('Kết nối WebSocket chưa sẵn sàng. Đang thử kết nối lại...');
      return;
    }
    ws.send(JSON.stringify(payload));
  }

  function handleFindOrCreateMatch(forceNew = false) {
    if (!selectedLessonId) {
      setWsError('Vui lòng chọn một bài học để mở đấu trường.');
      return;
    }
    setWsError(null);
    setSubmittedRoundIdx(null);
    sendWs({
      type: 'find_or_create_match',
      lessonId: selectedLessonId,
      gameMode: selectedMode,
      playerName: playerName.trim() || user?.fullName || 'Chiến binh TriThức Quest',
      token: token ?? undefined,
      forceNew,
    });
  }

  function handleJoinSpecificRoom(roomId: string) {
    setWsError(null);
    setSubmittedRoundIdx(null);
    sendWs({
      type: 'join_room',
      roomId,
      playerName: playerName.trim() || user?.fullName || 'Chiến binh TriThức Quest',
      token: token ?? undefined,
    });
  }

  function handleLeaveRoom() {
    sendWs({ type: 'leave_room' });
    setActiveRoom(null);
    setSubmittedRoundIdx(null);
  }

  function handleAnswerQuestion(optionIdx: number) {
    if (!activeRoom || activeRoom.status !== 'ACTIVE' || activeRoom.roundResolved) return;
    if (submittedRoundIdx === activeRoom.currentQuestionIndex) return;
    setSubmittedRoundIdx(activeRoom.currentQuestionIndex);
    sendWs({
      type: 'submit_answer',
      questionIndex: activeRoom.currentQuestionIndex,
      selectedIndex: optionIdx,
    });
  }

  // ============================================================================
  // RENDER 1: WAITING ROOM (30s COUNTDOWN -> AUTO BOT MATCH)
  // ============================================================================
  if (activeRoom && activeRoom.status === 'WAITING') {
    const countdownPercent = Math.max(0, Math.min(100, Math.round((activeRoom.waitingSeconds / 30) * 100)));

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-blue-300">
                Phòng Đấu trường Online · Mã phòng {activeRoom.id}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                {activeRoom.lessonTitle}
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                {activeRoom.subject} · {activeRoom.gradeLevel} · {getArenaModeTitle(activeRoom.gameMode)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLeaveRoom}
              className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-white/10 rounded-lg hover:bg-white/20 cursor-pointer"
            >
              Rời phòng chờ
            </button>
          </div>

          {/* 30-second countdown box */}
          <div className="bg-white/10 border border-white/15 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-white">
                    Đang chờ đối thủ trực tuyến tham gia...
                  </p>
                  <p className="text-xs text-slate-300">
                    Nếu chưa có người chơi khác sau 30 giây, máy chủ sẽ tự động ghép đấu cùng Bot thông minh TriThức Quest.
                  </p>
                </div>
              </div>

              <span className="font-mono text-3xl font-bold text-amber-300 tabular-nums shrink-0">
                {activeRoom.waitingSeconds}s
              </span>
            </div>

            <div className="h-2.5 w-full bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-500"
                style={{ width: `${countdownPercent}%` }}
              />
            </div>
          </div>

          {/* Players currently in waiting room */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-300">
              Người chơi đã sẵn sàng trong phòng ({activeRoom.players.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeRoom.players.map((p) => (
                <div
                  key={p.id}
                  className="bg-white/10 border border-white/15 rounded-xl px-4 py-3 flex items-center justify-between"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      {p.name} {p.isSelf ? '(Bạn)' : ''}
                    </p>
                    <p className="text-xs text-slate-300">{p.roleLabel}</p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                </div>
              ))}
              <div className="border border-dashed border-white/25 rounded-xl px-4 py-3 flex items-center gap-2.5 text-slate-300">
                <Bot className="w-4 h-4 text-blue-300 shrink-0" />
                <span className="text-xs">
                  Đang đợi người chơi #2 hoặc EDU-Bot sau {activeRoom.waitingSeconds}s...
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER 2: ACTIVE REALTIME ARENA MATCH
  // ============================================================================
  if (activeRoom && activeRoom.status === 'ACTIVE' && activeRoom.currentQuestion) {
    const q = activeRoom.currentQuestion;
    const selfPlayer = activeRoom.players.find((p) => p.isSelf);
    const hasAnsweredSelf =
      Boolean(selfPlayer?.answeredCurrentRound) || submittedRoundIdx === activeRoom.currentQuestionIndex;

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Match HUD */}
        <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/10 rounded-lg hover:bg-white/20 cursor-pointer"
              >
                Thoát đấu trường
              </button>
              <div>
                <p className="text-xs text-blue-300 font-semibold">
                  {activeRoom.isBotMatch ? 'Đấu trường Bot TriThức Quest (Sau 30s)' : 'Đấu trường PvP Trực tuyến'} ·{' '}
                  {getArenaModeTitle(activeRoom.gameMode)}
                </p>
                <p className="font-display text-sm font-bold text-white truncate max-w-md">
                  {activeRoom.lessonTitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 tabular-nums">
              <span className="text-xs text-slate-300">
                Câu {activeRoom.currentQuestionIndex + 1} / {activeRoom.totalQuestions}
              </span>
              <span
                className={`font-mono text-base font-bold inline-flex items-center gap-1 ${
                  activeRoom.questionTimeLeft <= 5 ? 'text-rose-300' : 'text-amber-300'
                }`}
              >
                <Clock className="w-4 h-4" />
                {activeRoom.questionTimeLeft}s
              </span>
            </div>
          </div>

          {/* Live Player Scoreboards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeRoom.players.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl p-3 border ${
                  p.isSelf
                    ? 'bg-blue-950/60 border-blue-400/50'
                    : 'bg-white/10 border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {p.isBot ? (
                      <Bot className="w-4 h-4 text-amber-300 shrink-0" />
                    ) : (
                      <Users className="w-4 h-4 text-blue-300 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        {p.name} {p.isSelf ? '(Bạn)' : ''}
                      </p>
                      <p className="text-[11px] text-slate-300">
                        {p.answeredCurrentRound ? 'Đã khóa đáp án' : 'Đang chọn...'}
                        {p.lastEventNote ? ` · ${p.lastEventNote}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-mono text-base font-bold text-emerald-300">
                      {p.score.toLocaleString('vi-VN')}
                    </p>
                    <p className="text-[11px] text-amber-300 inline-flex items-center gap-1">
                      <Flame className="w-3 h-3" />
                      x{p.streak}
                    </p>
                  </div>
                </div>

                {activeRoom.gameMode === 'BATTLE_ROYALE' && (
                  <div className="mt-2 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-rose-200 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-3 h-3" />
                        HP
                      </span>
                      <span className="font-mono font-bold">{p.hp}/100</span>
                    </div>
                    <div className="h-1.5 w-full bg-white/15 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          p.hp > 50 ? 'bg-emerald-400' : p.hp > 25 ? 'bg-amber-400' : 'bg-rose-500'
                        }`}
                        style={{ width: `${p.hp}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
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

        {/* Question Panel */}
        <div
          {...elementGuardProps}
          {...blockSelectProps}
          className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 edulmt-no-copy select-none"
        >
          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-snug">
            {q.questionText}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {q.options.map((optText, idx) => {
              const isSelfPicked = selfPlayer?.lastSelectedIndex === idx;
              const isCorrectOpt = q.correctIndex === idx;

              let btnClass =
                'bg-slate-50 border-slate-200 text-slate-900 hover:border-blue-600 hover:bg-blue-50/60';
              if (activeRoom.roundResolved && q.correctIndex !== null) {
                if (isCorrectOpt) {
                  btnClass = 'bg-emerald-50 border-emerald-600 text-emerald-950 font-semibold';
                } else if (isSelfPicked) {
                  btnClass = 'bg-red-50 border-red-500 text-red-900';
                } else {
                  btnClass = 'bg-slate-50 border-slate-200 text-slate-500 opacity-65';
                }
              } else if (isSelfPicked) {
                btnClass = 'bg-blue-50 border-blue-600 text-blue-950 font-semibold';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={hasAnsweredSelf || activeRoom.roundResolved}
                  onClick={() => handleAnswerQuestion(idx)}
                  className={`min-h-[58px] px-4 py-3.5 text-left border-2 rounded-xl flex items-center gap-3 transition-colors cursor-pointer disabled:cursor-default ${btnClass}`}
                >
                  <span className="w-7 h-7 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800 flex items-center justify-center shrink-0">
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="text-sm leading-snug flex-1">{optText}</span>
                  {activeRoom.roundResolved && isCorrectOpt && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  )}
                  {activeRoom.roundResolved && isSelfPicked && !isCorrectOpt && (
                    <XCircle className="w-5 h-5 text-red-700 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {hasAnsweredSelf && !activeRoom.roundResolved && (
            <p className="text-xs font-semibold text-blue-700">
              Bạn đã khóa đáp án! Đang chờ đối thủ hoàn tất lượt trả lời...
            </p>
          )}

          {activeRoom.roundResolved && q.explanation && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1">
              <p className="font-bold text-slate-900">Giải thích & Tự động chuyển câu tiếp theo...</p>
              <p>{q.explanation}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER 3: MATCH RESULTS PODIUM
  // ============================================================================
  if (activeRoom && activeRoom.status === 'FINISHED') {
    const winner = activeRoom.players[0];
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-blue-700">
                Kết quả {activeRoom.isBotMatch ? 'Đấu với Bot TriThức Quest' : 'Đấu trường PvP Online'} ·{' '}
                {getArenaModeTitle(activeRoom.gameMode)}
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 flex items-center gap-2">
                <Trophy className="w-6 h-6 text-amber-600 shrink-0" />
                {winner?.isSelf
                  ? 'Chúc mừng! Bạn đã giành chiến thắng!'
                  : `${winner?.name ?? 'Đối thủ'} dẫn đầu trận đấu`}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
              >
                Tìm trận mới
              </button>
              <button
                type="button"
                onClick={() => {
                  handleLeaveRoom();
                  onExitArena();
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Quay lại kho bài học
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <th className="py-3 px-4">Hạng</th>
                  <th className="py-3 px-4">Người chơi</th>
                  <th className="py-3 px-4 text-right">Đúng</th>
                  <th className="py-3 px-4 text-right">Chuỗi</th>
                  {activeRoom.gameMode === 'BATTLE_ROYALE' && (
                    <th className="py-3 px-4 text-right">HP còn lại</th>
                  )}
                  <th className="py-3 px-4 text-right">Tổng điểm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {activeRoom.players.map((p, idx) => (
                  <tr key={p.id} className={p.isSelf ? 'bg-blue-50/60' : ''}>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900 tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900">
                        {p.name} {p.isSelf ? '(Bạn)' : p.isBot ? '(Bot)' : ''}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-slate-700 tabular-nums">
                      {p.correctCount}/{activeRoom.totalQuestions}
                    </td>
                    <td className="py-3 px-4 font-mono text-right text-slate-700 tabular-nums">
                      {p.maxStreak}
                    </td>
                    {activeRoom.gameMode === 'BATTLE_ROYALE' && (
                      <td className="py-3 px-4 font-mono text-right text-rose-700 tabular-nums">
                        {p.hp}
                      </td>
                    )}
                    <td className="py-3 px-4 font-mono font-bold text-right text-blue-700 tabular-nums">
                      {p.score.toLocaleString('vi-VN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // RENDER 4: MATCHMAKING LOBBY & OPEN ROOMS LIST
  // ============================================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExitArena}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại kho bài học
        </button>

        <span className="text-xs font-semibold text-slate-600">
          Đấu trường Online thời gian thực · Tự động ghép Bot sau 30 giây chờ
        </span>
      </div>

      {wsError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {wsError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Matchmaking Setup Card */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Swords className="w-5 h-5 text-blue-700" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Mở hoặc Ghép trận Đấu trường Online
              </h2>
              <p className="text-xs text-slate-500">
                Chọn bài học và chế độ thi đấu. Phòng chờ tối đa 30 giây — có người vào là đấu ngay, hết 30s tự động đấu với Bot.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="arenaPlayerName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tên hiển thị trong đấu trường
              </label>
              <input
                id="arenaPlayerName"
                type="text"
                maxLength={40}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Nhập tên của bạn..."
                className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="arenaGradeFilter" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Lọc theo Lớp / Lứa tuổi
                </label>
                <select
                  id="arenaGradeFilter"
                  value={gradeFilter}
                  onChange={(e) => setGradeFilter(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  <option value="ALL">Tất cả khối lớp ({lessons.length})</option>
                  {gradeOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="arenaSubjectFilter" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Lọc theo Môn học
                </label>
                <select
                  id="arenaSubjectFilter"
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                >
                  <option value="ALL">Tất cả môn ({subjectOptions.length})</option>
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="arenaLesson" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Chọn bài học thi đấu ({filteredArenaLessons.length} bài phù hợp)
              </label>
              <select
                id="arenaLesson"
                value={selectedLessonId}
                onChange={(e) => setSelectedLessonId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {filteredArenaLessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    [{l.gradeLevel} · {l.subject}] {l.title} ({l.questionCount} câu)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Chọn chế độ đấu trường</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ARENA_MODES.map((m) => (
                <button
                  key={m.mode}
                  type="button"
                  onClick={() => setSelectedMode(m.mode)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    selectedMode === m.mode
                      ? 'bg-blue-50 border-blue-600'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">{m.label}</p>
                  <p className="mt-1 text-[11px] text-slate-600 leading-snug">{m.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={!wsConnected || !selectedLessonId}
              onClick={() => handleFindOrCreateMatch(false)}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-xl hover:bg-blue-800 disabled:bg-slate-300 cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              Tìm trận Online (Đếm ngược 30s)
            </button>
            <button
              type="button"
              disabled={!wsConnected || !selectedLessonId}
              onClick={() => handleFindOrCreateMatch(true)}
              className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-xl hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Tạo phòng riêng mới
            </button>
          </div>
        </section>

        {/* Active Public Rooms List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Phòng đang chờ đối thủ
                </h3>
                <p className="text-xs text-slate-500">
                  Nhấn vào phòng để đấu PvP trực tiếp trước khi hết 30s.
                </p>
              </div>
              <button
                type="button"
                onClick={() => sendWs({ type: 'list_rooms' })}
                aria-label="Làm mới danh sách phòng"
                className="p-2 text-slate-500 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {publicRooms.length === 0 ? (
              <div className="p-8 border border-dashed border-slate-200 rounded-xl text-center space-y-2">
                <p className="text-xs text-slate-500">
                  Hiện chưa có phòng nào đang chờ. Nhấn "Tìm trận Online" để mở phòng — sau 30s chưa có đối thủ, Bot sẽ vào đấu ngay cùng bạn!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {publicRooms.map((room) => (
                  <div
                    key={room.id}
                    className="p-3.5 border border-slate-200 rounded-xl flex items-center justify-between gap-3 bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{room.lessonTitle}</p>
                      <p className="text-[11px] text-slate-600">
                        Chủ phòng: {room.hostName} · {getArenaModeTitle(room.gameMode)}
                      </p>
                      <p className="text-[11px] font-mono text-amber-700 tabular-nums mt-0.5">
                        {room.status === 'WAITING'
                          ? `Đang chờ: còn ${room.waitingSeconds}s · ${room.humanCount} người`
                          : `Đang thi đấu (${room.playerCount} đấu thủ)`}
                      </p>
                    </div>

                    {room.status === 'WAITING' && (
                      <button
                        type="button"
                        onClick={() => handleJoinSpecificRoom(room.id)}
                        className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Vào đấu ngay
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
