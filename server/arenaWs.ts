import crypto from 'node:crypto';
import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { db, findUserById, normalizeQuestionText } from './db.ts';
import type { GameMode, LessonQuestionRow, LessonRow } from './db.ts';
import { verifyAuthToken } from './security.ts';

const MATCHMAKING_TIMEOUT_MS = 30_000;
const ROUND_REVEAL_DELAY_MS = 2_000;
const DEFAULT_ROUND_DURATION_MS = 18_000;
const SPEED_RUSH_ROUND_MS = 12_000;

const VALID_ARENA_MODES = new Set<GameMode>([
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

const BOT_NAMES = [
  'EDU-Bot Alpha',
  'Bot Robotics LMT',
  'Bot Chiến Binh AI',
  'Bot Tinh Anh',
  'EDU-Bot Nova',
];

interface ArenaQuestion {
  id: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface ArenaPlayer {
  id: string;
  userId: string | null;
  name: string;
  roleLabel: string;
  isBot: boolean;
  connected: boolean;
  ws: WebSocket | null;
  score: number;
  hp: number;
  streak: number;
  maxStreak: number;
  correctCount: number;
  answeredCurrentRound: boolean;
  lastSelectedIndex: number | null;
  lastAnswerCorrect: boolean | null;
  lastEventNote: string | null;
  answers: Array<{ questionId: string; selectedIndex: number }>;
  botPlannedAnswerAt: number | null;
  botPlannedOption: number | null;
}

interface ArenaRoom {
  id: string;
  lessonId: string;
  lessonTitle: string;
  subject: string;
  gradeLevel: string;
  gameMode: GameMode;
  status: 'WAITING' | 'ACTIVE' | 'FINISHED';
  isBotMatch: boolean;
  createdAt: number;
  matchmakingEndsAt: number;
  lastBroadcastSecond: number;
  questions: ArenaQuestion[];
  currentQuestionIndex: number;
  questionStartedAt: number;
  questionDurationMs: number;
  roundResolved: boolean;
  roundAdvanceAt: number | null;
  players: Map<string, ArenaPlayer>;
  resultsSaved: boolean;
}

export interface PublicRoomSummary {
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

const rooms = new Map<string, ArenaRoom>();
const clientSubscriptions = new Set<WebSocket>();
const wsToClientMeta = new Map<WebSocket, { roomId: string | null; playerId: string | null }>();
// Remember recently seen question IDs per player identity to minimize repetition across rounds
const recentlySeenByUser = new Map<string, Set<string>>();

function getRoundDurationMs(mode: GameMode): number {
  return mode === 'SPEED_RUSH' ? SPEED_RUSH_ROUND_MS : DEFAULT_ROUND_DURATION_MS;
}

function loadDeduplicatedQuestionsForArena(
  lessonId: string,
  playerKeys: string[]
): ArenaQuestion[] {
  const rows = db
    .prepare('SELECT * FROM lesson_questions WHERE lesson_id = ? ORDER BY sort_order ASC')
    .all(lessonId) as unknown as LessonQuestionRow[];

  const seenText = new Set<string>();
  const uniqueList: ArenaQuestion[] = [];

  for (const row of rows) {
    const norm = normalizeQuestionText(row.question_text);
    if (seenText.has(norm)) continue;
    seenText.add(norm);

    let options: string[] = [];
    try {
      const parsed = JSON.parse(row.options_json);
      if (Array.isArray(parsed)) {
        options = parsed.map((item) => String(item));
      }
    } catch {
      options = [];
    }
    if (options.length !== 4) continue;

    uniqueList.push({
      id: row.id,
      questionText: row.question_text,
      options,
      correctIndex: row.correct_index,
      explanation: row.explanation,
    });
  }

  // Prioritize unseen questions first across consecutive matches
  const seenIds = new Set<string>();
  for (const key of playerKeys) {
    const set = recentlySeenByUser.get(key);
    if (set) {
      set.forEach((id) => seenIds.add(id));
    }
  }

  const unseen = uniqueList.filter((q) => !seenIds.has(q.id)).sort(() => Math.random() - 0.5);
  const seen = uniqueList.filter((q) => seenIds.has(q.id)).sort(() => Math.random() - 0.5);
  const combined = [...unseen, ...seen];

  // Record in memory for players (reset if we exhausted all questions in the lesson)
  for (const key of playerKeys) {
    let set = recentlySeenByUser.get(key);
    if (!set) {
      set = new Set<string>();
      recentlySeenByUser.set(key, set);
    }
    if (unseen.length === 0) {
      for (const q of uniqueList) {
        set.delete(q.id);
      }
    }
    for (const q of combined) {
      set.add(q.id);
    }
  }

  return combined;
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore transient closed socket writes
  }
}

export function listPublicArenaRooms(): PublicRoomSummary[] {
  const now = Date.now();
  const summaries: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.status === 'FINISHED') continue;
    const playersArr = Array.from(room.players.values());
    const humanCount = playersArr.filter((p) => !p.isBot && p.connected).length;
    if (humanCount === 0) continue;

    const host = playersArr.find((p) => !p.isBot) ?? playersArr[0];
    summaries.push({
      id: room.id,
      lessonId: room.lessonId,
      lessonTitle: room.lessonTitle,
      subject: room.subject,
      gradeLevel: room.gradeLevel,
      gameMode: room.gameMode,
      status: room.status,
      playerCount: playersArr.length,
      humanCount,
      waitingSeconds:
        room.status === 'WAITING'
          ? Math.max(0, Math.ceil((room.matchmakingEndsAt - now) / 1000))
          : 0,
      hostName: host?.name ?? 'Người chơi',
    });
  }
  return summaries;
}

function broadcastRoomList(): void {
  const payload = {
    type: 'rooms_list',
    rooms: listPublicArenaRooms(),
  };
  for (const ws of clientSubscriptions) {
    sendJson(ws, payload);
  }
}

function serializeRoomForPlayer(room: ArenaRoom, viewerPlayerId: string | null) {
  const now = Date.now();
  const waitingSeconds =
    room.status === 'WAITING'
      ? Math.max(0, Math.ceil((room.matchmakingEndsAt - now) / 1000))
      : 0;
  const questionTimeLeft =
    room.status === 'ACTIVE'
      ? Math.max(0, Math.ceil((room.questionStartedAt + room.questionDurationMs - now) / 1000))
      : 0;

  const currentQ = room.questions[room.currentQuestionIndex];
  const revealAnswer = room.roundResolved || room.status === 'FINISHED';

  const players = Array.from(room.players.values())
    .map((p) => ({
      id: p.id,
      name: p.name,
      roleLabel: p.roleLabel,
      isBot: p.isBot,
      connected: p.connected,
      score: p.score,
      hp: p.hp,
      streak: p.streak,
      maxStreak: p.maxStreak,
      correctCount: p.correctCount,
      answeredCurrentRound: p.answeredCurrentRound,
      lastSelectedIndex: revealAnswer || p.id === viewerPlayerId ? p.lastSelectedIndex : null,
      lastAnswerCorrect: revealAnswer || p.id === viewerPlayerId ? p.lastAnswerCorrect : null,
      lastEventNote: p.lastEventNote,
      isSelf: p.id === viewerPlayerId,
    }))
    .sort((a, b) => b.score - a.score || b.hp - a.hp || b.correctCount - a.correctCount);

  return {
    type: 'room_state',
    room: {
      id: room.id,
      lessonId: room.lessonId,
      lessonTitle: room.lessonTitle,
      subject: room.subject,
      gradeLevel: room.gradeLevel,
      gameMode: room.gameMode,
      status: room.status,
      isBotMatch: room.isBotMatch,
      waitingSeconds,
      questionTimeLeft,
      currentQuestionIndex: room.currentQuestionIndex,
      totalQuestions: room.questions.length,
      roundResolved: room.roundResolved,
      currentQuestion:
        currentQ && room.status !== 'WAITING'
          ? {
              id: currentQ.id,
              questionText: currentQ.questionText,
              options: currentQ.options,
              correctIndex: revealAnswer ? currentQ.correctIndex : null,
              explanation: revealAnswer ? currentQ.explanation : null,
            }
          : null,
      players,
    },
  };
}

function broadcastRoomState(room: ArenaRoom): void {
  for (const player of room.players.values()) {
    if (!player.isBot && player.ws) {
      sendJson(player.ws, serializeRoomForPlayer(room, player.id));
    }
  }
}

function planBotMoveForCurrentQuestion(room: ArenaRoom): void {
  const currentQ = room.questions[room.currentQuestionIndex];
  if (!currentQ) return;
  const now = Date.now();

  for (const player of room.players.values()) {
    if (!player.isBot) continue;
    // Bot answers between 2.6s and 6.5s after question begins, with ~78% accuracy
    const delayMs = 2_600 + Math.floor(Math.random() * 3_900);
    const willAnswerCorrect = Math.random() < 0.78;
    let chosenIdx = currentQ.correctIndex;
    if (!willAnswerCorrect) {
      const wrong = [0, 1, 2, 3].filter((idx) => idx !== currentQ.correctIndex);
      chosenIdx = wrong[Math.floor(Math.random() * wrong.length)];
    }
    player.botPlannedAnswerAt = now + delayMs;
    player.botPlannedOption = chosenIdx;
  }
}

function startActiveMatch(room: ArenaRoom, spawnBotIfSolo: boolean): void {
  if (room.status !== 'WAITING') return;

  const humanKeys: string[] = [];
  for (const p of room.players.values()) {
    if (!p.isBot) {
      humanKeys.push(p.userId ?? p.name);
    }
  }

  // Reload fresh deduplicated non-repeating question order using all joined players' seen history
  room.questions = loadDeduplicatedQuestionsForArena(room.lessonId, humanKeys);

  if (spawnBotIfSolo) {
    const botName = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
    const botId = `bot-${crypto.randomUUID().slice(0, 6)}`;
    room.players.set(botId, {
      id: botId,
      userId: null,
      name: botName,
      roleLabel: 'Đối thủ Bot TriThức Quest (Tự động ghép sau 30s)',
      isBot: true,
      connected: true,
      ws: null,
      score: room.gameMode === 'BLOOKET_GOLD' ? 100 : 0,
      hp: 100,
      streak: 0,
      maxStreak: 0,
      correctCount: 0,
      answeredCurrentRound: false,
      lastSelectedIndex: null,
      lastAnswerCorrect: null,
      lastEventNote: null,
      answers: [],
      botPlannedAnswerAt: null,
      botPlannedOption: null,
    });
    room.isBotMatch = true;
  } else {
    room.isBotMatch = false;
  }

  room.status = 'ACTIVE';
  room.currentQuestionIndex = 0;
  room.questionStartedAt = Date.now();
  room.roundResolved = false;
  room.roundAdvanceAt = null;
  for (const p of room.players.values()) {
    p.score = room.gameMode === 'BLOOKET_GOLD' ? 100 : 0;
    p.hp = 100;
    p.streak = 0;
    p.maxStreak = 0;
    p.correctCount = 0;
    p.answeredCurrentRound = false;
    p.lastSelectedIndex = null;
    p.lastAnswerCorrect = null;
    p.lastEventNote = null;
    p.answers = [];
  }

  planBotMoveForCurrentQuestion(room);
  broadcastRoomState(room);
  broadcastRoomList();
}

function applyPlayerAnswer(room: ArenaRoom, player: ArenaPlayer, selectedIndex: number): void {
  if (room.status !== 'ACTIVE' || room.roundResolved || player.answeredCurrentRound) return;
  const currentQ = room.questions[room.currentQuestionIndex];
  if (!currentQ) return;

  const isTimedOut = selectedIndex < 0 || selectedIndex > 3;
  const isCorrect = !isTimedOut && selectedIndex === currentQ.correctIndex;
  const elapsedMs = Math.max(0, Date.now() - room.questionStartedAt);
  const remainingRatio = Math.max(0, 1 - elapsedMs / room.questionDurationMs);

  player.answeredCurrentRound = true;
  player.lastSelectedIndex = isTimedOut ? -1 : selectedIndex;
  player.lastAnswerCorrect = isCorrect;
  player.answers.push({
    questionId: currentQ.id,
    selectedIndex: isTimedOut ? -1 : selectedIndex,
  });

  if (isCorrect) {
    player.correctCount += 1;
    player.streak += 1;
    player.maxStreak = Math.max(player.maxStreak, player.streak);

    if (room.gameMode === 'WAYGROUND') {
      const speedBonus = Math.round(remainingRatio * 150);
      const mult = Math.min(3, 1 + (player.streak - 1) * 0.4);
      const pts = Math.round((200 + speedBonus) * mult);
      player.score += pts;
      player.lastEventNote = `+${pts} điểm (Chuỗi x${player.streak})`;
    } else if (room.gameMode === 'BLOOKET_GOLD') {
      const rolls = [150, 250, 400, Math.max(180, Math.round(player.score * 0.35))];
      const goldGain = rolls[Math.floor(Math.random() * rolls.length)];
      player.score += goldGain;
      player.lastEventNote = `Mở rương +${goldGain} Vàng`;
    } else if (room.gameMode === 'CRYPTO_HACK') {
      const gain = 220 + player.streak * 75;
      let stolen = 0;
      const opponents = Array.from(room.players.values()).filter((p) => p.id !== player.id && p.score > 100);
      if (opponents.length > 0 && Math.random() < 0.45) {
        const target = opponents.sort((a, b) => b.score - a.score)[0];
        stolen = Math.min(180, Math.round(target.score * 0.12));
        target.score = Math.max(0, target.score - stolen);
        target.lastEventNote = `Bị ${player.name} hack -${stolen} Crypto!`;
      }
      player.score += gain + stolen;
      player.lastEventNote = stolen > 0 ? `+${gain} & Hack +${stolen} Crypto` : `+${gain} Crypto`;
    } else if (room.gameMode === 'BATTLE_ROYALE') {
      const dmg = Math.round(20 + remainingRatio * 12 + (player.streak - 1) * 4);
      const pts = Math.round(240 + remainingRatio * 120);
      player.score += pts;
      for (const opp of room.players.values()) {
        if (opp.id !== player.id) {
          opp.hp = Math.max(0, opp.hp - dmg);
        }
      }
      player.lastEventNote = `Tấn công -${dmg} HP đối thủ (+${pts}đ)`;
    } else if (room.gameMode === 'SPEED_RUSH') {
      const pts = Math.round(300 + remainingRatio * 240 + player.streak * 40);
      player.score += pts;
      player.lastEventNote = `Tăng tốc +${pts} điểm`;
    } else if (room.gameMode === 'CAFE_BLITZ') {
      const tip = player.streak * 45;
      const cash = 220 + tip + Math.round(remainingRatio * 90);
      player.score += cash;
      player.lastEventNote = `Phục vụ món +${cash} xu Café`;
    } else if (room.gameMode === 'TOWER_DEFENSE') {
      const manaPts = 230 + player.streak * 50;
      player.score += manaPts;
      player.lastEventNote = `Phòng thủ +${manaPts} Mana Tháp`;
    } else if (room.gameMode === 'FISHING_FRENZY') {
      const catches = [
        { name: 'Cá Hề', wt: 120 },
        { name: 'Cá Ngừ', wt: 260 },
        { name: 'Bạch Tuộc', wt: 380 },
        { name: 'Cá Mập Vàng', wt: 540 },
      ];
      const pick = catches[Math.floor(Math.random() * catches.length)];
      const bonus = pick.wt + player.streak * 35;
      player.score += bonus;
      player.lastEventNote = `Câu trúng ${pick.name} (+${bonus}đ)`;
    } else if (room.gameMode === 'FACTORY_TYCOON') {
      const prod = 210 + Math.round(player.score * 0.14) + player.streak * 40;
      player.score += prod;
      player.lastEventNote = `Dây chuyền sản xuất +${prod}`;
    } else if (room.gameMode === 'DECEPTIVE_DINOS') {
      const fossils = [180, 290, 440, 560];
      const dug = fossils[Math.floor(Math.random() * fossils.length)];
      player.score += dug;
      player.lastEventNote = `Đào hóa thạch +${dug}`;
    } else if (room.gameMode === 'MONSTER_BRAWL') {
      const dmg = Math.round(240 + remainingRatio * 120 + player.streak * 55);
      player.score += dmg;
      player.lastEventNote = `Hạ quái vật +${dmg} XP`;
    } else {
      const pts = 200 + player.streak * 30;
      player.score += pts;
      player.lastEventNote = `+${pts} điểm`;
    }
  } else {
    player.streak = 0;
    if (room.gameMode === 'BATTLE_ROYALE') {
      player.hp = Math.max(0, player.hp - 12);
      player.lastEventNote = isTimedOut ? 'Hết giờ (-12 HP)' : 'Trả lời sai (-12 HP)';
    } else {
      player.lastEventNote = isTimedOut ? 'Hết giờ' : 'Sai đáp án (Mất chuỗi)';
    }
  }
}

function finishMatch(room: ArenaRoom): void {
  if (room.status === 'FINISHED') return;
  room.status = 'FINISHED';
  room.roundResolved = true;
  room.roundAdvanceAt = null;

  // Persist authenticated human players' attempts into SQLite lesson_attempts
  if (!room.resultsSaved) {
    room.resultsSaved = true;
    const nowIso = new Date().toISOString();
    const insertStmt = db.prepare(`
      INSERT INTO lesson_attempts (
        id, lesson_id, user_id, game_mode, score, correct_count, total_questions, max_streak, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of room.players.values()) {
      if (!p.isBot && p.userId) {
        try {
          insertStmt.run(
            crypto.randomUUID(),
            room.lessonId,
            p.userId,
            room.gameMode,
            Math.max(0, Math.round(p.score)),
            p.correctCount,
            room.questions.length,
            p.maxStreak,
            nowIso
          );
        } catch {
          // Ignore FK or transient DB error on stats save
        }
      }
    }
  }

  broadcastRoomState(room);
  broadcastRoomList();
}

function checkRoundCompletion(room: ArenaRoom): void {
  if (room.status !== 'ACTIVE' || room.roundResolved) return;

  const activePlayers = Array.from(room.players.values()).filter((p) => p.isBot || p.connected);
  const allAnswered = activePlayers.length > 0 && activePlayers.every((p) => p.answeredCurrentRound);
  const roundTimedOut = Date.now() >= room.questionStartedAt + room.questionDurationMs;

  if (allAnswered || roundTimedOut) {
    for (const p of activePlayers) {
      if (!p.answeredCurrentRound) {
        applyPlayerAnswer(room, p, -1);
      }
    }
    room.roundResolved = true;
    room.roundAdvanceAt = Date.now() + ROUND_REVEAL_DELAY_MS;
    broadcastRoomState(room);
  }
}

function detachSocketFromRoom(ws: WebSocket): void {
  const meta = wsToClientMeta.get(ws);
  if (!meta || !meta.roomId || !meta.playerId) return;

  const { roomId, playerId } = meta;
  const room = rooms.get(roomId);
  meta.roomId = null;
  meta.playerId = null;
  if (!room) return;

  const player = room.players.get(playerId);
  if (player) {
    player.connected = false;
    player.ws = null;
    if (room.status === 'WAITING') {
      room.players.delete(player.id);
    }
  }

  const remainingHumans = Array.from(room.players.values()).filter((p) => !p.isBot && p.connected);
  if (remainingHumans.length === 0) {
    rooms.delete(room.id);
  } else {
    broadcastRoomState(room);
  }
  broadcastRoomList();
}

export function setupArenaWebSocket(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/arena' });

  // Authoritative server tick every 500ms for 30s matchmaking countdown, bot moves & round timer
  const tickInterval = setInterval(() => {
    const now = Date.now();
    for (const [roomId, room] of rooms.entries()) {
      const connectedHumans = Array.from(room.players.values()).filter((p) => !p.isBot && p.connected);
      if (connectedHumans.length === 0) {
        rooms.delete(roomId);
        broadcastRoomList();
        continue;
      }

      if (room.status === 'WAITING') {
        const remainingSec = Math.max(0, Math.ceil((room.matchmakingEndsAt - now) / 1000));
        if (remainingSec !== room.lastBroadcastSecond) {
          room.lastBroadcastSecond = remainingSec;
          broadcastRoomState(room);
          broadcastRoomList();
        }
        if (now >= room.matchmakingEndsAt) {
          // 30 seconds elapsed with only 1 player -> automatically pair with EDU-Bot!
          startActiveMatch(room, connectedHumans.length < 2);
        }
      } else if (room.status === 'ACTIVE') {
        if (!room.roundResolved) {
          // Execute bot answer when its planned reaction time hits
          for (const p of room.players.values()) {
            if (
              p.isBot &&
              !p.answeredCurrentRound &&
              p.botPlannedAnswerAt !== null &&
              p.botPlannedOption !== null &&
              now >= p.botPlannedAnswerAt
            ) {
              applyPlayerAnswer(room, p, p.botPlannedOption);
              broadcastRoomState(room);
            }
          }
          checkRoundCompletion(room);
        } else if (room.roundAdvanceAt !== null && now >= room.roundAdvanceAt) {
          const someoneKnockedOut =
            room.gameMode === 'BATTLE_ROYALE' &&
            Array.from(room.players.values()).some((p) => p.hp <= 0);

          if (someoneKnockedOut || room.currentQuestionIndex + 1 >= room.questions.length) {
            finishMatch(room);
          } else {
            room.currentQuestionIndex += 1;
            room.questionStartedAt = now;
            room.roundResolved = false;
            room.roundAdvanceAt = null;
            for (const p of room.players.values()) {
              p.answeredCurrentRound = false;
              p.lastSelectedIndex = null;
              p.lastAnswerCorrect = null;
              p.lastEventNote = null;
              p.botPlannedAnswerAt = null;
              p.botPlannedOption = null;
            }
            planBotMoveForCurrentQuestion(room);
            broadcastRoomState(room);
          }
        }
      }
    }
  }, 500);

  wss.on('close', () => {
    clearInterval(tickInterval);
  });

  wss.on('connection', (ws) => {
    clientSubscriptions.add(ws);
    wsToClientMeta.set(ws, { roomId: null, playerId: null });
    sendJson(ws, { type: 'rooms_list', rooms: listPublicArenaRooms() });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'error', error: 'Dữ liệu WebSocket không hợp lệ.' });
        return;
      }

      const eventType = typeof msg.type === 'string' ? msg.type : '';

      if (eventType === 'list_rooms') {
        sendJson(ws, { type: 'rooms_list', rooms: listPublicArenaRooms() });
        return;
      }

      if (eventType === 'leave_room') {
        detachSocketFromRoom(ws);
        sendJson(ws, { type: 'left_room' });
        return;
      }

      if (eventType === 'find_or_create_match' || eventType === 'join_room') {
        detachSocketFromRoom(ws);

        const rawToken = typeof msg.token === 'string' ? msg.token.trim() : '';
        let authUserId: string | null = null;
        let authName: string | null = null;
        let authRole = 'Khách trải nghiệm';

        if (rawToken) {
          const payload = verifyAuthToken(rawToken);
          if (payload) {
            const dbUser = findUserById(payload.sub);
            if (dbUser && dbUser.status === 'ACTIVE') {
              authUserId = dbUser.id;
              authName = dbUser.full_name;
              authRole = dbUser.role;
            }
          }
        }

        const customName = typeof msg.playerName === 'string' ? msg.playerName.trim().slice(0, 40) : '';
        const playerName = authName || customName || `Học viên #${Math.floor(100 + Math.random() * 900)}`;

        let targetRoom: ArenaRoom | undefined;

        if (eventType === 'join_room') {
          const requestedRoomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
          targetRoom = rooms.get(requestedRoomId);
          if (!targetRoom || targetRoom.status !== 'WAITING') {
            sendJson(ws, {
              type: 'error',
              error: 'Phòng đấu này đã bắt đầu hoặc không còn tồn tại.',
            });
            return;
          }
        } else {
          const lessonId = typeof msg.lessonId === 'string' ? msg.lessonId.trim() : '';
          const modeRaw = typeof msg.gameMode === 'string' ? msg.gameMode.trim().toUpperCase() : 'BATTLE_ROYALE';
          const gameMode: GameMode = VALID_ARENA_MODES.has(modeRaw as GameMode)
            ? (modeRaw as GameMode)
            : 'BATTLE_ROYALE';

          const lesson = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId) as unknown as
            | LessonRow
            | undefined;
          if (!lesson) {
            sendJson(ws, { type: 'error', error: 'Không tìm thấy bài học để mở đấu trường.' });
            return;
          }

          // Check if an open WAITING room already exists for this lesson & mode
          const forceNew = msg.forceNew === true;
          if (!forceNew) {
            for (const candidate of rooms.values()) {
              if (
                candidate.status === 'WAITING' &&
                candidate.lessonId === lesson.id &&
                candidate.gameMode === gameMode &&
                candidate.players.size < 4
              ) {
                targetRoom = candidate;
                break;
              }
            }
          }

          if (!targetRoom) {
            const questions = loadDeduplicatedQuestionsForArena(lesson.id, [authUserId ?? playerName]);
            if (questions.length === 0) {
              sendJson(ws, {
                type: 'error',
                error: 'Bài học này chưa có câu hỏi hợp lệ để thi đấu.',
              });
              return;
            }
            const roomId = `EDULMT-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
            const now = Date.now();
            targetRoom = {
              id: roomId,
              lessonId: lesson.id,
              lessonTitle: lesson.title,
              subject: lesson.subject,
              gradeLevel: lesson.grade_level,
              gameMode,
              status: 'WAITING',
              isBotMatch: false,
              createdAt: now,
              matchmakingEndsAt: now + MATCHMAKING_TIMEOUT_MS,
              lastBroadcastSecond: 30,
              questions,
              currentQuestionIndex: 0,
              questionStartedAt: now,
              questionDurationMs: getRoundDurationMs(gameMode),
              roundResolved: false,
              roundAdvanceAt: null,
              players: new Map(),
              resultsSaved: false,
            };
            rooms.set(roomId, targetRoom);
          }
        }

        const playerId = `p-${crypto.randomUUID().slice(0, 8)}`;
        const player: ArenaPlayer = {
          id: playerId,
          userId: authUserId,
          name: playerName,
          roleLabel: authRole,
          isBot: false,
          connected: true,
          ws,
          score: targetRoom.gameMode === 'BLOOKET_GOLD' ? 100 : 0,
          hp: 100,
          streak: 0,
          maxStreak: 0,
          correctCount: 0,
          answeredCurrentRound: false,
          lastSelectedIndex: null,
          lastAnswerCorrect: null,
          lastEventNote: null,
          answers: [],
          botPlannedAnswerAt: null,
          botPlannedOption: null,
        };

        targetRoom.players.set(playerId, player);
        wsToClientMeta.set(ws, { roomId: targetRoom.id, playerId });

        const humanCount = Array.from(targetRoom.players.values()).filter((p) => !p.isBot && p.connected).length;
        if (humanCount >= 2 && targetRoom.status === 'WAITING') {
          // Real opponent joined inside the 30s window -> start PvP immediately!
          startActiveMatch(targetRoom, false);
        } else {
          broadcastRoomState(targetRoom);
          broadcastRoomList();
        }
        return;
      }

      if (eventType === 'submit_answer') {
        const meta = wsToClientMeta.get(ws);
        if (!meta?.roomId || !meta.playerId) return;
        const room = rooms.get(meta.roomId);
        if (!room || room.status !== 'ACTIVE') return;
        const player = room.players.get(meta.playerId);
        if (!player) return;

        const qIndex = Number(msg.questionIndex);
        const selectedIndex = Number(msg.selectedIndex);
        if (qIndex !== room.currentQuestionIndex) return;
        if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex > 3) return;

        applyPlayerAnswer(room, player, selectedIndex);
        broadcastRoomState(room);
        checkRoundCompletion(room);
      }
    });

    ws.on('close', () => {
      clientSubscriptions.delete(ws);
      detachSocketFromRoom(ws);
      wsToClientMeta.delete(ws);
    });
  });

  return wss;
}
