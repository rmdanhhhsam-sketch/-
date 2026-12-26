import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { LibrarySection } from '../types/library';

const SECTION_COLORS = [
  '#0f766e',
  '#1d4ed8',
  '#334155',
  '#b45309',
  '#7c3aed',
  '#be123c',
  '#047857',
  '#0369a1',
];

interface SectionModalProps {
  initial?: LibrarySection | null;
  onClose: () => void;
  onSave: (data: { name: string; description: string; color: string }) => Promise<void>;
}

export function SectionModal({ initial, onClose, onSave }: SectionModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [color, setColor] = useState(initial?.color ?? '#0f766e');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('يرجى إدخال اسم الخانة.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave({ name: name.trim(), description: description.trim(), color });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الخانة.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="section-modal-title"
    >
      <div className="hr-glass-strong border rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-fade-slide-in">
        <div className="flex items-center justify-between px-6 py-4 border-b border-amber-800/15 dark:border-amber-300/15">
          <h2 id="section-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {initial ? 'تعديل الخانة' : 'إضافة خانة جديدة'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="section-name" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              اسم الخانة
            </label>
            <input
              id="section-name"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: هندسة الأنظمة أو قواعد البيانات"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="section-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              وصف مختصر (اختياري)
            </label>
            <textarea
              id="section-desc"
              rows={2}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ما نوع الكتب أو الملفات داخل هذه الخانة؟"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-400 focus:outline-none resize-none"
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">لون التمييز</span>
            <div className="flex items-center gap-2.5 flex-wrap">
              {SECTION_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`اختيار اللون ${hex}`}
                  className={`w-8 h-8 rounded-lg cursor-pointer transition-transform ${
                    color === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-105' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-lg p-3">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'جارٍ الحفظ...' : initial ? 'حفظ التعديلات' : 'إنشاء الخانة'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
