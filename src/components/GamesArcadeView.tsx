import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Atom,
  Award,
  Bot,
  Coins,
  Cpu,
  Dna,
  Flame,
  Gamepad2,
  Grid2x2,
  Heart,
  Layers,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Sparkles,
  Terminal,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
} from 'lucide-react';
import { claimMiniGameReward } from '../lib/api';
import type { MiniGameId, SafeUser, WalletSnapshot } from '../types';

interface GamesArcadeViewProps {
  token: string | null;
  user: SafeUser | null;
  onWalletUpdated?: (wallet: WalletSnapshot) => void;
  onRequestLogin?: () => void;
}

type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

function playTone(enabled: boolean, freq: number, duration = 0.08, type: OscillatorType = 'sine', vol = 0.06) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    window.setTimeout(() => void ctx.close().catch(() => undefined), Math.ceil(duration * 1000) + 60);
  } catch {
    // Ignore blocked audio context
  }
}

const GAME_CATALOG: Array<{
  id: MiniGameId;
  title: string;
  subtitle: string;
  rewardText: string;
  modeTag: string;
}> = [
  {
    id: 'GOMOKU',
    title: 'Cờ Caro Trí Tuệ 15×15',
    subtitle: 'Đấu trí 5 quân thẳng hàng với Bot chiến thuật thông minh.',
    rewardText: '+35 đến +45 Xu / ván thắng',
    modeTag: 'Chiến thuật bàn cờ',
  },
  {
    id: 'MEMORY_MATCH',
    title: 'Lật Thẻ Nhớ STEM 4×4',
    subtitle: 'Tìm 8 cặp biểu tượng Toán, Lý, Hóa, Tin học với số lượt ít nhất.',
    rewardText: '+22 đến +45 Xu / màn hoàn thành',
    modeTag: 'Rèn trí nhớ',
  },
  {
    id: 'PUZZLE_2048',
    title: '2048 Học Viện Số',
    subtitle: 'Ghép các ô lũy thừa của 2 để đạt mốc 2048 trên lưới 4×4.',
    rewardText: '+8 đến +60 Xu theo điểm số',
    modeTag: 'Giải đố toán học',
  },
  {
    id: 'REFLEX_DROP',
    title: 'Thợ Săn Công Thức',
    subtitle: 'Tính nhẩm nhanh các thẻ thử thách Toán & Code đang rơi xuống.',
    rewardText: '+8 đến +45 Xu theo combo',
    modeTag: 'Phản xạ siêu tốc',
  },
];

// ============================================================================
// GAME 1: GOMOKU 15x15 WITH TACTICAL AI BOT
// ============================================================================
const BOARD_SIZE = 15;
type Stone = 0 | 1 | 2; // 1 = Player (Blue/Dark), 2 = AI Bot (Amber/Rose)

function createEmptyGomokuBoard(): Stone[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array<Stone>(BOARD_SIZE).fill(0));
}

function checkGomokuWin(board: Stone[][], row: number, col: number, player: Stone): Array<[number, number]> | null {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (const [dr, dc] of dirs) {
    const line: Array<[number, number]> = [[row, col]];
    for (let step = 1; step < 5; step += 1) {
      const r = row + dr * step;
      const c = col + dc * step;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE || board[r][c] !== player) break;
      line.push([r, c]);
    }
    for (let step = 1; step < 5; step += 1) {
      const r = row - dr * step;
      const c = col - dc * step;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE || board[r][c] !== player) break;
      line.push([r, c]);
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function evaluatePatternForCell(board: Stone[][], r: number, c: number, player: Stone): number {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  let total = 0;
  for (const [dr, dc] of dirs) {
    let count = 1;
    let openEnds = 0;

    let step = 1;
    while (step <= 4) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) break;
      if (board[nr][nc] === player) {
        count += 1;
        step += 1;
      } else {
        if (board[nr][nc] === 0) openEnds += 1;
        break;
      }
    }

    step = 1;
    while (step <= 4) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) break;
      if (board[nr][nc] === player) {
        count += 1;
        step += 1;
      } else {
        if (board[nr][nc] === 0) openEnds += 1;
        break;
      }
    }

    if (count >= 5) total += 100000;
    else if (count === 4 && openEnds === 2) total += 15000;
    else if (count === 4 && openEnds === 1) total += 3500;
    else if (count === 3 && openEnds === 2) total += 2400;
    else if (count === 3 && openEnds === 1) total += 320;
    else if (count === 2 && openEnds === 2) total += 180;
    else if (count === 2 && openEnds === 1) total += 35;
    else total += 6;
  }
  return total;
}

function chooseBestBotMove(board: Stone[][], difficulty: 'NORMAL' | 'HARD'): [number, number] | null {
  const candidates: Array<{ r: number; c: number; score: number }> = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (board[r][c] !== 0) continue;
      // Consider only cells within distance 2 of an existing stone (plus center)
      let nearStone = r === 7 && c === 7;
      if (!nearStone) {
        for (let dr = -2; dr <= 2 && !nearStone; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] !== 0) {
              nearStone = true;
              break;
            }
          }
        }
      }
      if (!nearStone) continue;

      const attack = evaluatePatternForCell(board, r, c, 2);
      const defend = evaluatePatternForCell(board, r, c, 1);
      const centerBonus = 14 - (Math.abs(r - 7) + Math.abs(c - 7));
      const weightDefend = difficulty === 'HARD' ? 1.08 : 0.9;
      const noise = difficulty === 'HARD' ? Math.random() * 6 : Math.random() * 55;
      candidates.push({
        r,
        c,
        score: Math.max(attack * 1.05, defend * weightDefend) + attack * 0.25 + defend * 0.2 + centerBonus + noise,
      });
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return [candidates[0].r, candidates[0].c];
}

// ============================================================================
// GAME 2: MEMORY MATCH 4x4 STEM
// ============================================================================
interface MemoryCard {
  uid: number;
  pairId: string;
  label: string;
  hint: string;
  iconKey: string;
  matched: boolean;
}

