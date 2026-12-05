import { db, getExistingNormalizedQuestionSet, normalizeQuestionText } from './db.ts';
import { AI_BANK } from './banks/aiBank.ts';
import { BIOLOGY_BANK } from './banks/biologyBank.ts';
import { CHEMISTRY_BANK } from './banks/chemistryBank.ts';
import { CIVIC_ECON_BANK } from './banks/civicEconBank.ts';
import { CODING_BANK } from './banks/codingBank.ts';
import { ENGLISH_BANK } from './banks/englishBank.ts';
import { GEOGRAPHY_BANK } from './banks/geographyBank.ts';
import { HISTORY_BANK } from './banks/historyBank.ts';
import { INFORMATICS_BANK } from './banks/informaticsBank.ts';
import { LITERATURE_BANK } from './banks/literatureBank.ts';
import { MATH_BANK } from './banks/mathBank.ts';
import { PHYSICS_BANK } from './banks/physicsBank.ts';
import { ROBOTICS_BANK } from './banks/roboticsBank.ts';
import {
  ALL_GRADES_ORDERED,
  ALL_SUBJECTS_ORDERED,
  resolveSystemLessonId,
  type SubjectBank,
} from './banks/types.ts';

interface SeedQuestion {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

interface SeedLesson {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string;
  description: string;
  questions: SeedQuestion[];
}

const SUBJECT_BANKS: Record<(typeof ALL_SUBJECTS_ORDERED)[number], SubjectBank> = {
  'Coding & Lập trình': CODING_BANK,
  'Robotics & IoT': ROBOTICS_BANK,
  'Trí tuệ nhân tạo (AI)': AI_BANK,
  'Toán học': MATH_BANK,
  'Ngữ văn': LITERATURE_BANK,
  'Tiếng Anh': ENGLISH_BANK,
  'Vật lý': PHYSICS_BANK,
  'Hóa học': CHEMISTRY_BANK,
  'Sinh học': BIOLOGY_BANK,
  'Lịch sử': HISTORY_BANK,
  'Địa lý': GEOGRAPHY_BANK,
  'Tin học': INFORMATICS_BANK,
  'GDCD & Kinh tế': CIVIC_ECON_BANK,
};

function buildAllSystemLessons(): SeedLesson[] {
  const result: SeedLesson[] = [];

  for (const gradeLevel of ALL_GRADES_ORDERED) {
    for (const subject of ALL_SUBJECTS_ORDERED) {
      const entry = SUBJECT_BANKS[subject]?.[gradeLevel];
      if (!entry) {
        throw new Error(`Thiếu ngân hàng câu hỏi cho ${gradeLevel} - ${subject}`);
      }

      result.push({
        id: resolveSystemLessonId(gradeLevel, subject),
        title: entry.title,
        subject,
        gradeLevel,
        description: entry.description,
        questions: entry.questions.map(([questionText, options, correctIndex, explanation]) => ({
          questionText,
          options,
          correctIndex,
          explanation,
        })),
      });
    }
  }

  return result;
}

const SYSTEM_LESSONS: SeedLesson[] = buildAllSystemLessons();

export function seedSystemLessons(): void {
  const nowIso = new Date().toISOString();
  const upsertLesson = db.prepare(`
    INSERT INTO lessons (id, title, subject, grade_level, description, creator_id, is_system, created_at)
    VALUES (?, ?, ?, ?, ?, NULL, 1, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      subject = excluded.subject,
      grade_level = excluded.grade_level,
      description = excluded.description
  `);

  const selectExistingLessonQuestions = db.prepare(
    'SELECT id, sort_order FROM lesson_questions WHERE lesson_id = ? ORDER BY sort_order ASC'
  );

  const insertQuestion = db.prepare(`
    INSERT OR IGNORE INTO lesson_questions (id, lesson_id, question_text, options_json, correct_index, explanation, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const seenNormalized = getExistingNormalizedQuestionSet();

  db.exec('BEGIN');
  try {
    for (const lesson of SYSTEM_LESSONS) {
      upsertLesson.run(lesson.id, lesson.title, lesson.subject, lesson.gradeLevel, lesson.description, nowIso);

      const existingRows = selectExistingLessonQuestions.all(lesson.id) as unknown as Array<{
        id: string;
        sort_order: number;
      }>;
      const existingIds = new Set(existingRows.map((row) => row.id));
      let nextOrder = existingRows.reduce((max, row) => Math.max(max, Number(row.sort_order ?? 0)), 0) + 1;

      for (const q of lesson.questions) {
        const norm = normalizeQuestionText(q.questionText);
        if (seenNormalized.has(norm)) {
          continue;
        }

        let candidateId = `${lesson.id}-q${nextOrder}`;
        let suffix = nextOrder;
        while (existingIds.has(candidateId)) {
          suffix += 1;
          candidateId = `${lesson.id}-q${suffix}`;
        }

        seenNormalized.add(norm);
        existingIds.add(candidateId);

        insertQuestion.run(
          candidateId,
          lesson.id,
          q.questionText,
          JSON.stringify(q.options),
          q.correctIndex,
          q.explanation,
          nextOrder
        );
        nextOrder += 1;
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
