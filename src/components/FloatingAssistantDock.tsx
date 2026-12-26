import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bot,
  Clapperboard,
  Mail,
  Maximize2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { callPlatformAssistantApi } from '../lib/apiClient';
import { useLanguage } from '../lib/i18n';
import { MarkdownView } from './MarkdownView';
import { ANIME_SCHOLAR_AVATAR } from './PharaonicBackdrop';

interface QuickMsg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface FloatingAssistantDockProps {
  librarySummary: string;
  onExpandFullChat: () => void;
  onOpenStudio: () => void;
  onOpenContact: () => void;
}

export function FloatingAssistantDock({
  librarySummary,
  onExpandFullChat,
  onOpenStudio,
  onOpenContact,
}: FloatingAssistantDockProps) {
  const { dir, nativeName, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<QuickMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'أهلاً بك في **صَرْح AI**! اسألني أي شيء في الدراسة، الهندسة، البرمجة، أو أساعدك في إنشاء صور وفيديو.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [open, messages.length, busy]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    setInput('');
    const userMsg: QuickMsg = { id: `u_${Date.now()}`, role: 'user', content: q };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);
    try {
      const answer = await callPlatformAssistantApi({
        question: q,
        librarySummary,
        history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        preferredLanguage: nativeName,
      });
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', content: answer },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'تعذر الاتصال بالمساعد حالياً.',
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`fixed bottom-5 ${
        dir === 'rtl' ? 'left-5 items-start' : 'right-5 items-end'
      } z-40 flex flex-col gap-3`}
    >
      {open && (
        <div
          role="dialog"
          aria-label={t('assistantHeader')}
          className="w-[min(92vw,370px)] h-[460px] hr-glass-strong border border-amber-400/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-fade-slide-in"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-amber-800/15 dark:border-amber-300/15 flex items-center justify-between gap-2 bg-[#0c1a32]/90 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-amber-300/80 shrink-0">
                <img
                  src={ANIME_SCHOLAR_AVATAR}
                  alt={t('assistantHeader')}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display text-xs font-extrabold truncate">{t('assistantHeader')}</p>
                <p className="text-[10px] text-amber-300 truncate">{t('bannerChatbotBtn')}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onExpandFullChat();
                }}
                title="فتح في شاشة كاملة"
                aria-label="فتح في شاشة كاملة"
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="إغلاق"
                aria-label="إغلاق المحادثة السريعة"
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Jump Strip */}
          <div className="px-3 py-1.5 border-b border-amber-800/10 dark:border-amber-300/10 bg-white/50 dark:bg-slate-950/40 flex items-center gap-1.5 overflow-x-auto text-[11px]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenStudio();
              }}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-900 dark:text-amber-300 font-semibold hover:bg-amber-500/25 cursor-pointer"
            >
              <Clapperboard className="w-3 h-3" />
              صور وفيديو
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenContact();
              }}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-600/15 text-teal-900 dark:text-teal-300 font-semibold hover:bg-teal-600/25 cursor-pointer"
            >
              <Mail className="w-3 h-3" />
              تواصل Gmail
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2 leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-teal-700 text-white'
                      : 'bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  ) : (
                    <MarkdownView content={m.content} />
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-end">
                <div className="rounded-xl px-3 py-2 bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-spin" />
                  جارٍ الرد...
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => void handleSend(e)}
            className="p-2.5 border-t border-amber-800/15 dark:border-amber-300/15 bg-white/70 dark:bg-slate-950/60 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل مساعد صَرْح..."
              className="flex-1 px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="إرسال"
              className="p-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'إغلاق الشات بوت' : 'فتح الشات بوت الذكي'}
        title="تحدّث مع مساعد صَرْح الذكي"
        className="hr-interactive-btn w-14 h-14 rounded-full bg-gradient-to-br from-teal-600 via-teal-700 to-[#0c1a32] border-2 border-amber-300/80 text-white shadow-xl flex items-center justify-center cursor-pointer"
      >
        {open ? <X className="w-6 h-6" /> : <Bot className="w-6 h-6 text-amber-200" />}
      </button>
    </div>
  );
}
