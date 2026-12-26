import { useState, type FormEvent, type MouseEvent } from 'react';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  Clapperboard,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MailCheck,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
  Briefcase,
} from 'lucide-react';
import { ContactView } from './ContactView';
import { LanguageSwitcher } from './LanguageSwitcher';
import {
  ANIME_LIBRARY_BANNER,
  ANIME_SCHOLAR_AVATAR,
  PharaonicBackdrop,
} from './PharaonicBackdrop';
import { PointerSpotlight } from './PointerSpotlight';
import { PWAInstallButton } from './PWAInstallButton';
import { useLanguage } from '../lib/i18n';

type AuthMode = 'login' | 'register' | 'reset';

export interface EmailRegisterPayload {
  fullName: string;
  email: string;
  password: string;
  specialty: string;
}

interface AuthGatewayProps {
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailRegister: (payload: EmailRegisterPayload) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  pendingVerificationEmail: string | null;
  onResendVerification: () => Promise<void>;
  onCheckVerification: () => Promise<void>;
  onSignOutPending: () => Promise<void>;
  authError: string | null;
  isDark: boolean;
  onToggleTheme: () => void;
}

function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: 'bg-slate-200 dark:bg-slate-700' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { score: 1, label: 'ضعيفة', color: 'bg-red-500' };
  if (score === 2) return { score: 2, label: 'متوسطة', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'جيدة', color: 'bg-teal-500' };
  return { score: 4, label: 'قوية جداً', color: 'bg-emerald-500' };
}

export function formatArabicAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string } | null)?.code || raw;
  if (code.includes('auth/operation-not-allowed')) {
    return 'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل حالياً في إعدادات Firebase Authentication. فعّل خيار Email/Password من لوحة Firebase أو سجّل الدخول بحساب جوجل.';
  }
  if (code.includes('auth/email-already-in-use')) {
    return 'هذا البريد الإلكتروني مسجل بالفعل. جرّب تسجيل الدخول أو استعادة كلمة المرور.';
  }
  if (code.includes('auth/invalid-email')) {
    return 'صيغة البريد الإلكتروني غير صحيحة. يرجى التأكد من كتابته بشكل سليم.';
  }
  if (code.includes('auth/weak-password')) {
    return 'كلمة المرور ضعيفة جداً. يُرجى استخدام 6 أحرف على الأقل (ويُفضّل 8 مع أرقام ورموز).';
  }
  if (
    code.includes('auth/invalid-credential') ||
    code.includes('auth/wrong-password') ||
    code.includes('auth/user-not-found')
  ) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (code.includes('auth/too-many-requests')) {
    return 'تم إيقاف المحاولات مؤقتاً بسبب كثرتها. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.';
  }
  if (code.includes('auth/popup-closed-by-user')) {
    return 'تم إغلاق نافذة تسجيل الدخول بحساب جوجل قبل إتمام العملية.';
  }
  if (code.includes('auth/network-request-failed')) {
    return 'تعذر الاتصال بالشبكة. يرجى التحقق من اتصال الإنترنت والمحاولة مجدداً.';
  }
  if (code.includes('auth/account-exists-with-different-credential')) {
    return 'يوجد حساب بهذا البريد مسجل بطريقة دخول أخرى (مثل جوجل). يرجى استخدامه للدخول.';
  }
  return raw || 'تعذر إتمام عملية المصادقة. يرجى المحاولة مجدداً.';
}

