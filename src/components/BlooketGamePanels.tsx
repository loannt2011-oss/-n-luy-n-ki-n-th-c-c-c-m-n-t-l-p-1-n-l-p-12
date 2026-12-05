import {
  Anchor,
  Bot,
  Castle,
  Coffee,
  Coins,
  Cpu,
  Factory,
  Fish,
  Flame,
  Hammer,
  Heart,
  Pickaxe,
  Shield,
  Sparkles,
  Sword,
  Utensils,
  Zap,
} from 'lucide-react';
import type { GameMode } from '../types';

export interface CafeCustomer {
  id: number;
  name: string;
  wantedKey: 'coffee' | 'tea' | 'cake' | 'matcha';
  qty: number;
  reward: number;
}

export interface CafeState {
  stock: Record<'coffee' | 'tea' | 'cake' | 'matcha', number>;
  customers: CafeCustomer[];
  dishLevel: number;
  servedCount: number;
  awaitingAction: boolean;
}

export interface TowerDefenseState {
  mana: number;
  citadelHp: number;
  towers: {
    lightning: number;
    ice: number;
    cannon: number;
  };
  waveNumber: number;
  enemyStep: number; // 0..5 approaching citadel
  lastLog: string;
}

export interface FishingCatch {
  name: string;
  kg: number;
  rarity: 'Thường' | 'Hiếm' | 'Sử thi' | 'Huyền thoại';
  points: number;
}

export interface FishingState {
  totalKg: number;
  rodLevel: 1 | 2 | 3;
  awaitingCast: boolean;
  lastCatch: FishingCatch | null;
  catchesCount: number;
}

export interface FactoryWorker {
  id: string;
  name: string;
  role: string;
  outputPerRound: number;
  level: number;
}

export interface FactoryState {
  slots: Array<FactoryWorker | null>;
  draftChoices: Array<Omit<FactoryWorker, 'level'>> | null;
  lastIncome: number;
}

export interface DinoSiteChoice {
  name: string;
  detail: string;
  pointsDelta: number;
  multChange?: number;
  isRisk?: boolean;
}

export interface DinoState {
  multiplier: number;
  sites: DinoSiteChoice[] | null;
  pickedIndex: number | null;
  lastSummary: string;
}

export interface MonsterBrawlState {
  heroLv: number;
  heroXp: number;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  wavesCleared: number;
  awaitingSkill: boolean;
  lastCombatLog: string;
}

export const MENU_LABELS: Record<'coffee' | 'tea' | 'cake' | 'matcha', { label: string; short: string }> = {
  coffee: { label: 'Cà phê Sữa', short: 'Cà phê' },
  tea: { label: 'Trà Đào Cam Sả', short: 'Trà đào' },
  cake: { label: 'Bánh Croissant', short: 'Bánh' },
  matcha: { label: 'Matcha Latte', short: 'Matcha' },
};

const CUSTOMER_NAMES = ['Bạn Minh', 'Cô Lan', 'Anh Tuấn', 'Bé An', 'Chị Hà', 'Thầy Hùng', 'Nhóm STEM'];

export function createRandomCafeCustomer(idSeed: number): CafeCustomer {
  const keys: Array<'coffee' | 'tea' | 'cake' | 'matcha'> = ['coffee', 'tea', 'cake', 'matcha'];
  const wantedKey = keys[Math.floor(Math.random() * keys.length)];
  const qty = Math.random() < 0.35 ? 2 : 1;
  return {
    id: idSeed,
    name: CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)],
    wantedKey,
    qty,
    reward: qty === 2 ? 230 : 140,
  };
}

export function createInitialCafeState(): CafeState {
  return {
    stock: { coffee: 2, tea: 2, cake: 1, matcha: 1 },
    customers: [
      createRandomCafeCustomer(1),
      createRandomCafeCustomer(2),
      createRandomCafeCustomer(3),
    ],
    dishLevel: 1,
    servedCount: 0,
    awaitingAction: false,
  };
}