const MEMORY_PAIRS: Array<{ pairId: string; label: string; hint: string; iconKey: string }> = [
  { pairId: 'python', label: 'Python', hint: 'Lập trình', iconKey: 'terminal' },
  { pairId: 'robot', label: 'Robotics', hint: 'Cảm biến', iconKey: 'cpu' },
  { pairId: 'pi', label: 'Số Pi (π)', hint: '3.14159...', iconKey: 'atom' },
  { pairId: 'dna', label: 'Chuỗi DNA', hint: 'Sinh học', iconKey: 'dna' },
  { pairId: 'rocket', label: 'Tên Lửa', hint: 'Vật lý lực đẩy', iconKey: 'rocket' },
  { pairId: 'ai', label: 'AI Model', hint: 'Mạng nơ-ron', iconKey: 'bot' },
  { pairId: 'algo', label: 'Thuật Toán', hint: 'Cấu trúc O(log n)', iconKey: 'layers' },
  { pairId: 'trophy', label: 'Huy Chương', hint: 'Mục tiêu STEM', iconKey: 'trophy' },
];

function renderMemoryIcon(iconKey: string) {
  const cls = 'w-6 h-6';
  switch (iconKey) {
    case 'terminal':
      return <Terminal className={`${cls} text-blue-700`} />;
    case 'cpu':
      return <Cpu className={`${cls} text-emerald-700`} />;
    case 'atom':
      return <Atom className={`${cls} text-indigo-700`} />;
    case 'dna':
      return <Dna className={`${cls} text-rose-700`} />;
    case 'rocket':
      return <Rocket className={`${cls} text-amber-700`} />;
    case 'bot':
      return <Bot className={`${cls} text-sky-700`} />;
    case 'layers':
      return <Layers className={`${cls} text-teal-700`} />;
    default:
      return <Trophy className={`${cls} text-amber-600`} />;
  }
}

function buildShuffledMemoryDeck(): MemoryCard[] {
  const raw = [...MEMORY_PAIRS, ...MEMORY_PAIRS].map((item, index) => ({
    uid: index,
    pairId: item.pairId,
    label: item.label,
    hint: item.hint,
    iconKey: item.iconKey,
    matched: false,
  }));
  for (let i = raw.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [raw[i], raw[j]] = [raw[j], raw[i]];
  }
  return raw;
}

// ============================================================================
// GAME 3: 2048 PUZZLE HELPERS
// ============================================================================
type Board2048 = number[][];

