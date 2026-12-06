import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Coins,
  Eye,
  EyeOff,
  Gamepad2,
  KeyRound,
  Lock,
  Monitor,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { ApiError, loginAccount, registerAccount } from '../lib/api';
import { K12_SCREEN_SWITCHER_THEMES, resolveScenicTheme } from '../lib/shopThemes';
import type { SafeUser, UserRole } from '../types';
import AiTutorStudio from './AiTutorStudio';
import BrandLogo from './BrandLogo';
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
    value: 'STUDENT',
    label: 'Học sinh',
    shortDesc: 'Đăng ký trực tiếp, tặng 150 Xu',
    requirementText: 'Học sinh từ Lớp 1–12 đăng ký trực tiếp để chơi Blooket, Đấu trường Online và tích Xu.',
  },
  {
    value: 'PARENT',
    label: 'Phụ huynh',
    shortDesc: 'Đăng ký trực tiếp, không cần mã',
    requirementText: 'Phụ huynh đăng ký tài khoản thông thường, có thể tạo mã mời theo dõi quá trình học.',
  },
  {
    value: 'TEACHER',
    label: 'Giáo viên',
    shortDesc: 'Giảng dạy & tạo bộ câu hỏi mới',
    requirementText: 'Bắt buộc nhập mã xác nhận Giáo viên được cấp để mở quyền soạn bài và quản lý lớp.',
  },
  {
    value: 'OWNER',
    label: 'Owner',
    shortDesc: 'Quản trị hệ thống TriThức Quest',
    requirementText: 'Bắt buộc nhập mã xác nhận Owner hợp lệ để xác thực quyền quản trị hệ thống.',
  },
];

