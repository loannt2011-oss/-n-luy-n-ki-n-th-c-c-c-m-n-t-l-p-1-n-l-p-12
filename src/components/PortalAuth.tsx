import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  Gamepad2,
  Image as ImageIcon,
  KeyRound,
  Lock,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
} from 'lucide-react';
import { ApiError, loginAccount, registerAccount } from '../lib/api';
import { SCENIC_THEMES } from '../lib/shopThemes';
import type { SafeUser, UserRole } from '../types';
import AiTutorStudio from './AiTutorStudio';
import GamesArcadeView from './GamesArcadeView';
import LearningArena from './LearningArena';
import ShopView from './ShopView';

interface PortalAuthProps {
  onAuthenticated: (token: string, user: SafeUser) => void;
}

type AuthMode = 'register' | 'login';

const ROLE_OPTIONS: Array<{
  value: UserRole;
  label: string;
  shortDesc: string;
  requirementText: string;
}> = [
  {
    value: 'OWNER',
    label: 'Owner',
    shortDesc: 'Quản trị toàn hệ thống EDU LMT',
    requirementText: 'Bắt buộc nhập mã xác nhận Owner hợp lệ để xác thực quyền quản trị.',
  },
  {
    value: 'TEACHER',
    label: 'Giáo viên',
    shortDesc: 'Giảng dạy & cấp mã tham gia học sinh',
    requirementText: 'Bắt buộc nhập mã xác nhận Giáo viên được cấp để mở tài khoản.',
  },
  {
    value: 'PARENT',
    label: 'Phụ huynh',
    shortDesc: 'Đăng ký trực tiếp, không cần mã',
    requirementText: 'Phụ huynh đăng ký tài khoản thông thường, không cần nhập mã xác nhận.',
  },
  {
    value: 'STUDENT',
    label: 'Học sinh',
    shortDesc: 'Đăng ký trực tiếp, không cần mã',
    requirementText: 'Học sinh đăng ký tài khoản trực tiếp, không cần nhập mã xác nhận hay mã mời.',
  },
];

