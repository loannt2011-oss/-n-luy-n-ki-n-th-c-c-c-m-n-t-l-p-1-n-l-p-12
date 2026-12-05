import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Bot,
  Code2,
  Cpu,
  GraduationCap,
  HelpCircle,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { ApiError, askAiTutor } from '../lib/api';
import type { AiTutorMessage, AiTutorMode } from '../types';
import { EDU_GRADES, EDU_SUBJECTS } from './LearningArena';

interface AiTutorStudioProps {
  initialContext?: {
    subject?: string;
    gradeLevel?: string;
    prompt?: string;
    mode?: AiTutorMode;
    nonce?: number;
  } | null;
}

const TUTOR_MODES: Array<{
  mode: AiTutorMode;
  label: string;
  desc: string;
}> = [
  {
    mode: 'EXPLAIN',
    label: 'Gia sư 1-kèm-1',
    desc: 'Giải thích bản chất từng bước mọi môn học',
  },
  {
    mode: 'CODING_LAB',
    label: 'Lab Coding & Gỡ lỗi',
    desc: 'Học Python, JavaScript, HTML/CSS, Scratch & sửa lỗi mã',
  },
  {
    mode: 'ROBOTICS_GUIDE',
    label: 'Xưởng Robotics & IoT',
    desc: 'Thiết kế mạch Arduino/ESP32, cảm biến & điều khiển robot',
  },
  {
    mode: 'QUIZ_COACH',
    label: 'Luyện đề cùng AI',
    desc: 'Đặt câu hỏi kiểm tra nhanh và chấm đáp án từng câu',
  },
];

const QUICK_PROMPTS: Record<AiTutorMode, string[]> = {
  EXPLAIN: [
    'Giải thích giúp mình định lý Vi-ét và cách nhẩm nghiệm nhanh bằng ví dụ dễ hiểu.',
    'Phân biệt các biện pháp tu từ Ẩn dụ và Hoán dụ kèm câu thơ minh họa.',
    'Hướng dẫn cách dùng thì Hiện tại hoàn thành và Quá khứ đơn trong Tiếng Anh.',
  ],
  CODING_LAB: [
    'Hướng dẫn từng bước viết chương trình Python kiểm tra số nguyên tố.',
    'Giải thích sự khác nhau giữa vòng lặp for và while bằng ví dụ thực tế.',
    'Kiểm tra giúp mình đoạn mã đính kèm xem lỗi logic ở đâu và cách tối ưu.',
  ],
  ROBOTICS_GUIDE: [
    'Hướng dẫn sơ đồ nối chân cảm biến siêu âm HC-SR04 với Arduino Uno để robot tránh vật cản.',
    'Giải thích cách dùng mạch cầu H L298N để đảo chiều hai động cơ DC cho xe tự hành.',
    'Cách điều khiển góc quay động cơ Servo SG90 bằng tín hiệu PWM.',
  ],
  QUIZ_COACH: [
    'Cho mình 1 câu hỏi trắc nghiệm về Coding & Lập trình phù hợp khối lớp đã chọn.',
    'Kiểm tra kiến thức Robotics & cảm biến bằng một câu hỏi tình huống thực tế.',
    'Đặt 1 câu hỏi luyện thi Toán hoặc Tiếng Anh để mình tự trả lời trước khi xem đáp án.',
  ],
};

function renderFormattedMessage(content: string) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('```') && seg.endsWith('```')) {
      const inner = seg.slice(3, -3).replace(/^\w+\n/, '').trim();
      return (
        <pre
          key={idx}
          className="my-2.5 p-3.5 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800"
        >
          <code>{inner}</code>
        </pre>
      );
    }

    return (
      <div key={idx} className="whitespace-pre-wrap leading-relaxed">
        {seg}
      </div>
    );
  });
}