export default function PortalAuth({ onAuthenticated }: PortalAuthProps) {
  const [mode, setMode] = useState<AuthMode>('register');
  const [selectedRole, setSelectedRole] = useState<UserRole>('STUDENT');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showVerificationCode, setShowVerificationCode] = useState(false);
  const [imageError, setImageError] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [hubTab, setHubTab] = useState<'lessons' | 'games' | 'shop'>('lessons');
  const [previewThemeId, setPreviewThemeId] = useState<string>('bg_k12_tieuhoc');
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
  const activeTheme = resolveScenicTheme(previewThemeId);

  function handleRoleChange(nextRole: UserRole) {
    setSelectedRole(nextRole);
    setErrorMessage(null);
    setVerificationCode('');
    setInviteCode('');
  }

  function handleModeChange(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMessage(null);
  }

  function handleSelectScreenTheme(themeId: string) {
    setImageError(false);
    setPreviewThemeId(themeId);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedFullName = fullName.trim();
    const trimmedUsername = username.trim();

    if (mode === 'register') {
      if (trimmedFullName.length < 2 || trimmedFullName.length > 80) {
        setErrorMessage('Họ và tên phải có từ 2 đến 80 ký tự.');
        return;
      }
      if (!/^[a-zA-Z0-9._@-]{3,80}$/.test(trimmedUsername)) {
        setErrorMessage(
          'Tên tài khoản hoặc email chỉ gồm chữ không dấu, số, @, dấu chấm, gạch dưới (_) hoặc gạch ngang (-), dài từ 3 ký tự.'
        );
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Mật khẩu cần tối thiểu 6 ký tự.');
        return;
      }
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
          fullName: trimmedFullName,
          username: trimmedUsername,
          password,
          role: selectedRole,
          verificationCode:
            selectedRole === 'OWNER' || selectedRole === 'TEACHER' ? verificationCode.trim() : undefined,
          inviteCode: selectedRole === 'STUDENT' && inviteCode.trim() ? inviteCode.trim() : undefined,
        });
        onAuthenticated(res.token, res.user);
      } else {
        const res = await loginAccount({
          identifier: trimmedUsername,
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
    <div
      className="min-h-screen text-slate-900 flex flex-col transition-colors duration-500"
      style={{ background: activeTheme.fallbackGradient }}
    >
      {/* Top Bar Contract: Brand wordmark — 4 single-line links — 1 primary CTA */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <BrandLogo size="sm" />
            <span>TriThức Quest</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#learning-hub"
              onClick={() => setHubTab('lessons')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Kho bài học 1–12
            </a>
            <a
              href="#learning-hub"
              onClick={() => setHubTab('games')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Trò chơi & Đấu trường
            </a>
            <a
              href="#learning-hub"
              onClick={() => setHubTab('shop')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cửa hàng Xu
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
              className={`min-h-[40px] px-4 py-2 text-sm font-semibold text-white rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${activeTheme.accentButtonClass}`}
            >
              {mode === 'register' ? 'Đăng nhập' : 'Đăng ký miễn phí'}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Grade 1–12 Adaptive Scenic Hero & Registration Workbench */}
        <section className="relative overflow-hidden border-b border-slate-200/80 edulmt-hero-fallback">
          {!imageError && (
            <img
              key={activeTheme.id}
              src={activeTheme.imageUrl}
              alt={`Khung cảnh học tập ${activeTheme.label} tại TriThức Quest`}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="k12-scenic-enter absolute inset-0 w-full h-full object-cover object-center"
            />
          )}
          {/* Measured contrast scrim for crisp WCAG AA legibility over scenic campus photography */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 transition-colors duration-500 ${activeTheme.heroScrimClass}`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/60 to-transparent"
          />

          <div className="relative z-10 max-w-[1280px] mx-auto px-6 py-10 lg:py-14">
            {/* Grade 1-12 Scenic Screen Switcher */}
            <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Chuyển màn hình theo cấp lớp từ Lớp 1 đến Lớp 12"
                className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-950/60 backdrop-blur-md border border-white/20 rounded-xl"
              >
                <span className="px-2.5 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-amber-300" />
                  Chuyển màn hình Lớp 1–12:
                </span>
                {K12_SCREEN_SWITCHER_THEMES.map((theme) => {
                  const isActive = activeTheme.id === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleSelectScreenTheme(theme.id)}
                      className={`min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-100 hover:bg-white/15'
                      }`}
                    >
                      {theme.shortTag} · {theme.label.split('·')[0].trim()}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-medium text-slate-100 bg-slate-950/45 backdrop-blur-sm border border-white/15 rounded-lg px-3 py-1.5">
                Đang xem: <strong className="text-amber-200">{activeTheme.gradeRange}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              {/* Left Column: K12 Gamified Learning Hero */}
              <div className="lg:col-span-6 flex flex-col justify-between gap-8 text-white">
                <div className="pt-1">
                  <p className={`text-xs font-semibold tracking-wide ${activeTheme.eyebrowClass}`}>
                    TriThức Quest · {activeTheme.gradeRange} · 13 Môn học chuẩn
                  </p>
                  <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight text-white text-balance leading-[1.15]">
                    {activeTheme.headline}
                  </h1>
                  <p className="mt-4 text-[15px] leading-relaxed text-slate-100 max-w-prose">
                    {activeTheme.subtitle}
                  </p>

                  {/* Quick Jump Actions */}
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    <a
                      href="#learning-hub"
                      onClick={() => setHubTab('lessons')}
                      className={`min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white rounded-xl shadow-sm transition-colors whitespace-nowrap ${activeTheme.accentButtonClass}`}
                    >
                      <BookOpen className="w-4 h-4" />
                      Vào Kho Bài Học Lớp 1–12
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    <a
                      href="#learning-hub"
                      onClick={() => setHubTab('games')}
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl backdrop-blur-sm transition-colors whitespace-nowrap"
                    >
                      <Gamepad2 className="w-4 h-4 text-amber-300" />
                      Chơi Game Săn Xu
                    </a>
                  </div>
                </div>

                {/* Tier-specific Subject Preview & Platform Highlights */}
                <div className="bg-slate-950/60 backdrop-blur-md border border-white/15 rounded-xl p-5 space-y-3.5 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <span className="font-semibold text-white">Môn nổi bật ({activeTheme.shortTag})</span>
                    <span className="text-slate-200 text-right">
                      {activeTheme.featuredSubjects.join(' · ')}
                    </span>
                  </div>
                  <div className="border-t border-white/15 pt-3.5 flex items-start justify-between gap-4">
                    <span className="font-semibold text-white">Trò chơi & Đấu trường</span>
                    <span className="text-slate-200 text-right">
                      8 game Blooket · Wayground · Đấu Bot sau 30s
                    </span>
                  </div>
                  <div className="border-t border-white/15 pt-3.5 flex items-start justify-between gap-4">
                    <span className="font-semibold text-white">Quyền lợi Học sinh mới</span>
                    <span className="text-amber-200 font-semibold text-right">
                      Đăng ký miễn phí, tặng ngay 150 Xu mua hình nền
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Registration & Login Workbench */}
              <div
                id="auth-workbench"
                className="lg:col-span-6 bg-white/95 backdrop-blur-xl border border-white/75 shadow-2xl shadow-slate-950/30 rounded-2xl p-6 sm:p-8 flex flex-col justify-between"
              >
                <div>
                  {/* Segmented Mode Switcher */}
                  <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => handleModeChange('register')}
                        className={`min-h-[38px] px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                        className={`min-h-[38px] px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          mode === 'login'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Đăng nhập
                      </button>
                    </div>

                    <span className="hidden sm:inline text-xs font-medium text-slate-500">
                      Cổng TriThức Quest
                    </span>
                  </div>

                  {mode === 'register' ? (
                    <div className="mt-6">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-semibold text-slate-800">Chọn vai trò tham gia</span>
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
                              className={`min-h-[40px] px-3 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isSelected
                                  ? 'bg-slate-900 text-white shadow-xs'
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
                      <h2 className="font-display text-xl font-bold text-slate-900">Đăng nhập TriThức Quest</h2>
                      <p className="mt-1 text-sm text-slate-600">
                        Tiếp tục hành trình luyện tập Lớp 1–12, lưu điểm Bảng xếp hạng và giữ nguyên ví Xu của bạn.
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
                          placeholder="Nguyễn Minh An"
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                        />
                      </div>
                    )}

                    <div>
                      <label htmlFor="username" className="block text-sm font-medium text-slate-800 mb-1.5">
                        Tên tài khoản hoặc Email
                      </label>
                      <input
                        id="username"
                        type="text"
                        required
                        minLength={mode === 'register' ? 3 : 2}
                        maxLength={80}
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={
                          mode === 'login'
                            ? 'Nhập tên tài khoản hoặc email'
                            : 'Ví dụ: minhan2015 hoặc email@gmail.com'
                        }
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                      />
                    </div>

                    {mode === 'register' && selectedRole === 'STUDENT' && (
                      <div>
                        <label htmlFor="inviteCode" className="block text-sm font-medium text-slate-800 mb-1.5">
                          Mã lớp học / Mã mời (không bắt buộc)
                        </label>
                        <input
                          id="inviteCode"
                          type="text"
                          maxLength={24}
                          value={inviteCode}
                          onChange={(e) => setInviteCode(e.target.value)}
                          placeholder="Để trống để đăng ký tự do hoặc nhập mã GV-/PH-..."
                          className="w-full min-h-[44px] px-3.5 py-2 font-mono text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:border-blue-700"
                        />
                      </div>
                    )}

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
                            placeholder="Nhập mã xác nhận giảng viên TriThức Quest"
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
                            minLength={6}
                            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Tối thiểu 6 ký tự"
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
                            minLength={6}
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
                        className={`w-full min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white rounded-lg disabled:bg-slate-300 disabled:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 transition-colors cursor-pointer disabled:cursor-not-allowed ${activeTheme.accentButtonClass}`}
                      >
                        {submitting
                          ? 'Đang xác thực trên máy chủ...'
                          : mode === 'register'
                          ? `Tham gia ngay với vai trò ${activeRoleMeta.label}`
                          : 'Đăng nhập vào TriThức Quest'}
                      </button>
                    </div>
                  </form>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <span>Bảo vệ tài khoản đa tầng · Chống sao chép câu hỏi</span>
                  <span>Tặng 150 Xu khi tạo mới</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Learning, Mini-Games Arcade & Coin Storefront Hub */}
        <section id="learning-hub" className="relative border-b border-slate-200/80 overflow-hidden">
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
            <img
              src={activeTheme.imageUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-28 transition-opacity duration-500"
            />
            <div
              className="absolute inset-0 transition-colors duration-500"
              style={{ background: activeTheme.overlayGradient }}
            />
          </div>

          <div className="relative z-10 max-w-[1280px] mx-auto px-6 py-12 lg:py-16 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-white/95 border border-slate-200 rounded-xl shadow-xs">
                <button
                  type="button"
                  onClick={() => setHubTab('lessons')}
                  className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                  className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    hubTab === 'shop'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  Cửa hàng Mua Đồ
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <span className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-amber-600" />
                  Đăng ký mới tặng ngay 150 Xu mua sắm
                </span>
                <span className="text-xs font-medium text-slate-600 hidden sm:inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                  Giao diện: {activeTheme.shortTag}
                </span>
              </div>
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
        <section id="ai-tutor" className="border-b border-slate-200/80 bg-white/90 backdrop-blur-sm">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
            <AiTutorStudio initialContext={tutorContext} />
          </div>
        </section>

        {/* Role Matrix Section */}
        <section id="role-matrix" className="bg-white/90 backdrop-blur-sm">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                Cơ chế bốn vai trò tại TriThức Quest
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600">
                Mỗi vai trò áp dụng quy trình kiểm tra riêng biệt ngay khi đăng ký và được máy chủ xác minh lại trên từng yêu cầu.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/70">
                <p className="text-xs font-medium text-slate-500">Vai trò 01 · HỌC SINH</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Học sinh Lớp 1–12</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Đăng ký trực tiếp miễn phí, nhận ngay 150 Xu, chơi toàn bộ 12 chế độ học tập, đấu PvP và học cùng Gia sư AI.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/70">
                <p className="text-xs font-medium text-slate-500">Vai trò 02 · PHỤ HUYNH</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Phụ huynh đồng hành</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Đăng ký tài khoản trực tiếp, tạo mã mời liên kết cho con và theo dõi tiến độ làm bài từng môn học.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/70">
                <p className="text-xs font-medium text-slate-500">Vai trò 03 · GIÁO VIÊN</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Giáo viên bộ môn</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Xác nhận bằng mã Giáo viên của TriThức Quest để soạn bộ câu hỏi mới, cấp mã lớp học và xem thống kê học sinh.
                </p>
              </div>

              <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/70">
                <p className="text-xs font-medium text-slate-500">Vai trò 04 · OWNER</p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">Quản trị Hệ thống</h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Chỉ được cấp khi nhập đúng mã xác nhận Owner trên máy chủ. Toàn quyền xem nhật ký, phân quyền và giám sát bảo mật.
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
                  An toàn thi đấu & bảo mật xác thực
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Mọi lượt làm bài, đấu trường online và xác thực tài khoản đều được bảo vệ phía máy chủ với cơ chế chống gian lận.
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
                    <h3 className="font-display text-sm font-bold text-slate-900">Khóa sao chép câu hỏi thi đấu</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Ngăn chặn sao chép và dán câu hỏi trong các phòng thi và đấu trường để giữ công bằng cho tất cả học sinh.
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
                    <h3 className="font-display text-sm font-bold text-slate-900">Kho câu hỏi không trùng lặp</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      182 bộ câu hỏi đủ 13 môn cho mọi khối lớp từ Lớp 1 đến Lớp 12 được kiểm soát trùng lặp tự động trên máy chủ.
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
          <div className="flex items-center gap-2.5">
            <BrandLogo size="sm" />
            <span className="font-medium text-slate-700">TriThức Quest · Học Tập Qua Trò Chơi Lớp 1–12 & Gia Sư AI</span>
          </div>
          <span>© 2026 TriThức Quest</span>
        </div>
      </footer>
    </div>
  );
}
