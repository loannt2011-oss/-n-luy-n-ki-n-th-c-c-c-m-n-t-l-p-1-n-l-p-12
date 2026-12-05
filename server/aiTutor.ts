import { GoogleGenAI, Type } from '@google/genai';
import { normalizeQuestionText } from './db.ts';

export type AiTutorMode = 'EXPLAIN' | 'CODING_LAB' | 'ROBOTICS_GUIDE' | 'QUIZ_COACH';

export interface TutorMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface TutorRequestInput {
  subject: string;
  gradeLevel: string;
  mode: AiTutorMode;
  messages: TutorMessageInput[];
  codeSnippet?: string;
}

const TUTOR_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err = new Error('Hệ thống chưa cấu hình GEMINI_API_KEY để kết nối Gia sư AI.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildTutorSystemInstruction(input: {
  subject: string;
  gradeLevel: string;
  mode: AiTutorMode;
}): string {
  const gradeNote =
    input.gradeLevel && input.gradeLevel !== 'ALL'
      ? `Học sinh đang chọn trình độ: ${input.gradeLevel}. Hãy điều chỉnh từ ngữ, ví dụ và độ khó phù hợp đúng với ${input.gradeLevel}.`
      : 'Điều chỉnh cách giải thích rõ ràng, dễ tiếp cận từ cơ bản đến nâng cao.';

  const modeDirective: Record<AiTutorMode, string> = {
    EXPLAIN:
      'Giải thích bản chất từng bước, đưa ví dụ minh họa gần gũi và đặt 1 câu hỏi nhỏ gợi mở để học sinh tự tư duy.',
    CODING_LAB:
      'Đóng vai kỹ sư phần mềm & giáo viên lập trình (Python, JavaScript, HTML/CSS, Scratch, C++). Nếu học sinh gửi đoạn mã, chỉ ra lỗi cụ thể từng dòng, giải thích nguyên nhân và cung cấp đoạn mã sạch kèm ví dụ đầu vào/đầu ra.',
    ROBOTICS_GUIDE:
      'Đóng vai kỹ sư Robotics & IoT (Arduino, ESP32, cảm biến siêu âm HC-SR04, hồng ngoại, Servo, cầu H L298N). Hướng dẫn rõ sơ đồ nối chân an toàn (VCC, GND, tín hiệu), nguyên lý vật lý và mã điều khiển mẫu.',
    QUIZ_COACH:
      'Đặt câu hỏi trắc nghiệm ngắn gọn (4 lựa chọn A, B, C, D) hoặc kiểm tra kiến thức từng câu một theo chủ đề học sinh yêu cầu; chỉ đưa đáp án đúng và giải thích sau khi học sinh trả lời hoặc khi học sinh hỏi đáp án.',
  };

  return [
    'Bạn là Gia sư AI chính thức của nền tảng giáo dục TriThức Quest, trả lời hoàn toàn bằng tiếng Việt chuẩn mực, thân thiện và khuyến khích tư duy.',
    `Môn học trọng tâm hiện tại: ${input.subject || 'Đa môn & STEM'}.`,
    gradeNote,
    `Chế độ hướng dẫn: ${modeDirective[input.mode]}`,
    'Độ dài câu trả lời gọn gàng (khoảng 120-280 từ trừ khi học sinh yêu cầu viết mã chi tiết). Dùng định dạng markdown sạch (khối code ```language ... ``` cho mã nguồn).',
    'Tuyệt đối không bịa thông tin hay yêu cầu người dùng cung cấp API key hoặc mật khẩu.',
  ].join('\n');
}

export async function generateAiTutorReply(input: TutorRequestInput): Promise<{ reply: string; model: string }> {
  const ai = getGeminiClient();
  const systemInstruction = buildTutorSystemInstruction({
    subject: input.subject,
    gradeLevel: input.gradeLevel,
    mode: input.mode,
  });

  const recentMessages = input.messages.slice(-10);
  const contents = recentMessages.map((msg, index) => {
    const isLastUser = index === recentMessages.length - 1 && msg.role === 'user';
    const text =
      isLastUser && input.codeSnippet && input.codeSnippet.trim().length > 0
        ? `${msg.content}\n\n[Mã nguồn / Sơ đồ học sinh đính kèm]:\n\`\`\`\n${input.codeSnippet.trim()}\n\`\`\``
        : msg.content;

    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text }],
    };
  });

  let response;
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await ai.models.generateContent({
        model: TUTOR_MODEL,
        contents,
        config: {
          systemInstruction,
        },
      });
      break;
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const errStatus = (err as { status?: unknown })?.status;
      const isTransient503 = errStatus === 503 || errMsg.includes('503') || errMsg.includes('UNAVAILABLE');
      if (!isTransient503 || attempt === 2) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
  }

  if (!response) {
    throw lastError instanceof Error ? lastError : new Error('Không thể kết nối Gia sư AI.');
  }

  const reply = (response.text ?? '').trim();
  if (!reply) {
    throw new Error('Gia sư AI chưa trả về nội dung phù hợp. Vui lòng thử diễn đạt lại câu hỏi.');
  }

  return {
    reply,
    model: TUTOR_MODEL,
  };
}

