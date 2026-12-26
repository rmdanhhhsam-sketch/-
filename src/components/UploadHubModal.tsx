import { useRef, useState, type DragEvent } from 'react';
import {
  Check,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  Layers,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  formatBytes,
  getFileExtensionLabel,
  getLibraryFileKind,
  isBlockedFile,
  MAX_PDF_BYTES,
  stripFileExtension,
} from '../lib/pdfTools';
import type { LibrarySection } from '../types/library';

export interface UploadQueueItem {
  localId: string;
  file: File;
  title: string;
  author: string;
  sectionIds: string[];
}

interface UploadHubModalProps {
  sections: LibrarySection[];
  defaultSectionId: string | null;
  onClose: () => void;
  onSubmitBatch: (items: UploadQueueItem[], autoAnalyze: boolean) => Promise<void>;
}

const MAX_BATCH_FILES = 40;

function FileKindIcon({ fileName, mimeType }: { fileName: string; mimeType: string }) {
  const kind = getLibraryFileKind(fileName, mimeType);
  if (kind === 'image') return <FileImage className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />;
  if (kind === 'video') return <FileVideo className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />;
  if (kind === 'audio') return <FileAudio className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  if (kind === 'text') return <FileCode2 className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />;
  if (kind === 'other') return <FileArchive className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0" />;
  return <FileText className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />;
}

