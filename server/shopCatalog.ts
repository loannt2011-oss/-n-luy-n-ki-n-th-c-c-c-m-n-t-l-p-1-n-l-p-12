export type ShopItemCategory = 'THEME' | 'FRAME' | 'TITLE' | 'MASCOT' | 'BOOSTER';

export interface ShopCatalogItem {
  id: string;
  name: string;
  category: ShopItemCategory;
  price: number;
  rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
  description: string;
  effectLabel: string;
  isDefaultUnlocked?: boolean;
  consumable?: boolean;
  imageUrl?: string;
}

export const SHOP_CATALOG: ShopCatalogItem[] = [
  {
    id: 'bg_k12_tieuhoc',
    name: 'Tiểu học · Thảo Nguyên Cây Đọc Sách (Lớp 1–5)',
    category: 'THEME',
    price: 0,
    rarity: 'COMMON',
    description: 'Khung cảnh ngôi trường cổ tích bên đồng hoa và nhà cây đọc sách rực rỡ nắng mai dành cho học sinh Lớp 1–5.',
    effectLabel: 'Màn hình Tiểu học (Miễn phí)',
    isDefaultUnlocked: true,
    imageUrl: '/src/assets/images/k12_tieu_hoc_meadow_1796487633793.jpg',
  },
  {
    id: 'bg_k12_thcs',
    name: 'THCS · Phòng Thí Nghiệm STEM & Robotics (Lớp 6–9)',
    category: 'THEME',
    price: 0,
    rarity: 'COMMON',
    description: 'Không gian kính ngập nắng với bàn thực hành Robotics và mô hình sáng tạo dành riêng cho học sinh Lớp 6–9.',
    effectLabel: 'Màn hình THCS (Miễn phí)',
    isDefaultUnlocked: true,
    imageUrl: '/src/assets/images/k12_thcs_stem_atrium_1796487633908.jpg',
  },
  {
    id: 'bg_k12_thpt',
    name: 'THPT · Thư Viện & Đài Thiên Văn Núi Xanh (Lớp 10–12)',
    category: 'THEME',
    price: 0,
    rarity: 'COMMON',
    description: 'Thư viện gỗ ấm áp nhìn ra dãy núi hoàng hôn và kính thiên văn truyền cảm hứng chinh phục kỳ thi Lớp 10–12.',
    effectLabel: 'Màn hình THPT (Miễn phí)',
    isDefaultUnlocked: true,
    imageUrl: '/src/assets/images/k12_thpt_collegiate_hall_1796487634208.jpg',
  },
  {
    id: 'bg_scenic_aurora',
    name: 'Học Viện Hồ Tuyết Sơn',
    category: 'THEME',
    price: 0,
    rarity: 'COMMON',
    description: 'Kiến trúc kính gỗ bên hồ núi tuyết ánh hoàng hôn dịu mắt, mở khóa sẵn cho mọi thành viên TriThức Quest.',
    effectLabel: 'Hình nền toàn trang',
    isDefaultUnlocked: true,
    imageUrl: '/src/assets/images/bg_scenic_aurora_1796435007253.jpg',
  },
  {
    id: 'bg_botanical_studio',
    name: 'Thư Viện Vườn Nắng Bắc Âu',
    category: 'THEME',
    price: 100,
    rarity: 'RARE',
    description: 'Thư viện gỗ sồi ấm áp tràn ngập cây xanh và ánh nắng mai qua khung cửa kính cao.',
    effectLabel: 'Hình nền toàn trang',
    imageUrl: '/src/assets/images/bg_botanical_studio_1796435007328.jpg',
  },
  {
    id: 'bg_cosmic_observatory',
    name: 'Đài Thiên Văn Ngân Hà',
    category: 'THEME',
    price: 130,
    rarity: 'EPIC',
    description: 'Đài thiên văn mái vòm đồng thau hướng ra bầu trời sao và dải Ngân Hà huyền ảo.',
    effectLabel: 'Hình nền toàn trang',
    imageUrl: '/src/assets/images/bg_cosmic_observatory_1796435006951.jpg',
  },
  {
    id: 'bg_emerald_campus',
    name: 'Khuôn Viên Học Thuật TriThức Quest',
    category: 'THEME',
    price: 90,
    rarity: 'RARE',
    description: 'Toàn cảnh khuôn viên học viện hiện đại giữa rừng thông ban mai thanh bình.',
    effectLabel: 'Hình nền toàn trang',
    imageUrl: '/src/assets/images/edu_lmt_backdrop_1796400393322.jpg',
  },
  {
    id: 'bg_alpine_twilight',
    name: 'Bàn Cờ Chiến Thuật Gỗ Óc Chó',
    category: 'THEME',
    price: 110,
    rarity: 'RARE',
    description: 'Bối cảnh bàn cờ nỉ ngọc lục bảo và gỗ óc chó thủ công dành cho người yêu trí tuệ.',
    effectLabel: 'Hình nền toàn trang',
    imageUrl: '/src/assets/images/arcade_hero_table_1796435008141.jpg',
  },
  {
    id: 'frame_golden_compass',
    name: 'Khung La Bàn Hoàng Kim',
    category: 'FRAME',
    price: 80,
    rarity: 'RARE',
    description: 'Viền khung ánh vàng hổ phách khắc họa tinh thần khám phá tri thức.',
    effectLabel: 'Trang trí thẻ hồ sơ',
  },
  {
    id: 'frame_quantum_ring',
    name: 'Khung Lượng Tử Hạt Nhân',
    category: 'FRAME',
    price: 150,
    rarity: 'EPIC',
    description: 'Vòng quỹ đạo xanh lam sắc nét dành cho học viên STEM xuất sắc.',
    effectLabel: 'Trang trí thẻ hồ sơ',
  },
  {
    id: 'frame_emerald_laurel',
    name: 'Khung Nguyệt Quế Học Giả',
    category: 'FRAME',
    price: 120,
    rarity: 'RARE',
    description: 'Vòng nguyệt quế ngọc lục bảo tôn vinh chuỗi thắng liên tiếp.',
    effectLabel: 'Trang trí thẻ hồ sơ',
  },
  {
    id: 'title_code_architect',
    name: 'Kiến Trúc Sư Mã Nguồn',
    category: 'TITLE',
    price: 95,
    rarity: 'RARE',
    description: 'Danh hiệu hiển thị nổi bật bên dưới tên tài khoản của bạn trong hệ thống.',
    effectLabel: 'Danh hiệu hồ sơ',
  },
  {
    id: 'title_grand_scholar',
    name: 'Học Giả Toàn Năng TriThức Quest',
    category: 'TITLE',
    price: 180,
    rarity: 'EPIC',
    description: 'Danh hiệu cao quý dành cho thành viên chinh phục nhiều môn học.',
    effectLabel: 'Danh hiệu hồ sơ',
  },
  {
    id: 'title_arena_champion',
    name: 'Nhà Vô Địch Đấu Trường',
    category: 'TITLE',
    price: 220,
    rarity: 'LEGENDARY',
    description: 'Danh hiệu danh giá nhất trên đấu trường trí tuệ TriThức Quest.',
    effectLabel: 'Danh hiệu hồ sơ',
  },
  {
    id: 'mascot_scholar_owl',
    name: 'Cú Mèo Học Giả Đồng Thau',
    category: 'MASCOT',
    price: 160,
    rarity: 'EPIC',
    description: 'Tượng gốm đồng thau Cú Mèo thông thái đồng hành bên thanh hồ sơ của bạn.',
    effectLabel: 'Linh vật đồng hành',
    imageUrl: '/src/assets/images/shop_mascot_owl_1796435007627.jpg',
  },
  {
    id: 'mascot_stem_bot',
    name: 'Robot Trợ Lý Robotics',
    category: 'MASCOT',
    price: 130,
    rarity: 'RARE',
    description: 'Trợ lý cơ khí mini biểu tượng cho môn Robotics & Lập trình.',
    effectLabel: 'Linh vật đồng hành',
  },
  {
    id: 'boost_double_coins',
    name: 'Thẻ Nhân Đôi Xu (x2)',
    category: 'BOOSTER',
    price: 45,
    rarity: 'RARE',
    description: 'Kích hoạt để nhân đôi số Xu nhận được ở ván bài học hoặc trò chơi tiếp theo.',
    effectLabel: 'Tiêu hao · x2 Xu lượt tới',
    consumable: true,
  },
  {
    id: 'boost_fortune_chest',
    name: 'Rương Kho Báu Bí Ẩn',
    category: 'BOOSTER',
    price: 60,
    rarity: 'EPIC',
    description: 'Mở ngay để nhận ngẫu nhiên từ 35 Xu đến 160 Xu thưởng vào ví.',
    effectLabel: 'Tiêu hao · Mở thưởng ngay',
    consumable: true,
  },
];

export function findShopItemById(itemId: string): ShopCatalogItem | undefined {
  return SHOP_CATALOG.find((item) => item.id === itemId);
}
