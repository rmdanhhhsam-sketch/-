import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { MarkdownView } from './MarkdownView';
import { LayeredSvgStudio } from './LayeredSvgStudio';
import {
  formatBytes,
  getFileExtensionLabel,
  getLibraryFileKind,
  isBlockedFile,
  MAX_PDF_BYTES,
} from '../lib/pdfTools';
import {
  MODULE_TYPE_LABELS,
  type BookModuleRecord,
  type BookRecord,
  type ChatMessageRecord,
  type LayeredDiagramRecord,
  type LibrarySection,
} from '../types/library';

export type BookTabKind = 'modules' | 'chat' | 'pdf' | 'diagrams';

interface BookWorkspaceProps {
  book: BookRecord;
  sections: LibrarySection[];
  modules: BookModuleRecord[];
  messages: ChatMessageRecord[];
  diagrams: LayeredDiagramRecord[];
  pdfBlob: Blob | null;
  analyzing: boolean;
  isFavorite: boolean;
  activeTab: BookTabKind;
  onTabChange: (tab: BookTabKind) => void;
  onToggleFavorite: () => void;
  onBack: () => void;
  onUpdateSections: (sectionIds: string[]) => Promise<void>;
  onUpdateProgress: (progress: number) => Promise<void>;
  onReanalyze: () => Promise<void>;
  onDeleteBook: () => Promise<void>;
  onAddNote: (title: string, content: string) => Promise<void>;
  onDeleteModule: (moduleId: string) => Promise<void>;
  onSendChat: (question: string, depth: 'concise' | 'detailed' | 'step-by-step') => Promise<void>;
  onGenerateDiagram: (prompt: string) => Promise<LayeredDiagramRecord>;
  onSaveDiagram: (diagram: LayeredDiagramRecord, updatedSvg: string) => Promise<void>;
  onDeleteDiagram: (diagramId: string) => Promise<void>;
  onReattachPdf: (file: File) => Promise<void>;
}

const STARTER_PROMPTS = [
  'اشرح لي الفكرة الرئيسية لهذا الكتاب بأسلوب واضح ومبسّط',
  'ما أهم المصطلحات والقوانين العملية التي يجب أن أركّز عليها؟',
  'أعد لي خطة مذاكرة ومراجعة سريعة مقسمة على أيام',
  'ضع لي 5 أسئلة عميقة لاختبار فهمي مع الإجابات النموذجية',
];

