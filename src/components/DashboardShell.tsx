import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Crown,
  KeyRound,
  LogOut,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ApiError,
  attemptRoleEscalationGuardCheck,
  createInvite,
  equipShopItem,
  fetchAdminOverview,
  fetchCurrentSession,
  fetchInvites,
  fetchLessonStats,
  fetchWallet,
  revokeInvite,
  updateProfileName,
  updateUserStatus,
} from '../lib/api';
import {
  FRAME_STYLES,
  K12_SCREEN_SWITCHER_THEMES,
  MASCOT_LABELS,
  TITLE_LABELS,
  resolveScenicTheme,
} from '../lib/shopThemes';
import type {
  AdminOverviewData,
  AuthLogItem,
  InviteItem,
  InviterSummary,
  LessonAttemptSummary,
  LogOutcome,
  SafeUser,
  StudentAttemptFeedItem,
  UserRole,
  WalletSnapshot,
} from '../types';
import AiTutorStudio from './AiTutorStudio';
import BrandLogo from './BrandLogo';
import GamesArcadeView from './GamesArcadeView';
import LearningArena from './LearningArena';
import ShopView from './ShopView';

interface DashboardShellProps {
  token: string;
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
  onLogout: () => void;
}

type DashboardTab =
  | 'lessons'
  | 'games'
  | 'shop'
  | 'ai-tutor'
  | 'audit'
  | 'users'
  | 'invites'
  | 'student-home'
  | 'profile';

const ROLE_LABEL: Record<UserRole, string> = {
  OWNER: 'Owner (Quản trị hệ thống)',
  TEACHER: 'Giáo viên',
  PARENT: 'Phụ huynh',
  STUDENT: 'Học sinh',
};

const VERIFY_METHOD_LABEL: Record<string, string> = {
  OWNER_CODE: 'Mã xác nhận Owner (Máy chủ)',
  TEACHER_CODE: 'Mã xác nhận Giáo viên (Máy chủ)',
  STANDARD_PARENT: 'Đăng ký Phụ huynh trực tiếp',
  STANDARD_STUDENT: 'Đăng ký Học sinh trực tiếp',
  INVITE_CODE: 'Mã tham gia / Lời mời',
};

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('vi-VN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function OutcomeLabel({ outcome }: { outcome: LogOutcome }) {
  if (outcome === 'SUCCESS') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        Thành công
      </span>
    );
  }
  if (outcome === 'BLOCKED') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        Bị chặn
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
      Thất bại
    </span>
  );
}