export function createInitialTowerDefenseState(): TowerDefenseState {
  return {
    mana: 100,
    citadelHp: 100,
    towers: { lightning: 1, ice: 0, cannon: 0 },
    waveNumber: 1,
    enemyStep: 2,
    lastLog: 'Tháp Sấm Sét Lv.1 đã sẵn sàng. Trả lời đúng để nhận thêm +90 Mana!',
  };
}

export function createInitialFishingState(): FishingState {
  return {
    totalKg: 0,
    rodLevel: 1,
    awaitingCast: false,
    lastCatch: null,
    catchesCount: 0,
  };
}

export const FACTORY_WORKER_POOL: Array<Omit<FactoryWorker, 'level'>> = [
  { id: 'cat_coder', name: 'Mèo Lập Trình', role: 'Tự động viết mã', outputPerRound: 75 },
  { id: 'robo_arm', name: 'Robot Lắp Ráp', role: 'Cơ khí chính xác', outputPerRound: 95 },
  { id: 'owl_rd', name: 'Cú Mèo Nghiên Cứu', role: 'Tối ưu quy trình', outputPerRound: 110 },
  { id: 'dragon_ai', name: 'Rồng Lửa AI', role: 'Lõi tính toán cao', outputPerRound: 135 },
  { id: 'squirrel_eng', name: 'Sóc Kỹ Sư', role: 'Vận hành năng lượng', outputPerRound: 85 },
];

