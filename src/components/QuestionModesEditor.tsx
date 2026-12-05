import { useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FileSpreadsheet,
  ListPlus,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ApiError, addQuestionsToLesson, generateQuestionsWithAi } from '../lib/api';
import { useNoCopyPasteGuard } from '../lib/noCopyPaste';
import type { LessonQuestion, QuestionInputDraft } from '../types';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export type QuestionAddMode = 'MANUAL' | 'AI_GENERATE' | 'BULK_IMPORT';

export function normalizeTextClient(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function createEmptyQuestionDraft(): QuestionInputDraft {
  return {
    questionText: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    explanation: '',
  };
}

function parseAnswerLetterToIndex(raw: string): number {
  const cleaned = raw.trim().toUpperCase();
  if (cleaned === 'A' || cleaned === '1' || cleaned === '0') return 0;
  if (cleaned === 'B' || cleaned === '2') return 1;
  if (cleaned === 'C' || cleaned === '3') return 2;
  if (cleaned === 'D' || cleaned === '4') return 3;
  return -1;
}

export function parseBulkQuestionsInput(
  rawText: string,
  existingNormalizedSet: Set<string>
): { valid: QuestionInputDraft[]; duplicateCount: number; invalidLines: number } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { valid: [], duplicateCount: 0, invalidLines: 0 };
  }

  const seen = new Set(existingNormalizedSet);
  const valid: QuestionInputDraft[] = [];
  let duplicateCount = 0;
  let invalidLines = 0;

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== 'object') {
            invalidLines += 1;
            continue;
          }
          const obj = item as Record<string, unknown>;
          const questionText = typeof obj.questionText === 'string' ? obj.questionText.trim() : '';
          const opts = Array.isArray(obj.options) ? obj.options.map((x) => String(x).trim()) : [];
          const correctIndex = Number(obj.correctIndex);
          const explanation = typeof obj.explanation === 'string' ? obj.explanation.trim() : '';
          if (
            questionText.length < 3 ||
            opts.length !== 4 ||
            opts.some((o) => !o) ||
            !Number.isInteger(correctIndex) ||
            correctIndex < 0 ||
            correctIndex > 3
          ) {
            invalidLines += 1;
            continue;
          }
          const norm = normalizeTextClient(questionText);
          if (seen.has(norm)) {
            duplicateCount += 1;
            continue;
          }
          seen.add(norm);
          valid.push({
            questionText,
            options: [opts[0], opts[1], opts[2], opts[3]],
            correctIndex,
            explanation: explanation || 'Xem lại kiến thức trọng tâm để nắm chắc đáp án đúng.',
          });
        }
        return { valid, duplicateCount, invalidLines };
      }
    } catch {
      // Fallback to line-by-line parser
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));

  for (const line of lines) {
    const parts = line.split('|').map((p) => p.trim());
    if (parts.length < 6) {
      invalidLines += 1;
      continue;
    }
    const [questionText, optA, optB, optC, optD, answerRaw, ...restExplanation] = parts;
    const correctIndex = parseAnswerLetterToIndex(answerRaw);
    if (
      questionText.length < 3 ||
      !optA ||
      !optB ||
      !optC ||
      !optD ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      invalidLines += 1;
      continue;
    }

    const norm = normalizeTextClient(questionText);
    if (seen.has(norm)) {
      duplicateCount += 1;
      continue;
    }
    seen.add(norm);

    valid.push({
      questionText,
      options: [optA, optB, optC, optD],
      correctIndex,
      explanation:
        restExplanation.join(' | ').trim() ||
        'Hãy xem lại đáp án chính xác để ghi nhớ kiến thức trọng tâm.',
    });
  }

  return { valid, duplicateCount, invalidLines };
}

interface QuestionModesEditorProps {
  token: string;
  subject: string;
  gradeLevel: string;
  questions: QuestionInputDraft[];
  onChangeQuestions: (next: QuestionInputDraft[]) => void;
  existingQuestionTexts?: string[];
  minRequired?: number;
}

