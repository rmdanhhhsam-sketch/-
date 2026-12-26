import { useMemo, useState, type MouseEvent } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  HelpCircle,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';

export const PLATFORM_CONTACT_EMAIL = 'rmdanhhhsam@gmail.com';

interface ContactViewProps {
  defaultName?: string;
  compact?: boolean;
}

const CONTACT_TOPICS = [
  'استفسار عام',
  'دعم فني ومساعدة',
  'اقتراح ميزة جديدة',
  'تعاون وشراكة',
] as const;

const FAQ_ITEMS = [
  {
    q: 'كيف أتواصل مع إدارة منصة صَرْح مباشرة؟',
    a: 'يمكنك استخدام النموذج أعلاه للكتابة وإرسال رسالتك مباشرة عبر Gmail إلى بريدنا الرسمي، أو نسخ البريد الإلكتروني بنقرة واحدة والتواصل في أي وقت.',
  },
  {
    q: 'هل يمكنني التحدث مع شات بوت يساعدني في أي سؤال؟',
    a: 'نعم، يتوفر «مساعد صَرْح الذكي» في القائمة الجانبية ومن خلال زر المحادثة السريع أسفل الشاشة لمساعدتك في الدراسة، الهندسة، البرمجة، وتنظيم ملفاتك.',
  },
  {
    q: 'كيف أنشئ صوراً أو فيديوهات داخل المنصة؟',
    a: 'افتح قسم «استوديو الصور والفيديو» من القائمة الجانبية لتوليد تصاميم وبوسترات SVG/PNG فورية، أو صناعة فيديوهات متحركة وتصديرها بصيغة WebM.',
  },
  {
    q: 'هل ملفاتي وحسابي محميان؟',
    a: 'بالتأكيد. الدخول يتطلب حساب جوجل أو بريداً إلكترونياً مفعّلاً، مع عزل تام بين الحسابات وحماية جميع مفاتيح الذكاء الاصطناعي على الخادم.',
  },
];

export function ContactView({ defaultName = '', compact = false }: ContactViewProps) {
  const { t } = useLanguage();
  const [senderName, setSenderName] = useState(defaultName);
  const [topic, setTopic] = useState<(typeof CONTACT_TOPICS)[number]>('استفسار عام');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const composedSubject = useMemo(() => {
    const clean = subject.trim();
    return clean ? `[صَرْح AI - ${topic}] ${clean}` : `[صَرْح AI] ${topic}`;
  }, [subject, topic]);

  const composedBody = useMemo(() => {
    const lines = [
      `السلام عليكم،`,
      ``,
      `الاسم: ${senderName.trim() || 'زائر منصة صَرْح'}`,
      `نوع الرسالة: ${topic}`,
      ``,
      message.trim() || 'أود التواصل معكم بخصوص منصة صَرْح الذكية.',
      ``,
      `— مرسلة عبر منصة صَرْح AI`,
    ];
    return lines.join('\n');
  }, [message, senderName, topic]);

  const gmailComposeUrl = useMemo(() => {
    const params = new URLSearchParams({
      view: 'cm',
      fs: '1',
      to: PLATFORM_CONTACT_EMAIL,
      su: composedSubject,
      body: composedBody,
    });
    return `https://mail.google.com/mail/?${params.toString()}`;
  }, [composedBody, composedSubject]);

  const mailtoUrl = useMemo(() => {
    const params = new URLSearchParams({
      subject: composedSubject,
      body: composedBody,
    });
    return `mailto:${PLATFORM_CONTACT_EMAIL}?${params.toString()}`;
  }, [composedBody, composedSubject]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(PLATFORM_CONTACT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCardMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <div className={compact ? 'space-y-5' : 'space-y-6 animate-fade-slide-in'}>
      {/* Hero Contact Banner */}
      <div
        onMouseMove={handleCardMove}
        className="hr-interactive-card hr-glass-strong border rounded-2xl p-6 lg:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5"
      >
        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
            <Mail className="w-4 h-4" />
            <span>{t('contactEyebrow')}</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('contactTitle')}
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {t('contactDesc')}
          </p>
        </div>

        <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0 w-full md:w-auto">
          <div className="px-4 py-2.5 rounded-xl bg-white/85 dark:bg-slate-950/80 border border-amber-500/35 flex items-center justify-between gap-3">
            <span
              dir="ltr"
              className="font-mono text-xs sm:text-sm font-semibold text-teal-800 dark:text-amber-300 select-all"
            >
              {PLATFORM_CONTACT_EMAIL}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyEmail()}
              title="نسخ البريد الإلكتروني"
              aria-label="نسخ البريد الإلكتروني"
              className="p-1.5 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
            >
              {copiedEmail ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Contact Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Form Column */}
        <div
          onMouseMove={handleCardMove}
          className="hr-interactive-card lg:col-span-7 hr-glass-strong border rounded-2xl p-6 space-y-4"
        >
          <div className="relative z-10 flex items-center gap-2 pb-3 border-b border-amber-800/15 dark:border-amber-300/15">
            <MessageSquare className="w-5 h-5 text-teal-700 dark:text-amber-300" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t('contactFormTitle')}
            </h3>
          </div>

          <div className="relative z-10 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor={`contact-name-${compact ? 'c' : 'f'}`}
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  اسمك
                </label>
                <input
                  id={`contact-name-${compact ? 'c' : 'f'}`}
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="مثال: أحمد علي"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor={`contact-topic-${compact ? 'c' : 'f'}`}
                  className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  نوع التواصل
                </label>
                <select
                  id={`contact-topic-${compact ? 'c' : 'f'}`}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value as (typeof CONTACT_TOPICS)[number])}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none cursor-pointer"
                >
                  {CONTACT_TOPICS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={`contact-subject-${compact ? 'c' : 'f'}`}
                className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                عنوان الرسالة
              </label>
              <input
                id={`contact-subject-${compact ? 'c' : 'f'}`}
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="ملخص سريع لموضوع رسالتك"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor={`contact-msg-${compact ? 'c' : 'f'}`}
                className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                تفاصيل الرسالة
              </label>
              <textarea
                id={`contact-msg-${compact ? 'c' : 'f'}`}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="اكتب استفسارك أو طلبك بكل وضوح..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none resize-none"
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href={gmailComposeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hr-interactive-btn flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-bold shadow-md"
              >
                <Send className="w-4 h-4" />
                <span>{t('contactGmailBtn')}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </a>

              <a
                href={mailtoUrl}
                className="hr-interactive-btn inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl hr-glass border text-slate-800 dark:text-slate-100 text-sm font-semibold hover:border-amber-500/50"
              >
                <Mail className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                <span>{t('contactMailAppBtn')}</span>
              </a>
            </div>
          </div>
        </div>

        {/* FAQ & Trust Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="hr-glass-strong border rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-300" />
              <span>أسئلة شائعة وسريعة</span>
            </div>

            <div className="divide-y divide-amber-800/10 dark:divide-amber-300/10">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-2.5 first:pt-1 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-2 text-start text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${
                          isOpen ? 'rotate-180 text-teal-600 dark:text-amber-300' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="hr-glass border rounded-2xl p-5 flex items-start gap-3 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
            <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-900 dark:text-white mb-0.5">
                تواصل مباشر وخاص
              </p>
              <p>
                تُفتح رسالتك داخل حسابك في Gmail مباشرة دون حفظ أي نسخة من محتوى رسائلك الخاصة على خوادم خارجية.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