export function drawFactoryDrafts(): Array<Omit<FactoryWorker, 'level'>> {
  return [...FACTORY_WORKER_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
}

export function createInitialFactoryState(): FactoryState {
  return {
    slots: [null, null, null, null],
    draftChoices: null,
    lastIncome: 0,
  };
}

const DINO_SITES_POOL: DinoSiteChoice[] = [
  { name: 'Hố Hổ Phách Cổ', detail: 'Tìm thấy mẫu hổ phách nguyên vẹn!', pointsDelta: 240 },
  { name: 'Tầng Đá Phấn Trắng', detail: 'Khai quật xương sườn Khủng long!', pointsDelta: 340 },
  { name: 'Hang T-Rex Khổng Lồ', detail: 'Phát hiện hộp sọ T-Rex quý hiếm!', pointsDelta: 520 },
  { name: 'Mũi Khoan Tăng Hệ Số', detail: 'Tăng +0.5x hệ số đào hóa thạch!', pointsDelta: 120, multChange: 0.5 },
  { name: 'Hố Thiên Thạch Rạn', detail: 'Rung chấn nhẹ, mất 10% điểm hóa thạch.', pointsDelta: 0, isRisk: true },
  { name: 'Thung Lũng Hóa Thạch', detail: 'Thu được dấu chân khủng long cổ!', pointsDelta: 290 },
];

export function drawDinoSites(): DinoSiteChoice[] {
  return [...DINO_SITES_POOL].sort(() => Math.random() - 0.5).slice(0, 3);
}

export function createInitialDinoState(): DinoState {
  return {
    multiplier: 1,
    sites: null,
    pickedIndex: null,
    lastSummary: 'Trả lời đúng để mở 3 địa điểm khai quật hóa thạch Khủng long!',
  };
}

export const BRAWL_BOSSES = [
  { name: 'Slime Kiến Thức', maxHp: 120 },
  { name: 'Người Đá Logic', maxHp: 180 },
  { name: 'Rồng Hư Vô AI', maxHp: 260 },
  { name: 'Vua Thử Thách EDU', maxHp: 350 },
];

export function createInitialMonsterBrawlState(): MonsterBrawlState {
  return {
    heroLv: 1,
    heroXp: 0,
    bossName: BRAWL_BOSSES[0].name,
    bossHp: BRAWL_BOSSES[0].maxHp,
    bossMaxHp: BRAWL_BOSSES[0].maxHp,
    wavesCleared: 0,
    awaitingSkill: false,
    lastCombatLog: 'Trả lời đúng để tích XP và mở khóa tuyệt chiêu tấn công Boss!',
  };
}

export function rollOceanCatch(rodLevel: 1 | 2 | 3): FishingCatch {
  const roll = Math.random();
  if (rodLevel === 3 && roll > 0.72) {
    return { name: 'Rương Kho Báu Atlantis', kg: 95, rarity: 'Huyền thoại', points: 540 };
  }
  if (roll > 0.82 - rodLevel * 0.08) {
    return { name: 'Cá Mập Hoàng Kim', kg: 64, rarity: 'Sử thi', points: 420 };
  }
  if (roll > 0.52 - rodLevel * 0.06) {
    return { name: 'Bạch Tuộc Khổng Lồ', kg: 34, rarity: 'Hiếm', points: 290 };
  }
  if (roll > 0.22) {
    return { name: 'Cá Ngừ Đại Dương', kg: 16, rarity: 'Thường', points: 190 };
  }
  return { name: 'Cá Hề Rạn San Hô', kg: 6, rarity: 'Thường', points: 130 };
}

interface BlooketGamePanelsProps {
  mode: GameMode;
  score: number;
  questionLocked: boolean;
  cafe: CafeState;
  onServeCafeCustomer: (custIdx: number) => void;
  onUpgradeCafeKitchen: () => void;
  td: TowerDefenseState;
  onUpgradeTower: (kind: 'lightning' | 'ice' | 'cannon') => void;
  fishing: FishingState;
  onCastFishingRod: () => void;
  factory: FactoryState;
  onHireFactoryWorker: (worker: Omit<FactoryWorker, 'level'>) => void;
  dino: DinoState;
  onPickDinoSite: (idx: number) => void;
  brawl: MonsterBrawlState;
  onCastBrawlSkill: (skill: 'SLASH' | 'THUNDER' | 'HEAL') => void;
}

export default function BlooketGamePanels({
  mode,
  score,
  questionLocked,
  cafe,
  onServeCafeCustomer,
  onUpgradeCafeKitchen,
  td,
  onUpgradeTower,
  fishing,
  onCastFishingRod,
  factory,
  onHireFactoryWorker,
  dino,
  onPickDinoSite,
  brawl,
  onCastBrawlSkill,
}: BlooketGamePanelsProps) {
  if (mode === 'CAFE_BLITZ') {
    const upgradeCost = 180 * cafe.dishLevel;
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50/95 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Coffee className="w-5 h-5 text-amber-700 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900">
                Quán Cà Phê EDU · Bếp Cấp {cafe.dishLevel} (Đã phục vụ {cafe.servedCount} khách)
              </h4>
              <p className="text-xs text-slate-600">
                Trả lời đúng để thêm nguyên liệu và chạm nút phục vụ khách để thu tiền thưởng!
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={score < upgradeCost}
            onClick={onUpgradeCafeKitchen}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:bg-slate-300 disabled:text-slate-600 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            Nâng bếp Lv.{cafe.dishLevel + 1} (-{upgradeCost} Xu Café)
          </button>
        </div>

        {/* Kitchen Stock Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
          {(Object.keys(MENU_LABELS) as Array<'coffee' | 'tea' | 'cake' | 'matcha'>).map((key) => (
            <div
              key={key}
              className="bg-white border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between"
            >
              <span className="font-medium text-slate-700">{MENU_LABELS[key].short}</span>
              <span className="font-mono font-bold text-amber-800">×{cafe.stock[key]}</span>
            </div>
          ))}
        </div>

        {/* Customer Order Counters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {cafe.customers.map((cust, idx) => {
            const enough = cafe.stock[cust.wantedKey] >= cust.qty;
            const totalPay = Math.round(cust.reward * (1 + (cafe.dishLevel - 1) * 0.45));
            return (
              <div
                key={cust.id}
                className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">{cust.name}</span>
                  <span className="font-mono font-bold text-emerald-700 tabular-nums">+{totalPay}đ</span>
                </div>
                <p className="text-xs text-slate-600 inline-flex items-center gap-1.5">
                  <Utensils className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  Đặt: {cust.qty}× {MENU_LABELS[cust.wantedKey].label}
                </p>
                <button
                  type="button"
                  disabled={!enough}
                  onClick={() => onServeCafeCustomer(idx)}
                  className="w-full py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                >
                  {enough ? 'Phục vụ ngay' : 'Thiếu món (Trả lời thêm)'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'TOWER_DEFENSE') {
    return (
      <div className="rounded-xl border border-sky-200 bg-sky-50/95 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Castle className="w-5 h-5 text-sky-800 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900">
                Thủ Thành Tri Thức · Đợt {td.waveNumber}
              </h4>
              <p className="text-xs text-slate-600">{td.lastLog}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono font-bold tabular-nums">
            <span className="text-rose-700 inline-flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-600" />
              Thành: {td.citadelHp}/100 HP
            </span>
            <span className="text-sky-800 inline-flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-sky-700" />
              Mana: {td.mana}
            </span>
          </div>
        </div>

        {/* 6-step Defense Path */}
        <div className="grid grid-cols-6 gap-1.5 bg-white border border-sky-200 rounded-xl p-2.5 text-center text-[11px] font-semibold">
          {[0, 1, 2, 3, 4, 5].map((step) => {
            const hasEnemy = td.enemyStep === step;
            const isCitadel = step === 5;
            return (
              <div
                key={step}
                className={`py-2 px-1 rounded-lg border ${
                  isCitadel
                    ? 'bg-sky-900 text-white border-sky-950'
                    : hasEnemy
                    ? 'bg-rose-100 text-rose-900 border-rose-300'
                    : 'bg-slate-50 text-slate-500 border-slate-200'
                }`}
              >
                {isCitadel ? 'Thành EDU' : hasEnemy ? 'Quái vật!' : `Ô ${step + 1}`}
              </div>
            );
          })}
        </div>

        {/* Tower Deployment Slots */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { key: 'lightning', name: 'Pháo Sấm Sét', desc: '+45đ / cấp mỗi lượt', cost: 80 + td.towers.lightning * 60 },
              { key: 'ice', name: 'Tháp Băng Giá', desc: 'Đẩy lùi quái & +40đ', cost: 90 + td.towers.ice * 65 },
              { key: 'cannon', name: 'Đại Bác Lượng Tử', desc: '+70đ / cấp sát thương', cost: 110 + td.towers.cannon * 75 },
            ] as const
          ).map((t) => {
            const lvl = td.towers[t.key];
            const canBuy = td.mana >= t.cost && lvl < 4;
            return (
              <div
                key={t.key}
                className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {t.name} (Lv.{lvl})
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{t.desc}</p>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => onUpgradeTower(t.key)}
                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  {lvl >= 4 ? 'Tối đa' : `Nâng (${t.cost})`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'FISHING_FRENZY') {
    const rodLabel = fishing.rodLevel === 3 ? 'Cần Hoàng Kim' : fishing.rodLevel === 2 ? 'Cần Carbon' : 'Cần Tre';
    return (
      <div className="rounded-xl border border-cyan-200 bg-cyan-50/95 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Fish className="w-5 h-5 text-cyan-800 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900">
                Câu Cá Đại Dương · {rodLabel} (Cấp {fishing.rodLevel}/3)
              </h4>
              <p className="text-xs text-slate-600">
                Trả lời đúng để thả cần câu! Cá càng nặng điểm thưởng càng cao.
              </p>
            </div>
          </div>

          <span className="font-mono text-sm font-bold text-cyan-900 tabular-nums">
            Tổng sản lượng: {fishing.totalKg} kg ({fishing.catchesCount} lần câu)
          </span>
        </div>

        <div className="bg-white border border-cyan-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            {fishing.lastCatch ? (
              <>
                <p className="text-sm font-bold text-slate-900">
                  Vừa câu được: {fishing.lastCatch.name} ({fishing.lastCatch.kg} kg · {fishing.lastCatch.rarity})
                </p>
                <p className="text-xs text-emerald-700 font-semibold">
                  Cộng thêm +{fishing.lastCatch.points} điểm vào tổng thành tích!
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-600">
                Chưa có lượt thả câu nào trong trận. Hãy trả lời đúng câu hỏi bên dưới hoặc trên!
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!fishing.awaitingCast}
            onClick={onCastFishingRod}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
              fishing.awaitingCast
                ? 'bg-cyan-700 text-white hover:bg-cyan-800 shadow-sm'
                : 'bg-slate-200 text-slate-500'
            }`}
          >
            <Anchor className="w-4 h-4" />
            {fishing.awaitingCast ? 'Thả Cần Câu Ngay!' : questionLocked ? 'Đã thu cần lượt này' : 'Trả lời đúng để câu'}
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'FACTORY_TYCOON') {
    const passiveSum = factory.slots.reduce((acc, w) => acc + (w ? w.outputPerRound * w.level : 0), 0);
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/95 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Factory className="w-5 h-5 text-emerald-800 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900">
                Nhà Máy Tỷ Phú EDU · Sản lượng mỗi vòng: +{passiveSum}đ
              </h4>
              <p className="text-xs text-slate-600">
                Mỗi câu đúng mở khóa 3 Robot / Linh vật công nhân để lắp vào dây chuyền sinh lời thụ động!
              </p>
            </div>
          </div>
          {factory.lastIncome > 0 && (
            <span className="font-mono text-xs font-bold text-emerald-800 tabular-nums">
              Vòng vừa thu: +{factory.lastIncome}đ
            </span>
          )}
        </div>

        {/* 4 Factory Worker Slots */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {factory.slots.map((slot, i) => (
            <div
              key={i}
              className={`rounded-xl border p-3 ${
                slot ? 'bg-white border-emerald-300' : 'bg-white/60 border-dashed border-slate-300'
              }`}
            >
              {slot ? (
                <>
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="font-bold text-slate-900 truncate">{slot.name}</span>
                    <span className="font-mono text-emerald-700 font-bold">Lv.{slot.level}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">+{slot.outputPerRound * slot.level}đ / lượt</p>
                </>
              ) : (
                <div className="text-center py-1.5 text-[11px] text-slate-400 flex flex-col items-center gap-1">
                  <Cpu className="w-4 h-4" />
                  <span>Ô máy #{i + 1} trống</span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Draft Choices after correct answer */}
        {factory.draftChoices && (
          <div className="space-y-2 pt-1">
            <p className="text-xs font-bold text-emerald-900 inline-flex items-center gap-1.5">
              <Bot className="w-4 h-4" />
              Chính xác! Chọn 1 công nhân Blook lắp vào nhà máy (chọn trùng để nâng cấp Lv):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {factory.draftChoices.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onHireFactoryWorker(w)}
                  className="p-3 bg-white border-2 border-emerald-400 rounded-xl text-left hover:bg-emerald-100/60 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-bold text-slate-900">{w.name}</p>
                  <p className="text-[11px] text-slate-600">{w.role}</p>
                  <p className="mt-1 font-mono text-xs font-bold text-emerald-700">+{w.outputPerRound}đ / lượt</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === 'DECEPTIVE_DINOS') {
    return (
      <div className="rounded-xl border border-orange-200 bg-orange-50/95 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Pickaxe className="w-5 h-5 text-orange-800 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900">
                Khủng Long Hóa Thạch · Hệ số khai quật: ×{dino.multiplier.toFixed(1)}
              </h4>
              <p className="text-xs text-slate-600">{dino.lastSummary}</p>
            </div>
          </div>
        </div>

        {dino.sites && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {dino.sites.map((site, idx) => {
              const revealed = dino.pickedIndex !== null;
              const isPicked = dino.pickedIndex === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={revealed}
                  onClick={() => onPickDinoSite(idx)}
                  className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer disabled:cursor-default ${
                    !revealed
                      ? 'bg-white border-orange-300 hover:border-orange-600'
                      : isPicked
                      ? site.isRisk
                        ? 'bg-red-50 border-red-500'
                        : 'bg-emerald-50 border-emerald-600'
                      : 'bg-white/70 border-slate-200 opacity-65'
                  }`}
                >
                  <p className="text-xs font-bold text-slate-900">Địa điểm đào #{idx + 1}</p>
                  {revealed ? (
                    <>
                      <p className="mt-1 text-xs font-bold text-orange-900">{site.name}</p>
                      <p className="text-[11px] text-slate-600">{site.detail}</p>
                    </>
                  ) : (
                    <p className="mt-1 text-xs text-orange-800 font-medium">Chạm để đào hóa thạch</p>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'MONSTER_BRAWL') {
    const bossPct = Math.max(0, Math.round((brawl.bossHp / brawl.bossMaxHp) * 100));
    return (
      <div className="rounded-xl border border-violet-200 bg-violet-50/95 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sword className="w-5 h-5 text-violet-800 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900">
                Đấu Trường Quái Vật · Anh hùng Lv.{brawl.heroLv} (Đánh bại {brawl.wavesCleared} Boss)
              </h4>
              <p className="text-xs text-slate-600">{brawl.lastCombatLog}</p>
            </div>
          </div>

          <span className="font-mono text-xs font-bold text-violet-900 tabular-nums">
            XP: {brawl.heroXp}/100
          </span>
        </div>

        <div className="bg-white border border-violet-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold tabular-nums">
            <span className="text-slate-900 inline-flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-rose-600" />
              Boss hiện tại: {brawl.bossName}
            </span>
            <span className="font-mono text-rose-700">
              {brawl.bossHp} / {brawl.bossMaxHp} HP
            </span>
          </div>
          <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-rose-600 transition-all duration-300"
              style={{ width: `${bossPct}%` }}
            />
          </div>
        </div>

        {brawl.awaitingSkill && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onCastBrawlSkill('SLASH')}
              className="p-3 bg-white border-2 border-violet-400 rounded-xl text-left hover:bg-violet-100 cursor-pointer"
            >
              <p className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Sword className="w-3.5 h-3.5 text-violet-700" />
                Kiếm Ánh Sáng
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">Sát thương mạnh +180 điểm</p>
            </button>

            <button
              type="button"
              onClick={() => onCastBrawlSkill('THUNDER')}
              className="p-3 bg-white border-2 border-amber-400 rounded-xl text-left hover:bg-amber-100 cursor-pointer"
            >
              <p className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-600" />
                Bão Sấm Sét
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">Đánh lan +230 điểm (Bỏ qua giáp)</p>
            </button>

            <button
              type="button"
              onClick={() => onCastBrawlSkill('HEAL')}
              className="p-3 bg-white border-2 border-emerald-400 rounded-xl text-left hover:bg-emerald-100 cursor-pointer"
            >
              <p className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-emerald-700" />
                Khiên Tri Thức
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5">Tăng +35 XP lên cấp & +150đ</p>
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
}

export function getBlooketModeBadgeText(mode: GameMode): string {
  switch (mode) {
    case 'CAFE_BLITZ':
      return 'Quán Cà Phê';
    case 'TOWER_DEFENSE':
      return 'Thủ Thành TD';
    case 'FISHING_FRENZY':
      return 'Câu Cá Đại Dương';
    case 'FACTORY_TYCOON':
      return 'Nhà Máy Tỷ Phú';
    case 'DECEPTIVE_DINOS':
      return 'Khủng Long Hóa Thạch';
    case 'MONSTER_BRAWL':
      return 'Đấu Quái Vật';
    case 'BLOOKET_GOLD':
      return 'Blooket Vàng';
    case 'CRYPTO_HACK':
      return 'Crypto Hack';
    case 'BATTLE_ROYALE':
      return 'Sinh tồn 1v1';
    case 'SPEED_RUSH':
      return 'Chạy đua 12s';
    case 'WAYGROUND':
      return 'Wayground';
    default:
      return 'Tháp Tri Thức';
  }
}

// Keep unused icon imports cleanly referenced if future mode badges need them
export { Coins, Hammer, Sparkles };
