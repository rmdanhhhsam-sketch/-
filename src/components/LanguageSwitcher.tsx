import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Check, Globe, Loader2, Search, Sparkles } from 'lucide-react';
import { WORLD_LANGUAGES, useLanguage } from '../lib/i18n';

export function LanguageSwitcher() {
  const { lang, dir, nativeName, isTranslating, translateError, t, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [customLang, setCustomLang] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return WORLD_LANGUAGES.filter(
      (item) =>
        !q ||
        item.nativeName.toLowerCase().includes(q) ||
        item.englishName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q),
    );
  }, [search]);

  const handleSelect = async (code: string, label?: string) => {
    await setLanguage(code, label);
    setOpen(false);
  };

  const handleCustomSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = customLang.trim();
    if (!cleaned || isTranslating) return;
    await setLanguage(cleaned, cleaned);
    setCustomLang('');
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={t('langTitle')}
        aria-label={t('langTitle')}
        aria-expanded={open}
        className="hr-interactive-btn inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border hr-glass text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 cursor-pointer"
      >
        {isTranslating ? (
          <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
        ) : (
          <Globe className="w-4 h-4 text-teal-700 dark:text-amber-300" />
        )}
        <span className="hidden sm:inline max-w-[78px] truncate">{nativeName}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('langTitle')}
          className={`absolute top-full mt-2 ${
            dir === 'rtl' ? 'left-0' : 'right-0'
          } w-72 hr-glass-strong border border-amber-400/35 rounded-2xl shadow-2xl p-3 z-50 space-y-2.5 animate-fade-slide-in`}
        >
          <div className="relative">
            <Search
              className={`w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                dir === 'rtl' ? 'right-2.5' : 'left-2.5'
              }`}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('langSearchPlaceholder')}
              className={`w-full py-1.5 text-xs rounded-lg bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none ${
                dir === 'rtl' ? 'pr-8 pl-2.5' : 'pl-8 pr-2.5'
              }`}
            />
          </div>

          <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
            {filtered.map((item) => {
              const active = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  disabled={isTranslating}
                  onClick={() => void handleSelect(item.code, item.nativeName)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors disabled:opacity-50 ${
                    active
                      ? 'bg-teal-700 text-white font-bold'
                      : 'text-slate-800 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <span className="text-sm">{item.flag}</span>
                    <span className="truncate">{item.nativeName}</span>
                    <span className="text-[10px] opacity-65">({item.englishName})</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Custom ANY Language Translator */}
          <form
            onSubmit={(e) => void handleCustomSubmit(e)}
            className="pt-2 border-t border-amber-800/15 dark:border-amber-300/15 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              <Sparkles className="w-3 h-3" />
              <span>AI — Any language in the world</span>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customLang}
                onChange={(e) => setCustomLang(e.target.value)}
                placeholder={t('langCustomPlaceholder')}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isTranslating || !customLang.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isTranslating ? t('langTranslating') : t('langTranslateBtn')}
              </button>
            </div>
            {translateError && (
              <p className="text-[11px] text-red-700 dark:text-red-300">{translateError}</p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