export default function DashboardShell({
  token,
  user,
  onUserUpdated,
  onLogout,
}: DashboardShellProps) {
  const isVerifiedOwner = user.role === 'OWNER' && user.isVerified;
  const canManageInvites = user.role === 'OWNER' || user.role === 'TEACHER' || user.role === 'PARENT';

  const defaultTab: DashboardTab = isVerifiedOwner
    ? 'audit'
    : canManageInvites
    ? 'invites'
    : 'lessons';

  const [activeTab, setActiveTab] = useState<DashboardTab>(defaultTab);
  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Admin state
  const [adminData, setAdminData] = useState<AdminOverviewData | null>(null);
  const [logOutcomeFilter, setLogOutcomeFilter] = useState<'ALL' | LogOutcome>('ALL');
  const [logSearch, setLogSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Invites state
  const [invites, setInvites] = useState<InviteItem[]>([]);
  const [joinedStudents, setJoinedStudents] = useState<SafeUser[]>([]);
  const [inviteLabel, setInviteLabel] = useState('');
  const [inviteTargetEmail, setInviteTargetEmail] = useState('');
  const [inviteMaxUses, setInviteMaxUses] = useState('10');
  const [inviteExpiresDays, setInviteExpiresDays] = useState('14');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Personal session / student info
  const [inviter, setInviter] = useState<InviterSummary | null>(null);
  const [recentLogs, setRecentLogs] = useState<AuthLogItem[]>([]);

  // Learning stats & AI Tutor handoff
  const [myAttempts, setMyAttempts] = useState<LessonAttemptSummary[]>([]);
  const [studentAttemptFeed, setStudentAttemptFeed] = useState<StudentAttemptFeedItem[]>([]);
  const [tutorContext, setTutorContext] = useState<{
    subject?: string;
    gradeLevel?: string;
    prompt?: string;
    nonce?: number;
  } | null>(null);

  // Profile & security guard check
  const [profileName, setProfileName] = useState(user.fullName);
  const [savingProfile, setSavingProfile] = useState(false);
  const [switchingScreenId, setSwitchingScreenId] = useState<string | null>(null);
  const [guardCheckResult, setGuardCheckResult] = useState<string | null>(null);
  const [runningGuardCheck, setRunningGuardCheck] = useState(false);

  const refreshLessonStats = useCallback(async () => {
    try {
      const [statsRes, walletRes] = await Promise.all([
        fetchLessonStats(token),
        fetchWallet(token).catch(() => null),
      ]);
      setMyAttempts(statsRes.myAttempts);
      setStudentAttemptFeed(statsRes.recentStudentAttempts);
      if (walletRes?.user) {
        onUserUpdated(walletRes.user);
      }
    } catch {
      // Non-fatal stats refresh
    }
  }, [token, onUserUpdated]);

  const handleWalletUpdated = useCallback(
    (wallet: WalletSnapshot) => {
      onUserUpdated(wallet.user);
    },
    [onUserUpdated]
  );

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    setBannerError(null);
    try {
      const [meRes, statsRes] = await Promise.all([
        fetchCurrentSession(token),
        fetchLessonStats(token),
      ]);
      onUserUpdated(meRes.user);
      setInviter(meRes.inviter);
      setRecentLogs(meRes.recentLogs);
      setProfileName(meRes.user.fullName);
      setMyAttempts(statsRes.myAttempts);
      setStudentAttemptFeed(statsRes.recentStudentAttempts);

      if (meRes.user.role === 'OWNER' && meRes.user.isVerified) {
        const [overviewRes, invitesRes] = await Promise.all([
          fetchAdminOverview(token),
          fetchInvites(token),
        ]);
        setAdminData(overviewRes);
        setInvites(invitesRes.invites);
        setJoinedStudents(invitesRes.students);
      } else if (meRes.user.role === 'TEACHER' || meRes.user.role === 'PARENT') {
        const invitesRes = await fetchInvites(token);
        setInvites(invitesRes.invites);
        setJoinedStudents(invitesRes.students);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return;
      }
      setBannerError(err instanceof Error ? err.message : 'Không thể tải dữ liệu làm việc.');
    } finally {
      setLoading(false);
    }
  }, [token, onLogout, onUserUpdated]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const navItems = useMemo(() => {
    const items: Array<{ id: DashboardTab; label: string }> = [];
    if (isVerifiedOwner) {
      items.push({ id: 'audit', label: 'Nhật ký xác thực' });
      items.push({ id: 'users', label: 'Quản lý tài khoản' });
    }
    if (canManageInvites) {
      items.push({ id: 'invites', label: 'Mã mời học sinh' });
    }
    items.push({ id: 'lessons', label: 'Bài học & Đấu trường' });
    items.push({ id: 'games', label: 'Trò chơi & Cày Xu' });
    items.push({ id: 'shop', label: 'Cửa hàng Xu & Giao diện' });
    items.push({ id: 'ai-tutor', label: 'Học cùng Gia sư AI' });
    if (user.role === 'STUDENT') {
      items.push({ id: 'student-home', label: 'Thông tin học tập' });
    }
    items.push({ id: 'profile', label: 'Hồ sơ & Bảo mật' });
    return items;
  }, [isVerifiedOwner, canManageInvites, user.role]);

  const filteredLogs = useMemo(() => {
    const source = adminData?.logs ?? [];
    const q = logSearch.trim().toLowerCase();
    return source.filter((item) => {
      if (logOutcomeFilter !== 'ALL' && item.outcome !== logOutcomeFilter) return false;
      if (!q) return true;
      return (
        (item.actor_email ?? '').toLowerCase().includes(q) ||
        item.event_type.toLowerCase().includes(q) ||
        item.reason.toLowerCase().includes(q) ||
        (item.target_role ?? '').toLowerCase().includes(q) ||
        item.ip_address.toLowerCase().includes(q)
      );
    });
  }, [adminData, logOutcomeFilter, logSearch]);

  const filteredUsers = useMemo(() => {
    const source = adminData?.users ?? [];
    const q = userSearch.trim().toLowerCase();
    return source.filter((u) => {
      if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return u.fullName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
    });
  }, [adminData, userRoleFilter, userSearch]);

  async function handleCreateInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    setCreatingInvite(true);
    try {
      const res = await createInvite(token, {
        label: inviteLabel.trim(),
        targetUsername: inviteTargetEmail.trim() || undefined,
        maxUses: Number(inviteMaxUses) || 1,
        expiresDays: Number(inviteExpiresDays) || 14,
      });
      setInvites((prev) => [res.invite, ...prev]);
      setInviteLabel('');
      setInviteTargetEmail('');
      setBannerSuccess(`Đã tạo mã tham gia mới: ${res.invite.code}`);
      if (isVerifiedOwner) {
        const overview = await fetchAdminOverview(token);
        setAdminData(overview);
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể tạo mã tham gia.');
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    setBannerError(null);
    setBannerSuccess(null);
    try {
      await revokeInvite(token, inviteId);
      setInvites((prev) => prev.map((inv) => (inv.id === inviteId ? { ...inv, is_active: 0 } : inv)));
      setBannerSuccess('Đã thu hồi mã tham gia học sinh.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể thu hồi mã.');
    }
  }

  async function handleToggleUserStatus(target: SafeUser) {
    setBannerError(null);
    setBannerSuccess(null);
    setUpdatingUserId(target.id);
    const nextStatus = target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      const res = await updateUserStatus(token, target.id, nextStatus);
      setAdminData((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((u) => (u.id === target.id ? res.user : u)),
            }
          : prev
      );
      setBannerSuccess(
        `Đã ${nextStatus === 'SUSPENDED' ? 'tạm khóa' : 'kích hoạt lại'} tài khoản @${target.username}.`
      );
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tài khoản.');
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBannerError(null);
    setBannerSuccess(null);
    setSavingProfile(true);
    try {
      const res = await updateProfileName(token, profileName.trim());
      onUserUpdated(res.user);
      setBannerSuccess('Đã cập nhật họ và tên tài khoản.');
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleRoleEscalationCheck() {
    setGuardCheckResult(null);
    setRunningGuardCheck(true);
    try {
      await attemptRoleEscalationGuardCheck(token, 'OWNER');
    } catch (err) {
      if (err instanceof ApiError) {
        setGuardCheckResult(`Máy chủ đã chặn (HTTP ${err.status}): ${err.message}`);
        const meRes = await fetchCurrentSession(token).catch(() => null);
        if (meRes) setRecentLogs(meRes.recentLogs);
        if (isVerifiedOwner) {
          const overview = await fetchAdminOverview(token).catch(() => null);
          if (overview) setAdminData(overview);
        }
      }
    } finally {
      setRunningGuardCheck(false);
    }
  }

  function handleCopyCode(code: string) {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 2000);
  }

  async function handleSwitchK12Screen(themeId: string) {
    if (switchingScreenId || user.activeThemeId === themeId) return;
    setSwitchingScreenId(themeId);
    setBannerError(null);
    try {
      const res = await equipShopItem(token, themeId, true);
      onUserUpdated(res.user);
      setBannerSuccess(res.message);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Không thể chuyển màn hình.');
    } finally {
      setSwitchingScreenId(null);
    }
  }

  const activeNavLabel = navItems.find((item) => item.id === activeTab)?.label ?? 'Bảng điều khiển';
  const activeTheme = resolveScenicTheme(user.activeThemeId);
  const activeFrame = user.activeFrameId ? FRAME_STYLES[user.activeFrameId] : null;
  const activeTitle = user.activeTitleId ? TITLE_LABELS[user.activeTitleId] : null;
  const activeMascot = user.activeMascotId ? MASCOT_LABELS[user.activeMascotId] : null;

  return (
    <div
      className="min-h-screen relative text-slate-900 flex flex-col lg:flex-row"
      style={{ background: activeTheme.fallbackGradient }}
    >
      {/* Equipped Scenic Wallpaper Backdrop */}
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <img
          key={activeTheme.id}
          src={activeTheme.imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="k12-scenic-enter w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 transition-colors duration-500"
          style={{ background: activeTheme.overlayGradient }}
        />
      </div>

      {/* Sidebar Navigation */}
      <aside className="relative z-10 w-full lg:w-64 shrink-0 bg-white/92 backdrop-blur-md border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col justify-between">
        <div>
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2.5 font-display text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              <BrandLogo size="sm" />
              <span>TriThức Quest</span>
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>

          <div className={`px-5 py-4 border-b border-slate-200/80 ${activeFrame ? activeFrame.borderClass : ''}`}>
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-full bg-slate-900 text-white font-display text-xs font-bold flex items-center justify-center shrink-0 overflow-hidden ${
                  activeFrame ? activeFrame.ringClass : ''
                }`}
              >
                {activeMascot?.imageUrl ? (
                  <img
                    src={activeMascot.imageUrl}
                    alt={activeMascot.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  user.fullName.trim().slice(0, 2).toUpperCase()
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{user.fullName}</p>
                <p className="text-xs font-mono text-slate-500 truncate">@{user.username}</p>
              </div>
            </div>

            {activeTitle && (
              <p className={`mt-2 text-xs font-bold inline-flex items-center gap-1 ${activeTitle.accentClass}`}>
                <Crown className="w-3.5 h-3.5 shrink-0" />
                {activeTitle.label}
              </p>
            )}

            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-blue-700 truncate">{ROLE_LABEL[user.role]}</span>
              <button
                type="button"
                onClick={() => setActiveTab('shop')}
                className="inline-flex items-center gap-1 font-mono font-bold text-amber-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <Coins className="w-3.5 h-3.5 text-amber-600" />
                {user.coins.toLocaleString('vi-VN')} Xu
              </button>
            </div>

            {activeMascot && !activeMascot.imageUrl && (
              <p className="mt-1.5 text-[11px] text-slate-600 inline-flex items-center gap-1">
                <Bot className="w-3.5 h-3.5 text-blue-700" />
                {activeMascot.label}
              </p>
            )}
          </div>

          <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setBannerError(null);
                    setBannerSuccess(null);
                  }}
                  className={`px-3.5 py-2.5 text-sm font-medium rounded-lg text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 text-blue-800 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-slate-200/80 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-blue-700" />
              Màn hình Lớp 1–12
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('shop')}
              className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Thêm nền
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {K12_SCREEN_SWITCHER_THEMES.map((theme) => {
              const isSelected = activeTheme.id === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  disabled={switchingScreenId === theme.id}
                  onClick={() => void handleSwitchK12Screen(theme.id)}
                  className={`px-2 py-1.5 text-[11px] font-semibold rounded-lg border text-center transition-colors cursor-pointer disabled:opacity-60 ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {theme.shortTag}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-500 truncate">{activeTheme.label}</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb Bar */}
        <header className="h-16 bg-white/88 backdrop-blur-md border-b border-slate-200/80 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm text-slate-500 min-w-0">
            <span className="font-semibold text-slate-900 whitespace-nowrap">TriThức Quest</span>
            <span aria-hidden="true">/</span>
            <span className="truncate">{activeNavLabel}</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden xl:inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
              {K12_SCREEN_SWITCHER_THEMES.map((theme) => {
                const isSelected = activeTheme.id === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    disabled={switchingScreenId === theme.id}
                    onClick={() => void handleSwitchK12Screen(theme.id)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {theme.shortTag}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('shop')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
            >
              <Coins className="w-3.5 h-3.5 text-amber-600" />
              {user.coins.toLocaleString('vi-VN')} Xu
            </button>

            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="hidden lg:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
          {bannerError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex items-center gap-2.5 text-sm text-red-800"
            >
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
              <span>{bannerError}</span>
            </div>
          )}

          {bannerSuccess && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{bannerSuccess}</span>
            </div>
          )}

          {/* OWNER KPI STRIP */}
          {isVerifiedOwner && adminData && (
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Tổng tài khoản</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900">
                  {adminData.stats.totalUsers}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Owner xác thực</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-blue-700">
                  {adminData.stats.countsByRole.OWNER}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Giáo viên</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900">
                  {adminData.stats.countsByRole.TEACHER}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Phụ huynh & Học sinh</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900">
                  {adminData.stats.countsByRole.PARENT + adminData.stats.countsByRole.STUDENT}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
                <p className="text-xs text-slate-500">Sự kiện sai / bị chặn</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-red-700">
                  {adminData.stats.blockedEventsCount}
                </p>
              </div>
            </section>
          )}

          {/* TAB 1: OWNER AUDIT LOG */}
          {activeTab === 'audit' && isVerifiedOwner && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-lg font-bold text-slate-900">
                    Nhật ký xác thực hệ thống
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Ghi nhận toàn bộ lượt đăng ký, nhập sai mã, khóa tạm thời và hành vi nâng quyền trái phép.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Tìm tài khoản, IP, sự kiện..."
                      className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 w-56"
                    />
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['ALL', 'SUCCESS', 'FAILED', 'BLOCKED'] as const).map((statusOpt) => (
                      <button
                        key={statusOpt}
                        type="button"
                        onClick={() => setLogOutcomeFilter(statusOpt)}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          logOutcomeFilter === statusOpt
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {statusOpt === 'ALL'
                          ? 'Tất cả'
                          : statusOpt === 'SUCCESS'
                          ? 'Thành công'
                          : statusOpt === 'FAILED'
                          ? 'Thất bại'
                          : 'Bị chặn'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="p-6 space-y-3">
                  {[1, 2, 3, 4].map((row) => (
                    <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
                  ))}
                </div>
              ) : filteredLogs.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  Không có bản ghi nhật ký nào khớp với bộ lọc hiện tại.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4 whitespace-nowrap">Thời gian</th>
                        <th className="py-3 px-4 whitespace-nowrap">Sự kiện</th>
                        <th className="py-3 px-4 whitespace-nowrap">Vai trò</th>
                        <th className="py-3 px-4 whitespace-nowrap">Tài khoản</th>
                        <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                        <th className="py-3 px-4 whitespace-nowrap">Chi tiết</th>
                        <th className="py-3 px-4 whitespace-nowrap text-right">IP</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                            {formatDateTime(log.created_at)}
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                            {log.event_type}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {log.target_role ?? '—'}
                          </td>
                          <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                            {log.actor_email ?? '—'}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <OutcomeLabel outcome={log.outcome} />
                          </td>
                          <td className="py-3 px-4 text-slate-600 min-w-[240px]">{log.reason}</td>
                          <td className="py-3 px-4 font-mono text-slate-500 text-right whitespace-nowrap">
                            {log.ip_address}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* TAB 2: OWNER USER GOVERNANCE */}
          {activeTab === 'users' && isVerifiedOwner && (
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-lg font-bold text-slate-900">
                    Quản lý tài khoản & Phân quyền
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Chỉ tài khoản Owner đã xác thực mới có quyền xem danh sách toàn hệ thống và khóa/mở tài khoản.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Tìm họ tên hoặc tài khoản..."
                      className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 w-56"
                    />
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['ALL', 'OWNER', 'TEACHER', 'PARENT', 'STUDENT'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setUserRoleFilter(r)}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          userRoleFilter === r
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {r === 'ALL' ? 'Tất cả' : r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4 whitespace-nowrap">Người dùng</th>
                      <th className="py-3 px-4 whitespace-nowrap">Vai trò</th>
                      <th className="py-3 px-4 whitespace-nowrap">Xác thực</th>
                      <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                      <th className="py-3 px-4 whitespace-nowrap">Ngày tạo</th>
                      <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredUsers.map((u) => {
                      const isSelf = u.id === user.id;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{u.fullName}</p>
                            <p className="font-mono text-slate-500">@{u.username}</p>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                            {u.role}
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            {VERIFY_METHOD_LABEL[u.verifiedByMethod] ?? u.verifiedByMethod}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {u.status === 'ACTIVE' ? (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Hoạt động
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                                <Ban className="w-3.5 h-3.5" />
                                Tạm khóa
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                            {formatDateTime(u.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {isSelf ? (
                              <span className="text-slate-400">Tài khoản hiện tại</span>
                            ) : (
                              <button
                                type="button"
                                disabled={updatingUserId === u.id}
                                onClick={() => void handleToggleUserStatus(u)}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer disabled:opacity-50 ${
                                  u.status === 'ACTIVE'
                                    ? 'border-red-200 text-red-700 hover:bg-red-50'
                                    : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                }`}
                              >
                                {u.status === 'ACTIVE' ? 'Khóa tài khoản' : 'Mở khóa'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 3: INVITE CODES MANAGER (OWNER, TEACHER, PARENT) */}
          {activeTab === 'invites' && canManageInvites && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
                  <div>
                    <h1 className="font-display text-lg font-bold text-slate-900">
                      Tạo mã tham gia & Lời mời Học sinh
                    </h1>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Học sinh sử dụng mã này khi đăng ký để liên kết trực tiếp với tài khoản {ROLE_LABEL[user.role]}.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleCreateInvite} className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
                  <div className="lg:col-span-2">
                    <label htmlFor="inviteLabel" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tên lớp hoặc ghi chú lời mời
                    </label>
                    <input
                      id="inviteLabel"
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={inviteLabel}
                      onChange={(e) => setInviteLabel(e.target.value)}
                      placeholder={user.role === 'PARENT' ? 'Ví dụ: Con Nguyễn Minh An' : 'Ví dụ: Lớp Toán 9A'}
                      className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div>
                    <label htmlFor="inviteTarget" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Tài khoản chỉ định (tùy chọn)
                    </label>
                    <input
                      id="inviteTarget"
                      type="text"
                      value={inviteTargetEmail}
                      onChange={(e) => setInviteTargetEmail(e.target.value)}
                      placeholder="Khóa theo tên tài khoản"
                      className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div>
                    <label htmlFor="inviteMaxUses" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Số lượt tối đa
                    </label>
                    <input
                      id="inviteMaxUses"
                      type="number"
                      min={1}
                      max={100}
                      value={inviteMaxUses}
                      onChange={(e) => setInviteMaxUses(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 font-mono text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div>
                    <button
                      type="submit"
                      disabled={creatingInvite}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      {creatingInvite ? 'Đang tạo...' : 'Tạo mã mời'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Danh sách mã tham gia đang quản lý
                  </h2>
                  <span className="font-mono text-xs text-slate-500">{invites.length} mã</span>
                </div>

                {invites.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Chưa có mã tham gia nào. Tạo mã đầu tiên ở biểu mẫu phía trên.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 whitespace-nowrap">Mã tham gia</th>
                          <th className="py-3 px-4 whitespace-nowrap">Lớp / Ghi chú</th>
                          <th className="py-3 px-4 whitespace-nowrap">Ràng buộc tài khoản</th>
                          <th className="py-3 px-4 whitespace-nowrap text-right">Lượt dùng</th>
                          <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                          <th className="py-3 px-4 whitespace-nowrap text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {invites.map((inv) => {
                          const isUsable = inv.is_active === 1 && inv.uses_count < inv.max_uses;
                          return (
                            <tr key={inv.id} className="hover:bg-slate-50/80">
                              <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <span>{inv.code}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCode(inv.code)}
                                    aria-label={`Sao chép mã ${inv.code}`}
                                    className="p-1 text-slate-500 hover:text-blue-700 cursor-pointer"
                                  >
                                    {copiedCode === inv.code ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-800">{inv.label}</td>
                              <td className="py-3 px-4 text-slate-500">{inv.target_email ?? 'Mở cho mọi học sinh'}</td>
                              <td className="py-3 px-4 font-mono text-right text-slate-800">
                                {inv.uses_count} / {inv.max_uses}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {isUsable ? (
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Còn hiệu lực
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-500">
                                    <Ban className="w-3.5 h-3.5" />
                                    Đã đóng / Hết lượt
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                {inv.is_active === 1 && (
                                  <button
                                    type="button"
                                    onClick={() => void handleRevokeInvite(inv.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    Thu hồi
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-600" />
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Học sinh đã tham gia qua mã mời
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500">{joinedStudents.length} học sinh</span>
                </div>

                {joinedStudents.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Chưa có học sinh nào đăng ký bằng mã tham gia của bạn.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 whitespace-nowrap">Họ và tên</th>
                          <th className="py-3 px-4 whitespace-nowrap">Tài khoản</th>
                          <th className="py-3 px-4 whitespace-nowrap">Mã đã dùng</th>
                          <th className="py-3 px-4 whitespace-nowrap">Ngày tham gia</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {joinedStudents.map((st) => (
                          <tr key={st.id}>
                            <td className="py-3 px-4 font-semibold text-slate-900">{st.fullName}</td>
                            <td className="py-3 px-4 font-mono text-slate-600">@{st.username}</td>
                            <td className="py-3 px-4 font-mono text-slate-800">{st.inviteCodeUsed ?? '—'}</td>
                            <td className="py-3 px-4 font-mono text-slate-500">{formatDateTime(st.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB: GAMIFIED LESSONS & ARENA (ALL ROLES) */}
          {activeTab === 'lessons' && (
            <div className="space-y-8">
              <LearningArena
                token={token}
                user={user}
                onLessonCompleted={() => void refreshLessonStats()}
                onAskAiTutor={(ctx) => {
                  setTutorContext({ ...ctx, nonce: Date.now() });
                  setActiveTab('ai-tutor');
                }}
              />

              {(myAttempts.length > 0 || studentAttemptFeed.length > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Lịch sử chơi của bạn
                      </h2>
                      <span className="font-mono text-xs text-slate-500">{myAttempts.length} lượt gần nhất</span>
                    </div>
                    {myAttempts.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Bạn chưa hoàn thành lượt chơi nào. Chọn một môn học ở trên để bắt đầu!
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                              <th className="py-2.5 px-4">Bài học</th>
                              <th className="py-2.5 px-4">Chế độ</th>
                              <th className="py-2.5 px-4 text-right">Đúng</th>
                              <th className="py-2.5 px-4 text-right">Điểm</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {myAttempts.slice(0, 8).map((att) => (
                              <tr key={att.id}>
                                <td className="py-2.5 px-4">
                                  <p className="font-semibold text-slate-900">{att.lessonTitle}</p>
                                  <p className="text-slate-500">{att.lessonSubject}</p>
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">
                                  {att.gameMode === 'WAYGROUND'
                                    ? 'Wayground'
                                    : att.gameMode === 'BLOOKET_GOLD'
                                    ? 'Blooket Vàng'
                                    : att.gameMode === 'BATTLE_ROYALE'
                                    ? 'Sinh tồn 1v1'
                                    : att.gameMode === 'CRYPTO_HACK'
                                    ? 'Crypto Hack'
                                    : att.gameMode === 'SPEED_RUSH'
                                    ? 'Chạy đua 12s'
                                    : att.gameMode === 'CAFE_BLITZ'
                                    ? 'Quán Cà Phê'
                                    : att.gameMode === 'TOWER_DEFENSE'
                                    ? 'Thủ Thành TD'
                                    : att.gameMode === 'FISHING_FRENZY'
                                    ? 'Câu Cá Đại Dương'
                                    : att.gameMode === 'FACTORY_TYCOON'
                                    ? 'Nhà Máy Tỷ Phú'
                                    : att.gameMode === 'DECEPTIVE_DINOS'
                                    ? 'Khủng Long Hóa Thạch'
                                    : att.gameMode === 'MONSTER_BRAWL'
                                    ? 'Đấu Quái Vật'
                                    : 'Tháp Tri Thức'}
                                </td>
                                <td className="py-2.5 px-4 font-mono text-right text-slate-700 tabular-nums">
                                  {att.correctCount}/{att.totalQuestions}
                                </td>
                                <td className="py-2.5 px-4 font-mono font-bold text-right text-blue-700 tabular-nums">
                                  {att.score.toLocaleString('vi-VN')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {canManageInvites && (
                    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="font-display text-base font-bold text-slate-900">
                          Kết quả luyện tập của học sinh
                        </h2>
                        <span className="font-mono text-xs text-slate-500">
                          {studentAttemptFeed.length} lượt
                        </span>
                      </div>
                      {studentAttemptFeed.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Chưa có học sinh liên kết nào hoàn thành bài học.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                                <th className="py-2.5 px-4">Học sinh</th>
                                <th className="py-2.5 px-4">Môn / Bài</th>
                                <th className="py-2.5 px-4 text-right">Đúng</th>
                                <th className="py-2.5 px-4 text-right">Điểm</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {studentAttemptFeed.slice(0, 8).map((item) => (
                                <tr key={item.id}>
                                  <td className="py-2.5 px-4">
                                    <p className="font-semibold text-slate-900">{item.studentName}</p>
                                    <p className="font-mono text-slate-500">@{item.studentUsername}</p>
                                  </td>
                                  <td className="py-2.5 px-4">
                                    <p className="font-medium text-slate-800">{item.lessonSubject}</p>
                                    <p className="text-slate-500 truncate max-w-[180px]">{item.lessonTitle}</p>
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-right text-slate-700 tabular-nums">
                                    {item.correctCount}/{item.totalQuestions}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono font-bold text-right text-blue-700 tabular-nums">
                                    {item.score.toLocaleString('vi-VN')}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB: MINI-GAMES ARCADE (ALL ROLES) */}
          {activeTab === 'games' && (
            <GamesArcadeView
              token={token}
              user={user}
              onWalletUpdated={handleWalletUpdated}
            />
          )}

          {/* TAB: COIN SHOP & INVENTORY (ALL ROLES) */}
          {activeTab === 'shop' && (
            <ShopView
              token={token}
              user={user}
              onWalletUpdated={handleWalletUpdated}
            />
          )}

          {/* TAB: AI TUTOR STUDIO (ALL ROLES) */}
          {activeTab === 'ai-tutor' && <AiTutorStudio initialContext={tutorContext} />}

          {/* TAB 4: STUDENT HOME */}
          {activeTab === 'student-home' && user.role === 'STUDENT' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <p className="text-xs text-slate-500">Trạng thái tài khoản</p>
                  <p className="mt-1 font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                    <UserCheck className="w-5 h-5 text-emerald-700" />
                    Học sinh đã xác nhận
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Hình thức đăng ký</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                    {user.inviteCodeUsed ? user.inviteCodeUsed : 'Đăng ký trực tiếp (không cần mã)'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Người mời / Liên kết</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {inviter ? `${inviter.fullName} (${ROLE_LABEL[inviter.role]})` : 'TriThức Quest'}
                  </p>
                  {inviter && <p className="font-mono text-xs text-slate-500">@{inviter.username}</p>}
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Sẵn sàng luyện tập 13 môn học Lớp 1–12
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Bạn đã hoàn thành {myAttempts.length} lượt đấu trường Wayground & Blooket.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('lessons')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Mở Kho Bài Học & Trò Chơi
                </button>
              </section>
            </div>
          )}

          {/* TAB 5: PROFILE & SECURITY GUARD */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
                <h1 className="font-display text-lg font-bold text-slate-900">Thông tin tài khoản</h1>
                <p className="mt-1 text-xs text-slate-500">
                  Vai trò tài khoản được cố định ở máy chủ và không thể tự thay đổi từ trình duyệt.
                </p>

                <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="profileName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Họ và tên
                    </label>
                    <input
                      id="profileName"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-1 text-xs">
                    <div>
                      <p className="text-slate-500">Tên tài khoản</p>
                      <p className="mt-1 font-mono font-medium text-slate-900">@{user.username}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Vai trò hệ thống (Khóa cố định)</p>
                      <p className="mt-1 font-semibold text-blue-700">{ROLE_LABEL[user.role]}</p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 cursor-pointer"
                  >
                    {savingProfile ? 'Đang lưu...' : 'Lưu thông tin'}
                  </button>
                </form>
              </section>

              <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-blue-700" />
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Cơ chế chống leo thang quyền Owner
                    </h2>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    Máy chủ luôn kiểm tra lại vai trò từ cơ sở dữ liệu trên từng yêu cầu API và từ chối mọi yêu cầu tự
                    chuyển đổi vai trò thành Owner từ phía trình duyệt.
                  </p>

                  {guardCheckResult && (
                    <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                      <KeyRound className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>{guardCheckResult}</span>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    disabled={runningGuardCheck}
                    onClick={() => void handleRoleEscalationCheck()}
                    className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    {runningGuardCheck
                      ? 'Đang kiểm tra máy chủ...'
                      : 'Kiểm tra chặn tự đổi vai trò thành Owner'}
                  </button>
                </div>
              </section>

              <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Nhật ký hoạt động gần đây của tài khoản
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4 whitespace-nowrap">Thời gian</th>
                        <th className="py-3 px-4 whitespace-nowrap">Sự kiện</th>
                        <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                        <th className="py-3 px-4 whitespace-nowrap">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {recentLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                            {formatDateTime(log.created_at)}
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-slate-900 whitespace-nowrap">
                            {log.event_type}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <OutcomeLabel outcome={log.outcome} />
                          </td>
                          <td className="py-3 px-4 text-slate-600">{log.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