export default function AiTutorStudio({ initialContext }: AiTutorStudioProps) {
  const [mode, setMode] = useState<AiTutorMode>('CODING_LAB');
  const [subject, setSubject] = useState<string>('Coding & Lập trình');
  const [gradeLevel, setGradeLevel] = useState<string>('Tất cả các lớp');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [inputPrompt, setInputPrompt] = useState('');
  const [messages, setMessages] = useState<AiTutorMessage[]>([
    {
      role: 'assistant',
      content:
        'Xin chào! Mình là Gia sư AI của TriThức Quest. Bạn có thể chọn môn học (Coding & Lập trình, Robotics & IoT, Trí tuệ nhân tạo hoặc bất kỳ môn phổ thông nào) cùng khối lớp từ Lớp 1 đến Lớp 12 để bắt đầu học 1-kèm-1 ngay bây giờ.',
    },
  ]);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!initialContext) return;
    if (initialContext.subject) setSubject(initialContext.subject);
    if (initialContext.gradeLevel) setGradeLevel(initialContext.gradeLevel);
    if (initialContext.mode) setMode(initialContext.mode);
    if (initialContext.prompt) setInputPrompt(initialContext.prompt);
  }, [initialContext]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, sending]);

  const starters = useMemo(() => QUICK_PROMPTS[mode], [mode]);

  async function sendMessageText(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    const nextUserMsg: AiTutorMessage = { role: 'user', content: trimmed };
    const nextConversation = [...messages, nextUserMsg];
    setMessages(nextConversation);
    setInputPrompt('');
    setSending(true);

    try {
      const res = await askAiTutor({
        subject,
        gradeLevel: gradeLevel === 'Tất cả các lớp' ? 'ALL' : gradeLevel,
        mode,
        messages: nextConversation.filter((m, idx) => !(idx === 0 && m.role === 'assistant')),
        codeSnippet:
          mode === 'CODING_LAB' || mode === 'ROBOTICS_GUIDE' ? codeSnippet.trim() || undefined : undefined,
      });

      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Không thể kết nối Gia sư AI. Vui lòng thử lại.');
      }
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendMessageText(inputPrompt);
  }

  function handleResetChat() {
    setErrorMsg(null);
    setMessages([
      {
        role: 'assistant',
        content: `Đã mở phiên học mới cho môn ${subject} (${gradeLevel}). Bạn muốn tìm hiểu phần kiến thức, bài tập hay dự án Coding/Robotics nào hôm nay?`,
      },
    ]);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700 tracking-wide">
            Phòng Học Cá Nhân Hóa · Học Cùng Gia Sư AI TriThức Quest
          </p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
            Học Coding, Robotics, Lập trình & mọi môn học với Gia sư AI
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Hỏi đáp từng bước theo trình độ tự chọn từ Lớp 1 đến Lớp 12, gửi đoạn mã Python/JavaScript/Arduino để AI gỡ lỗi hoặc luyện đề tương tác ngay tại chỗ.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetChat}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Phiên học mới
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Settings & Quick Prompts Rail */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Chế độ đồng hành của Gia sư AI</p>
            <div className="grid grid-cols-1 gap-2">
              {TUTOR_MODES.map((item) => {
                const isSelected = mode === item.mode;
                return (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => setMode(item.mode)}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50 border-blue-600 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {item.mode === 'EXPLAIN' && <GraduationCap className="w-4 h-4 text-blue-700 shrink-0" />}
                      {item.mode === 'CODING_LAB' && <Code2 className="w-4 h-4 text-blue-700 shrink-0" />}
                      {item.mode === 'ROBOTICS_GUIDE' && <Cpu className="w-4 h-4 text-blue-700 shrink-0" />}
                      {item.mode === 'QUIZ_COACH' && <HelpCircle className="w-4 h-4 text-blue-700 shrink-0" />}
                      <span className="text-xs font-bold">{item.label}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 leading-snug">{item.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3.5 pt-4 border-t border-slate-200">
            <div>
              <label htmlFor="tutorSubject" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Môn học / Chủ đề
              </label>
              <select
                id="tutorSubject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {EDU_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="tutorGrade" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Khối lớp tự chọn (Lớp 1 – Lớp 12)
              </label>
              <select
                id="tutorGrade"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                <option value="Tất cả các lớp">Tất cả các lớp</option>
                {EDU_GRADES.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(mode === 'CODING_LAB' || mode === 'ROBOTICS_GUIDE') && (
            <div className="pt-4 border-t border-slate-200 space-y-1.5">
              <label htmlFor="tutorCodeSnippet" className="block text-xs font-semibold text-slate-700">
                Đoạn mã / Sơ đồ đính kèm (tùy chọn)
              </label>
              <textarea
                id="tutorCodeSnippet"
                rows={4}
                maxLength={4000}
                value={codeSnippet}
                onChange={(e) => setCodeSnippet(e.target.value)}
                placeholder={
                  mode === 'CODING_LAB'
                    ? 'Dán code Python, JavaScript hoặc HTML để Gia sư kiểm tra lỗi...'
                    : 'Dán code Arduino C++ hoặc mô tả sơ đồ chân cảm biến...'
                }
                className="w-full p-2.5 font-mono text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 focus:bg-white"
              />
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 space-y-2">
            <p className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-700" />
              Gợi ý câu hỏi nhanh
            </p>
            <div className="space-y-1.5">
              {starters.map((promptText, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessageText(promptText)}
                  className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:border-blue-400 hover:bg-blue-50/60 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Interactive Tutor Conversation Canvas */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl flex flex-col min-h-[560px] max-h-[680px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-slate-900 truncate">
                  Gia sư AI · {subject}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {gradeLevel} · {TUTOR_MODES.find((m) => m.mode === mode)?.label}
                </p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              return (
                <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${
                      isUser
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-900'
                    }`}
                  >
                    {isUser ? (
                      <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                    ) : (
                      renderFormattedMessage(msg.content)
                    )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-medium text-slate-600">
                  Gia sư AI đang phân tích và soạn hướng dẫn từng bước...
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-2.5 text-xs text-red-800"
              >
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          <form onSubmit={handleFormSubmit} className="p-4 border-t border-slate-200 bg-slate-50/70 rounded-b-2xl">
            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                required
                maxLength={2000}
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessageText(inputPrompt);
                  }
                }}
                placeholder="Nhập câu hỏi về Coding, Robotics, Lập trình hoặc bài tập môn học (Enter để gửi)..."
                className="flex-1 min-h-[46px] max-h-32 px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-700 resize-y"
              />
              <button
                type="submit"
                disabled={sending || !inputPrompt.trim()}
                className="min-h-[46px] px-4 py-2.5 inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-blue-700 rounded-xl hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                Hỏi Gia sư
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
