export interface ScenicThemeMeta {
  id: string;
  label: string;
  shortTag: string;
  gradeRange: string;
  headline: string;
  subtitle: string;
  suggestedGrades: string[];
  featuredSubjects: string[];
  heroScrimClass: string;
  accentButtonClass: string;
  eyebrowClass: string;
  imageUrl: string;
  overlayGradient: string;
  fallbackGradient: string;
  isDarkBackdrop: boolean;
}

export const SCENIC_THEMES: Record<string, ScenicThemeMeta> = {
  bg_k12_tieuhoc: {
    id: 'bg_k12_tieuhoc',
    label: 'Tiểu học · Thảo Nguyên Cây Đọc Sách',
    shortTag: 'Lớp 1–5',
    gradeRange: 'Tiểu học (Lớp 1–5)',
    headline: 'Khám phá tri thức rực rỡ qua trò chơi cho Lớp 1–5',
    subtitle:
      'Học Toán tư duy, Tiếng Việt, Tiếng Anh và Coding Scratch trong không gian nhà cây đồng hoa tươi sáng cùng trò chơi Blooket & Wayground.',
    suggestedGrades: ['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4', 'Lớp 5'],
    featuredSubjects: ['Toán học', 'Ngữ văn', 'Tiếng Anh', 'Coding & Lập trình'],
    heroScrimClass: 'bg-gradient-to-br from-emerald-950/80 via-slate-900/62 to-amber-950/48',
    accentButtonClass: 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-700',
    eyebrowClass: 'text-amber-200',
    imageUrl: '/src/assets/images/k12_tieu_hoc_meadow_1796487633793.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(240, 253, 244, 0.72) 0%, rgba(254, 249, 195, 0.50) 50%, rgba(224, 242, 254, 0.68) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #ecfdf5 0%, #fefce8 55%, #e0f2fe 100%)',
    isDarkBackdrop: false,
  },
  bg_k12_thcs: {
    id: 'bg_k12_thcs',
    label: 'THCS · Phòng Thí Nghiệm STEM & Robotics',
    shortTag: 'Lớp 6–9',
    gradeRange: 'THCS (Lớp 6–9)',
    headline: 'Chinh phục STEM, Robotics & mọi môn Lớp 6–9',
    subtitle:
      'Bước vào phòng lab kính ngập nắng để luyện Khoa học Tự nhiên, Toán, Tin học Python và thi đấu Blooket Thủ Thành, Crypto Hack cùng bạn bè.',
    suggestedGrades: ['Lớp 6', 'Lớp 7', 'Lớp 8', 'Lớp 9'],
    featuredSubjects: ['Khoa học Tự nhiên', 'Robotics & IoT', 'Toán học', 'Tin học'],
    heroScrimClass: 'bg-gradient-to-br from-slate-950/82 via-cyan-950/66 to-teal-950/54',
    accentButtonClass: 'bg-teal-700 hover:bg-teal-800 focus-visible:ring-teal-700',
    eyebrowClass: 'text-teal-200',
    imageUrl: '/src/assets/images/k12_thcs_stem_atrium_1796487633908.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(240, 253, 250, 0.72) 0%, rgba(241, 245, 249, 0.62) 55%, rgba(224, 242, 254, 0.68) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #f0fdfa 0%, #f1f5f9 55%, #e0f2fe 100%)',
    isDarkBackdrop: false,
  },
  bg_k12_thpt: {
    id: 'bg_k12_thpt',
    label: 'THPT · Thư Viện & Đài Thiên Văn Núi Xanh',
    shortTag: 'Lớp 10–12',
    gradeRange: 'THPT (Lớp 10–12)',
    headline: 'Bứt phá học thuật & AI cho học sinh Lớp 10–12',
    subtitle:
      'Ôn luyện chuyên sâu Toán Giải tích, Vật Lý, Hóa Học, Trí tuệ Nhân tạo và Đấu trường Online PvP trong không gian thư viện hoàng hôn đỉnh núi.',
    suggestedGrades: ['Lớp 10', 'Lớp 11', 'Lớp 12'],
    featuredSubjects: ['Trí tuệ Nhân tạo (AI)', 'Vật Lý', 'Hóa Học', 'Toán học'],
    heroScrimClass: 'bg-gradient-to-br from-slate-950/82 via-indigo-950/66 to-amber-950/52',
    accentButtonClass: 'bg-indigo-700 hover:bg-indigo-800 focus-visible:ring-indigo-700',
    eyebrowClass: 'text-amber-200',
    imageUrl: '/src/assets/images/k12_thpt_collegiate_hall_1796487634208.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(248, 250, 252, 0.74) 0%, rgba(238, 242, 255, 0.62) 55%, rgba(254, 243, 199, 0.56) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #eef2ff 0%, #f8fafc 55%, #fef3c7 100%)',
    isDarkBackdrop: false,
  },
  bg_scenic_aurora: {
    id: 'bg_scenic_aurora',
    label: 'Học Viện Hồ Tuyết Sơn',
    shortTag: 'Lớp 1–12',
    gradeRange: 'Toàn cấp (Lớp 1–12)',
    headline: 'Học mọi môn Lớp 1–12 qua Trò chơi & Gia sư AI',
    subtitle:
      'Kho bài học tương tác kiểu Blooket & Wayground cho đủ 13 môn học, Đấu trường PvP tự động ghép Bot sau 30 giây và Gia sư AI 1-kèm-1.',
    suggestedGrades: ['Lớp 1', 'Lớp 5', 'Lớp 9', 'Lớp 12'],
    featuredSubjects: ['Toán học', 'Coding & Lập trình', 'Robotics & IoT', 'Tiếng Anh'],
    heroScrimClass: 'bg-gradient-to-br from-slate-950/78 via-slate-900/58 to-blue-950/60',
    accentButtonClass: 'bg-blue-700 hover:bg-blue-800 focus-visible:ring-blue-700',
    eyebrowClass: 'text-sky-200',
    imageUrl: '/src/assets/images/bg_scenic_aurora_1796435007253.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(248, 250, 252, 0.72) 0%, rgba(241, 245, 249, 0.58) 50%, rgba(224, 242, 254, 0.66) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #e0f2fe 0%, #f1f5f9 55%, #dbeafe 100%)',
    isDarkBackdrop: false,
  },
  bg_botanical_studio: {
    id: 'bg_botanical_studio',
    label: 'Thư Viện Vườn Nắng Bắc Âu',
    shortTag: 'Vườn Nắng',
    gradeRange: 'Mọi lứa tuổi',
    headline: 'Không gian học tập xanh mát đầy cảm hứng',
    subtitle:
      'Luyện tập câu hỏi không trùng lặp qua 12 chế độ chơi và tích lũy Xu đổi phần thưởng tại TriThức Quest.',
    suggestedGrades: ['Lớp 1', 'Lớp 6', 'Lớp 10'],
    featuredSubjects: ['Sinh Học', 'Địa Lý', 'Ngữ văn'],
    heroScrimClass: 'bg-gradient-to-br from-slate-950/78 via-emerald-950/60 to-slate-900/58',
    accentButtonClass: 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-700',
    eyebrowClass: 'text-emerald-200',
    imageUrl: '/src/assets/images/bg_botanical_studio_1796435007328.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(250, 250, 249, 0.72) 0%, rgba(240, 253, 244, 0.60) 55%, rgba(241, 245, 249, 0.68) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #ecfdf5 0%, #f8fafc 60%, #fef3c7 100%)',
    isDarkBackdrop: false,
  },
  bg_cosmic_observatory: {
    id: 'bg_cosmic_observatory',
    label: 'Đài Thiên Văn Ngân Hà',
    shortTag: 'Ngân Hà',
    gradeRange: 'Khám phá Vũ trụ',
    headline: 'Khám phá bầu trời tri thức cùng Đấu trường Vũ trụ',
    subtitle:
      'Chinh phục 182 bộ câu hỏi đủ mọi khối lớp từ Lớp 1 đến Lớp 12 dưới mái vòm đài thiên văn.',
    suggestedGrades: ['Lớp 7', 'Lớp 10', 'Lớp 12'],
    featuredSubjects: ['Vật Lý', 'Trí tuệ Nhân tạo (AI)', 'Coding & Lập trình'],
    heroScrimClass: 'bg-gradient-to-br from-slate-950/78 via-indigo-950/58 to-slate-900/55',
    accentButtonClass: 'bg-blue-700 hover:bg-blue-800 focus-visible:ring-blue-700',
    eyebrowClass: 'text-indigo-200',
    imageUrl: '/src/assets/images/bg_cosmic_observatory_1796435006951.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(15, 23, 42, 0.36) 0%, rgba(30, 41, 59, 0.28) 50%, rgba(30, 58, 138, 0.34) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #1e3a8a 100%)',
    isDarkBackdrop: true,
  },
  bg_emerald_campus: {
    id: 'bg_emerald_campus',
    label: 'Khuôn Viên Học Thuật TriThức Quest',
    shortTag: 'Học Viện',
    gradeRange: 'Toàn hệ thống',
    headline: 'Học viện TriThức Quest — Nền tảng giáo dục K12 toàn diện',
    subtitle:
      'Kết nối Giáo viên, Phụ huynh và Học sinh Lớp 1–12 trong cùng một hệ sinh thái trò chơi trí tuệ.',
    suggestedGrades: ['Lớp 1', 'Lớp 6', 'Lớp 12'],
    featuredSubjects: ['Toán học', 'Lịch Sử', 'Tiếng Anh'],
    heroScrimClass: 'bg-gradient-to-br from-slate-950/78 via-slate-900/58 to-blue-950/58',
    accentButtonClass: 'bg-blue-700 hover:bg-blue-800 focus-visible:ring-blue-700',
    eyebrowClass: 'text-blue-200',
    imageUrl: '/src/assets/images/edu_lmt_backdrop_1796400393322.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(248, 250, 252, 0.72) 0%, rgba(239, 246, 255, 0.60) 55%, rgba(241, 245, 249, 0.70) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #eff6ff 0%, #f8fafc 60%, #e2e8f0 100%)',
    isDarkBackdrop: false,
  },
  bg_alpine_twilight: {
    id: 'bg_alpine_twilight',
    label: 'Bàn Cờ Chiến Thuật Gỗ Óc Chó',
    shortTag: 'Chiến Thuật',
    gradeRange: 'Đấu trường Tư duy',
    headline: 'Đấu trí chiến thuật & Đổi thưởng TriThức Quest',
    subtitle:
      'Thử sức với Cờ Caro đấu Bot AI, Lật thẻ STEM và 12 chế độ học tập tương tác.',
    suggestedGrades: ['Lớp 4', 'Lớp 8', 'Lớp 11'],
    featuredSubjects: ['Coding & Lập trình', 'Toán học', 'Tin học'],
    heroScrimClass: 'bg-gradient-to-br from-slate-950/80 via-emerald-950/60 to-slate-900/58',
    accentButtonClass: 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-700',
    eyebrowClass: 'text-amber-200',
    imageUrl: '/src/assets/images/arcade_hero_table_1796435008141.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(248, 250, 252, 0.70) 0%, rgba(236, 253, 245, 0.56) 55%, rgba(241, 245, 249, 0.68) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #ecfdf5 0%, #f1f5f9 60%, #e2e8f0 100%)',
    isDarkBackdrop: false,
  },
};