function spawnRandomTile(grid: Board2048): Board2048 {
  const empties: Array<[number, number]> = [];
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (grid[r][c] === 0) empties.push([r, c]);
    }
  }
  if (empties.length === 0) return grid;
  const [rr, cc] = empties[Math.floor(Math.random() * empties.length)];
  const copy = grid.map((row) => [...row]);
  copy[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function initBoard2048(): Board2048 {
  const base = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  return spawnRandomTile(spawnRandomTile(base));
}

function slideLineLeft(line: number[]): { next: number[]; gained: number; changed: boolean } {
  const compact = line.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < compact.length; i += 1) {
    if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
      const val = compact[i] * 2;
      merged.push(val);
      gained += val;
      i += 1;
    } else {
      merged.push(compact[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  const changed = merged.some((v, idx) => v !== line[idx]);
  return { next: merged, gained, changed };
}

function moveBoard2048(
  grid: Board2048,
  dir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN'
): { next: Board2048; gained: number; changed: boolean } {
  let gained = 0;
  let changed = false;
  const result: Board2048 = Array.from({ length: 4 }, () => [0, 0, 0, 0]);

  if (dir === 'LEFT' || dir === 'RIGHT') {
    for (let r = 0; r < 4; r += 1) {
      const line = dir === 'LEFT' ? [...grid[r]] : [...grid[r]].reverse();
      const res = slideLineLeft(line);
      const finalRow = dir === 'LEFT' ? res.next : [...res.next].reverse();
      result[r] = finalRow;
      gained += res.gained;
      if (res.changed) changed = true;
    }
  } else {
    for (let c = 0; c < 4; c += 1) {
      const col = [grid[0][c], grid[1][c], grid[2][c], grid[3][c]];
      const line = dir === 'UP' ? col : [...col].reverse();
      const res = slideLineLeft(line);
      const finalCol = dir === 'UP' ? res.next : [...res.next].reverse();
      for (let r = 0; r < 4; r += 1) {
        result[r][c] = finalCol[r];
      }
      gained += res.gained;
      if (res.changed) changed = true;
    }
  }

  return { next: result, gained, changed };
}

function canMove2048(grid: Board2048): boolean {
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      if (grid[r][c] === 0) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

function tileStyle2048(val: number): string {
  switch (val) {
    case 0:
      return 'bg-slate-200/70 text-transparent';
    case 2:
      return 'bg-white text-slate-900 border border-slate-200';
    case 4:
      return 'bg-amber-50 text-slate-900 border border-amber-200';
    case 8:
      return 'bg-amber-200 text-amber-950';
    case 16:
      return 'bg-orange-300 text-orange-950';
    case 32:
      return 'bg-orange-500 text-white';
    case 64:
      return 'bg-rose-500 text-white';
    case 128:
      return 'bg-sky-600 text-white';
    case 256:
      return 'bg-blue-700 text-white';
    case 512:
      return 'bg-indigo-700 text-white';
    case 1024:
      return 'bg-emerald-600 text-white';
    default:
      return 'bg-slate-900 text-amber-300';
  }
}

// ============================================================================
// GAME 4: REFLEX FORMULA DROP
// ============================================================================
interface ReflexPrompt {
  id: number;
  prompt: string;
  options: [string, string, string, string];
  correctAnswer: string;
  yPercent: number;
}

function createReflexPrompt(idSeed: number): ReflexPrompt {
  const kind = idSeed % 4;
  let prompt = '';
  let answer = 0;
  let strAnswer = '';
  const distractors = new Set<string>();

  if (kind === 0) {
    const a = 6 + Math.floor(Math.random() * 14);
    const b = 3 + Math.floor(Math.random() * 9);
    answer = a * b;
    prompt = `${a} × ${b} = ?`;
    strAnswer = String(answer);
    distractors.add(String(answer + b));
    distractors.add(String(Math.max(1, answer - a)));
    distractors.add(String(answer + 10));
  } else if (kind === 1) {
    const exp = 2 + Math.floor(Math.random() * 6);
    answer = 2 ** exp;
    prompt = `2^${exp} (Nhị phân) = ?`;
    strAnswer = String(answer);
    distractors.add(String(answer / 2));
    distractors.add(String(answer * 2));
    distractors.add(String(answer + 4));
  } else if (kind === 2) {
    const x = 4 + Math.floor(Math.random() * 12);
    const y = 2 + Math.floor(Math.random() * 8);
    answer = x + y * 2;
    prompt = `Python: ${x} + ${y} * 2`;
    strAnswer = String(answer);
    distractors.add(String((x + y) * 2));
    distractors.add(String(answer + 2));
    distractors.add(String(Math.max(1, answer - 3)));
  } else {
    const bank = [
      { q: 'Công thức Nước?', a: 'H₂O', d: ['CO₂', 'NaCl', 'O₂'] },
      { q: 'Chu vi hình vuông cạnh 9?', a: '36', d: ['81', '18', '27'] },
      { q: 'len("EDULMT") = ?', a: '6', d: ['5', '7', '4'] },
      { q: 'Số nguyên tố chẵn duy nhất?', a: '2', d: ['4', '0', '6'] },
      { q: 'Đơn vị cường độ dòng điện?', a: 'Ampe (A)', d: ['Vôn (V)', 'Ôm (Ω)', 'Oát (W)'] },
    ];
    const picked = bank[Math.floor(Math.random() * bank.length)];
    prompt = picked.q;
    strAnswer = picked.a;
    picked.d.forEach((x) => distractors.add(x));
  }

  const all = [strAnswer, ...Array.from(distractors).filter((x) => x !== strAnswer).slice(0, 3)];
  while (all.length < 4) {
    all.push(String(Math.floor(Math.random() * 50) + 1));
  }
  const shuffled = [...all].sort(() => Math.random() - 0.5) as [string, string, string, string];

  return {
    id: idSeed,
    prompt,
    options: shuffled,
    correctAnswer: strAnswer,
    yPercent: 4,
  };
}

export default function GamesArcadeView({
  token,
  user,
  onWalletUpdated,
  onRequestLogin,
}: GamesArcadeViewProps) {
  const [selectedGame, setSelectedGame] = useState<MiniGameId>('GOMOKU');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [bannerImgError, setBannerImgError] = useState(false);

  // Payout banner state
  const [rewardMessage, setRewardMessage] = useState<string | null>(null);
  const [rewardError, setRewardError] = useState<string | null>(null);
  const [claimingReward, setClaimingReward] = useState(false);
  const rewardedMatchRef = useRef<string | null>(null);

  const sendGameReward = useCallback(
    async (matchKey: string, gameId: MiniGameId, outcome: 'WIN' | 'DRAW' | 'COMPLETE', score: number, difficulty?: string) => {
      if (rewardedMatchRef.current === matchKey) return;
      rewardedMatchRef.current = matchKey;
      setRewardError(null);

      if (!token) {
        setRewardMessage(`Bạn vừa đạt ${score.toLocaleString('vi-VN')} điểm! Đăng nhập để nhận thưởng Xu vào ví TriThức Quest.`);
        return;
      }

      setClaimingReward(true);
      try {
        const res = await claimMiniGameReward(token, { gameId, outcome, score, difficulty });
        onWalletUpdated?.(res);
        setRewardMessage(
          `Tuyệt vời! Bạn vừa nhận +${res.coinsEarned} Xu${
            res.doubledByBooster ? ' (Đã nhân đôi x2 bằng Thẻ Xu!)' : ''
          } · Số dư ví: ${res.coins.toLocaleString('vi-VN')} Xu.`
        );
      } catch (err) {
        setRewardError(err instanceof Error ? err.message : 'Không thể ghi nhận Xu thưởng cho lượt chơi.');
      } finally {
        setClaimingReward(false);
      }
    },
    [token, onWalletUpdated]
  );

  // ----------------------------------------------------------------------------
  // STATE 1: GOMOKU 15x15
  // ----------------------------------------------------------------------------
  const [gomokuState, setGomokuState] = useState<GameState>('TITLE_MENU');
  const [gomokuDiff, setGomokuDiff] = useState<'NORMAL' | 'HARD'>('NORMAL');
  const [gomokuBoard, setGomokuBoard] = useState<Stone[][]>(() => createEmptyGomokuBoard());
  const [gomokuHistory, setGomokuHistory] = useState<Array<{ r: number; c: number; p: Stone }>>([]);
  const [gomokuTurn, setGomokuTurn] = useState<Stone>(1);
  const [gomokuWinner, setGomokuWinner] = useState<0 | 1 | 2 | 'DRAW'>(0);
  const [gomokuWinLine, setGomokuWinLine] = useState<Array<[number, number]>>([]);
  const botTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
    };
  }, []);

  const startGomoku = useCallback(() => {
    if (botTimerRef.current !== null) window.clearTimeout(botTimerRef.current);
    setGomokuBoard(createEmptyGomokuBoard());
    setGomokuHistory([]);
    setGomokuTurn(1);
    setGomokuWinner(0);
    setGomokuWinLine([]);
    setGomokuState('PLAYING');
    setRewardMessage(null);
    setRewardError(null);
    rewardedMatchRef.current = null;
    playTone(soundEnabled, 520, 0.08);
  }, [soundEnabled]);

  function handleGomokuCellClick(r: number, c: number) {
    if (gomokuState !== 'PLAYING' || gomokuTurn !== 1 || gomokuWinner !== 0) return;
    if (gomokuBoard[r][c] !== 0) return;

    const nextBoard = gomokuBoard.map((row) => [...row]);
    nextBoard[r][c] = 1;
    const nextHist = [...gomokuHistory, { r, c, p: 1 as Stone }];
    setGomokuBoard(nextBoard);
    setGomokuHistory(nextHist);
    playTone(soundEnabled, 640, 0.06);

    const winLine = checkGomokuWin(nextBoard, r, c, 1);
    if (winLine) {
      setGomokuWinner(1);
      setGomokuWinLine(winLine);
      setGomokuState('GAME_OVER');
      playTone(soundEnabled, 880, 0.18, 'triangle', 0.09);
      const bonusScore = Math.max(120, 500 - nextHist.length * 4);
      void sendGameReward(`gomoku-${nextHist.length}-${Date.now()}`, 'GOMOKU', 'WIN', bonusScore, gomokuDiff);
      return;
    }

    if (nextHist.length >= BOARD_SIZE * BOARD_SIZE) {
      setGomokuWinner('DRAW');
      setGomokuState('GAME_OVER');
      void sendGameReward(`gomoku-draw-${Date.now()}`, 'GOMOKU', 'DRAW', 100, gomokuDiff);
      return;
    }

    setGomokuTurn(2);
    botTimerRef.current = window.setTimeout(() => {
      const botMove = chooseBestBotMove(nextBoard, gomokuDiff);
      if (!botMove) {
        setGomokuWinner('DRAW');
        setGomokuState('GAME_OVER');
        return;
      }
      const [br, bc] = botMove;
      const afterBot = nextBoard.map((row) => [...row]);
      afterBot[br][bc] = 2;
      const afterHist = [...nextHist, { r: br, c: bc, p: 2 as Stone }];
      setGomokuBoard(afterBot);
      setGomokuHistory(afterHist);
      playTone(soundEnabled, 420, 0.06);

      const botWin = checkGomokuWin(afterBot, br, bc, 2);
      if (botWin) {
        setGomokuWinner(2);
        setGomokuWinLine(botWin);
        setGomokuState('GAME_OVER');
        playTone(soundEnabled, 240, 0.22, 'sawtooth', 0.05);
        void sendGameReward(`gomoku-loss-${Date.now()}`, 'GOMOKU', 'COMPLETE', 60, gomokuDiff);
      } else if (afterHist.length >= BOARD_SIZE * BOARD_SIZE) {
        setGomokuWinner('DRAW');
        setGomokuState('GAME_OVER');
        void sendGameReward(`gomoku-draw-${Date.now()}`, 'GOMOKU', 'DRAW', 100, gomokuDiff);
      } else {
        setGomokuTurn(1);
      }
    }, 360);
  }

  function handleUndoGomoku() {
    if (gomokuState !== 'PLAYING' || gomokuTurn !== 1 || gomokuHistory.length < 2) return;
    const trimmed = gomokuHistory.slice(0, gomokuHistory.length - 2);
    const rebuilt = createEmptyGomokuBoard();
    for (const move of trimmed) {
      rebuilt[move.r][move.c] = move.p;
    }
    setGomokuBoard(rebuilt);
    setGomokuHistory(trimmed);
  }

  // ----------------------------------------------------------------------------
  // STATE 2: MEMORY MATCH 4x4 STEM
  // ----------------------------------------------------------------------------
  const [memoryState, setMemoryState] = useState<GameState>('TITLE_MENU');
  const [memoryDeck, setMemoryDeck] = useState<MemoryCard[]>(() => buildShuffledMemoryDeck());
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [memoryMoves, setMemoryMoves] = useState(0);
  const [memoryLocked, setMemoryLocked] = useState(false);
  const memoryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (memoryTimerRef.current !== null) window.clearTimeout(memoryTimerRef.current);
    };
  }, []);

  function startMemoryGame() {
    if (memoryTimerRef.current !== null) window.clearTimeout(memoryTimerRef.current);
    setMemoryDeck(buildShuffledMemoryDeck());
    setFlippedIndices([]);
    setMemoryMoves(0);
    setMemoryLocked(false);
    setMemoryState('PLAYING');
    setRewardMessage(null);
    setRewardError(null);
    rewardedMatchRef.current = null;
    playTone(soundEnabled, 560, 0.08);
  }

  function handleFlipMemoryCard(index: number) {
    if (memoryState !== 'PLAYING' || memoryLocked) return;
    if (flippedIndices.includes(index) || memoryDeck[index].matched) return;

    const nextFlipped = [...flippedIndices, index];
    setFlippedIndices(nextFlipped);
    playTone(soundEnabled, 620, 0.05);

    if (nextFlipped.length === 2) {
      const [i1, i2] = nextFlipped;
      const nextMoves = memoryMoves + 1;
      setMemoryMoves(nextMoves);
      setMemoryLocked(true);

      if (memoryDeck[i1].pairId === memoryDeck[i2].pairId) {
        const updatedDeck = memoryDeck.map((c, idx) =>
          idx === i1 || idx === i2 ? { ...c, matched: true } : c
        );
        setMemoryDeck(updatedDeck);
        setFlippedIndices([]);
        setMemoryLocked(false);
        playTone(soundEnabled, 780, 0.12, 'triangle', 0.08);

        if (updatedDeck.every((c) => c.matched)) {
          setMemoryState('GAME_OVER');
          const finalScore = Math.max(120, 960 - nextMoves * 25);
          void sendGameReward(`memory-${nextMoves}-${Date.now()}`, 'MEMORY_MATCH', 'WIN', finalScore);
        }
      } else {
        memoryTimerRef.current = window.setTimeout(() => {
          setFlippedIndices([]);
          setMemoryLocked(false);
        }, 680);
      }
    }
  }

  // ----------------------------------------------------------------------------
  // STATE 3: 2048 PUZZLE
  // ----------------------------------------------------------------------------
  const [state2048, setState2048] = useState<GameState>('TITLE_MENU');
  const [grid2048, setGrid2048] = useState<Board2048>(() => initBoard2048());
  const [score2048, setScore2048] = useState(0);
  const [best2048, setBest2048] = useState(0);

  function start2048() {
    setGrid2048(initBoard2048());
    setScore2048(0);
    setState2048('PLAYING');
    setRewardMessage(null);
    setRewardError(null);
    rewardedMatchRef.current = null;
    playTone(soundEnabled, 520, 0.08);
  }

  const triggerMove2048 = useCallback(
    (dir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN') => {
      if (selectedGame !== 'PUZZLE_2048' || state2048 !== 'PLAYING') return;
      const res = moveBoard2048(grid2048, dir);
      if (!res.changed) return;

      const withTile = spawnRandomTile(res.next);
      const nextScore = score2048 + res.gained;
      setGrid2048(withTile);
      setScore2048(nextScore);
      setBest2048((prev) => Math.max(prev, nextScore));
      playTone(soundEnabled, res.gained > 0 ? 720 : 480, 0.05);

      const reached2048 = withTile.some((row) => row.some((v) => v >= 2048));
      if (reached2048) {
        setState2048('GAME_OVER');
        playTone(soundEnabled, 880, 0.22, 'triangle', 0.09);
        void sendGameReward(`2048-win-${nextScore}-${Date.now()}`, 'PUZZLE_2048', 'WIN', nextScore);
      } else if (!canMove2048(withTile)) {
        setState2048('GAME_OVER');
        playTone(soundEnabled, 260, 0.2, 'sawtooth', 0.05);
        void sendGameReward(`2048-end-${nextScore}-${Date.now()}`, 'PUZZLE_2048', 'COMPLETE', nextScore);
      }
    },
    [selectedGame, state2048, grid2048, score2048, soundEnabled, sendGameReward]
  );

  useEffect(() => {
    if (selectedGame !== 'PUZZLE_2048' || state2048 !== 'PLAYING') return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || k === 'a') {
        e.preventDefault();
        triggerMove2048('LEFT');
      } else if (e.key === 'ArrowRight' || k === 'd') {
        e.preventDefault();
        triggerMove2048('RIGHT');
      } else if (e.key === 'ArrowUp' || k === 'w') {
        e.preventDefault();
        triggerMove2048('UP');
      } else if (e.key === 'ArrowDown' || k === 's') {
        e.preventDefault();
        triggerMove2048('DOWN');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedGame, state2048, triggerMove2048]);

  // ----------------------------------------------------------------------------
  // STATE 4: REFLEX FORMULA DROP
  // ----------------------------------------------------------------------------
  const [reflexState, setReflexState] = useState<GameState>('TITLE_MENU');
  const [reflexPaused, setReflexPaused] = useState(false);
  const [reflexScore, setReflexScore] = useState(0);
  const [reflexCombo, setReflexCombo] = useState(0);
  const [reflexLives, setReflexLives] = useState(3);
  const [reflexSolved, setReflexSolved] = useState(0);
  const [activePrompt, setActivePrompt] = useState<ReflexPrompt | null>(null);
  const promptIdRef = useRef(1);

  function startReflexGame() {
    promptIdRef.current = 1;
    setReflexScore(0);
    setReflexCombo(0);
    setReflexLives(3);
    setReflexSolved(0);
    setReflexPaused(false);
    setActivePrompt(createReflexPrompt(promptIdRef.current));
    setReflexState('PLAYING');
    setRewardMessage(null);
    setRewardError(null);
    rewardedMatchRef.current = null;
    playTone(soundEnabled, 560, 0.08);
  }

  useEffect(() => {
    if (selectedGame !== 'REFLEX_DROP' || reflexState !== 'PLAYING' || reflexPaused) return;
    const tickMs = 90;
    const speedStep = Math.min(2.6, 1.15 + reflexSolved * 0.09);

    const timer = window.setInterval(() => {
      setActivePrompt((prev) => {
        if (!prev) return prev;
        const nextY = prev.yPercent + speedStep;
        if (nextY >= 86) {
          playTone(soundEnabled, 230, 0.16, 'sawtooth', 0.06);
          setReflexCombo(0);
          setReflexLives((livesNow) => {
            const left = livesNow - 1;
            if (left <= 0) {
              setReflexState('GAME_OVER');
              void sendGameReward(`reflex-${reflexScore}-${Date.now()}`, 'REFLEX_DROP', 'COMPLETE', reflexScore);
            }
            return left;
          });
          promptIdRef.current += 1;
          return createReflexPrompt(promptIdRef.current);
        }
        return { ...prev, yPercent: nextY };
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [selectedGame, reflexState, reflexPaused, reflexSolved, reflexScore, soundEnabled, sendGameReward]);

  function handleReflexAnswer(choice: string) {
    if (reflexState !== 'PLAYING' || reflexPaused || !activePrompt) return;
    if (choice === activePrompt.correctAnswer) {
      const nextCombo = reflexCombo + 1;
      const gained = 45 + Math.min(55, nextCombo * 10);
      setReflexCombo(nextCombo);
      setReflexScore((s) => s + gained);
      setReflexSolved((n) => n + 1);
      playTone(soundEnabled, 740 + Math.min(260, nextCombo * 30), 0.1, 'triangle', 0.08);
      promptIdRef.current += 1;
      setActivePrompt(createReflexPrompt(promptIdRef.current));
    } else {
      playTone(soundEnabled, 220, 0.16, 'sawtooth', 0.06);
      setReflexCombo(0);
      const nextLives = reflexLives - 1;
      setReflexLives(nextLives);
      if (nextLives <= 0) {
        setReflexState('GAME_OVER');
        void sendGameReward(`reflex-${reflexScore}-${Date.now()}`, 'REFLEX_DROP', 'COMPLETE', reflexScore);
      } else {
        promptIdRef.current += 1;
        setActivePrompt(createReflexPrompt(promptIdRef.current));
      }
    }
  }

  const activeGameMeta = useMemo(
    () => GAME_CATALOG.find((g) => g.id === selectedGame) ?? GAME_CATALOG[0],
    [selectedGame]
  );

  const matchedMemoryCount = memoryDeck.filter((c) => c.matched).length / 2;
  const maxTile2048 = grid2048.flat().reduce((acc, v) => Math.max(acc, v), 0);

  return (
    <div className="space-y-6">
      {/* Scenic Arcade Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 edulmt-hero-fallback text-white">
        {!bannerImgError && (
          <img
            src="/src/assets/images/k12_thcs_stem_atrium_1796487633908.jpg"
            alt="Khu trò chơi trí tuệ TriThức Quest"
            referrerPolicy="no-referrer"
            onError={() => setBannerImgError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-900/80 to-slate-950/55"
        />
        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <div className="flex items-center gap-2 text-xs text-amber-200">
              <span>Khu Trò chơi Trí tuệ TriThức Quest</span>
              <span aria-hidden="true">·</span>
              <span>4 Tựa game trực quan</span>
              <span aria-hidden="true">·</span>
              <span>Chơi thắng nhận Xu thật</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              Rèn tư duy chiến thuật & Săn EDU Xu đổi quà
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              Vừa thư giãn với Cờ Caro đấu Bot AI, Lật thẻ nhớ STEM, 2048 và Thợ săn Công thức, vừa tích lũy Xu vào ví để mua hình nền, khung hồ sơ và linh vật tại Cửa hàng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 border border-white/25 rounded-lg hover:bg-white/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {soundEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}
            </button>

            {user ? (
              <div className="px-4 py-2 bg-amber-500/20 border border-amber-300/40 rounded-lg text-xs font-semibold text-amber-100 inline-flex items-center gap-2 tabular-nums whitespace-nowrap shrink-0">
                <Coins className="w-4 h-4 text-amber-300" />
                <span>Ví hiện tại: {user.coins.toLocaleString('vi-VN')} Xu</span>
              </div>
            ) : (
              onRequestLogin && (
                <button
                  type="button"
                  onClick={onRequestLogin}
                  className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-300 rounded-lg hover:bg-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Đăng nhập để tích Xu
                </button>
              )
            )}
          </div>
        </div>
      </section>

      {/* Game Selector Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {GAME_CATALOG.map((game) => {
          const active = selectedGame === game.id;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => {
                setSelectedGame(game.id);
                setRewardMessage(null);
                setRewardError(null);
              }}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-white border-blue-700 ring-2 ring-blue-700/15 shadow-sm'
                  : 'bg-white/90 border-slate-200 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span>{game.modeTag}</span>
                <Gamepad2 className={`w-4 h-4 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
              </div>
              <p className="mt-1.5 font-display text-sm font-bold text-slate-900">{game.title}</p>
              <p className="mt-1 text-xs font-semibold text-amber-700">{game.rewardText}</p>
            </button>
          );
        })}
      </div>

      {/* Reward Feedback Alerts */}
      {claimingReward && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-800">
          Đang cộng Xu thưởng vào ví tài khoản của bạn...
        </div>
      )}
      {rewardMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-700 shrink-0" />
            {rewardMessage}
          </span>
          {!token && onRequestLogin && (
            <button
              type="button"
              onClick={onRequestLogin}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Đăng nhập ngay
            </button>
          )}
        </div>
      )}
      {rewardError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
          {rewardError}
        </div>
      )}

      {/* ACTIVE GAME ARENA STAGE */}
      <section className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">{activeGameMeta.title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{activeGameMeta.subtitle}</p>
          </div>
          <span className="text-xs font-semibold text-amber-800 tabular-nums whitespace-nowrap shrink-0">
            {activeGameMeta.rewardText}
          </span>
        </div>

        {/* 1. GOMOKU 15x15 */}
        {selectedGame === 'GOMOKU' && (
          <div className="space-y-5">
            {gomokuState === 'TITLE_MENU' ? (
              <div className="py-10 max-w-lg mx-auto text-center space-y-5">
                <div className="space-y-2">
                  <h4 className="font-display text-xl font-bold text-slate-900">
                    Thử thách Cờ Caro 5 quân liên tiếp
                  </h4>
                  <p className="text-sm text-slate-600">
                    Bạn cầm quân xanh đi trước. Đặt đủ 5 quân liên tiếp theo hàng ngang, dọc hoặc chéo để chiến thắng Bot chiến thuật TriThức Quest.
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setGomokuDiff('NORMAL')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      gomokuDiff === 'NORMAL' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Cơ bản (+35 Xu)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGomokuDiff('HARD')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      gomokuDiff === 'HARD' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Nâng cao (+45 Xu)
                  </button>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={startGomoku}
                    className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Bắt đầu ván Cờ Caro
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                  <div className="flex items-center gap-4 text-xs font-semibold tabular-nums">
                    <span className={gomokuTurn === 1 && gomokuWinner === 0 ? 'text-blue-700' : 'text-slate-600'}>
                      ● Bạn (Xanh)
                    </span>
                    <span className={gomokuTurn === 2 && gomokuWinner === 0 ? 'text-amber-700' : 'text-slate-600'}>
                      ● Bot AI ({gomokuDiff === 'HARD' ? 'Nâng cao' : 'Cơ bản'})
                    </span>
                    <span className="font-mono text-slate-500">Nước đi: {gomokuHistory.length}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={gomokuState !== 'PLAYING' || gomokuTurn !== 1 || gomokuHistory.length < 2}
                      onClick={handleUndoGomoku}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-45 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Đi lại
                    </button>
                    <button
                      type="button"
                      onClick={startGomoku}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Chơi lại
                    </button>
                  </div>
                </div>

                {gomokuState === 'GAME_OVER' && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-sm font-bold flex items-center justify-between gap-3 ${
                      gomokuWinner === 1
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : gomokuWinner === 2
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-300 bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span>
                      {gomokuWinner === 1
                        ? 'Chúc mừng! Bạn đã đánh bại Bot TriThức Quest với hàng 5 xuất sắc!'
                        : gomokuWinner === 2
                        ? 'Bot AI đã hoàn thành 5 quân trước! Thử lại ván mới để phục thù nhé.'
                        : 'Hai bên hòa nhau trên bàn cờ!'}
                    </span>
                    <button
                      type="button"
                      onClick={startGomoku}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Ván mới
                    </button>
                  </div>
                )}

                <div className="overflow-x-auto pb-2">
                  <div
                    className="mx-auto bg-amber-100/80 border-2 border-amber-300 rounded-xl p-2 shadow-inner"
                    style={{ width: 'fit-content' }}
                  >
                    <div
                      className="grid gap-[2px] bg-amber-300/70"
                      style={{ gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(26px, 32px))` }}
                    >
                      {gomokuBoard.map((rowArr, r) =>
                        rowArr.map((cell, c) => {
                          const isWinCell = gomokuWinLine.some(([wr, wc]) => wr === r && wc === c);
                          const lastMove = gomokuHistory[gomokuHistory.length - 1];
                          const isLast = lastMove && lastMove.r === r && lastMove.c === c;
                          return (
                            <button
                              key={`${r}-${c}`}
                              type="button"
                              aria-label={`Ô ${r + 1},${c + 1}`}
                              onClick={() => handleGomokuCellClick(r, c)}
                              className={`w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center transition-colors cursor-pointer ${
                                isWinCell
                                  ? 'bg-emerald-200'
                                  : isLast
                                  ? 'bg-amber-200'
                                  : 'bg-amber-50 hover:bg-white'
                              }`}
                            >
                              {cell === 1 && (
                                <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-blue-700 border-2 border-blue-900 shadow-xs" />
                              )}
                              {cell === 2 && (
                                <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-rose-600 border-2 border-rose-800 shadow-xs" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. MEMORY MATCH 4x4 STEM */}
        {selectedGame === 'MEMORY_MATCH' && (
          <div className="space-y-5">
            {memoryState === 'TITLE_MENU' ? (
              <div className="py-10 max-w-lg mx-auto text-center space-y-5">
                <div className="space-y-2">
                  <h4 className="font-display text-xl font-bold text-slate-900">
                    Lật Thẻ Nhớ Khoa học & Công nghệ
                  </h4>
                  <p className="text-sm text-slate-600">
                    Tìm 8 cặp thẻ giống nhau trên bảng 4×4. Số lượt lật càng ít, số Xu thưởng khi hoàn thành càng cao!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startMemoryGame}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Bắt đầu lật thẻ
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 tabular-nums">
                  <div className="flex items-center gap-5 text-xs font-semibold text-slate-700">
                    <span>Đã ghép: {matchedMemoryCount} / 8 cặp</span>
                    <span className="font-mono">Số lượt lật: {memoryMoves}</span>
                  </div>
                  <button
                    type="button"
                    onClick={startMemoryGame}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Xếp lại thẻ
                  </button>
                </div>

                {memoryState === 'GAME_OVER' && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900 flex items-center justify-between gap-3">
                    <span>Xuất sắc! Bạn đã hoàn tất toàn bộ 8 cặp thẻ STEM sau {memoryMoves} lượt lật!</span>
                    <button
                      type="button"
                      onClick={startMemoryGame}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Chơi lại
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-4 gap-3 max-w-xl mx-auto">
                  {memoryDeck.map((card, idx) => {
                    const revealed = card.matched || flippedIndices.includes(idx);
                    return (
                      <button
                        key={card.uid}
                        type="button"
                        onClick={() => handleFlipMemoryCard(idx)}
                        className={`min-h-[88px] sm:min-h-[96px] p-2.5 rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          card.matched
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                            : revealed
                            ? 'bg-white border-blue-600 text-slate-900'
                            : 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {revealed ? (
                          <>
                            {renderMemoryIcon(card.iconKey)}
                            <span className="text-xs font-bold leading-tight text-center">{card.label}</span>
                            <span className="text-[10px] text-slate-500 leading-tight text-center">{card.hint}</span>
                          </>
                        ) : (
                          <Grid2x2 className="w-6 h-6 text-blue-300/80" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. 2048 PUZZLE */}
        {selectedGame === 'PUZZLE_2048' && (
          <div className="space-y-5">
            {state2048 === 'TITLE_MENU' ? (
              <div className="py-10 max-w-lg mx-auto text-center space-y-5">
                <div className="space-y-2">
                  <h4 className="font-display text-xl font-bold text-slate-900">
                    2048 Học Viện Lũy Thừa
                  </h4>
                  <p className="text-sm text-slate-600">
                    Sử dụng phím mũi tên (hoặc WASD / nút điều hướng) để trượt và gộp các ô số giống nhau. Điểm càng cao, thưởng Xu càng lớn!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={start2048}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Bắt đầu 2048
                </button>
              </div>
            ) : (
              <div className="space-y-4 max-w-md mx-auto">
                <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 tabular-nums">
                  <div className="flex items-center gap-4 text-xs">
                    <div>
                      <p className="text-slate-500">Điểm hiện tại</p>
                      <p className="font-mono text-base font-bold text-blue-700">{score2048.toLocaleString('vi-VN')}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Ô cao nhất</p>
                      <p className="font-mono text-base font-bold text-slate-900">{maxTile2048}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Kỷ lục phiên</p>
                      <p className="font-mono text-base font-bold text-emerald-700">{best2048.toLocaleString('vi-VN')}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={start2048}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Ván mới
                  </button>
                </div>

                {state2048 === 'GAME_OVER' && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 flex items-center justify-between gap-3">
                    <span>
                      {maxTile2048 >= 2048
                        ? 'Đỉnh cao! Bạn đã tạo được ô 2048!'
                        : `Hết nước đi! Tổng điểm đạt ${score2048.toLocaleString('vi-VN')} (Ô ${maxTile2048}).`}
                    </span>
                    <button
                      type="button"
                      onClick={start2048}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-lg cursor-pointer"
                    >
                      Chơi lại
                    </button>
                  </div>
                )}

                <div className="bg-slate-300/80 p-3 rounded-2xl grid grid-cols-4 gap-2.5">
                  {grid2048.flat().map((val, idx) => (
                    <div
                      key={idx}
                      className={`aspect-square rounded-xl flex items-center justify-center font-mono text-xl sm:text-2xl font-bold select-none transition-transform duration-150 ${tileStyle2048(val)}`}
                    >
                      {val > 0 ? val : ''}
                    </div>
                  ))}
                </div>

                {/* Touch / Mouse Directional Controls */}
                <div className="flex flex-col items-center gap-2 pt-1">
                  <button
                    type="button"
                    aria-label="Trượt lên"
                    onClick={() => triggerMove2048('UP')}
                    className="w-12 h-11 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                  >
                    <ArrowUp className="w-5 h-5 text-slate-800" />
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Trượt trái"
                      onClick={() => triggerMove2048('LEFT')}
                      className="w-12 h-11 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                    >
                      <ArrowLeft className="w-5 h-5 text-slate-800" />
                    </button>
                    <button
                      type="button"
                      aria-label="Trượt xuống"
                      onClick={() => triggerMove2048('DOWN')}
                      className="w-12 h-11 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                    >
                      <ArrowDown className="w-5 h-5 text-slate-800" />
                    </button>
                    <button
                      type="button"
                      aria-label="Trượt phải"
                      onClick={() => triggerMove2048('RIGHT')}
                      className="w-12 h-11 rounded-lg bg-slate-100 border border-slate-300 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                    >
                      <ArrowRight className="w-5 h-5 text-slate-800" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 4. REFLEX FORMULA DROP */}
        {selectedGame === 'REFLEX_DROP' && (
          <div className="space-y-5">
            {reflexState === 'TITLE_MENU' ? (
              <div className="py-10 max-w-lg mx-auto text-center space-y-5">
                <div className="space-y-2">
                  <h4 className="font-display text-xl font-bold text-slate-900">
                    Thợ Săn Công Thức & Mã Lệnh
                  </h4>
                  <p className="text-sm text-slate-600">
                    Chọn đúng đáp án trước khi thẻ thử thách rơi chạm đáy. Tốc độ sẽ tăng dần theo chuỗi combo!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={startReflexGame}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Bắt đầu săn công thức
                </button>
              </div>
            ) : (
              <div className="space-y-4 max-w-2xl mx-auto">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-white rounded-xl px-4 py-3 tabular-nums">
                  <div className="flex items-center gap-4 text-xs">
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-rose-300">
                      <Heart className="w-4 h-4 fill-rose-400 text-rose-400" />
                      Mạng: {reflexLives}/3
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-300">
                      <Flame className="w-4 h-4" />
                      Combo x{reflexCombo}
                    </span>
                    <span className="font-mono font-bold text-emerald-300">
                      Điểm: {reflexScore.toLocaleString('vi-VN')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={reflexState !== 'PLAYING'}
                      onClick={() => setReflexPaused((p) => !p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white/15 rounded-lg hover:bg-white/25 cursor-pointer disabled:opacity-40"
                    >
                      {reflexPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      {reflexPaused ? 'Tiếp tục' : 'Tạm dừng'}
                    </button>
                    <button
                      type="button"
                      onClick={startReflexGame}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-blue-600 rounded-lg hover:bg-blue-500 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Chơi lại
                    </button>
                  </div>
                </div>

                {/* Falling Arena */}
                <div className="relative h-64 rounded-2xl border border-slate-300 bg-gradient-to-b from-slate-50 to-slate-100 overflow-hidden">
                  {reflexState === 'PLAYING' && activePrompt && (
                    <div
                      className="absolute left-1/2 -translate-x-1/2 px-6 py-3 rounded-xl bg-slate-900 text-white shadow-md border border-slate-700 font-mono text-base sm:text-lg font-bold whitespace-nowrap transition-transform duration-75"
                      style={{ top: `${activePrompt.yPercent}%` }}
                    >
                      {activePrompt.prompt}
                    </div>
                  )}

                  {reflexState === 'PLAYING' && reflexPaused && (
                    <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center">
                      <span className="px-4 py-2 bg-white rounded-lg text-sm font-bold text-slate-900">
                        Trò chơi đang tạm dừng
                      </span>
                    </div>
                  )}

                  {reflexState === 'GAME_OVER' && (
                    <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
                      <Sparkles className="w-7 h-7 text-amber-300" />
                      <p className="font-display text-xl font-bold">Kết thúc màn Thợ Săn Công Thức!</p>
                      <p className="text-sm text-slate-200 tabular-nums">
                        Tổng điểm: {reflexScore.toLocaleString('vi-VN')} · Giải đúng {reflexSolved} thử thách
                      </p>
                      <button
                        type="button"
                        onClick={startReflexGame}
                        className="px-5 py-2 text-xs font-semibold text-slate-950 bg-amber-300 rounded-lg hover:bg-amber-200 cursor-pointer"
                      >
                        Chơi lại ngay
                      </button>
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 h-1.5 bg-rose-500/75" />
                </div>

                {/* Answer Dock */}
                {activePrompt && reflexState === 'PLAYING' && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {activePrompt.options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={reflexPaused}
                        onClick={() => handleReflexAnswer(opt)}
                        className="min-h-[52px] px-4 py-3 rounded-xl border-2 border-slate-200 bg-white hover:border-blue-600 hover:bg-blue-50 font-mono text-sm font-bold text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
