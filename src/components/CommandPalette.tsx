import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Clapperboard,
  FolderPlus,
  Mail,
  Moon,
  Search,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { BookRecord, LibrarySection } from '../types/library';

interface CommandPaletteProps {
  open: boolean;
  books: BookRecord[];
  sections: LibrarySection[];
  isDark: boolean;
  onClose: () => void;
  onSelectBook: (bookId: string) => void;
  onSelectSection: (sectionId: string) => void;
  onOpenUpload: () => void;
  onOpenNewSection: () => void;
  onOpenAssistant: () => void;
  onOpenMediaStudio: () => void;
  onOpenContact: () => void;
  onToggleTheme: () => void;
}

export function CommandPalette({
  open,
  books,
  sections,
  isDark,
  onClose,
  onSelectBook,
  onSelectSection,
  onOpenUpload,
  onOpenNewSection,
  onOpenAssistant,
  onOpenMediaStudio,
  onOpenContact,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books
      .filter((b) => !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q))
      .slice(0, 6);
  }, [books, query]);

  const filteredSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sections.filter((s) => !q || s.name.toLowerCase().includes(q)).slice(0, 5);
  }, [sections, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-start justify-center pt-[12vh] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="البحث السريع والأوامر"
    >
      <div
        className="w-full max-w-xl hr-glass-strong border rounded-2xl shadow-2xl overflow-hidden animate-fade-slide-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-amber-800/15 dark:border-amber-300/15">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن كتاب، خانة، أو أمر سريع..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {/* Quick actions */}
          <div>
            <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              إجراءات سريعة
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAssistant();
                }}
                className="hr-interactive-btn flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-start"
              >
                <Bot className="w-3.5 h-3.5 text-teal-700 dark:text-amber-300" />
                مساعد المنصة الذكي
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMediaStudio();
                }}
                className="hr-interactive-btn flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-start"
              >
                <Clapperboard className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                استوديو الصور والفيديو
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUpload();
                }}
                className="hr-interactive-btn flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-start"
              >
                <Upload className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                رفع ملفات PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewSection();
                }}
                className="hr-interactive-btn flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-start"
              >
                <FolderPlus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                إضافة خانة جديدة
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenContact();
                }}
                className="hr-interactive-btn flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-start"
              >
                <Mail className="w-3.5 h-3.5 text-teal-700 dark:text-amber-300" />
                تواصل معنا عبر Gmail
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleTheme();
                  onClose();
                }}
                className="hr-interactive-btn flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-start"
              >
                {isDark ? (
                  <Sun className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-teal-700" />
                )}
                {isDark ? 'التبديل للوضع العادي' : 'التبديل للوضع الداكن'}
              </button>
            </div>
          </div>

          {filteredBooks.length > 0 && (
            <div>
              <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                الكتب
              </p>
              <div className="space-y-0.5">
                {filteredBooks.map((book) => (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => {
                      onSelectBook(book.id);
                      onClose();
                    }}
                    className="hr-interactive-btn w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer text-start"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <BookOpen className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
                      <span className="truncate">{book.title}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {book.pageCount} ص
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredSections.length > 0 && (
            <div>
              <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                الخانات
              </p>
              <div className="flex flex-wrap gap-1.5 px-1">
                {filteredSections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(sec.id);
                      onClose();
                    }}
                    className="hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-black/5 dark:bg-white/10 rounded-lg hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
                  >
                    <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: sec.color }} />
                    {sec.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
