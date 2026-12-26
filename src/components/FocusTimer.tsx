import { useEffect, useRef, useState } from 'react';
import {
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface FocusTimerProps {
  completedSessions: number;
  onCompleteSession: (durationMinutes: number) => void;
}

const FOCUS_PRESETS = [15, 25, 45, 60];
const BREAK_PRESETS = [5, 10, 15];

function readSavedDuration(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = localStorage.getItem(key);
    const val = raw ? Math.round(Number(raw)) : NaN;
    if (Number.isFinite(val) && val >= min && val <= max) return val;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.14 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.6);
    });
  } catch {
    // ignore audio block errors
  }
}

export function FocusTimer({ completedSessions, onCompleteSession }: FocusTimerProps) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [focusMinutes, setFocusMinutes] = useState<number>(() =>
    readSavedDuration('hr_lib_focus_min', 25, 1, 180),
  );
  const [breakMinutes, setBreakMinutes] = useState<number>(() =>
    readSavedDuration('hr_lib_break_min', 5, 1, 60),
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    readSavedDuration('hr_lib_focus_min', 25, 1, 180) * 60,
  );
  const [totalSeconds, setTotalSeconds] = useState<number>(() =>
    readSavedDuration('hr_lib_focus_min', 25, 1, 180) * 60,
  );
  const [running, setRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('hr_lib_focus_min', String(focusMinutes));
      localStorage.setItem('hr_lib_break_min', String(breakMinutes));
    } catch {
      // ignore
    }
  }, [focusMinutes, breakMinutes]);

  // Close popover on outside click
  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (soundEnabled) playGentleChime();
          if (mode === 'focus') {
            onCompleteSession(focusMinutes);
            const nextSec = breakMinutes * 60;
            setMode('break');
            setTotalSeconds(nextSec);
            return nextSec;
          }
          const nextSec = focusMinutes * 60;
          setMode('focus');
          setTotalSeconds(nextSec);
          return nextSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, focusMinutes, breakMinutes, soundEnabled, onCompleteSession]);

  const applyCustomMinutes = (nextMin: number, targetMode: 'focus' | 'break' = mode) => {
    const max = targetMode === 'focus' ? 180 : 60;
    const clamped = Math.max(1, Math.min(max, Math.round(nextMin) || 1));
    if (targetMode === 'focus') setFocusMinutes(clamped);
    else setBreakMinutes(clamped);
    if (targetMode === mode) {
      setRunning(false);
      const sec = clamped * 60;
      setSecondsLeft(sec);
      setTotalSeconds(sec);
    }
  };

  const adjustLiveSeconds = (deltaSeconds: number) => {
    setSecondsLeft((prev) => {
      const next = Math.max(10, Math.min(180 * 60, prev + deltaSeconds));
      setTotalSeconds((tot) => Math.max(tot, next));
      return next;
    });
  };

  const switchMode = (next: 'focus' | 'break') => {
    setRunning(false);
    setMode(next);
    const sec = (next === 'focus' ? focusMinutes : breakMinutes) * 60;
    setSecondsLeft(sec);
    setTotalSeconds(sec);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const activeMinutes = mode === 'focus' ? focusMinutes : breakMinutes;
  const presets = mode === 'focus' ? FOCUS_PRESETS : BREAK_PRESETS;
  const maxMinutes = mode === 'focus' ? 180 : 60;

  const progress = totalSeconds > 0 ? Math.max(0, Math.min(1, secondsLeft / totalSeconds)) : 0;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="مؤقت المذاكرة والتركيز القابل للتعديل"
        className={`hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
          running
            ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-400 shadow-md'
            : 'hr-glass text-slate-800 dark:text-slate-100 hover:border-amber-500/55'
        }`}
      >
        <Timer className={`w-4 h-4 ${running ? 'animate-spin-slow' : ''}`} />
        <span className="font-mono tabular-nums">
          {mins}:{secs}
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-12 z-50 w-80 hr-glass-strong border rounded-2xl p-5 shadow-2xl space-y-4 animate-fade-slide-in">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              مؤقت الوقت المخصص
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                aria-label={soundEnabled ? 'كتم التنبيه الصوتي' : 'تفعيل التنبيه الصوتي'}
                title={soundEnabled ? 'التنبيه الصوتي مفعّل' : 'التنبيه الصوتي مكتوم'}
                className="p-1.5 text-slate-500 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 rounded-md cursor-pointer transition-colors"
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="إغلاق المؤقت"
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-900/5 dark:bg-white/10 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => switchMode('focus')}
              className={`py-1.5 rounded-lg font-semibold cursor-pointer transition-all ${
                mode === 'focus'
                  ? 'bg-white dark:bg-[#0c1d3d] text-slate-900 dark:text-amber-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              تركيز ({focusMinutes} د)
            </button>
            <button
              type="button"
              onClick={() => switchMode('break')}
              className={`py-1.5 rounded-lg font-semibold cursor-pointer transition-all ${
                mode === 'break'
                  ? 'bg-white dark:bg-[#0c1d3d] text-slate-900 dark:text-amber-200 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              استراحة ({breakMinutes} د)
            </button>
          </div>

          {/* Animated Circular SVG Countdown */}
          <div className="flex flex-col items-center justify-center py-1">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-700/80"
                  strokeWidth="7"
                />
                <circle
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="none"
                  stroke={mode === 'focus' ? '#14b8a6' : '#f59e0b'}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {mins}:{secs}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {mode === 'focus' ? 'جلسة تركيز' : 'وقت استراحة'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() => adjustLiveSeconds(-60)}
                className="hr-interactive-btn px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-300/70 dark:border-amber-300/20 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                -1 د
              </button>
              <button
                type="button"
                onClick={() => adjustLiveSeconds(60)}
                className="hr-interactive-btn px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-300/70 dark:border-amber-300/20 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                +1 د
              </button>
              <button
                type="button"
                onClick={() => adjustLiveSeconds(5 * 60)}
                className="hr-interactive-btn px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-300/70 dark:border-amber-300/20 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                +5 د
              </button>
            </div>
          </div>

          {/* Custom Duration Input + Presets */}
          <div className="space-y-2.5 pt-3 border-t border-amber-800/15 dark:border-amber-300/15">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="hr-custom-timer" className="text-xs font-medium text-slate-700 dark:text-slate-200">
                تحديد الدقائق:
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="تقليل الوقت 5 دقائق"
                  onClick={() => applyCustomMinutes(activeMinutes - 5)}
                  className="hr-interactive-btn p-1 rounded-md border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  id="hr-custom-timer"
                  type="number"
                  min={1}
                  max={maxMinutes}
                  value={activeMinutes}
                  onChange={(e) => applyCustomMinutes(Number(e.target.value))}
                  className="w-16 text-center py-1 text-xs font-mono font-bold tabular-nums bg-white/90 dark:bg-[#071329] text-slate-900 dark:text-amber-100 border border-slate-300 dark:border-amber-300/25 rounded-md focus:border-teal-600 dark:focus:border-amber-300 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label="زيادة الوقت 5 دقائق"
                  onClick={() => applyCustomMinutes(activeMinutes + 5)}
                  className="hr-interactive-btn p-1 rounded-md border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyCustomMinutes(p)}
                  className={`hr-interactive-btn flex-1 py-1 text-[11px] font-mono tabular-nums rounded-md border cursor-pointer transition-colors ${
                    activeMinutes === p
                      ? 'bg-teal-700 dark:bg-amber-500 text-white dark:text-[#071022] border-teal-700 dark:border-amber-400 font-bold'
                      : 'border-slate-300/70 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {p}د
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="hr-interactive-btn flex-1 inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-xl hover:bg-teal-800 dark:hover:bg-teal-500 cursor-pointer shadow-sm"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? 'إيقاف مؤقت' : 'ابدأ الوقت'}
            </button>
            <button
              type="button"
              aria-label="إعادة تعيين المؤقت"
              onClick={() => switchMode(mode)}
              className="hr-interactive-btn p-2.5 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            الجلسات المكتملة اليوم: {completedSessions}
          </p>
        </div>
      )}
    </div>
  );
}
