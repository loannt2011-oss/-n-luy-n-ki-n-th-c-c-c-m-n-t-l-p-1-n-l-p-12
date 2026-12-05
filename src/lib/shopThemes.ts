export interface ScenicThemeMeta {
  id: string;
  label: string;
  imageUrl: string;
  overlayGradient: string;
  fallbackGradient: string;
  isDarkBackdrop: boolean;
}

export const SCENIC_THEMES: Record<string, ScenicThemeMeta> = {
  bg_scenic_aurora: {
    id: 'bg_scenic_aurora',
    label: 'Học Viện Hồ Tuyết Sơn',
    imageUrl: '/src/assets/images/bg_scenic_aurora_1796435007253.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(248, 250, 252, 0.72) 0%, rgba(241, 245, 249, 0.58) 50%, rgba(224, 242, 254, 0.66) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #e0f2fe 0%, #f1f5f9 55%, #dbeafe 100%)',
    isDarkBackdrop: false,
  },
  bg_botanical_studio: {
    id: 'bg_botanical_studio',
    label: 'Thư Viện Vườn Nắng Bắc Âu',
    imageUrl: '/src/assets/images/bg_botanical_studio_1796435007328.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(250, 250, 249, 0.72) 0%, rgba(240, 253, 244, 0.60) 55%, rgba(241, 245, 249, 0.68) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #ecfdf5 0%, #f8fafc 60%, #fef3c7 100%)',
    isDarkBackdrop: false,
  },
  bg_cosmic_observatory: {
    id: 'bg_cosmic_observatory',
    label: 'Đài Thiên Văn Ngân Hà',
    imageUrl: '/src/assets/images/bg_cosmic_observatory_1796435006951.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(15, 23, 42, 0.36) 0%, rgba(30, 41, 59, 0.28) 50%, rgba(30, 58, 138, 0.34) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #1e3a8a 100%)',
    isDarkBackdrop: true,
  },
  bg_emerald_campus: {
    id: 'bg_emerald_campus',
    label: 'Khuôn Viên Học Thuật EDU LMT',
    imageUrl: '/src/assets/images/edu_lmt_backdrop_1796400393322.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(248, 250, 252, 0.72) 0%, rgba(239, 246, 255, 0.60) 55%, rgba(241, 245, 249, 0.70) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #eff6ff 0%, #f8fafc 60%, #e2e8f0 100%)',
    isDarkBackdrop: false,
  },
  bg_alpine_twilight: {
    id: 'bg_alpine_twilight',
    label: 'Bàn Cờ Chiến Thuật Gỗ Óc Chó',
    imageUrl: '/src/assets/images/arcade_hero_table_1796435008141.jpg',
    overlayGradient:
      'linear-gradient(135deg, rgba(248, 250, 252, 0.70) 0%, rgba(236, 253, 245, 0.56) 55%, rgba(241, 245, 249, 0.68) 100%)',
    fallbackGradient: 'linear-gradient(135deg, #ecfdf5 0%, #f1f5f9 60%, #e2e8f0 100%)',
    isDarkBackdrop: false,
  },
};

export function resolveScenicTheme(themeId?: string | null): ScenicThemeMeta {
  if (themeId && SCENIC_THEMES[themeId]) {
    return SCENIC_THEMES[themeId];
  }
  return SCENIC_THEMES.bg_scenic_aurora;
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
    label: 'Học Giả Toàn Năng EDU LMT',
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
