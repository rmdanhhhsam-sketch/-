import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Palette,
  Plus,
  Save,
  Trash2,
  Type,
} from 'lucide-react';
import type { LayeredDiagramRecord } from '../types/library';

interface SvgLayerMeta {
  index: number;
  id: string;
  name: string;
  visible: boolean;
  fillColor: string;
}

interface SvgTextMeta {
  index: number;
  value: string;
}

interface LayeredSvgStudioProps {
  bookTitle: string;
  diagrams: LayeredDiagramRecord[];
  onGenerate: (prompt: string) => Promise<LayeredDiagramRecord>;
  onSaveDiagram: (diagram: LayeredDiagramRecord, updatedSvg: string) => Promise<void>;
  onDeleteDiagram: (diagramId: string) => Promise<void>;
}

function sanitizeSvgMarkup(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'href', 'xlink:href'],
  });
}

function parseSvgDocument(svgString: string): {
  doc: Document | null;
  layers: SvgLayerMeta[];
  texts: SvgTextMeta[];
} {
  const safe = sanitizeSvgMarkup(svgString);
  if (!safe.trim()) return { doc: null, layers: [], texts: [] };
  const parser = new DOMParser();
  const doc = parser.parseFromString(safe, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl || doc.querySelector('parsererror')) {
    return { doc: null, layers: [], texts: [] };
  }

  const topGroups = Array.from(svgEl.children).filter(
    (el) => el.tagName.toLowerCase() === 'g',
  );
  const layers: SvgLayerMeta[] = topGroups.map((g, idx) => {
    const firstColored = g.querySelector('[fill]:not([fill="none"])');
    const rawFill = firstColored?.getAttribute('fill') || g.getAttribute('fill') || '#0f766e';
    const validHex = /^#[0-9a-fA-F]{6}$/.test(rawFill) ? rawFill : '#0f766e';
    return {
      index: idx,
      id: g.getAttribute('id') || `layer_${idx}`,
      name: g.getAttribute('data-layer-name') || g.getAttribute('id') || `طبقة ${idx + 1}`,
      visible: g.getAttribute('display') !== 'none',
      fillColor: validHex,
    };
  });

  const textEls = Array.from(svgEl.querySelectorAll('text'));
  const texts: SvgTextMeta[] = textEls.map((t, idx) => ({
    index: idx,
    value: t.textContent || '',
  }));

  return { doc, layers, texts };
}

function serializeSvg(doc: Document): string {
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return '';
  const serialized = new XMLSerializer().serializeToString(svgEl);
  return sanitizeSvgMarkup(serialized);
}

