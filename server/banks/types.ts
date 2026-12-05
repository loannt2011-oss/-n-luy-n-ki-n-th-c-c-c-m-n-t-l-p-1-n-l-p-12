export type CompactQuestionTuple = [
  questionText: string,
  options: [string, string, string, string],
  correctIndex: 0 | 1 | 2 | 3,
  explanation: string,
];

export interface SubjectGradeEntry {
  title: string;
  description: string;
  questions: CompactQuestionTuple[];
}

export type SubjectBank = Record<string, SubjectGradeEntry>;

export const ALL_GRADES_ORDERED = [
  'Mầm non (3–5 tuổi)',
  'Lớp 1',
  'Lớp 2',
  'Lớp 3',
  'Lớp 4',
  'Lớp 5',
  'Lớp 6',
  'Lớp 7',
  'Lớp 8',
  'Lớp 9',
  'Lớp 10',
  'Lớp 11',
  'Lớp 12',
  'Người lớn (18+)',
] as const;

export const ALL_SUBJECTS_ORDERED = [
  'Coding & Lập trình',
  'Robotics & IoT',
  'Trí tuệ nhân tạo (AI)',
  'Toán học',
  'Ngữ văn',
  'Tiếng Anh',
  'Vật lý',
  'Hóa học',
  'Sinh học',
  'Lịch sử',
  'Địa lý',
  'Tin học',
  'GDCD & Kinh tế',
] as const;

// Preserve legacy lesson IDs for the original 29 seeded lessons so existing leaderboards & attempts stay intact
export const EXISTING_SYSTEM_IDS: Record<string, string> = {
  'Lớp 9|Toán học': 'lesson-toan-ptb2',
  'Lớp 9|Ngữ văn': 'lesson-van-tu-tu',
  'Lớp 12|Tiếng Anh': 'lesson-anh-grammar',
  'Lớp 11|Vật lý': 'lesson-ly-co-dien',
  'Lớp 8|Hóa học': 'lesson-hoa-phan-ung',
  'Lớp 11|Sinh học': 'lesson-sinh-te-bao',
  'Lớp 12|Lịch sử': 'lesson-su-viet-nam',
  'Lớp 12|Địa lý': 'lesson-dia-viet-nam',
  'Lớp 10|Tin học': 'lesson-tin-thuat-toan',
  'Lớp 10|GDCD & Kinh tế': 'lesson-gdcd-phap-luat',
  'Lớp 4|Coding & Lập trình': 'lesson-coding-scratch',
  'Lớp 8|Coding & Lập trình': 'lesson-coding-python-web',
  'Lớp 7|Robotics & IoT': 'lesson-robotics-arduino',
  'Lớp 11|Trí tuệ nhân tạo (AI)': 'lesson-ai-machine-learning',
  'Lớp 1|Toán học': 'lesson-lop1-toan',
  'Lớp 1|Ngữ văn': 'lesson-lop1-van',
  'Lớp 2|Toán học': 'lesson-lop2-toan',
  'Lớp 3|Tiếng Anh': 'lesson-lop3-anh',
  'Lớp 4|Địa lý': 'lesson-lop4-dia',
  'Lớp 5|Toán học': 'lesson-lop5-toan',
  'Lớp 6|Sinh học': 'lesson-lop6-sinh',
  'Lớp 7|Vật lý': 'lesson-lop7-ly',
  'Mầm non (3–5 tuổi)|Toán học': 'lesson-mam-non-so-mau',
  'Mầm non (3–5 tuổi)|Sinh học': 'lesson-mam-non-thien-nhien',
  'Mầm non (3–5 tuổi)|Ngữ văn': 'lesson-mam-non-ngon-ngu',
  'Người lớn (18+)|Coding & Lập trình': 'lesson-nguoi-lon-coding',
  'Người lớn (18+)|Trí tuệ nhân tạo (AI)': 'lesson-nguoi-lon-ai',
  'Người lớn (18+)|Tiếng Anh': 'lesson-nguoi-lon-english',
  'Người lớn (18+)|GDCD & Kinh tế': 'lesson-nguoi-lon-taichinh',
};

function slugifyAscii(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolveSystemLessonId(gradeLevel: string, subject: string): string {
  const existing = EXISTING_SYSTEM_IDS[`${gradeLevel}|${subject}`];
  if (existing) return existing;
  return `sys-${slugifyAscii(gradeLevel)}-${slugifyAscii(subject)}`;
}