export function BookWorkspace({
  book,
  sections,
  modules,
  messages,
  diagrams,
  pdfBlob,
  analyzing,
  isFavorite,
  activeTab,
  onTabChange,
  onToggleFavorite,
  onBack,
  onUpdateSections,
  onUpdateProgress,
  onReanalyze,
  onDeleteBook,
  onAddNote,
  onDeleteModule,
  onSendChat,
  onGenerateDiagram,
  onSaveDiagram,
  onDeleteDiagram,
  onReattachPdf,
}: BookWorkspaceProps) {
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(modules[0]?.id ?? null);
  const [chatInput, setChatInput] = useState('');
  const [depth, setDepth] = useState<'concise' | 'detailed' | 'step-by-step'>('detailed');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [progressDraft, setProgressDraft] = useState(book.readingProgress);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reattachError, setReattachError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const reattachRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProgressDraft(book.readingProgress);
  }, [book.readingProgress]);

  useEffect(() => {
    if (modules.length > 0 && !modules.some((m) => m.id === selectedModuleId)) {
      setSelectedModuleId(modules[0].id);
    }
  }, [modules, selectedModuleId]);

  useEffect(() => {
    if (!pdfBlob) {
      setPdfUrl(null);
      setTextPreview(null);
      return;
    }
    const url = URL.createObjectURL(pdfBlob);
    setPdfUrl(url);
    const kind = getLibraryFileKind(book.fileName, pdfBlob.type);
    if (kind === 'text') {
      let cancelled = false;
      void pdfBlob
        .slice(0, 200_000)
        .text()
        .then((txt) => {
          if (!cancelled) setTextPreview(txt);
        })
        .catch(() => {
          if (!cancelled) setTextPreview(null);
        });
      return () => {
        cancelled = true;
        URL.revokeObjectURL(url);
      };
    }
    setTextPreview(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pdfBlob, book.fileName]);

  useEffect(() => {
    if (activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeTab]);

  const activeModule = modules.find((m) => m.id === selectedModuleId) ?? modules[0] ?? null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard API may be blocked in some frames
    }
  };

  const handleExportStudyGuide = () => {
    const parts: string[] = [
      `# ${book.title}`,
      book.author ? `**المؤلف:** ${book.author}` : '',
      `**عدد الصفحات:** ${book.pageCount} · **المصدر:** صَرْح AI — منصة المعرفة والإبداع الذكي`,
      '',
    ];
    if (book.aiExecutiveSummary) {
      parts.push('## الملخص التنفيذي', '', book.aiExecutiveSummary, '');
    }
    modules.forEach((m, idx) => {
      parts.push(
        `## ${idx + 1}. ${m.title} (${MODULE_TYPE_LABELS[m.moduleType]}${m.pageRange ? ` · ${m.pageRange}` : ''})`,
        '',
        m.content,
        '',
      );
    });
    const blob = new Blob([parts.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${book.title.replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_')}_ملخص.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitChat = async (e?: FormEvent, customQuestion?: string) => {
    if (e) e.preventDefault();
    const q = (customQuestion ?? chatInput).trim();
    if (!q || chatBusy) return;
    setChatError(null);
    setChatInput('');
    setChatBusy(true);
    try {
      await onSendChat(q, depth);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'تعذر إرسال السؤال.');
    } finally {
      setChatBusy(false);
    }
  };

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    setNoteSaving(true);
    try {
      await onAddNote(noteTitle.trim(), noteContent.trim());
      setNoteTitle('');
      setNoteContent('');
      setShowNoteForm(false);
    } finally {
      setNoteSaving(false);
    }
  };

  const handleToggleSection = (secId: string) => {
    const exists = book.sectionIds.includes(secId);
    const next = exists
      ? book.sectionIds.filter((id) => id !== secId)
      : [...book.sectionIds, secId].slice(0, 10);
    void onUpdateSections(next);
  };

  const handleReattachChange = async (file: File | undefined) => {
    if (!file) return;
    setReattachError(null);
    if (file.size === 0) {
      setReattachError('الملف المحدد فارغ.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setReattachError('حجم الملف يتجاوز 50 ميجابايت.');
      return;
    }
    if (isBlockedFile(file)) {
      setReattachError('هذا النوع من الملفات التنفيذية غير مسموح به لأسباب أمنية.');
      return;
    }
    await onReattachPdf(file);
  };

  return (
    <div className="space-y-6 animate-fade-slide-in">
      {/* Top Book Header */}
      <div className="hr-glass-strong border rounded-2xl p-6 space-y-5 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              العودة إلى المكتبة
            </button>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white leading-snug">
              {book.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              {book.author && (
                <>
                  <span>{book.author}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="tabular-nums">{book.pageCount} صفحة</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatBytes(book.fileSizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {book.status === 'ready'
                  ? 'تم التحليل والتقسيم'
                  : book.status === 'analyzing'
                    ? 'جارٍ الشرح بالذكاء الاصطناعي'
                    : book.status === 'error'
                      ? 'تعذر التحليل — أعد المحاولة'
                      : 'جاهز للتحليل'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              title={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              className={`p-2 border rounded-lg cursor-pointer transition-colors ${
                isFavorite
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700'
                  : 'text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Bookmark className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            {(modules.length > 0 || book.aiExecutiveSummary) && (
              <button
                type="button"
                onClick={handleExportStudyGuide}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                تصدير الملخص
              </button>
            )}
            <button
              type="button"
              disabled={analyzing}
              onClick={() => void onReanalyze()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
              {analyzing ? 'جارٍ التحليل والتقسيم...' : 'تحليل وإعادة تقسيم'}
            </button>
            {confirmDelete ? (
              <div className="inline-flex items-center gap-1.5 bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-900 rounded-lg px-2.5 py-1.5">
                <span className="text-xs text-red-800 dark:text-red-300 font-medium">تأكيد الحذف؟</span>
                <button
                  type="button"
                  onClick={() => void onDeleteBook()}
                  className="text-xs font-bold text-red-700 dark:text-red-300 hover:underline cursor-pointer"
                >
                  نعم
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                >
                  لا
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="حذف الكتاب"
                className="p-2 text-slate-500 dark:text-slate-400 hover:text-red-600 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Sections assignment + Reading Progress */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 dark:text-slate-400 ms-1">الخانات:</span>
            {sections.map((sec) => {
              const active = book.sectionIds.includes(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleToggleSection(sec.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 dark:bg-teal-700 text-white border-slate-900 dark:border-teal-700'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  {sec.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 shrink-0 min-w-[210px]">
            <label htmlFor="reading-progress" className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
              تقدم القراءة:
            </label>
            <input
              id="reading-progress"
              type="range"
              min={0}
              max={100}
              step={5}
              value={progressDraft}
              onChange={(e) => setProgressDraft(Number(e.target.value))}
              onMouseUp={() => void onUpdateProgress(progressDraft)}
              onTouchEnd={() => void onUpdateProgress(progressDraft)}
              onBlur={() => void onUpdateProgress(progressDraft)}
              className="flex-1 accent-teal-700 dark:accent-teal-400 cursor-pointer"
            />
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-100 w-9 text-end">
              {progressDraft}%
            </span>
          </div>
        </div>
      </div>

      {/* Mode Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 hr-glass border rounded-xl overflow-x-auto w-fit max-w-full">
        <button
          type="button"
          onClick={() => onTabChange('modules')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'modules'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          خانات الشرح ({modules.length})
        </button>
        <button
          type="button"
          onClick={() => onTabChange('chat')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'chat'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          اسأل الكتاب ({messages.length})
        </button>
        <button
          type="button"
          onClick={() => onTabChange('pdf')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'pdf'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4" />
          معاينة PDF
        </button>
        <button
          type="button"
          onClick={() => onTabChange('diagrams')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'diagrams'
              ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          المخططات التوضيحية ({diagrams.length})
        </button>
      </div>

      {/* Tab 1: Structured AI Explanation Modules */}
      {activeTab === 'modules' && (
        <div className="space-y-6 animate-fade-slide-in">
          {book.aiExecutiveSummary && (
            <div className="bg-gradient-to-l from-[#0b1933]/95 via-[#0f2940]/92 to-[#0e4246]/92 border border-amber-300/30 text-slate-100 rounded-2xl p-6 shadow-md">
              <p className="text-xs font-medium text-amber-300 mb-2">الملخص التنفيذي السريع</p>
              <p className="text-sm lg:text-base leading-relaxed text-slate-100">
                {book.aiExecutiveSummary}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 hr-glass-strong border rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3.5 border-b border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/65">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  الخانات التحليلية
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNoteForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-900 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  ملاحظة
                </button>
              </div>

              {showNoteForm && (
                <form onSubmit={handleSaveNote} className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-2.5">
                  <input
                    type="text"
                    maxLength={200}
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="عنوان الملاحظة"
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="اكتب ملاحظاتك الشخصية أو تلخيصك..."
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 focus:outline-none resize-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNoteForm(false)}
                      className="px-3 py-1 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={noteSaving}
                      className="px-3 py-1 text-xs font-medium bg-teal-700 text-white rounded-md cursor-pointer"
                    >
                      {noteSaving ? 'حفظ...' : 'إضافة'}
                    </button>
                  </div>
                </form>
              )}

              {modules.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {analyzing
                    ? 'جارٍ قراءة ملف PDF وتقسيمه إلى خانات احترافية...'
                    : 'اضغط على زر «تحليل وإعادة تقسيم» لتوليد الخانات تلقائياً.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {modules.map((mod, idx) => {
                    const selected = activeModule?.id === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setSelectedModuleId(mod.id)}
                        className={`w-full text-start px-4 py-3.5 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-teal-50/80 dark:bg-teal-950/50'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                          <span className="font-mono tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{MODULE_TYPE_LABELS[mod.moduleType]}</span>
                          {mod.pageRange && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{mod.pageRange}</span>
                            </>
                          )}
                        </div>
                        <p
                          className={`text-sm font-semibold leading-snug ${
                            selected
                              ? 'text-teal-900 dark:text-teal-200'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {mod.title}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            <div className="lg:col-span-8 hr-glass-strong border rounded-2xl p-6 lg:p-8 min-h-[380px]">
              {!activeModule ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  {analyzing ? (
                    <div className="relative w-20 h-20 mb-4 flex items-center justify-center">
                      <svg
                        viewBox="0 0 80 80"
                        className="absolute inset-0 w-full h-full animate-spin-slow"
                        aria-hidden="true"
                      >
                        <circle
                          cx="40"
                          cy="40"
                          r="36"
                          fill="none"
                          stroke="#f59e0b"
                          strokeOpacity="0.55"
                          strokeWidth="1.5"
                          strokeDasharray="8 6"
                        />
                      </svg>
                      <svg viewBox="0 0 60 60" className="w-12 h-12 animate-float-gentle" aria-hidden="true">
                        <polygon points="30,8 52,48 8,48" fill="#0f766e" fillOpacity="0.25" stroke="#fbbf24" strokeWidth="2" />
                        <line x1="30" y1="8" x2="34" y2="48" stroke="#fbbf24" strokeWidth="1.2" />
                      </svg>
                    </div>
                  ) : (
                    <BookOpen className="w-10 h-10 text-amber-600/50 dark:text-amber-300/50 mb-3" />
                  )}
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
                    {analyzing ? 'جارٍ قراءة الكتاب وتقسيمه إلى خانات...' : 'لا يوجد شرح محفوظ بعد'}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mb-5">
                    سيقوم الذكاء الاصطناعي بقراءة ملف PDF وتقسيمه إلى ملخص تنفيذي، مفاهيم، شرح فصول، قوانين، واختبارات مراجعة.
                  </p>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void onReanalyze()}
                    className="px-5 py-2.5 text-sm font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-xl hover:bg-teal-800 dark:hover:bg-teal-500 disabled:opacity-60 cursor-pointer"
                  >
                    {analyzing ? 'جارٍ التحليل...' : 'ابدأ التحليل والشرح الآن'}
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-start justify-between gap-4 pb-4 mb-6 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <p className="text-xs text-teal-700 dark:text-teal-400 font-medium mb-1">
                        {MODULE_TYPE_LABELS[activeModule.moduleType]}
                        {activeModule.pageRange ? ` · ${activeModule.pageRange}` : ''}
                      </p>
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                        {activeModule.title}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopy(activeModule.id, activeModule.content)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedId === activeModule.id ? (
                          <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === activeModule.id ? 'تم النسخ' : 'نسخ'}
                      </button>
                      {activeModule.moduleType === 'notes' && (
                        <button
                          type="button"
                          onClick={() => void onDeleteModule(activeModule.id)}
                          aria-label="حذف الملاحظة"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <MarkdownView content={activeModule.content} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Grounded AI Chat */}
      {activeTab === 'chat' && (
        <div className="hr-glass-strong border rounded-2xl flex flex-col h-[640px] overflow-hidden animate-fade-slide-in">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/65 shrink-0">
            <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
              المحادثة الدقيقة مع محتوى الكتاب
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 dark:bg-slate-800 rounded-lg text-xs">
              {(
                [
                  ['concise', 'مختصر'],
                  ['detailed', 'تفصيلي'],
                  ['step-by-step', 'خطوة بخطوة'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDepth(key)}
                  className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    depth === key
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {messages.length === 0 ? (
              <div className="max-w-xl mx-auto py-8 text-center space-y-5">
                <MessageSquare className="w-9 h-9 text-teal-700 dark:text-teal-400 mx-auto" />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-1">
                    اسأل أي سؤال حول «{book.title}»
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    يعتمد الشرح على النص الفعلي المستخرج من ملف PDF مع الإشارة لأرقام الصفحات كلما توفرت.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-start">
                  {STARTER_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void handleSubmitChat(undefined, q)}
                      className="p-3 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-teal-600 transition-colors cursor-pointer leading-relaxed"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-end'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-5 py-3.5 ${
                      msg.role === 'user'
                        ? 'bg-slate-900 dark:bg-teal-800 text-white text-sm leading-relaxed'
                        : 'bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      <MarkdownView content={msg.content} />
                    )}
                  </div>
                </div>
              ))
            )}
            {chatBusy && (
              <div className="flex justify-end">
                <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-5 py-3 text-sm text-slate-600 dark:text-slate-300">
                  جارٍ صياغة الإجابة الدقيقة من محتوى الكتاب...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {chatError && (
            <div role="alert" className="mx-5 mb-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              {chatError}
            </div>
          )}

          <form
            onSubmit={handleSubmitChat}
            className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3 shrink-0"
          >
            <input
              type="text"
              maxLength={4000}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="اكتب سؤالك حول أي فصل أو فكرة أو معادلة في الملف..."
              className="flex-1 px-4 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={chatBusy || !chatInput.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              إرسال
            </button>
          </form>
        </div>
      )}

      {/* Tab 3: Native Safe Preview for Any File Type */}
      {activeTab === 'pdf' && (
        <div className="hr-glass-strong border rounded-2xl overflow-hidden animate-fade-slide-in">
          {pdfUrl ? (() => {
            const fileKind = getLibraryFileKind(book.fileName, pdfBlob?.type || '');
            const extBadge = getFileExtensionLabel(book.fileName);
            return (
              <div className="h-[720px] flex flex-col">
                <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/65 text-xs text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-700/10 text-teal-800 dark:bg-amber-400/15 dark:text-amber-200 border border-teal-700/20 dark:border-amber-300/25 shrink-0">
                      {extBadge}
                    </span>
                    <span className="truncate font-medium">{book.fileName}</span>
                  </div>
                  <a
                    href={pdfUrl}
                    download={book.fileName}
                    className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400 font-semibold hover:underline whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    تحميل الملف
                  </a>
                </div>
                {fileKind === 'pdf' ? (
                  <iframe
                    src={pdfUrl}
                    title={`معاينة ${book.title}`}
                    className="w-full flex-1 border-0 bg-slate-100 dark:bg-slate-950"
                  />
                ) : fileKind === 'image' ? (
                  <div className="flex-1 overflow-auto flex items-center justify-center p-6 bg-slate-100/80 dark:bg-slate-950/80">
                    <img
                      src={pdfUrl}
                      alt={book.title}
                      className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                    />
                  </div>
                ) : fileKind === 'video' ? (
                  <div className="flex-1 flex items-center justify-center p-6 bg-slate-950">
                    <video
                      src={pdfUrl}
                      controls
                      className="max-w-full max-h-full rounded-lg shadow-xl"
                    />
                  </div>
                ) : fileKind === 'audio' ? (
                  <div className="flex-1 flex flex-col items-center justify-center gap-5 p-8 bg-slate-50/70 dark:bg-slate-950/70">
                    <div className="w-16 h-16 rounded-2xl bg-teal-700/15 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                      <FileText className="w-8 h-8" />
                    </div>
                    <p className="font-display font-bold text-slate-900 dark:text-white">{book.title}</p>
                    <audio src={pdfUrl} controls className="w-full max-w-md" />
                  </div>
                ) : fileKind === 'text' ? (
                  <pre
                    dir="auto"
                    className="flex-1 overflow-auto p-6 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed whitespace-pre-wrap"
                  >
                    {textPreview ?? 'جارٍ قراءة محتوى الملف...'}
                  </pre>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center gap-4 p-10 text-center bg-slate-50/60 dark:bg-slate-950/60">
                    <span className="font-mono text-lg font-extrabold px-4 py-2 rounded-xl bg-teal-700/10 text-teal-800 dark:bg-amber-400/15 dark:text-amber-200 border border-teal-700/20 dark:border-amber-300/25">
                      {extBadge}
                    </span>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {book.fileName}
                    </h3>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">
                      هذا الملف محفوظ بأمان ومنظم داخل خانته ({formatBytes(book.fileSizeBytes)}). يمكنك تحميله أو فتحه مباشرة على جهازك في أي وقت.
                    </p>
                    <a
                      href={pdfUrl}
                      download={book.fileName}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800"
                    >
                      <Download className="w-4 h-4" />
                      تحميل الملف الأصلي
                    </a>
                  </div>
                )}
              </div>
            );
          })() : (
            <div className="p-12 text-center space-y-4">
              <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
                  نسخة الملف غير محفوظة على هذا المتصفح
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  جميع بيانات الملف وخانات الشرح والمحادثات متزامنة مع حسابك بالكامل. لإتاحة المعاينة والتحميل المحلي هنا، يمكنك إعادة إرفاق الملف من جهازك.
                </p>
              </div>
              <input
                ref={reattachRef}
                type="file"
                className="hidden"
                onChange={(e) => void handleReattachChange(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => reattachRef.current?.click()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                إرفاق الملف للمعاينة
              </button>
              {reattachError && (
                <p role="alert" className="text-xs text-red-700 dark:text-red-300">
                  {reattachError}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Editable Layered SVG Studio */}
      {activeTab === 'diagrams' && (
        <LayeredSvgStudio
          bookTitle={book.title}
          diagrams={diagrams}
          onGenerate={onGenerateDiagram}
          onSaveDiagram={onSaveDiagram}
          onDeleteDiagram={onDeleteDiagram}
        />
      )}
    </div>
  );
}