export function LayeredSvgStudio({
  bookTitle,
  diagrams,
  onGenerate,
  onSaveDiagram,
  onDeleteDiagram,
}: LayeredSvgStudioProps) {
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(diagrams[0]?.id ?? null);
  const [workingSvg, setWorkingSvg] = useState<string>(diagrams[0]?.svgContent ?? '');
  const [editorTab, setEditorTab] = useState<'layers' | 'text' | 'colors'>('layers');

  const activeDiagram = useMemo(
    () => diagrams.find((d) => d.id === selectedId) ?? diagrams[0] ?? null,
    [diagrams, selectedId],
  );

  useEffect(() => {
    if (activeDiagram) {
      setSelectedId(activeDiagram.id);
      setWorkingSvg(activeDiagram.svgContent);
    } else {
      setSelectedId(null);
      setWorkingSvg('');
    }
  }, [activeDiagram?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sanitizedPreview = useMemo(() => {
    if (!workingSvg) return '';
    return sanitizeSvgMarkup(workingSvg);
  }, [workingSvg]);

  const parsed = useMemo(() => parseSvgDocument(workingSvg), [workingSvg]);

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError('يرجى كتابة وصف للمخطط أو الخريطة الذهنية المطلوبة.');
      return;
    }
    setError(null);
    setGenerating(true);
    try {
      const created = await onGenerate(trimmed);
      setSelectedId(created.id);
      setWorkingSvg(created.svgContent);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر إنشاء المخطط.');
    } finally {
      setGenerating(false);
    }
  };

  const toggleLayerVisibility = (layerIndex: number) => {
    if (!parsed.doc) return;
    const svgEl = parsed.doc.querySelector('svg');
    if (!svgEl) return;
    const topGroups = Array.from(svgEl.children).filter(
      (el) => el.tagName.toLowerCase() === 'g',
    );
    const target = topGroups[layerIndex];
    if (!target) return;
    const hidden = target.getAttribute('display') === 'none';
    if (hidden) target.removeAttribute('display');
    else target.setAttribute('display', 'none');
    setWorkingSvg(serializeSvg(parsed.doc));
  };

  const moveLayer = (layerIndex: number, direction: 'up' | 'down') => {
    if (!parsed.doc) return;
    const svgEl = parsed.doc.querySelector('svg');
    if (!svgEl) return;
    const topGroups = Array.from(svgEl.children).filter(
      (el) => el.tagName.toLowerCase() === 'g',
    );
    const swapIdx = direction === 'up' ? layerIndex - 1 : layerIndex + 1;
    if (swapIdx < 0 || swapIdx >= topGroups.length) return;

    const current = topGroups[layerIndex];
    const target = topGroups[swapIdx];
    if (direction === 'up') {
      svgEl.insertBefore(current, target);
    } else {
      svgEl.insertBefore(target, current);
    }
    setWorkingSvg(serializeSvg(parsed.doc));
  };

  const updateTextNode = (textIndex: number, nextValue: string) => {
    if (!parsed.doc) return;
    const svgEl = parsed.doc.querySelector('svg');
    if (!svgEl) return;
    const textEls = Array.from(svgEl.querySelectorAll('text'));
    if (!textEls[textIndex]) return;
    textEls[textIndex].textContent = nextValue;
    setWorkingSvg(serializeSvg(parsed.doc));
  };

  const updateLayerColor = (layerIndex: number, newHex: string) => {
    if (!parsed.doc || !/^#[0-9a-fA-F]{6}$/.test(newHex)) return;
    const svgEl = parsed.doc.querySelector('svg');
    if (!svgEl) return;
    const topGroups = Array.from(svgEl.children).filter(
      (el) => el.tagName.toLowerCase() === 'g',
    );
    const group = topGroups[layerIndex];
    if (!group) return;
    const shapes = group.querySelectorAll('rect, circle, ellipse, polygon, path');
    shapes.forEach((shape) => {
      const fill = shape.getAttribute('fill');
      if (fill && fill !== 'none' && fill.toLowerCase() !== '#ffffff' && fill.toLowerCase() !== '#f8fafc') {
        shape.setAttribute('fill', newHex);
      }
      const stroke = shape.getAttribute('stroke');
      if (stroke && stroke !== 'none') {
        shape.setAttribute('stroke', newHex);
      }
    });
    setWorkingSvg(serializeSvg(parsed.doc));
  };

  const handleSave = async () => {
    if (!activeDiagram || !workingSvg) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveDiagram(activeDiagram, sanitizeSvgMarkup(workingSvg));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ التعديلات.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!sanitizedPreview) return;
    const blob = new Blob([sanitizedPreview], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeDiagram?.title || 'diagram').replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-slide-in">
      {/* Generation Bar */}
      <div className="hr-glass-strong border rounded-2xl p-5">
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            maxLength={500}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !generating) void handleGenerate();
            }}
            placeholder={`صف مخططاً لكتاب «${bookTitle}» (مثال: خريطة ذهنية للفصل الأول أو مخطط تدفق للنظام)`}
            className="flex-1 px-4 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {generating ? 'جارٍ إنشاء المخطط...' : 'توليد مخطط SVG'}
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
          يتم توليد مخططات متجهية منظمة بطبقات مستقلة وتنقيتها أمنياً قبل العرض. يمكنك إخفاء الطبقات وإعادة ترتيبها وتعديل النصوص والألوان وتصدير ملف SVG.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-lg p-3">
            {error}
          </p>
        )}
      </div>

      {/* Saved Diagrams Selector */}
      {diagrams.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {diagrams.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setSelectedId(d.id);
                setWorkingSvg(d.svgContent);
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeDiagram?.id === d.id
                  ? 'bg-slate-900 dark:bg-teal-700 text-white border-slate-900 dark:border-teal-700'
                  : 'bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
              }`}
            >
              {d.title}
            </button>
          ))}
        </div>
      )}

      {/* Editor Canvas + Inspector */}
      {!activeDiagram ? (
        <div className="hr-glass-strong border rounded-2xl p-12 text-center">
          <Layers className="w-10 h-10 text-amber-600/50 dark:text-amber-300/50 mx-auto mb-3" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-1">
            لا توجد مخططات توضيحية بعد
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            اكتب وصفاً بالأعلى لتوليد خريطة ذهنية أو مخطط معماري مرتبط بمحتوى هذا الكتاب مع طبقات قابلة للتعديل والتصدير.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* SVG Canvas */}
          <div className="lg:col-span-8 hr-glass-strong border rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/65">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {activeDiagram.title}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  تصدير .svg
                </button>
                <button
                  type="button"
                  aria-label="حذف المخطط"
                  onClick={() => void onDeleteDiagram(activeDiagram.id)}
                  className="p-1.5 text-slate-500 hover:text-red-600 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-slate-100 dark:bg-slate-950 overflow-auto flex items-center justify-center min-h-[380px]">
              <div
                className="w-full max-w-[960px] bg-white rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden [&>svg]:w-full [&>svg]:h-auto"
                dangerouslySetInnerHTML={{ __html: sanitizedPreview }}
              />
            </div>
          </div>

          {/* Layer / Text / Color Inspector */}
          <div className="lg:col-span-4 hr-glass-strong border rounded-2xl overflow-hidden">
            <div className="grid grid-cols-3 border-b border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/65 text-xs font-medium">
              <button
                type="button"
                onClick={() => setEditorTab('layers')}
                className={`flex items-center justify-center gap-1.5 py-3 cursor-pointer transition-colors ${
                  editorTab === 'layers'
                    ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 border-b-2 border-teal-700 dark:border-teal-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                الطبقات
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('text')}
                className={`flex items-center justify-center gap-1.5 py-3 cursor-pointer transition-colors ${
                  editorTab === 'text'
                    ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 border-b-2 border-teal-700 dark:border-teal-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                النصوص
              </button>
              <button
                type="button"
                onClick={() => setEditorTab('colors')}
                className={`flex items-center justify-center gap-1.5 py-3 cursor-pointer transition-colors ${
                  editorTab === 'colors'
                    ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 border-b-2 border-teal-700 dark:border-teal-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                الألوان
              </button>
            </div>

            <div className="p-4 max-h-[420px] overflow-y-auto space-y-2.5">
              {editorTab === 'layers' && (
                parsed.layers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">لا توجد مجموعات &lt;g&gt; منفصلة في هذا المخطط.</p>
                ) : (
                  parsed.layers.map((layer, idx) => (
                    <div
                      key={`${layer.id}_${idx}`}
                      className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                    >
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                        {layer.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveLayer(idx, 'up')}
                          disabled={idx === 0}
                          aria-label="تحريك لأعلى"
                          className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLayer(idx, 'down')}
                          disabled={idx === parsed.layers.length - 1}
                          aria-label="تحريك لأسفل"
                          className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleLayerVisibility(idx)}
                          aria-label={layer.visible ? 'إخفاء الطبقة' : 'إظهار الطبقة'}
                          className="p-1 text-teal-700 dark:text-teal-400 hover:text-teal-900 dark:hover:text-teal-300 cursor-pointer"
                        >
                          {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                        </button>
                      </div>
                    </div>
                  ))
                )
              )}

              {editorTab === 'text' && (
                parsed.texts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">لا توجد عناصر نصية قابلة للتعديل.</p>
                ) : (
                  parsed.texts.map((t) => (
                    <input
                      key={t.index}
                      type="text"
                      value={t.value}
                      onChange={(e) => updateTextNode(t.index, e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:border-teal-700 dark:focus:border-teal-400 focus:outline-none"
                    />
                  ))
                )
              )}

              {editorTab === 'colors' && (
                parsed.layers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">لا توجد طبقات لتعديل ألوانها.</p>
                ) : (
                  parsed.layers.map((layer, idx) => (
                    <div
                      key={`${layer.id}_color_${idx}`}
                      className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                    >
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                        {layer.name}
                      </span>
                      <input
                        type="color"
                        value={layer.fillColor}
                        onChange={(e) => updateLayerColor(idx, e.target.value)}
                        aria-label={`تغيير لون ${layer.name}`}
                        className="w-8 h-7 rounded cursor-pointer border border-slate-300 dark:border-slate-600"
                      />
                    </div>
                  ))
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