export function UploadHubModal({
  sections,
  defaultSectionId,
  onClose,
  onSubmitBatch,
}: UploadHubModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [bulkSectionId, setBulkSectionId] = useState<string>(defaultSectionId || sections[0]?.id || '');

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList) return;
    setError(null);
    const additions: UploadQueueItem[] = [];
    const rejected: string[] = [];

    for (const file of Array.from(fileList)) {
      if (file.size === 0) {
        rejected.push(`${file.name}: الملف فارغ`);
        continue;
      }
      if (file.size > MAX_PDF_BYTES) {
        rejected.push(`${file.name}: يتجاوز الحد الأقصى (50 ميجابايت)`);
        continue;
      }
      if (isBlockedFile(file)) {
        rejected.push(`${file.name}: نوع ملف تنفيذي غير مسموح به لأسباب أمنية`);
        continue;
      }
      const cleanTitle = stripFileExtension(file.name);
      const targetSec = defaultSectionId
        ? [defaultSectionId]
        : bulkSectionId
          ? [bulkSectionId]
          : sections[0]
            ? [sections[0].id]
            : [];
      additions.push({
        localId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        title: cleanTitle.slice(0, 180) || 'ملف بدون عنوان',
        author: '',
        sectionIds: targetSec,
      });
    }

    if (rejected.length > 0) {
      setError(`تم رفض بعض الملفات لأسباب أمنية:\n${rejected.join(' · ')}`);
    }
    if (additions.length > 0) {
      setQueue((prev) => [...prev, ...additions].slice(0, MAX_BATCH_FILES));
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    void addFiles(e.dataTransfer.files);
  };

  const toggleSectionForItem = (localId: string, sectionId: string) => {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.localId !== localId) return item;
        const exists = item.sectionIds.includes(sectionId);
        const nextIds = exists
          ? item.sectionIds.filter((id) => id !== sectionId)
          : [...item.sectionIds, sectionId].slice(0, 10);
        return { ...item, sectionIds: nextIds };
      }),
    );
  };

  const applySectionToAll = (sectionId: string) => {
    if (!sectionId) return;
    setBulkSectionId(sectionId);
    setQueue((prev) => prev.map((item) => ({ ...item, sectionIds: [sectionId] })));
  };

  const handleUploadAll = async () => {
    if (queue.length === 0) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmitBatch(queue, autoAnalyze);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر رفع الملفات.');
    } finally {
      setSubmitting(false);
    }
  };

  const defaultSectionName = defaultSectionId
    ? sections.find((s) => s.id === defaultSectionId)?.name
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-hub-title"
    >
      <div className="hr-glass-strong border rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-fade-slide-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/15 dark:border-amber-300/15 shrink-0">
          <div>
            <h2 id="upload-hub-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {defaultSectionName ? `رفع الملفات في خانة «${defaultSectionName}»` : 'رفع وتنظيم جميع أنواع الملفات'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              ارفع أي ملف (PDF، Word، Excel، PowerPoint، صور، فيديو، صوت، نصوص، كود، ZIP...) ووزّع كل ملف في خانته الخاصة
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
            }}
            className={`border border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
              dragActive
                ? 'border-teal-700 bg-teal-50/60 dark:bg-teal-950/40'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 hover:border-teal-600 dark:hover:border-teal-500'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                void addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <UploadCloud className="w-9 h-9 text-teal-700 dark:text-teal-400 mx-auto mb-3" />
            <p className="font-display text-sm font-bold text-slate-900 dark:text-white mb-1">
              اسحب أي ملفات هنا أو اضغط لاختيارها دفعة واحدة
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يدعم جميع الصيغ الآمنة (PDF، مستندات، صور، فيديو، صوت، نصوص، كود، أرشيف) · حتى 50 م.ب للملف · حتى {MAX_BATCH_FILES} ملفاً في الدفعة
            </p>
          </div>

          {error && (
            <div role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-lg p-3 whitespace-pre-line">
              {error}
            </div>
          )}

          {queue.length > 0 && (
            <div className="space-y-4">
              {/* Bulk organize bar + AI analysis option */}
              <div className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-slate-900/80 border border-amber-800/15 dark:border-amber-300/15 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 tabular-nums">
                    <Layers className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    الملفات الجاهزة ({queue.length}/{MAX_BATCH_FILES})
                  </span>
                  {sections.length > 0 && (
                    <div className="inline-flex items-center gap-1.5">
                      <select
                        value={bulkSectionId}
                        onChange={(e) => setBulkSectionId(e.target.value)}
                        aria-label="اختر خانة لتطبيقها على الكل"
                        className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      >
                        {sections.map((sec) => (
                          <option key={sec.id} value={sec.id}>
                            {sec.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => applySectionToAll(bulkSectionId)}
                        className="px-2.5 py-1 rounded-md bg-teal-700 text-white hover:bg-teal-800 font-medium cursor-pointer whitespace-nowrap"
                      >
                        تطبيق الخانة على الكل
                      </button>
                    </div>
                  )}
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-800 dark:text-slate-200 font-medium">
                  <input
                    type="checkbox"
                    checked={autoAnalyze}
                    onChange={(e) => setAutoAnalyze(e.target.checked)}
                    className="rounded border-slate-300 accent-teal-700"
                  />
                  <span>شرح وتقسيم تلقائي لملفات PDF والنصوص</span>
                </label>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
                {queue.map((item) => {
                  const extBadge = getFileExtensionLabel(item.file.name);
                  return (
                    <div key={item.localId} className="p-4 bg-white dark:bg-slate-900 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <div className="flex flex-col items-center gap-1 shrink-0 mt-0.5">
                            <FileKindIcon fileName={item.file.name} mimeType={item.file.type} />
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              {extBadge}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              maxLength={200}
                              value={item.title}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.localId === item.localId ? { ...q, title: e.target.value } : q,
                                  ),
                                )
                              }
                              aria-label="عنوان الملف"
                              placeholder="عنوان الكتاب أو الملف"
                              className="px-3 py-1.5 text-sm font-medium bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 focus:outline-none"
                            />
                            <input
                              type="text"
                              maxLength={120}
                              value={item.author}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.localId === item.localId ? { ...q, author: e.target.value } : q,
                                  ),
                                )
                              }
                              aria-label="المصدر أو المؤلف"
                              placeholder="المؤلف أو المصدر (اختياري)"
                              className="px-3 py-1.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 focus:outline-none"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setQueue((prev) => prev.filter((q) => q.localId !== item.localId))
                          }
                          aria-label="إزالة الملف"
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-slate-500 dark:text-slate-400 ms-1">الخانة:</span>
                          {sections.length === 0 ? (
                            <span className="text-slate-400">سيُحفظ ضمن الكل</span>
                          ) : (
                            sections.map((sec) => {
                              const selected = item.sectionIds.includes(sec.id);
                              return (
                                <button
                                  key={sec.id}
                                  type="button"
                                  onClick={() => toggleSectionForItem(item.localId, sec.id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer whitespace-nowrap ${
                                    selected
                                      ? 'bg-teal-700 text-white border-teal-700'
                                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
                                  }`}
                                >
                                  {selected && <Check className="w-3 h-3" />}
                                  <span
                                    className="w-2 h-2 rounded-xs shrink-0"
                                    style={{ backgroundColor: selected ? '#fff' : sec.color }}
                                  />
                                  {sec.name}
                                </button>
                              );
                            })
                          )}
                        </div>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatBytes(item.file.size)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/65 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            تُنظّم كل خانة وحدها تماماً · وتُحفظ نسخة الملف الأصلية للمعاينة والتحميل الفوري.
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={queue.length === 0 || submitting}
              onClick={handleUploadAll}
              className="px-5 py-2 text-sm font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'جارٍ الرفع والتنظيم...' : `رفع الملفات (${queue.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