export const K12_SCREEN_SWITCHER_THEMES: ScenicThemeMeta[] = [
  SCENIC_THEMES.bg_k12_tieuhoc,
  SCENIC_THEMES.bg_k12_thcs,
  SCENIC_THEMES.bg_k12_thpt,
  SCENIC_THEMES.bg_scenic_aurora,
];

export function resolveScenicTheme(themeId?: string | null): ScenicThemeMeta {
  if (themeId && SCENIC_THEMES[themeId]) {
    return SCENIC_THEMES[themeId];
  }
  return SCENIC_THEMES.bg_k12_tieuhoc;
}

export const FRAME_STYLES: Record<string, { label: string; ringClass: string; borderClass: string }> = {
  frame_golden_compass: {
    label: 'La Bàn Hoàng Kim',
    ringClass: 'ring-2 ring-amber-400 ring-offset-2',
    borderClass: 'border-amber-300 bg-amber-50/40',
  },
  frame_quantum_ring: {
    label: 'Lượng Tử Hạt Nhân',
    ringClass: 'ring-2 ring-blue-500 ring-offset-2',
    borderClass: 'border-blue-300 bg-blue-50/40',
  },
  frame_emerald_laurel: {
    label: 'Nguyệt Quế Học Giả',
    ringClass: 'ring-2 ring-emerald-500 ring-offset-2',
    borderClass: 'border-emerald-300 bg-emerald-50/40',
  },
};

export const TITLE_LABELS: Record<string, { label: string; accentClass: string }> = {
  title_code_architect: {
    label: 'Kiến Trúc Sư Mã Nguồn',
    accentClass: 'text-indigo-700',
  },
  title_grand_scholar: {
    label: 'Học Giả Toàn Năng TriThức Quest',
    accentClass: 'text-blue-700',
  },
  title_arena_champion: {
    label: 'Nhà Vô Địch Đấu Trường',
    accentClass: 'text-amber-700',
  },
};

export const MASCOT_LABELS: Record<string, { label: string; imageUrl?: string }> = {
  mascot_scholar_owl: {
    label: 'Cú Mèo Học Giả',
    imageUrl: '/src/assets/images/shop_mascot_owl_1796435007627.jpg',
  },
  mascot_stem_bot: {
    label: 'Robot Trợ Lý Robotics',
  },
};
