import { useState, type MouseEvent } from 'react';
import { Bot, Clapperboard, Upload } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { ANIME_LIBRARY_BANNER, ANIME_SCHOLAR_AVATAR } from './PharaonicBackdrop';

interface AnimeHeroBannerProps {
  userName: string;
  booksCount: number;
  readyCount: number;
  sectionsCount: number;
  totalPages: number;
  avgProgress: number;
  onUploadClick: () => void;
  onOpenAssistant?: () => void;
  onOpenStudio?: () => void;
}

export function AnimeHeroBanner({
  userName,
  booksCount,
  readyCount,
  sectionsCount,
  totalPages,
  avgProgress,
  onUploadClick,
  onOpenAssistant,
  onOpenStudio,
}: AnimeHeroBannerProps) {
  const { t } = useLanguage();
  const [bannerError, setBannerError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <section
      onMouseMove={handleMouseMove}
      className="hr-interactive-card relative rounded-2xl overflow-hidden border border-amber-300/35 dark:border-amber-400/25 shadow-lg animate-fade-slide-in"
    >
      {/* Anime Egyptian library overlooking Giza Pyramids */}
      {!bannerError ? (
        <img
          src={ANIME_LIBRARY_BANNER}
          alt="قاعة المكتبة المصرية الحديثة المطلة على أهرامات الجيزة"
          referrerPolicy="no-referrer"
          onError={() => setBannerError(true)}
          className="absolute inset-0 w-full h-full object-cover object-center animate-kenburns"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-l from-[#0a1c38] via-[#0f3d48] to-[#7c4d12]" />
      )}

      {/* Measured contrast scrim for crisp WCAG AA Arabic text */}
      <div className="absolute inset-0 bg-gradient-to-l from-[#071022]/90 via-[#091833]/76 to-[#071022]/52" />

      {/* Subtle animated geometric Egyptian pyramid accent */}
      <svg
        className="absolute left-4 bottom-0 w-56 h-32 opacity-22 pointer-events-none hidden sm:block"
        viewBox="0 0 220 120"
        fill="none"
        aria-hidden="true"
      >
        <path d="M10 118 L85 22 L160 118 Z" stroke="#fbbf24" strokeWidth="1.2" />
        <path d="M85 22 L105 118" stroke="#fbbf24" strokeWidth="0.9" strokeDasharray="4 4" />
        <path d="M105 118 L158 50 L212 118 Z" stroke="#2dd4bf" strokeWidth="1.1" />
        <circle cx="85" cy="22" r="3" fill="#fbbf24" />
      </svg>

      <div className="relative z-10 p-6 lg:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-5 min-w-0">
          {/* Floating Anime Egyptian Engineer Avatar with Rotating Lotus-Geometric Ring */}
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 animate-float-gentle transition-transform duration-300 hover:scale-105">
            <svg
              viewBox="0 0 112 112"
              className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] animate-spin-slow pointer-events-none"
              aria-hidden="true"
            >
              <circle
                cx="56"
                cy="56"
                r="52"
                fill="none"
                stroke="#fbbf24"
                strokeOpacity="0.6"
                strokeWidth="1"
                strokeDasharray="6 6"
              />
              <polygon points="56,3 60,11 52,11" fill="#fbbf24" />
              <polygon points="56,109 60,101 52,101" fill="#2dd4bf" />
            </svg>
            <div className="w-full h-full rounded-full overflow-hidden border-2 border-amber-300/80 bg-[#0d1f3d] shadow-md">
              {!avatarError ? (
                <img
                  src={ANIME_SCHOLAR_AVATAR}
                  alt="المساعد الذكي لمنصة صَرْح AI"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-amber-300 font-display font-bold text-2xl">
                  ص
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0 space-y-2">
            <p className="text-xs font-medium text-amber-300">
              {t('bannerTagline')}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-snug">
              {t('bannerWelcome')} {userName}
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-200 tabular-nums">
              <span>{booksCount} {t('bannerBooks')}</span>
              <span aria-hidden="true" className="text-amber-400/70">·</span>
              <span>{readyCount} {t('bannerReady')}</span>
              <span aria-hidden="true" className="text-amber-400/70">·</span>
              <span>{sectionsCount} {t('bannerSections')}</span>
              <span aria-hidden="true" className="text-amber-400/70">·</span>
              <span>{totalPages} {t('bannerPages')}</span>
            </div>

            {booksCount > 0 && (
              <div className="pt-1 max-w-xs space-y-1">
                <div className="flex items-center justify-between text-[11px] text-amber-200/90 tabular-nums">
                  <span>{t('bannerAvgProgress')}</span>
                  <span className="font-mono">{avgProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full hr-progress-shimmer transition-all duration-500"
                    style={{ width: `${Math.max(avgProgress, 2)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onUploadClick}
            className="hr-interactive-btn inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-xl transition-all whitespace-nowrap cursor-pointer shadow-md"
          >
            <Upload className="w-4 h-4" />
            {t('uploadPdf')}
          </button>
          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              className="hr-interactive-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-xl transition-all whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-4 h-4 text-amber-300" />
              {t('bannerChatbotBtn')}
            </button>
          )}
          {onOpenStudio && (
            <button
              type="button"
              onClick={onOpenStudio}
              className="hr-interactive-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold bg-amber-600/90 hover:bg-amber-500 text-white rounded-xl transition-all whitespace-nowrap cursor-pointer shadow-md"
            >
              <Clapperboard className="w-4 h-4" />
              {t('bannerStudioBtn')}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