export default function PortalAuth({ onAuthenticated }: PortalAuthProps) {
  const [mode, setMode] = useState<AuthMode>('register');
  const [selectedRole, setSelectedRole] = useState<UserRole>('OWNER');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showVerificationCode, setShowVerificationCode] = useState(false);
  const [imageError, setImageError] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [hubTab, setHubTab] = useState<'lessons' | 'games' | 'shop'>('lessons');
  const [previewThemeId, setPreviewThemeId] = useState<string>('bg_scenic_aurora');
  const [tutorContext, setTutorContext] = useState<{
    subject?: string;
    gradeLevel?: string;
    prompt?: string;
    nonce?: number;
  } | null>(null);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const activeRoleMeta = ROLE_OPTIONS.find((item) => item.value === selectedRole) ?? ROLE_OPTIONS[0];

  function handleRoleChange(nextRole: UserRole) {
    setSelectedRole(nextRole);
    setErrorMessage(null);
    setVerificationCode('');
  }

  function handleModeChange(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setErrorMessage('Mật khẩu xác nhận không khớp.');
        return;
      }
      if (selectedRole === 'OWNER' && !verificationCode.trim()) {
        setErrorMessage('Vui lòng nhập mã xác nhận dành cho tài khoản Owner.');
        return;
      }
      if (selectedRole === 'TEACHER' && !verificationCode.trim()) {
        setErrorMessage('Vui lòng nhập mã xác nhận dành cho tài khoản Giáo viên.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await registerAccount({
          fullName: fullName.trim(),
          username: username.trim(),
          password,
          role: selectedRole,
          verificationCode:
            selectedRole === 'OWNER' || selectedRole === 'TEACHER' ? verificationCode.trim() : undefined,
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await loginAccount({
          identifier: username.trim(),
          password,
        });
        onAuthenticated(res.token, res.user);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
        if (err.retryAfterSeconds && err.retryAfterSeconds > 0) {
          setLockoutSeconds(err.retryAfterSeconds);
        }
      } else {
        setErrorMessage('Không thể hoàn tất yêu cầu. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen edulmt-ambient-bg text-slate-900 flex flex-col">
      {/* Top Bar Contract: Brand wordmark — 4 single-line links — 1 primary CTA */}
      <header className="sticky top-0 z-30 bg-white/88 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            EDU LMT
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#auth-workbench"
              onClick={() => handleModeChange('register')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Đăng ký
            </a>
            <a
              href="#auth-workbench"
              onClick={() => handleModeChange('login')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Đăng nhập
            </a>
            <a
              href="#learning-hub"
              onClick={() => setHubTab('lessons')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Kho bài học
            </a>
            <a
              href="#learning-hub"
              onClick={() => setHubTab('games')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Trò chơi & Cửa hàng
            </a>
            <a
              href="#ai-tutor"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Gia sư AI
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                handleModeChange(mode === 'register' ? 'login' : 'register');
                document.getElementById('auth-workbench')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {mode === 'register' ? 'Đăng nhập' : 'Đăng ký tài khoản'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero & Verification Workbench over Scenic Architectural Campus Backdrop */}
        <section className="relative overflow-hidden border-b border-slate-200/80 edulmt-hero-fallback">
          {!imageError && (
            <img
              src={SCENIC_THEMES[previewThemeId]?.imageUrl ?? '/src/assets/images/bg_scenic_aurora_1796435007253.jpg'}
              alt="Khung cảnh học viện EDU LMT"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
            />
          )}
          {/* Measured contrast scrim for crisp WCAG AA legibility over architectural photography */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-slate-950/78 via-slate-900/56 to-blue-950/62"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/55 to-transparent"
          />

          <div className="relative z-10 max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
            {/* Quick Scenic Backdrop Switcher */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1.5 p-1 bg-slate-950/55 backdrop-blur-md border border-white/20 rounded-xl">
                <span className="px-2.5 text-xs text-slate-200 inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
                  Đổi hình nền:
                </span>
                {Object.values(SCENIC_THEMES).slice(0, 4).map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      setImageError(false);
                      setPreviewThemeId(theme.id);
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      previewThemeId === theme.id
                        ? 'bg-white text-slate-900 font-semibold'
                        : 'text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {theme.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              {/* Left Column: Architectural Context & Role Verification Overview */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-8 text-white">
                <div className="pt-2">
                  <p className="text-xs font-semibold text-blue-200 tracking-wide">
                    Hệ thống Quản trị & Xác thực Vai trò EDU LMT
                  </p>
                  <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-white text-balance leading-[1.15]">
                    Đăng ký theo vai trò với xác thực máy chủ
                  </h1>
                  <p className="mt-4 text-[15px] leading-relaxed text-slate-200 max-w-prose">
                    Cổng xác thực tách biệt bốn vai trò trong hệ sinh thái EDU LMT. Tài khoản quản trị Owner và Giáo viên
                    được kiểm tra mã xác thực trực tiếp trên máy chủ kèm giới hạn số lần nhập sai và ghi nhật ký đầy đủ.
                  </p>
                </div>

                <div className="bg-slate-950/55 backdrop-blur-md border border-white/15 rounded-xl p-5 space-y-3.5 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <span className="font-semibold text-white">Owner & Giáo viên</span>
                    <span className="text-slate-200 text-right">Bắt buộc mã xác nhận từ máy chủ</span>
                  </div>
                  <div className="border-t border-white/15 pt-3.5 flex items-start justify-between gap-4">
                    <span className="font-semibold text-white">Phụ huynh</span>
                    <span className="text-slate-200 text-right">Đăng ký trực tiếp, không cần mã</span>
                  </div>
                  <div className="border-t border-white/15 pt-3.5 flex items-start justify-between gap-4">
                    <span className="font-semibold text-white">Học sinh</span>
                    <span className="text-slate-200 text-right">Đăng ký trực tiếp, không cần mã</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Registration & Login Workbench */}
              <div
                id="auth-workbench"
                className="lg:col-span-7 bg-white/95 backdrop-blur-xl border border-white/70 shadow-2xl shadow-slate-950/30 rounded-2xl p-6 sm:p-8 flex flex-col justify-between"
              >
              <div>
                {/* Segmented Mode Switcher */}
                <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleModeChange('register')}
                      className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        mode === 'register'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Đăng ký tài khoản
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeChange('login')}
                      className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        mode === 'login'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Đăng nhập
                    </button>
                  </div>

                  <span className="hidden sm:inline text-xs font-medium text-slate-500">
                    Xác thực phía máy chủ
                  </span>
                </div>

                {mode === 'register' ? (
                  <div className="mt-6">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-sm font-semibold text-slate-800">Chọn vai trò đăng ký</span>
                      <span className="text-xs text-slate-500">{activeRoleMeta.shortDesc}</span>
                    </div>

                    {/* Interactive Role Tabs */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-slate-100 rounded-lg">
                      {ROLE_OPTIONS.map((roleOpt) => {
                        const isSelected = selectedRole === roleOpt.value;
                        return (
                          <button
                            key={roleOpt.value}
                            type="button"
                            onClick={() => handleRoleChange(roleOpt.value)}
                            className={`px-3 py-2.5 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              isSelected
                                ? 'bg-blue-700 text-white shadow-xs'
                                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-200/60'
                            }`}
                          >
                            {roleOpt.label}
                          </button>
                        );
                      })}
                    </div>

                    <p className="mt-3 text-xs text-slate-600">{activeRoleMeta.requirementText}</p>
                  </div>
                ) : (
                  <div className="mt-6">
                    <h2 className="font-display text-xl font-bold text-slate-900">Đăng nhập hệ thống</h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Máy chủ tự động đối chiếu vai trò đã xác thực của tài khoản khi cấp phiên làm việc.
                    </p>
                  </div>
                )}

                {/* Error / Lockout Alert */}
                {(errorMessage || lockoutSeconds > 0) && (
                  <div
                    role="alert"
                    className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-3 text-sm text-red-800"
                  >
                    <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                    <div className="flex-1 space-y-1">
                      <p className="font-medium">{errorMessage}</p>
                      {lockoutSeconds > 0 && (
                        <p className="text-xs font-mono text-red-700">
                          Thời gian mở khóa còn lại: {formatCountdown(lockoutSeconds)}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  {mode === 'register' && (
                    <div>
                      <label htmlFor="fullName" className="block text-sm font-medium text-slate-800 mb-1.5">
                        Họ và tên
                      </label>
                      <input
                        id="fullName"
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nguyễn Văn A"
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="username" className="block text-sm font-medium text-slate-800 mb-1.5">
                      Tên tài khoản
                    </label>
                    <input
                      id="username"
                      type="text"
                      required
                      minLength={mode === 'register' ? 3 : 2}
                      maxLength={40}
                      pattern={mode === 'register' ? '[a-zA-Z0-9._-]{3,40}' : undefined}
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={
                        mode === 'login'
                          ? 'Nhập tên tài khoản'
                          : 'Ví dụ: nguyenvana (chữ không dấu, số, ., _, -)'
                      }
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                    />
                  </div>

                  {/* Role-Specific Verification Field */}
                  {mode === 'register' && selectedRole === 'OWNER' && (
                    <div className="pt-1">
                      <label htmlFor="ownerCode" className="block text-sm font-semibold text-slate-900 mb-1.5">
                        Mã xác nhận Owner
                      </label>
                      <div className="relative">
                        <input
                          id="ownerCode"
                          type={showVerificationCode ? 'text' : 'password'}
                          required
                          autoComplete="off"
                          value={verificationCode}
                          onChange={(e) => setVerificationCode(e.target.value)}
                          placeholder="Nhập mã xác nhận cấp quản trị hệ thống"
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2 font-mono text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowVerificationCode((v) => !v)}
                          aria-label={showVerificationCode ? 'Ẩn mã xác nhận' : 'Hiện mã xác nhận'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showVerificationCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">
                        Không cho phép đăng ký Owner tự do. Mã được kiểm tra bảo mật tại máy chủ và ghi nhật ký.
                      </p>
                    </div>
                  )}

                  {mode === 'register' && selectedRole === 'TEACHER' && (
                    <div className="pt-1">
                      <label htmlFor="teacherCode" className="block text-sm font-semibold text-slate-900 mb-1.5">
                        Mã xác nhận Giáo viên
                      </label>
                      <div className="relative">
                        <input
                          id="teacherCode"
                          type={showVerificationCode ? 'text' : 'password'}
                          required
                          autoComplete="off"
                          value={verificationCode}
                          onChange={(e) => setVerificationCode(e.target.value)}
                          placeholder="Nhập mã xác nhận giảng viên EDU LMT"
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2 font-mono text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700 focus:bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setShowVerificationCode((v) => !v)}
                          aria-label={showVerificationCode ? 'Ẩn mã xác nhận' : 'Hiện mã xác nhận'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showVerificationCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">
                        Tài khoản Giáo viên chỉ được tạo sau khi máy chủ xác nhận mã hợp lệ.
                      </p>
                    </div>
                  )}

                  <div className={mode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-4' : ''}>
                    <div>
                      <label htmlFor="password" className="block text-sm font-medium text-slate-800 mb-1.5">
                        Mật khẩu
                      </label>
                      <div className="relative">
                        <input
                          id="password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Tối thiểu 8 ký tự"
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {mode === 'register' && (
                      <div>
                        <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-800 mb-1.5">
                          Xác nhận mật khẩu
                        </label>
                        <input
                          id="confirmPassword"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Nhập lại mật khẩu"
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                        />
                      </div>
                    )}
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting || lockoutSeconds > 0}
                      className="w-full min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      {submitting
                        ? 'Đang xác thực trên máy chủ...'
                        : mode === 'register'
                        ? `Xác thực & Tạo tài khoản ${activeRoleMeta.label}`
                        : 'Đăng nhập vào hệ thống'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <span>Bảo vệ chống dò mã: tối đa 5 lần thử / 15 phút</span>
                <span>Phiên xác thực ký HMAC-SHA256</span>
              </div>
            </div>
            </div>
          </div>
        </section>

        {/* Interactive Learning, Mini-Games Arcade & Coin Storefront Hub */}
        <section id="learning-hub" className="relative border-b border-slate-200/80 overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
            <img
              src={SCENIC_THEMES[previewThemeId]?.imageUrl ?? '/src/assets/images/bg_scenic_aurora_1796435007253.jpg'}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-25"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-slate-50/88 via-white/80 to-slate-50/92" />
          </div>

          <div className="relative z-10 max-w-[1280px] mx-auto px-6 py-12 lg:py-16 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-white/95 border border-slate-200 rounded-xl shadow-xs">
                <button
                  type="button"
                  onClick={() => setHubTab('lessons')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    hubTab === 'lessons'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  Kho Bài Học & Đấu Trường
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab('games')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    hubTab === 'games'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Gamepad2 className="w-4 h-4" />
                  Trò chơi & Cày Xu
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab('shop')}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    hubTab === 'shop'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  Cửa hàng Mua Đồ
                </button>
              </div>

              <span className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-amber-600" />
                Đăng ký mới tặng ngay 150 Xu mua sắm!
              </span>
            </div>

            {hubTab === 'lessons' && (
              <LearningArena
                token={null}
                user={null}
                onRequestLogin={() => {
                  handleModeChange('login');
                  document.getElementById('auth-workbench')?.scrollIntoView({ behavior: 'smooth' });
                }}
                onAskAiTutor={(ctx) => {
                  setTutorContext({ ...ctx, nonce: Date.now() });
                  document.getElementById('ai-tutor')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            )}

            {hubTab === 'games' && (
              <GamesArcadeView
                token={null}
                user={null}
                onRequestLogin={() => {
                  handleModeChange('login');
                  document.getElementById('auth-workbench')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            )}

            {hubTab === 'shop' && (
              <ShopView
                token={null}
                user={null}
                onRequestLogin={() => {
                  handleModeChange('login');
                  document.getElementById('auth-workbench')?.scrollIntoView({ behavior: 'smooth' });
                }}
              />
            )}
          </div>
        </section>

        {/* AI Tutor Studio: Coding, Robotics, Programming & All Subjects */}
        <section id="ai-tutor" className="border-b border-slate-200/80 bg-white/88 backdrop-blur-sm">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
            <AiTutorStudio initialContext={tutorContext} />
          </div>
        </section>

        {/* Role Matrix Section */}
        <section id="role-matrix" className="bg-white/85 backdrop-blur-sm">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                Cơ chế phân quyền bốn vai trò tại EDU LMT
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600">
                Mỗi vai trò áp dụng quy trình kiểm tra riêng biệt ngay khi đăng ký và được máy chủ xác minh lại trên từng yêu cầu.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/50">
                <p className="text-xs font-medium text-slate-500">Vai trò 01 · OWNER</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Quản trị Hệ thống</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Chỉ được cấp khi nhập đúng mã xác nhận Owner trên máy chủ. Toàn quyền xem nhật ký xác thực, khóa tài khoản và giám sát bảo mật.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/50">
                <p className="text-xs font-medium text-slate-500">Vai trò 02 · TEACHER</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Giáo viên</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Xác nhận bằng mã Giáo viên của EDU LMT. Sau khi xác thực thành công có thể tạo mã tham gia lớp học và mời học sinh.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/50">
                <p className="text-xs font-medium text-slate-500">Vai trò 03 · PARENT</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Phụ huynh</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Đăng ký tài khoản trực tiếp, không cần nhập mã xác nhận hay mã mời.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/50">
                <p className="text-xs font-medium text-slate-500">Vai trò 04 · STUDENT</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Học sinh</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Đăng ký tài khoản trực tiếp, không cần nhập mã xác nhận Owner, Giáo viên hay mã tham gia.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Security Architecture Section */}
        <section id="security-model" className="border-t border-slate-200/80 edulmt-ambient-bg">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-4">
                <h2 className="font-display text-2xl font-bold text-slate-900 text-balance">
                  Nguyên tắc bảo mật xác thực
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Mọi bước kiểm tra quyền hạn và mã xác nhận đều thực thi phía máy chủ với cơ chế bảo vệ chống leo thang đặc quyền.
                </p>
              </div>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-3.5">
                  <KeyRound className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">Không lưu mã công khai tại frontend</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Mã xác nhận Owner và Giáo viên được băm bảo mật và đối chiếu hoàn toàn ở máy chủ, không tồn tại trong mã nguồn trình duyệt.
                    </p>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-3.5">
                  <Lock className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">Giới hạn số lần nhập sai</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Khóa tạm thời 15 phút sau 5 lần nhập sai mã xác nhận hoặc mật khẩu liên tiếp để ngăn tấn công dò mã.
                    </p>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-3.5">
                  <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">Chống tự nâng quyền thành Owner</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Máy chủ từ chối mọi yêu cầu tự đổi vai trò hoặc dữ liệu giả mạo từ trình duyệt và luôn truy vấn lại quyền từ cơ sở dữ liệu.
                    </p>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5 flex items-start gap-3.5">
                  <UserCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900">Nhật ký xác thực chi tiết</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Mọi sự kiện đăng ký, nhập sai mã, bị khóa tạm thời và hành vi truy cập trái phép đều được lưu vết phục vụ kiểm toán.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1280px] mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>EDU LMT · Cổng Xác thực & Quản trị Vai trò</span>
          </div>
          <span>© 2026 EDU LMT</span>
        </div>
      </footer>
    </div>
  );
}