export function AuthGateway({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailRegister,
  onPasswordReset,
  pendingVerificationEmail,
  onResendVerification,
  onCheckVerification,
  onSignOutPending,
  authError,
  isDark,
  onToggleTheme,
}: AuthGatewayProps) {
  const { dir, t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Shared & Registration form state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const strength = getPasswordStrength(password);
  const displayError = localError || authError;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setInfoMsg(null);
  };

  const handleGoogleClick = async () => {
    setLocalError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setLocalError(formatArabicAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setLocalError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await onPasswordReset(trimmedEmail);
        setInfoMsg('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني إن كان مسجلاً.');
      } catch (err) {
        setLocalError(formatArabicAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'login') {
      if (password.length < 6) {
        setLocalError('يرجى إدخال كلمة المرور (6 أحرف على الأقل).');
        return;
      }
      setBusy(true);
      try {
        await onEmailSignIn(trimmedEmail, password);
      } catch (err) {
        setLocalError(formatArabicAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    // Registration validation
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setLocalError('يرجى كتابة الاسم الكامل (حرفين على الأقل).');
      return;
    }
    if (password.length < 8) {
      setLocalError('لأمان حسابك، يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setBusy(true);
    try {
      await onEmailRegister({
        fullName: trimmedName,
        email: trimmedEmail,
        password,
        specialty: specialty.trim(),
      });
      setPassword('');
      setConfirmPassword('');
      setInfoMsg('تم إنشاء الحساب وإرسال رابط التفعيل إلى بريدك الإلكتروني.');
    } catch (err) {
      setLocalError(formatArabicAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setLocalError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await onResendVerification();
      setInfoMsg('تمت إعادة إرسال رابط التفعيل إلى بريدك الإلكتروني بنجاح.');
    } catch (err) {
      setLocalError(formatArabicAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheck = async () => {
    setLocalError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await onCheckVerification();
    } catch (err) {
      setLocalError(formatArabicAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCardMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <div dir={dir} className="min-h-screen relative text-slate-900 dark:text-slate-100 flex flex-col">
      <PharaonicBackdrop isDark={isDark} />
      <PointerSpotlight isDark={isDark} />

      {/* Clean Top Bar */}
      <header className="w-full border-b hr-glass-strong sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-amber-50 whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span>{t('brandName')}</span>
            <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-teal-700 text-white dark:bg-amber-500 dark:text-slate-950">
              AI
            </span>
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-700 dark:text-slate-200">
            <a
              href="#features"
              className="hover:text-teal-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              {t('navFeatures')}
            </a>
            <a
              href="#studio-feature"
              className="hover:text-teal-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              {t('navStudio')}
            </a>
            <a
              href="#security"
              className="hover:text-teal-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              {t('navSecurity')}
            </a>
            <a
              href="#contact"
              className="hover:text-teal-700 dark:hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              {t('navContact')}
            </a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <LanguageSwitcher />
            <button
              type="button"
              onClick={onToggleTheme}
              title={isDark ? t('lightMode') : t('darkMode')}
              aria-label={isDark ? t('lightMode') : t('darkMode')}
              className="hr-interactive-btn p-2 rounded-lg border hr-glass text-slate-800 dark:text-amber-300 hover:border-amber-500/50 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleGoogleClick()}
              disabled={busy}
              className="hr-interactive-btn px-3.5 py-2 text-xs sm:text-sm font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('googleSignInBtn')}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Hero */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch animate-fade-slide-in">
          <div
            onMouseMove={handleCardMove}
            className="hr-interactive-card lg:col-span-6 flex flex-col justify-between hr-glass-strong border rounded-2xl p-6 sm:p-8 shadow-lg"
          >
            <div className="relative z-10">
              <p className="text-xs sm:text-sm font-semibold text-amber-800 dark:text-amber-300 mb-2">
                {t('heroEyebrow')}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight mb-2">
                {t('heroTitle')}
              </h1>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed mb-5">
                {t('heroDesc')}
              </p>

              {/* Email Verification Waiting Screen */}
              {pendingVerificationEmail ? (
                <div className="space-y-4 p-5 rounded-xl bg-amber-50/85 dark:bg-slate-900/80 border border-amber-300/60 dark:border-amber-500/30">
                  <div className="flex items-start gap-3">
                    <MailCheck className="w-6 h-6 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        فعّل بريدك الإلكتروني للدخول الآمن
                      </h2>
                      <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                        تم إرسال رابط تفعيل إلى{' '}
                        <span className="font-mono font-bold text-teal-800 dark:text-amber-300 break-all">
                          {pendingVerificationEmail}
                        </span>
                        . افتح رسالة التحقق (وتفقد البريد غير المرغوب فيه Spam إن لزم) ثم اضغط زر التحقق أدناه.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCheck()}
                      disabled={busy}
                      className="hr-interactive-btn flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {busy ? 'جارٍ التحقق...' : 'تم التفعيل — دخول الآن'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleResend()}
                      disabled={busy}
                      className="hr-interactive-btn inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold border hr-glass rounded-lg text-slate-800 dark:text-slate-100 hover:border-amber-500/50 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      إعادة الإرسال
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onSignOutPending()}
                    className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-amber-300 underline underline-offset-2 cursor-pointer"
                  >
                    العودة واستخدام حساب آخر
                  </button>
                </div>
              ) : (
                <>
                  {/* Mode Tabs */}
                  <div
                    role="tablist"
                    aria-label="طريقة المصادقة"
                    className="grid grid-cols-2 p-1 rounded-xl bg-slate-900/5 dark:bg-slate-950/60 border border-amber-800/10 dark:border-amber-300/15 mb-4"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'login'}
                      onClick={() => switchMode('login')}
                      className={`py-2 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer ${
                        mode === 'login'
                          ? 'bg-teal-700 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t('emailTabLogin')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mode === 'register'}
                      onClick={() => switchMode('register')}
                      className={`py-2 text-xs sm:text-sm font-bold rounded-lg transition-all cursor-pointer ${
                        mode === 'register'
                          ? 'bg-teal-700 text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {t('emailTabRegister')}
                    </button>
                  </div>

                  {/* Email/Password Form */}
                  <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-3">
                    {mode === 'register' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="hr-auth-name"
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                          >
                            الاسم الكامل *
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="hr-auth-name"
                              type="text"
                              required
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="مثال: أحمد علي"
                              className="w-full pr-9 pl-3 py-2 text-sm rounded-lg bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="hr-auth-specialty"
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                          >
                            التخصص / المسمى (اختياري)
                          </label>
                          <div className="relative">
                            <Briefcase className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="hr-auth-specialty"
                              type="text"
                              value={specialty}
                              onChange={(e) => setSpecialty(e.target.value)}
                              placeholder="مثال: هندسة برمجيات"
                              className="w-full pr-9 pl-3 py-2 text-sm rounded-lg bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="hr-auth-email"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        البريد الإلكتروني *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="hr-auth-email"
                          type="email"
                          required
                          autoComplete="email"
                          dir="ltr"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full pr-9 pl-3 py-2 text-sm text-left rounded-lg bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {mode !== 'reset' && (
                      <div className={mode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                        <div>
                          <label
                            htmlFor="hr-auth-password"
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                          >
                            كلمة المرور *
                          </label>
                          <div className="relative">
                            <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="hr-auth-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                              dir="ltr"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder={mode === 'register' ? '8 أحرف على الأقل' : '••••••••'}
                              className="w-full pr-9 pl-9 py-2 text-sm text-left rounded-lg bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {showPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        {mode === 'register' && (
                          <div>
                            <label
                              htmlFor="hr-auth-confirm"
                              className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                            >
                              تأكيد كلمة المرور *
                            </label>
                            <div className="relative">
                              <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                id="hr-auth-confirm"
                                type={showConfirm ? 'text' : 'password'}
                                required
                                autoComplete="new-password"
                                dir="ltr"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="أعد كتابة كلمة المرور"
                                className="w-full pr-9 pl-9 py-2 text-sm text-left rounded-lg bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => setShowConfirm((v) => !v)}
                                aria-label={showConfirm ? 'إخفاء التأكيد' : 'إظهار التأكيد'}
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {showConfirm ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Password strength bar during registration */}
                    {mode === 'register' && password.length > 0 && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <div className="flex-1 grid grid-cols-4 gap-1 h-1.5">
                          {[1, 2, 3, 4].map((step) => (
                            <span
                              key={step}
                              className={`rounded-full transition-colors ${
                                strength.score >= step
                                  ? strength.color
                                  : 'bg-slate-200 dark:bg-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                          قوة الكلمة: {strength.label}
                        </span>
                      </div>
                    )}

                    {mode === 'login' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs font-medium text-teal-700 dark:text-amber-300 hover:underline cursor-pointer"
                        >
                          نسيت كلمة المرور؟
                        </button>
                      </div>
                    )}

                    {mode === 'reset' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => switchMode('login')}
                          className="text-xs font-medium text-teal-700 dark:text-amber-300 hover:underline cursor-pointer"
                        >
                          العودة إلى تسجيل الدخول
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="hr-interactive-btn w-full py-2.5 px-4 text-sm font-bold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-xl disabled:opacity-60 cursor-pointer shadow-md"
                    >
                      {busy
                        ? '...'
                        : mode === 'login'
                          ? t('emailLoginBtn')
                          : mode === 'register'
                            ? t('emailRegisterBtn')
                            : t('emailResetBtn')}
                    </button>
                  </form>

                  {/* Divider */}
                  <div className="flex items-center gap-3 my-4">
                    <span className="h-px flex-1 bg-slate-300/70 dark:bg-slate-700" />
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('orDivider')}</span>
                    <span className="h-px flex-1 bg-slate-300/70 dark:bg-slate-700" />
                  </div>

                  {/* Google Sign-In */}
                  <button
                    type="button"
                    onClick={() => void handleGoogleClick()}
                    disabled={busy}
                    className="hr-interactive-btn w-full flex items-center justify-center gap-3 px-5 py-3 bg-[#0c1a32] dark:bg-slate-900/90 border border-slate-700 text-white text-sm font-bold rounded-xl hover:bg-[#152a4f] dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer shadow-md"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.3-.2-2H12z"
                      />
                    </svg>
                    <span>{t('googleContinueBtn')}</span>
                  </button>
                </>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="mt-3 p-3 text-xs sm:text-sm text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-950/70 border border-teal-200 dark:border-teal-800 rounded-lg"
                >
                  {infoMsg}
                </div>
              )}

              {displayError && (
                <div
                  role="alert"
                  className="mt-3 p-3 text-xs sm:text-sm text-red-800 dark:text-red-300 bg-red-50/95 dark:bg-red-950/70 border border-red-200 dark:border-red-900 rounded-lg"
                >
                  {displayError}
                </div>
              )}
            </div>

            <div className="relative z-10 mt-4 pt-3 border-t border-amber-800/15 dark:border-amber-300/15 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-amber-300 shrink-0" />
              <span>تفعيل إجباري للبريد · عزل تام للبيانات · جميع مفاتيح الذكاء الاصطناعي محمية على الخادم</span>
            </div>
          </div>

          <div
            onMouseMove={handleCardMove}
            className="hr-interactive-card lg:col-span-6 relative rounded-2xl overflow-hidden border border-amber-300/35 dark:border-amber-400/25 bg-[#071022] min-h-[380px] shadow-xl"
          >
            <img
              src={ANIME_LIBRARY_BANNER}
              alt="قاعة مكتبة مصرية بأسلوب الأنمي تطل على أهرامات الجيزة"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover animate-kenburns"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#071022]/92 via-[#071022]/30 to-transparent flex flex-col justify-between p-7 lg:p-8 z-10">
              <div className="flex justify-end">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-amber-300/80 shadow-lg bg-[#0b1830] animate-float-gentle">
                  <img
                    src={ANIME_SCHOLAR_AVATAR}
                    alt="المساعد الذكي لمنصة صَرْح AI"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>
              <div>
                <p className="text-sm text-amber-300 font-medium mb-1">
                  الحضارة المصرية · العلم والهندسة والذكاء الاصطناعي
                </p>
                <p className="font-display text-xl font-bold text-white leading-snug max-w-md mb-3">
                  ارفع ملفاتك، تحدّث مع مساعد المنصة الذكي، وأنشئ رسوماً ومقاطع فيديو متحركة في مكان واحد.
                </p>
                <div className="flex flex-wrap gap-2 text-xs text-amber-100/90">
                  <span className="px-2.5 py-1 rounded-md bg-black/40 border border-amber-300/30">
                    شرح PDF مقسم لخانات
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-black/40 border border-teal-300/30">
                    شات بوت عام للمنصة
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-black/40 border border-amber-300/30">
                    استوديو صور وفيديو
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section id="features" className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div
            onMouseMove={handleCardMove}
            className="hr-interactive-card hr-glass border rounded-2xl p-6"
          >
            <div className="relative z-10">
              <BookOpen className="w-5 h-5 text-teal-700 dark:text-teal-300 mb-3" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1.5">
                رفع متعدد وخانات منظمة
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                ارفع أكثر من ملف PDF معاً ووزعها على خانات وتصنيفات مخصصة مع شرح تلقائي لكل فصل.
              </p>
            </div>
          </div>

          <div
            id="studio-feature"
            onMouseMove={handleCardMove}
            className="hr-interactive-card hr-glass border rounded-2xl p-6"
          >
            <div className="relative z-10">
              <Bot className="w-5 h-5 text-amber-700 dark:text-amber-300 mb-3" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1.5">
                مساعد المنصة الذكي
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                تواصل مع شات بوت متكامل يساعدك في الدراسة والهندسة واستخدام كل أدوات المنصة.
              </p>
            </div>
          </div>

          <div
            onMouseMove={handleCardMove}
            className="hr-interactive-card hr-glass border rounded-2xl p-6"
          >
            <div className="relative z-10">
              <Clapperboard className="w-5 h-5 text-teal-700 dark:text-teal-300 mb-3" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1.5">
                استوديو الصور والفيديو
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                صمّم رسوماً وتصاميم SVG/PNG وأنشئ سيناريوهات فيديو متحركة قابلة للتحميل بصيغة WebM.
              </p>
            </div>
          </div>

          <div
            id="security"
            onMouseMove={handleCardMove}
            className="hr-interactive-card hr-glass border rounded-2xl p-6"
          >
            <div className="relative z-10">
              <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-amber-300 mb-3" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1.5">
                حماية وعزل كامل للبيانات
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                دخول آمن عبر جوجل أو البريد الإلكتروني المفعّل مع عزل كامل بين حسابات المستخدمين.
              </p>
            </div>
          </div>
        </section>
        <section id="contact" className="mt-12">
          <ContactView compact />
        </section>
      </main>

      <footer className="border-t hr-glass-strong mt-8">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span>{t('footerCopy')}</span>
          <span>{t('footerTag')}</span>
        </div>
      </footer>
    </div>
  );
}
