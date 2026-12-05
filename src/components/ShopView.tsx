import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bot,
  Check,
  CheckCircle2,
  Coins,
  Cpu,
  Crown,
  Gift,
  History,
  Image as ImageIcon,
  ShoppingBag,
  Sparkles,
  Zap,
} from 'lucide-react';
import { buyShopItem, equipShopItem, fetchShopItems, fetchWallet } from '../lib/api';
import { FRAME_STYLES, resolveScenicTheme } from '../lib/shopThemes';
import type {
  CoinTransaction,
  InventoryItem,
  SafeUser,
  ShopItem,
  ShopItemCategory,
  WalletSnapshot,
} from '../types';

interface ShopViewProps {
  token: string | null;
  user: SafeUser | null;
  onWalletUpdated?: (wallet: WalletSnapshot) => void;
  onRequestLogin?: () => void;
}

type ShopFilter = 'ALL' | ShopItemCategory | 'TRANSACTIONS';

const CATEGORY_LABELS: Record<ShopItemCategory, string> = {
  THEME: 'Hình nền',
  FRAME: 'Khung hồ sơ',
  TITLE: 'Danh hiệu',
  MASCOT: 'Linh vật',
  BOOSTER: 'Thẻ & Rương Xu',
};

const RARITY_LABELS: Record<ShopItem['rarity'], string> = {
  COMMON: 'Cơ bản',
  RARE: 'Hiếm',
  EPIC: 'Sử thi',
  LEGENDARY: 'Huyền thoại',
};

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function ItemVisualStage({ item }: { item: ShopItem }) {
  const [imgErr, setImgErr] = useState(false);

  if (item.imageUrl && !imgErr) {
    return (
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100 border border-slate-200">
        <img
          src={item.imageUrl}
          alt={item.name}
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  if (item.category === 'FRAME') {
    const frameMeta = FRAME_STYLES[item.id];
    return (
      <div className="aspect-[4/3] w-full rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center">
        <div
          className={`w-20 h-20 rounded-full bg-white flex items-center justify-center font-display text-xl font-bold text-slate-800 ${
            frameMeta?.ringClass ?? 'ring-2 ring-blue-500 ring-offset-2'
          }`}
        >
          LMT
        </div>
      </div>
    );
  }

  if (item.category === 'TITLE') {
    return (
      <div className="aspect-[4/3] w-full rounded-xl bg-gradient-to-br from-slate-900 to-blue-950 border border-slate-800 flex flex-col items-center justify-center gap-2 p-4 text-center">
        <Crown className="w-8 h-8 text-amber-300" />
        <span className="font-display text-sm font-bold text-white">{item.name}</span>
      </div>
    );
  }

  if (item.category === 'MASCOT') {
    return (
      <div className="aspect-[4/3] w-full rounded-xl bg-gradient-to-br from-slate-100 to-blue-50 border border-slate-200 flex flex-col items-center justify-center gap-2">
        <Bot className="w-12 h-12 text-blue-700" />
        <Cpu className="w-5 h-5 text-slate-500" />
      </div>
    );
  }

  if (item.id === 'boost_fortune_chest') {
    return (
      <div className="aspect-[4/3] w-full rounded-xl bg-gradient-to-br from-amber-50 to-orange-100 border border-amber-200 flex flex-col items-center justify-center gap-2">
        <Gift className="w-12 h-12 text-amber-700" />
        <span className="font-mono text-xs font-bold text-amber-900">35 – 160 Xu</span>
      </div>
    );
  }

  return (
    <div className="aspect-[4/3] w-full rounded-xl bg-gradient-to-br from-blue-50 to-emerald-50 border border-blue-200 flex flex-col items-center justify-center gap-2">
      <Zap className="w-11 h-11 text-blue-700" />
      <span className="font-mono text-xs font-bold text-blue-900">x2 Xu Lượt Tới</span>
    </div>
  );
}

export default function ShopView({
  token,
  user,
  onWalletUpdated,
  onRequestLogin,
}: ShopViewProps) {
  const [items, setItems] = useState<ShopItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ShopFilter>('ALL');
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadShopData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const itemsRes = await fetchShopItems();
      setItems(itemsRes.items);

      if (token) {
        const walletRes = await fetchWallet(token);
        setInventory(walletRes.inventory);
        setTransactions(walletRes.transactions);
        onWalletUpdated?.(walletRes);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu cửa hàng.');
    } finally {
      setLoading(false);
    }
  }, [token, onWalletUpdated]);

  useEffect(() => {
    void loadShopData();
  }, [loadShopData]);

  const invByItemId = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const inv of inventory) {
      map.set(inv.itemId, inv);
    }
    return map;
  }, [inventory]);

  const filteredItems = useMemo(() => {
    if (filter === 'ALL') return items;
    if (filter === 'TRANSACTIONS') return [];
    return items.filter((item) => item.category === filter);
  }, [items, filter]);

  const activeTheme = resolveScenicTheme(user?.activeThemeId);
  const doubleCoinsInv = invByItemId.get('boost_double_coins');

  async function handleBuy(item: ShopItem) {
    if (!token) {
      onRequestLogin?.();
      return;
    }
    setBusyItemId(item.id);
    setNotice(null);
    setError(null);
    try {
      const res = await buyShopItem(token, item.id);
      setInventory(res.inventory);
      setTransactions(res.transactions);
      onWalletUpdated?.(res);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể mua vật phẩm.');
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleEquip(item: ShopItem, equip = true) {
    if (!token) {
      onRequestLogin?.();
      return;
    }
    setBusyItemId(item.id);
    setNotice(null);
    setError(null);
    try {
      const res = await equipShopItem(token, item.id, equip);
      setInventory(res.inventory);
      setTransactions(res.transactions);
      onWalletUpdated?.(res);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể trang bị vật phẩm.');
    } finally {
      setBusyItemId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Storefront Hero Header */}
      <section className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Cửa hàng Đổi Thưởng TriThức Quest</span>
            <span aria-hidden="true">·</span>
            <span>Dùng Xu kiếm được từ Bài học & Trò chơi</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Mua Hình nền Đẹp, Khung hồ sơ & Thẻ Tăng Xu
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Mỗi hình nền mới được trang bị sẽ thay đổi ngay toàn bộ không gian học tập của bạn. Thẻ Nhân Đôi Xu tự động nhân x2 thưởng ở lần chơi kế tiếp.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          {user ? (
            <div className="px-5 py-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3 tabular-nums">
              <Coins className="w-6 h-6 text-amber-600 shrink-0" />
              <div>
                <p className="text-xs text-amber-800">Số dư EDU Xu hiện tại</p>
                <p className="font-mono text-2xl font-bold text-slate-900">
                  {user.coins.toLocaleString('vi-VN')} Xu
                </p>
              </div>
            </div>
          ) : (
            onRequestLogin && (
              <button
                type="button"
                onClick={onRequestLogin}
                className="px-5 py-3 text-sm font-semibold text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap cursor-pointer"
              >
                Đăng nhập để nhận 150 Xu khởi đầu
              </button>
            )
          )}

          {user && (
            <div className="text-xs text-slate-600 flex items-center gap-2">
              <ImageIcon className="w-3.5 h-3.5 text-blue-700" />
              <span>Hình nền đang dùng: <strong className="text-slate-900">{activeTheme.label}</strong></span>
            </div>
          )}
        </div>
      </section>

      {doubleCoinsInv && doubleCoinsInv.quantity > 0 && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/95 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-950">
          <span className="inline-flex items-center gap-2 font-medium">
            <Zap className="w-4 h-4 text-blue-700 shrink-0" />
            Bạn đang có <strong className="font-mono">{doubleCoinsInv.quantity}</strong> Thẻ Nhân Đôi Xu (x2).
            {doubleCoinsInv.armed
              ? ' Trạng thái: Đang kích hoạt cho lượt chơi hoặc bài học kế tiếp.'
              : ' Kích hoạt trước khi chơi để nhận gấp đôi Xu.'}
          </span>
          <button
            type="button"
            disabled={busyItemId === 'boost_double_coins'}
            onClick={() =>
              void handleEquip(
                items.find((i) => i.id === 'boost_double_coins') ?? {
                  id: 'boost_double_coins',
                  name: 'Thẻ Nhân Đôi Xu (x2)',
                  category: 'BOOSTER',
                  price: 45,
                  rarity: 'RARE',
                  description: '',
                  effectLabel: '',
                  consumable: true,
                },
                !doubleCoinsInv.armed
              )
            }
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              doubleCoinsInv.armed
                ? 'bg-white border border-blue-300 text-blue-800 hover:bg-blue-100'
                : 'bg-blue-700 text-white hover:bg-blue-800'
            }`}
          >
            {doubleCoinsInv.armed ? 'Tạm tắt x2 Xu' : 'Kích hoạt x2 Xu ngay'}
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-white/90 border border-slate-200 rounded-xl">
          {(
            [
              { id: 'ALL', label: 'Tất cả vật phẩm' },
              { id: 'THEME', label: 'Hình nền' },
              { id: 'FRAME', label: 'Khung hồ sơ' },
              { id: 'TITLE', label: 'Danh hiệu' },
              { id: 'MASCOT', label: 'Linh vật' },
              { id: 'BOOSTER', label: 'Thẻ & Rương Xu' },
              ...(token ? [{ id: 'TRANSACTIONS' as const, label: 'Lịch sử Xu' }] : []),
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-slate-600 tabular-nums">
          {filter === 'TRANSACTIONS'
            ? `${transactions.length} giao dịch gần nhất`
            : `${filteredItems.length} vật phẩm đang mở bán`}
        </span>
      </div>

      {/* Main Content Grid OR Transaction Ledger */}
      {filter === 'TRANSACTIONS' ? (
        <section className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-base font-bold text-slate-900">Biến động ví EDU Xu</h3>
          </div>
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Chưa có giao dịch Xu nào. Hoàn thành bài học hoặc chơi mini-game để kiếm Xu!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">Thời gian</th>
                    <th className="py-3 px-4">Nội dung</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Biến động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                        {formatShortDate(tx.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-slate-800">{tx.description}</td>
                      <td
                        className={`py-3 px-4 font-mono font-bold text-right whitespace-nowrap tabular-nums ${
                          tx.amount >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} Xu
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-80 bg-white/80 border border-slate-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => {
            const invRecord = invByItemId.get(item.id);
            const isOwned = Boolean(item.isDefaultUnlocked || (invRecord && invRecord.quantity > 0));
            const isEquipped =
              (item.category === 'THEME' && user?.activeThemeId === item.id) ||
              (item.category === 'FRAME' && user?.activeFrameId === item.id) ||
              (item.category === 'TITLE' && user?.activeTitleId === item.id) ||
              (item.category === 'MASCOT' && user?.activeMascotId === item.id) ||
              (item.id === 'boost_double_coins' && Boolean(invRecord?.armed));
            const canAfford = user ? user.coins >= item.price : false;
            const busy = busyItemId === item.id;

            return (
              <article
                key={item.id}
                className="group bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="space-y-4">
                  <ItemVisualStage item={item} />

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {CATEGORY_LABELS[item.category]} · {RARITY_LABELS[item.rarity]}
                      </span>
                      {invRecord && item.consumable && (
                        <span className="font-mono font-semibold text-blue-700 tabular-nums">
                          Đang có: {invRecord.quantity}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-base font-bold text-slate-900">{item.name}</h3>
                    <p className="text-xs leading-relaxed text-slate-600 line-clamp-2">{item.description}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="tabular-nums">
                    <p className="text-[11px] text-slate-500">{item.effectLabel}</p>
                    <p className="font-mono text-base font-bold text-amber-700">
                      {item.price === 0 ? 'Miễn phí' : `${item.price.toLocaleString('vi-VN')} Xu`}
                    </p>
                  </div>

                  {!token ? (
                    <button
                      type="button"
                      onClick={onRequestLogin}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Đăng nhập mua
                    </button>
                  ) : item.id === 'boost_fortune_chest' ? (
                    <button
                      type="button"
                      disabled={busy || !canAfford}
                      onClick={() => void handleBuy(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {busy ? 'Đang mở...' : 'Mua & Mở rương'}
                    </button>
                  ) : item.id === 'boost_double_coins' ? (
                    <div className="flex items-center gap-2 shrink-0">
                      {invRecord && invRecord.quantity > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleEquip(item, !invRecord.armed)}
                          className={`px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
                            invRecord.armed
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                              : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                          }`}
                        >
                          {invRecord.armed ? 'Đang bật' : 'Kích hoạt'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy || !canAfford}
                        onClick={() => void handleBuy(item)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        Mua +1
                      </button>
                    </div>
                  ) : isOwned ? (
                    <button
                      type="button"
                      disabled={busy || (item.category === 'THEME' && isEquipped)}
                      onClick={() => void handleEquip(item, item.category === 'THEME' ? true : !isEquipped)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                        isEquipped
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isEquipped ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          {item.category === 'THEME' ? 'Đang dùng' : 'Đang trang bị'}
                        </>
                      ) : (
                        <>
                          <Award className="w-3.5 h-3.5" />
                          Trang bị
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !canAfford}
                      onClick={() => void handleBuy(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      {busy ? 'Đang mua...' : canAfford ? 'Mua ngay' : 'Chưa đủ Xu'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
