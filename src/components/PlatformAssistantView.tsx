import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Bot,
  Check,
  Clapperboard,
  Copy,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { callPlatformAssistantApi } from '../lib/apiClient';
import { useLanguage } from '../lib/i18n';
import { MarkdownView } from './MarkdownView';
import { ANIME_SCHOLAR_AVATAR } from './PharaonicBackdrop';

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtMs: number;
}

interface PlatformAssistantViewProps {
  userUid: string;
  userName: string;
  librarySummary: string;
  onOpenMediaStudio: () => void;
}

const STARTER_PROMPTS = [
  'كيف أنظم كتبي وملفات PDF في خانات احترافية وأحقق أقصى استفادة من المنصة؟',
  'اعمل لي خطة مذاكرة أسبوعية مرنة لمواد الهندسة باستخدام مؤقت التركيز.',
  'اكتب لي فكرة وسكريبت قصير لفيديو تعليمي بأسلوب أنمي الحضارة المصرية.',
  'اشرح لي الفرق بين الواجهات البرمجية REST و GraphQL بأسلوب مبسط مع أمثلة.',
];

function readStoredHistory(uid: string): AssistantChatMessage[] {
  try {
    const raw = localStorage.getItem(`hr_lib_assistant::${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is AssistantChatMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof (m as AssistantChatMessage).id === 'string' &&
          ((m as AssistantChatMessage).role === 'user' ||
            (m as AssistantChatMessage).role === 'assistant') &&
          typeof (m as AssistantChatMessage).content === 'string',
      )
      .slice(-50);
  } catch {
    return [];
  }
}

export function PlatformAssistantView({
  userUid,
  userName,
  librarySummary,
  onOpenMediaStudio,
}: PlatformAssistantViewProps) {
  const { nativeName, t } = useLanguage();
  const [messages, setMessages] = useState<AssistantChatMessage[]>(() =>
    readStoredHistory(userUid),
  );
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages(readStoredHistory(userUid));
  }, [userUid]);

  useEffect(() => {
    try {
      localStorage.setItem(`hr_lib_assistant::${userUid}`, JSON.stringify(messages.slice(-50)));
    } catch {
      // ignore quota errors
    }
  }, [messages, userUid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, busy]);

  const sendMessage = async (textOverride?: string) => {
    const question = (textOverride ?? input).trim();
    if (!question || busy) return;
    setError(null);
    if (!textOverride) setInput('');

    const userMsg: AssistantChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: question,
      createdAtMs: Date.now(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setBusy(true);

    try {
      const answer = await callPlatformAssistantApi({
        question,
        librarySummary,
        history: messages.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        preferredLanguage: nativeName,
      });
      const assistantMsg: AssistantChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: answer,
        createdAtMs: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بالمساعد الذكي.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleClear = () => {
    setMessages([]);
    setError(null);
    try {
      localStorage.removeItem(`hr_lib_assistant::${userUid}`);
    } catch {
      // ignore
    }
  };

  return (
    <div className="animate-fade-slide-in flex flex-col gap-4 h-[calc(100vh-8rem)] min-h-[540px]">
      {/* Header Banner */}
      <div className="hr-glass-strong border rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-amber-300/80 shadow-md shrink-0 bg-[#0b1830]">
            <img
              src={ANIME_SCHOLAR_AVATAR}
              alt="مساعد المنصة الذكي"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-teal-700 dark:text-amber-300 shrink-0" />
              <span className="truncate">{t('assistantHeader')}</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              {t('assistantSub')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMediaStudio}
            className="hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg cursor-pointer"
          >
            <Clapperboard className="w-3.5 h-3.5" />
            <span>{t('sidebarStudio')}</span>
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              title={t('assistantClear')}
              aria-label={t('assistantClear')}
              className="hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium hr-glass border rounded-lg text-slate-700 dark:text-slate-200 hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('assistantClear')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Chat Messages Area */}
      <div className="flex-1 min-h-0 hr-glass-strong border rounded-2xl flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-4 sm:py-8 text-center space-y-6">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-400/30">
                  <Sparkles className="w-3.5 h-3.5" />
                  مرحباً {userName.split(' ')[0]}، كيف أساعدك اليوم؟
                </span>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  اسألني في أي موضوع هندسي أو علمي، اطلب خطة مذاكرة، استفسر عن ميزات المكتبة، أو دعني أكتب لك أوامر وسيناريوهات جاهزة للصور والفيديو.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-start">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => void sendMessage(item)}
                    className="hr-interactive-btn p-3.5 rounded-xl hr-glass border text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:border-teal-600/60 dark:hover:border-amber-400/50 transition-colors cursor-pointer leading-relaxed"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                    msg.role === 'user'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white/90 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 border border-amber-800/15 dark:border-amber-300/15'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <>
                      <MarkdownView content={msg.content} />
                      <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>مساعد المنصة الذكي</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 hover:text-teal-700 dark:hover:text-amber-300 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3" />
                              تم النسخ
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              نسخ الرد
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))
          )}

          {busy && (
            <div className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl px-4 py-3 bg-white/85 dark:bg-slate-900/85 border border-amber-800/15 dark:border-amber-300/15 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500 animate-spin" />
                <span>جارٍ صياغة الإجابة بدقة...</span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-900 text-xs sm:text-sm text-red-800 dark:text-red-300"
            >
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-amber-800/15 dark:border-amber-300/15 p-3 sm:p-4 bg-white/60 dark:bg-slate-950/50 flex items-end gap-2.5"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder={t('assistantPlaceholder')}
            className="flex-1 resize-none rounded-xl px-3.5 py-2.5 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="hr-interactive-btn h-11 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{t('assistantSend')}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
