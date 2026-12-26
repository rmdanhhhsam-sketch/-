import { useState } from 'react';
import { Download, Laptop, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../lib/i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { dir } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Never show when already running as an installed standalone app
  if (isInstalled) return null;

  const isAr = dir === 'rtl';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) setShowGuide(true);
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={isAr ? 'تثبيت صَرْح AI كتطبيق على الهاتف أو اللابتوب' : 'Install SARH AI as an app'}
        aria-label={isAr ? 'تثبيت التطبيق' : 'Install App'}
        className={`hr-interactive-btn inline-flex items-center gap-1.5 rounded-lg border font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
          compact
            ? 'px-2.5 py-2 text-xs hr-glass text-emerald-700 dark:text-emerald-300 border-emerald-600/30 hover:border-emerald-500/60'
            : 'px-3 py-2 text-xs bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-600/50 shadow-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{isAr ? 'تثبيت التطبيق' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            dir={dir}
            onClick={(e) => e.stopPropagation()}
            className="hr-glass-strong border rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-fade-slide-in"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-amber-800/15 dark:border-amber-300/15">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="صَرْح AI"
                  className="w-10 h-10 rounded-xl shadow-md border border-amber-300/30 shrink-0"
                />
                <div className="min-w-0">
                  <h3
                    id="pwa-install-guide-title"
                    className="font-display text-base font-bold text-slate-900 dark:text-white truncate"
                  >
                    {isAr ? 'تثبيت صَرْح AI كتطبيق' : 'Install SARH AI App'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'على الهاتف أو اللابتوب بضغطة واحدة' : 'On phone or laptop in one tap'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              {isIOS ? (
                <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-600/25 space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Share className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    {isAr ? 'على آيفون أو آيباد (Safari)' : 'On iPhone / iPad (Safari)'}
                  </p>
                  <p>
                    {isAr
                      ? '1. اضغط على زر المشاركة (Share) أسفل الشاشة.'
                      : '1. Tap the Share button in the Safari toolbar.'}
                  </p>
                  <p>
                    {isAr
                      ? '2. اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                      : '2. Scroll down and tap Add to Home Screen.'}
                  </p>
                  <p>
                    {isAr
                      ? '3. اضغط «إضافة» وسيظهر التطبيق بأيقونته الخاصة!'
                      : '3. Tap Add and SARH AI will appear on your home screen.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-600/25 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                      {isAr ? 'على الهاتف (أندرويد)' : 'On Android Phone'}
                    </p>
                    <p>
                      {isAr
                        ? 'افتح قائمة المتصفح (⋮) في Chrome ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
                        : 'Open the Chrome menu (⋮) and tap "Install app" or "Add to Home screen".'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-600/25 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Share className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                      {isAr ? 'على آيفون أو آيباد (Safari)' : 'On iPhone / iPad (Safari)'}
                    </p>
                    <p>
                      {isAr
                        ? 'اضغط زر المشاركة (Share) ثم اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).'
                        : 'Tap Share in Safari, then choose "Add to Home Screen".'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-slate-900/70 border border-amber-600/25 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Laptop className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                      {isAr ? 'على اللابتوب أو الكمبيوتر (Chrome / Edge)' : 'On Laptop / Desktop (Chrome / Edge)'}
                    </p>
                    <p>
                      {isAr
                        ? 'اضغط على أيقونة التثبيت (+) في شريط العنوان بالأعلى، أو من القائمة اختر «تثبيت صَرْح AI».'
                        : 'Click the install icon in the browser address bar, or select "Install SARH AI" from the menu.'}
                    </p>
                  </div>
                </>
              )}

              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                {isAr
                  ? 'يعمل التطبيق في نافذة مستقلة كاملة بدون شريط المتصفح مع تحميل أسرع وتخزين محلي ذكي لملفاتك.'
                  : 'Launches in a clean standalone window without browser bars, with fast caching and local file vault.'}
              </p>
            </div>

            <div className="px-5 py-3.5 border-t border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/65 flex justify-end gap-2">
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => {
                    void install();
                    setShowGuide(false);
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 cursor-pointer"
                >
                  {isAr ? 'تثبيت الآن' : 'Install Now'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                {isAr ? 'حسناً' : 'Got it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
