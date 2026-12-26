import { useEffect, useRef } from 'react';

export const ANIME_PYRAMIDS_BG = '/src/assets/images/anime_pyramids_bg_1798312118153.jpg';
export const ANIME_SCHOLAR_AVATAR = '/src/assets/images/anime_scholar_guide_1798312119389.jpg';
export const ANIME_LIBRARY_BANNER = '/src/assets/images/anime_library_banner_1798312120486.jpg';

interface PharaonicBackdropProps {
  isDark: boolean;
}

const GOLDEN_EMBERS = [
  { left: '8%', size: 4, duration: 14, delay: 0 },
  { left: '16%', size: 3, duration: 18, delay: -6 },
  { left: '24%', size: 5, duration: 16, delay: -11 },
  { left: '34%', size: 3, duration: 20, delay: -3 },
  { left: '43%', size: 4, duration: 15, delay: -8 },
  { left: '54%', size: 3, duration: 19, delay: -13 },
  { left: '62%', size: 5, duration: 17, delay: -4 },
  { left: '71%', size: 3, duration: 21, delay: -9 },
  { left: '81%', size: 4, duration: 15, delay: -2 },
  { left: '91%', size: 3, duration: 18, delay: -12 },
];

const SKY_STARS = [
  { left: '10%', top: '8%', size: 2.5, duration: 4.2, delay: 0 },
  { left: '22%', top: '14%', size: 2, duration: 5.1, delay: -1.3 },
  { left: '37%', top: '6%', size: 3, duration: 3.8, delay: -2.1 },
  { left: '51%', top: '11%', size: 2, duration: 4.6, delay: -0.7 },
  { left: '66%', top: '7%', size: 2.5, duration: 5.5, delay: -3.2 },
  { left: '79%', top: '13%', size: 3, duration: 4.1, delay: -1.8 },
  { left: '90%', top: '9%', size: 2, duration: 4.9, delay: -2.7 },
];

export function PharaonicBackdrop({ isDark }: PharaonicBackdropProps) {
  const parallaxRef = useRef<HTMLDivElement | null>(null);

  // Subtle GPU-composited mouse parallax on the fixed Pyramids panorama
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const handleMove = (e: MouseEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      targetX = nx * -16;
      targetY = ny * -10;
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;
      if (parallaxRef.current) {
        parallaxRef.current.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0) scale(1.04)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 -z-10 overflow-hidden pointer-events-none select-none ${
        isDark ? 'bg-[#071022]' : 'bg-[#f6f1e6]'
      }`}
      aria-hidden="true"
    >
      {/* Fixed anime Giza Pyramids scene with gentle mouse parallax */}
      <div
        ref={parallaxRef}
        className="w-full h-full will-change-transform"
        style={{ transform: 'scale(1.04)' }}
      >
        <img
          src={ANIME_PYRAMIDS_BG}
          alt=""
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover object-center transition-opacity duration-500 ${
            isDark ? 'opacity-86' : 'opacity-78'
          }`}
        />
      </div>

      {/* Measured atmospheric scrim keeping the Pyramids vivid with WCAG AA readability */}
      <div
        className={`absolute inset-0 transition-colors duration-500 ${
          isDark
            ? 'bg-gradient-to-b from-[#071022]/50 via-[#09152c]/32 to-[#071022]/66'
            : 'bg-gradient-to-b from-[#f8f4ea]/44 via-[#eef6f8]/28 to-[#f3ede0]/56'
        }`}
      />

      {/* Soft drifting luminous sky mist ribbon */}
      <div className="absolute -top-12 inset-x-0 h-[55vh] animate-cloud-drift opacity-45">
        <svg
          viewBox="0 0 1440 360"
          className="w-full h-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id="hrMistGold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isDark ? '#14b8a6' : '#f59e0b'} stopOpacity="0" />
              <stop
                offset="50%"
                stopColor={isDark ? '#f59e0b' : '#fef3c7'}
                stopOpacity={isDark ? '0.18' : '0.32'}
              />
              <stop offset="100%" stopColor={isDark ? '#0f766e' : '#14b8a6'} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 190 Q 320 110 720 175 T 1440 155 L 1440 245 Q 1080 285 720 230 T 0 250 Z"
            fill="url(#hrMistGold)"
          />
        </svg>
      </div>

      {/* Twinkling twilight stars (dark mode) */}
      {isDark &&
        SKY_STARS.map((star, idx) => (
          <span
            key={`star-${idx}`}
            className="absolute rounded-full bg-amber-100 animate-twinkle"
            style={{
              left: star.left,
              top: star.top,
              width: `${star.size}px`,
              height: `${star.size}px`,
              boxShadow: '0 0 8px rgba(254, 243, 199, 0.85)',
              animationDuration: `${star.duration}s`,
              animationDelay: `${star.delay}s`,
            }}
          />
        ))}

      {/* Floating golden sunlit embers */}
      {GOLDEN_EMBERS.map((mote, idx) => (
        <span
          key={`mote-${idx}`}
          className="absolute -bottom-6 rounded-full animate-ember-drift"
          style={{
            left: mote.left,
            width: `${mote.size}px`,
            height: `${mote.size}px`,
            backgroundColor: isDark ? '#fbbf24' : '#d97706',
            boxShadow: isDark
              ? '0 0 10px 2px rgba(251, 191, 36, 0.72)'
              : '0 0 8px 1px rgba(217, 119, 6, 0.45)',
            animationDuration: `${mote.duration}s`,
            animationDelay: `${mote.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
