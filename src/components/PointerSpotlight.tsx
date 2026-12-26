import { useEffect, useRef } from 'react';

/**
 * Lightweight, compositor-only interactive cursor spotlight and click ripple feedback.
 * Uses direct transform mutations inside requestAnimationFrame (zero React re-renders).
 */
export function PointerSpotlight({ isDark }: { isDark: boolean }) {
  const glowRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (prefersReduced || !isFinePointer) return;

    let rafId = 0;
    let targetX = -400;
    let targetY = -400;
    let currentX = -400;
    let currentY = -400;
    let visible = false;

    const handleMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        visible = true;
        if (glowRef.current) glowRef.current.style.opacity = '1';
        if (ringRef.current) ringRef.current.style.opacity = '1';
      }
    };

    const handleLeave = () => {
      visible = false;
      if (glowRef.current) glowRef.current.style.opacity = '0';
      if (ringRef.current) ringRef.current.style.opacity = '0';
    };

    const handleDown = (e: MouseEvent) => {
      if (ringRef.current) {
        ringRef.current.classList.add('scale-75');
      }
      if (!layerRef.current) return;
      const ripple = document.createElement('span');
      ripple.className = 'hr-click-ripple';
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      layerRef.current.appendChild(ripple);
      window.setTimeout(() => {
        ripple.remove();
      }, 600);
    };

    const handleUp = () => {
      if (ringRef.current) {
        ringRef.current.classList.remove('scale-75');
      }
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;
      if (glowRef.current) {
        glowRef.current.style.transform = `translate3d(${currentX - 180}px, ${currentY - 180}px, 0)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${targetX - 14}px, ${targetY - 14}px, 0)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);
    window.addEventListener('mousedown', handleDown, { passive: true });
    window.addEventListener('mouseup', handleUp, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
      window.removeEventListener('mousedown', handleDown);
      window.removeEventListener('mouseup', handleUp);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={layerRef}
      className="fixed inset-0 pointer-events-none z-40 overflow-hidden"
      aria-hidden="true"
    >
      {/* Soft radial golden/teal spotlight following the cursor */}
      <div
        ref={glowRef}
        className="absolute top-0 left-0 w-[360px] h-[360px] rounded-full opacity-0 transition-opacity duration-300 will-change-transform"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(251, 191, 36, 0.12) 0%, rgba(20, 184, 166, 0.08) 42%, transparent 72%)'
            : 'radial-gradient(circle, rgba(15, 118, 110, 0.10) 0%, rgba(217, 119, 6, 0.07) 42%, transparent 72%)',
        }}
      />
      {/* Crisp subtle geometric ring trailing the pointer */}
      <div
        ref={ringRef}
        className={`absolute top-0 left-0 w-7 h-7 rounded-full border opacity-0 transition-[opacity,transform] duration-150 will-change-transform ${
          isDark ? 'border-amber-300/45' : 'border-teal-700/40'
        }`}
      />
    </div>
  );
}