export interface GeneratedQuizQuestion {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export async function generateQuizQuestionsWithAi(input: {
  subject: string;
  gradeLevel: string;
  topic: string;
  count: number;
  existingQuestions: string[];
}): Promise<{ questions: GeneratedQuizQuestion[]; skippedDuplicates: number; model: string }> {
  const ai = getGeminiClient();
  const safeCount = Math.min(20, Math.max(1, Math.floor(input.count)));
  const existingSet = new Set(input.existingQuestions.map((q) => normalizeQuestionText(q)));

  const existingSample = input.existingQuestions
    .slice(0, 60)
    .map((q, idx) => `${idx + 1}. ${q.trim()}`)
    .join('\n');

  const prompt = [
    `Hãy tạo đúng ${safeCount} câu hỏi trắc nghiệm 4 lựa chọn hoàn toàn mới bằng tiếng Việt chuẩn mực.`,
    `Môn học: ${input.subject}.`,
    `Trình độ / Khối lớp: ${input.gradeLevel || 'Tất cả các lớp'}.`,
    `Chủ đề cụ thể: ${input.topic}.`,
    'Yêu cầu bắt buộc:',
    '- Mỗi câu hỏi có 4 đáp án ngắn gọn, rõ ràng và chỉ có duy nhất 1 đáp án đúng (correctIndex từ 0 đến 3).',
    '- Mỗi câu hỏi phải có lời giải thích ngắn gọn, dễ hiểu.',
    '- KHÔNG ĐƯỢC TRÙNG LẶP nội dung hoặc lặp lại ý với bất kỳ câu hỏi nào đã có dưới đây.',
    existingSample
      ? `Danh sách câu hỏi đã tồn tại (tuyệt đối không tạo trùng):\n${existingSample}`
      : 'Chưa có câu hỏi cũ trong bài học này.',
  ].join('\n');

  let response;
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await ai.models.generateContent({
        model: TUTOR_MODEL,
        contents: prompt,
        config: {
          systemInstruction:
            'Bạn là chuyên gia biên soạn đề thi & học liệu TriThức Quest. Trả về mảng JSON các câu hỏi trắc nghiệm mới hoàn toàn, không trùng lặp.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionText: {
                  type: Type.STRING,
                  description: 'Nội dung câu hỏi trắc nghiệm bằng tiếng Việt, độ dài 10-350 ký tự.',
                },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Đúng 4 đáp án lựa chọn A, B, C, D.',
                },
                correctIndex: {
                  type: Type.INTEGER,
                  description: 'Chỉ số đáp án đúng từ 0 đến 3.',
                },
                explanation: {
                  type: Type.STRING,
                  description: 'Giải thích ngắn gọn tại sao đáp án đó đúng.',
                },
              },
              required: ['questionText', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
      });
      break;
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const errStatus = (err as { status?: unknown })?.status;
      const isTransient503 = errStatus === 503 || errMsg.includes('503') || errMsg.includes('UNAVAILABLE');
      if (!isTransient503 || attempt === 2) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    }
  }

  if (!response) {
    throw lastError instanceof Error ? lastError : new Error('Không thể tạo câu hỏi từ AI.');
  }

  const rawText = (response.text ?? '').trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('AI trả về định dạng câu hỏi chưa hợp lệ. Vui lòng thử lại.');
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Dữ liệu câu hỏi AI trả về không phải danh sách hợp lệ.');
  }

  const uniqueQuestions: GeneratedQuizQuestion[] = [];
  let skippedDuplicates = 0;

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const questionText = typeof obj.questionText === 'string' ? obj.questionText.trim().slice(0, 400) : '';
    const rawOpts = Array.isArray(obj.options) ? obj.options : [];
    const cleanedOpts = rawOpts
      .slice(0, 4)
      .map((o) => (typeof o === 'string' ? o.trim().slice(0, 200) : ''));
    const correctIndex = Number(obj.correctIndex);
    const explanation =
      typeof obj.explanation === 'string' && obj.explanation.trim()
        ? obj.explanation.trim().slice(0, 400)
        : 'Xem lại kiến thức trọng tâm để nắm vững câu hỏi này.';

    if (
      questionText.length < 5 ||
      cleanedOpts.length !== 4 ||
      cleanedOpts.some((o) => o.length === 0) ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex > 3
    ) {
      continue;
    }

    const norm = normalizeQuestionText(questionText);
    if (existingSet.has(norm)) {
      skippedDuplicates += 1;
      continue;
    }
    existingSet.add(norm);

    uniqueQuestions.push({
      questionText,
      options: [cleanedOpts[0], cleanedOpts[1], cleanedOpts[2], cleanedOpts[3]],
      correctIndex,
      explanation,
    });
  }

  if (uniqueQuestions.length === 0) {
    throw new Error('Các câu hỏi vừa sinh bị trùng với ngân hàng câu hỏi hiện tại. Vui lòng đổi chủ đề cụ thể hơn.');
  }

  return {
    questions: uniqueQuestions,
    skippedDuplicates,
    model: TUTOR_MODEL,
  };
}