export function QuestionModesEditor({
  token,
  subject,
  gradeLevel,
  questions,
  onChangeQuestions,
  existingQuestionTexts = [],
  minRequired = 1,
}: QuestionModesEditorProps) {
  const [addMode, setAddMode] = useState<QuestionAddMode>('MANUAL');

  // AI Generator state
  const [aiTopic, setAiTopic] = useState('');
  const [aiCount, setAiCount] = useState(5);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Bulk Import state
  const [bulkText, setBulkText] = useState('');
  const [bulkStatus, setBulkStatus] = useState<string | null>(null);

  const { guardWarning, elementGuardProps } = useNoCopyPasteGuard(false);

  const existingNormalizedSet = useMemo(() => {
    const set = new Set<string>();
    for (const q of existingQuestionTexts) {
      set.add(normalizeTextClient(q));
    }
    return set;
  }, [existingQuestionTexts]);

  const draftDuplicateFlags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of questions) {
      const norm = normalizeTextClient(q.questionText);
      if (norm) {
        counts.set(norm, (counts.get(norm) ?? 0) + 1);
      }
    }
    return questions.map((q) => {
      const norm = normalizeTextClient(q.questionText);
      if (!norm) return false;
      return existingNormalizedSet.has(norm) || (counts.get(norm) ?? 0) > 1;
    });
  }, [questions, existingNormalizedSet]);

  const bulkPreview = useMemo(() => {
    const combinedSet = new Set(existingNormalizedSet);
    for (const q of questions) {
      const norm = normalizeTextClient(q.questionText);
      if (norm) combinedSet.add(norm);
    }
    return parseBulkQuestionsInput(bulkText, combinedSet);
  }, [bulkText, existingNormalizedSet, questions]);

  function updateDraftQuestion(index: number, patch: Partial<QuestionInputDraft>) {
    onChangeQuestions(questions.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function updateDraftOption(qIndex: number, optIndex: number, value: string) {
    onChangeQuestions(
      questions.map((item, i) => {
        if (i !== qIndex) return item;
        const nextOpts: [string, string, string, string] = [...item.options] as [
          string,
          string,
          string,
          string,
        ];
        nextOpts[optIndex] = value;
        return { ...item, options: nextOpts };
      })
    );
  }

  function appendUniqueQuestions(newBatch: QuestionInputDraft[]): number {
    const merged: QuestionInputDraft[] = [...questions];
    // Remove single completely empty starter row when importing automatically
    if (
      merged.length === 1 &&
      !merged[0].questionText.trim() &&
      merged[0].options.every((o) => !o.trim())
    ) {
      merged.pop();
    }

    const seen = new Set(existingNormalizedSet);
    for (const q of merged) {
      const norm = normalizeTextClient(q.questionText);
      if (norm) seen.add(norm);
    }

    let added = 0;
    for (const item of newBatch) {
      if (merged.length >= 50) break;
      const norm = normalizeTextClient(item.questionText);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      merged.push(item);
      added += 1;
    }
    onChangeQuestions(merged);
    return added;
  }

  async function handleGenerateAi() {
    setAiError(null);
    setAiStatus(null);
    if (aiTopic.trim().length < 3) {
      setAiError('Vui lòng nhập chủ đề (ít nhất 3 ký tự) để AI tạo câu hỏi mới.');
      return;
    }

    setGeneratingAi(true);
    try {
      const res = await generateQuestionsWithAi(token, {
        subject,
        gradeLevel,
        topic: aiTopic.trim(),
        count: aiCount,
        existingQuestions: [
          ...existingQuestionTexts,
          ...questions.map((q) => q.questionText.trim()).filter(Boolean),
        ],
      });
      const added = appendUniqueQuestions(res.questions);
      setAiStatus(
        `Đã sinh và thêm ${added} câu hỏi mới không trùng lặp${
          res.skippedDuplicates > 0 ? ` (lọc bỏ ${res.skippedDuplicates} câu trùng)` : ''
        }.`
      );
      setAiTopic('');
      setAddMode('MANUAL');
    } catch (err) {
      setAiError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể tạo câu hỏi bằng AI lúc này.'
      );
    } finally {
      setGeneratingAi(false);
    }
  }

  function handleApplyBulkImport() {
    setBulkStatus(null);
    if (bulkPreview.valid.length === 0) return;
    const added = appendUniqueQuestions(bulkPreview.valid);
    setBulkStatus(
      `Đã nạp ${added} câu hỏi hợp lệ vào danh sách${
        bulkPreview.duplicateCount > 0
          ? ` · Bỏ qua ${bulkPreview.duplicateCount} câu trùng lặp`
          : ''
      }.`
    );
    setBulkText('');
    setAddMode('MANUAL');
  }

  async function handleBulkFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      setBulkText(content);
      setBulkStatus(`Đã đọc tệp "${file.name}". Kiểm tra xem trước rồi nhấn nạp câu hỏi.`);
    } catch {
      setBulkStatus('Không thể đọc tệp câu hỏi đã chọn.');
    }
  }

  return (
    <div className="space-y-4">
      {/* 3 Question Input Modes Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h4 className="font-display text-sm font-bold text-slate-900">
            Ngân hàng câu hỏi đang soạn ({questions.length}/50)
          </h4>
          <p className="text-xs text-slate-500">
            Hệ thống tự động kiểm tra và ngăn chặn tuyệt đối mọi câu hỏi trùng lặp.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setAddMode('MANUAL')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              addMode === 'MANUAL'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListPlus className="w-3.5 h-3.5" />
            1. Nhập thủ công
          </button>
          <button
            type="button"
            onClick={() => setAddMode('AI_GENERATE')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              addMode === 'AI_GENERATE'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            2. AI tạo tự động
          </button>
          <button
            type="button"
            onClick={() => setAddMode('BULK_IMPORT')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              addMode === 'BULK_IMPORT'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            3. Nhập hàng loạt
          </button>
        </div>
      </div>

      {guardWarning && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{guardWarning}</span>
        </div>
      )}

      {aiStatus && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{aiStatus}</span>
        </div>
      )}

      {bulkStatus && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bulkStatus}</span>
        </div>
      )}

      {/* MODE 2: AI GENERATOR */}
      {addMode === 'AI_GENERATE' && (
        <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-700" />
            <h5 className="font-display text-sm font-bold text-slate-900">
              Trợ lý AI tạo bộ câu hỏi mới không trùng lặp
            </h5>
          </div>
          <p className="text-xs text-slate-600">
            AI sẽ đối chiếu toàn bộ câu hỏi đã có trong kho TriThức Quest cho môn <strong>{subject}</strong> ({gradeLevel}) và chỉ trả về các câu hỏi mới hoàn toàn.
          </p>

          {aiError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {aiError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Chủ đề hoặc nội dung cần sinh câu hỏi
              </label>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="Ví dụ: Vòng lặp for/while trong Python hoặc Định luật Ôm"
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số câu muốn tạo
              </label>
              <select
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {[3, 5, 8, 10, 15, 20].map((num) => (
                  <option key={num} value={num}>
                    {num} câu hỏi
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={generatingAi}
              onClick={() => void handleGenerateAi()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generatingAi ? 'AI đang tạo câu hỏi duy nhất...' : 'Sinh câu hỏi tự động'}
            </button>
          </div>
        </div>
      )}

      {/* MODE 3: BULK IMPORT */}
      {addMode === 'BULK_IMPORT' && (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="font-display text-sm font-bold text-slate-900">
                Nhập nhanh hàng loạt (Text phân cách dấu | hoặc JSON)
              </h5>
              <p className="text-xs text-slate-500">
                Mỗi dòng 1 câu theo mẫu:{' '}
                <code className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                  Câu hỏi | Đáp án A | Đáp án B | Đáp án C | Đáp án D | A | Giải thích
                </code>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Tải tệp (.txt/.csv/.json)
                <input
                  type="file"
                  accept=".txt,.csv,.json,text/plain,application/json"
                  onChange={(e) => void handleBulkFileUpload(e)}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setBulkText(
                    'Ngôn ngữ lập trình nào chạy trực tiếp trên trình duyệt web? | JavaScript | C++ | Pascal | Assembly | A | JavaScript là ngôn ngữ chuẩn chạy trên mọi trình duyệt web.\nCảm biến siêu âm HC-SR04 đo khoảng cách dựa vào yếu tố nào? | Sóng âm tần số cao | Từ trường nam châm | Tia X | Áp suất khí quyển | A | HC-SR04 phát xung siêu âm 40kHz và đo thời gian phản xạ.'
                  )
                }
                className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer"
              >
                Chèn dòng mẫu
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            {...elementGuardProps}
            placeholder="Nhập danh sách câu hỏi tại đây hoặc tải tệp .txt / .csv / .json (cấm sao chép / dán)..."
            className="w-full p-3 font-mono text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span className="font-semibold text-emerald-700">
                Hợp lệ & không trùng: {bulkPreview.valid.length} câu
              </span>
              {bulkPreview.duplicateCount > 0 && (
                <span className="font-semibold text-amber-700">
                  Sẽ tự loại trùng: {bulkPreview.duplicateCount} câu
                </span>
              )}
              {bulkPreview.invalidLines > 0 && (
                <span className="font-semibold text-red-700">
                  Sai định dạng: {bulkPreview.invalidLines} dòng
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={bulkPreview.valid.length === 0}
              onClick={handleApplyBulkImport}
              className="px-4 py-2 font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-600 cursor-pointer"
            >
              Nạp {bulkPreview.valid.length} câu hỏi vào danh sách
            </button>
          </div>
        </div>
      )}

      {/* MANUAL QUESTION CARDS LIST */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-600">
            Kiểm tra & chỉnh sửa chi tiết từng câu hỏi trước khi lưu
          </span>
          <button
            type="button"
            disabled={questions.length >= 50}
            onClick={() => onChangeQuestions([...questions, createEmptyQuestionDraft()])}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 rounded-lg hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm 1 câu thủ công
          </button>
        </div>

        {questions.map((q, qIdx) => {
          const isDup = draftDuplicateFlags[qIdx];
          return (
            <div
              key={qIdx}
              className={`p-4 border rounded-xl space-y-3 ${
                isDup ? 'bg-red-50/70 border-red-300' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">Câu hỏi {qIdx + 1}</span>
                  {isDup && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Câu hỏi bị trùng nội dung — vui lòng sửa lại
                    </span>
                  )}
                </div>

                {questions.length > minRequired && (
                  <button
                    type="button"
                    onClick={() => onChangeQuestions(questions.filter((_, i) => i !== qIdx))}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa câu này
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                minLength={3}
                maxLength={400}
                value={q.questionText}
                onChange={(e) => updateDraftQuestion(qIdx, { questionText: e.target.value })}
                {...elementGuardProps}
                placeholder="Nhập nội dung câu hỏi (không sao chép / dán)..."
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {OPTION_LETTERS.map((letter, optIdx) => (
                  <div
                    key={letter}
                    className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5"
                  >
                    <input
                      type="radio"
                      name={`correct-opt-${qIdx}`}
                      checked={q.correctIndex === optIdx}
                      onChange={() => updateDraftQuestion(qIdx, { correctIndex: optIdx })}
                      aria-label={`Chọn đáp án ${letter} là đáp án đúng`}
                      className="accent-blue-700 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-500 w-4">{letter}</span>
                    <input
                      type="text"
                      required
                      minLength={1}
                      maxLength={200}
                      value={q.options[optIdx]}
                      onChange={(e) => updateDraftOption(qIdx, optIdx, e.target.value)}
                      {...elementGuardProps}
                      placeholder={`Đáp án ${letter}`}
                      className="flex-1 text-xs text-slate-900 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              <input
                type="text"
                maxLength={400}
                value={q.explanation}
                onChange={(e) => updateDraftQuestion(qIdx, { explanation: e.target.value })}
                {...elementGuardProps}
                placeholder="Giải thích đáp án (tùy chọn)..."
                className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface AddQuestionsModalProps {
  token: string;
  lessonId: string;
  lessonTitle: string;
  subject: string;
  gradeLevel: string;
  existingQuestions: LessonQuestion[];
  onClose: () => void;
  onQuestionsAdded: (updatedQuestions: LessonQuestion[], summaryText: string) => void;
}

export function AddQuestionsModal({
  token,
  lessonId,
  lessonTitle,
  subject,
  gradeLevel,
  existingQuestions,
  onClose,
  onQuestionsAdded,
}: AddQuestionsModalProps) {
  const [drafts, setDrafts] = useState<QuestionInputDraft[]>([createEmptyQuestionDraft()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const existingTexts = useMemo(
    () => existingQuestions.map((q) => q.questionText),
    [existingQuestions]
  );

  async function handleSaveQuestions() {
    setError(null);
    const nonEmpty = drafts.filter((d) => d.questionText.trim().length > 0);
    if (nonEmpty.length === 0) {
      setError('Vui lòng nhập hoặc tạo ít nhất 1 câu hỏi mới.');
      return;
    }

    setSaving(true);
    try {
      const res = await addQuestionsToLesson(token, lessonId, {
        questions: nonEmpty.map((q) => ({
          questionText: q.questionText.trim(),
          options: q.options.map((o) => o.trim()) as [string, string, string, string],
          correctIndex: q.correctIndex,
          explanation: q.explanation.trim(),
        })),
        skipDuplicates: false,
      });
      onQuestionsAdded(
        res.questions,
        `Đã thêm thành công ${res.addedCount} câu hỏi mới (không trùng lặp) vào "${lessonTitle}".`
      );
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Không thể lưu câu hỏi mới.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Thêm câu hỏi vào bài học"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              Thêm câu hỏi vào bài học
            </h3>
            <p className="text-xs text-slate-500">
              {lessonTitle} · {subject} ({gradeLevel}) · Hiện có {existingQuestions.length} câu hỏi
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <QuestionModesEditor
            token={token}
            subject={subject}
            gradeLevel={gradeLevel}
            questions={drafts}
            onChangeQuestions={setDrafts}
            existingQuestionTexts={existingTexts}
            minRequired={1}
          />
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveQuestions()}
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:bg-slate-300 cursor-pointer"
          >
            {saving ? 'Đang lưu câu hỏi...' : `Lưu ${drafts.length} câu hỏi mới`}
          </button>
        </div>
      </div>
    </div>
  );
}
