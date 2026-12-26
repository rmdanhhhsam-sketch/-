import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  Check,
  Clapperboard,
  Copy,
  Download,
  Film,
  ImagePlus,
  Info,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  callCreativeSvgApi,
  callVideoStoryboardApi,
  type ApiVideoStoryboardResponse,
} from '../lib/apiClient';
import { useLanguage } from '../lib/i18n';

interface SavedArtworkItem {
  id: string;
  title: string;
  prompt: string;
  style: string;
  aspectRatio: '16:9' | '1:1' | '4:3';
  svg: string;
  imagePromptHint: string;
  createdAtMs: number;
}

interface SavedStoryboardItem extends ApiVideoStoryboardResponse {
  id: string;
  prompt: string;
  style: string;
  createdAtMs: number;
}

interface MediaStudioViewProps {
  userUid: string;
}

type StudioTab = 'images' | 'videos';
type ArtStyle = 'pharaonic-anime' | 'engineering' | 'poster' | 'minimal' | 'infographic';
type VideoStyle = 'pharaonic-anime' | 'educational' | 'cinematic' | 'tech';

const ART_STYLES: Array<{ key: ArtStyle; label: string }> = [
  { key: 'pharaonic-anime', label: 'أنمي فرعوني' },
  { key: 'engineering', label: 'هندسي وتقني' },
  { key: 'poster', label: 'بوستر إبداعي' },
  { key: 'infographic', label: 'إنفوجرافيك' },
  { key: 'minimal', label: 'عصري بسيط' },
];

const VIDEO_STYLES: Array<{ key: VideoStyle; label: string }> = [
  { key: 'pharaonic-anime', label: 'أنمي أهرامات مصر' },
  { key: 'educational', label: 'تعليمي هندسي' },
  { key: 'cinematic', label: 'سينمائي' },
  { key: 'tech', label: 'تقني حديث' },
];

const ART_STARTERS = [
  'بوستر لمكتبة رقمية تطل على أهرامات الجيزة تحت سماء ذهبية ونجوم لامعة',
  'إنفوجرافيك من 4 خطوات لبناء نظام برمجي آمن وعالي الأداء',
  'شعار وغلاف هندسي أنيق بعنوان: هندسة المستقبل والذكاء الاصطناعي',
];

const VIDEO_STARTERS = [
  'رحلة ملهمة من عبقرية بناء الأهرامات المصرية إلى هندسة الذكاء الاصطناعي الحديث',
  'مقدمة تعليمية سريعة تشرح كيف تتعلم البرمجة خطوة بخطوة في 30 يوماً',
  'عرض تعريفي احترافي بمنصة صَرْح AI للمعرفة الذكية وتنظيم الكتب وصناعة المحتوى',
];

function sanitizeSvgStrict(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true },
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'object', 'embed', 'image'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'href', 'xlink:href'],
  });
}

function readStoredList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function SafeSvgPreview({ svg, title }: { svg: string; title: string }) {
  const safeSvg = useMemo(() => sanitizeSvgStrict(svg), [svg]);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!safeSvg.trim()) {
      setBlobUrl(null);
      return;
    }
    const blob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [safeSvg]);

  if (!blobUrl) {
    return (
      <div className="w-full h-64 flex items-center justify-center text-xs text-slate-400">
        لا توجد معاينة متاحة
      </div>
    );
  }

  return (
    <img
      src={blobUrl}
      alt={title}
      className="w-full h-auto max-h-[460px] object-contain rounded-xl bg-slate-950/30"
    />
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function renderStoryboardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  storyboard: SavedStoryboardItem,
  elapsedSec: number,
) {
  const totalSec = storyboard.scenes.reduce((s, sc) => s + sc.durationSec, 0) || 1;
  const clamped = Math.max(0, Math.min(totalSec - 0.001, elapsedSec));

  let cursor = 0;
  let sceneIndex = 0;
  let localSec = 0;
  for (let i = 0; i < storyboard.scenes.length; i++) {
    const sc = storyboard.scenes[i];
    if (clamped < cursor + sc.durationSec || i === storyboard.scenes.length - 1) {
      sceneIndex = i;
      localSec = clamped - cursor;
      break;
    }
    cursor += sc.durationSec;
  }

  const scene = storyboard.scenes[sceneIndex];
  const sceneProgress = Math.max(0, Math.min(1, localSec / Math.max(1, scene.durationSec)));
  const fadeIn = Math.min(1, localSec / 0.55);
  const fadeOut = Math.min(1, (scene.durationSec - localSec) / 0.55);
  const alpha = Math.max(0.15, Math.min(fadeIn, fadeOut));

  // Rich gradient backdrop
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, scene.bgFrom);
  grad.addColorStop(1, scene.bgTo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle moving radial glow
  const glowX = width * (0.25 + 0.5 * sceneProgress);
  const glowY = height * (0.3 + 0.12 * Math.sin(elapsedSec * 0.9));
  const radial = ctx.createRadialGradient(glowX, glowY, 20, glowX, glowY, width * 0.55);
  radial.addColorStop(0, `${scene.accentColor}44`);
  radial.addColorStop(1, 'transparent');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Stylistic Egyptian pyramid silhouettes for pharaonic-anime / cinematic styles
  if (storyboard.style === 'pharaonic-anime' || storyboard.style === 'cinematic') {
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#050b18';
    const shift = sceneProgress * 28;
    // Great pyramid
    ctx.beginPath();
    ctx.moveTo(width * 0.22 - shift, height);
    ctx.lineTo(width * 0.48 - shift, height * 0.48);
    ctx.lineTo(width * 0.74 - shift, height);
    ctx.closePath();
    ctx.fill();
    // Second pyramid
    ctx.beginPath();
    ctx.moveTo(width * 0.55 - shift * 0.6, height);
    ctx.lineTo(width * 0.78 - shift * 0.6, height * 0.58);
    ctx.lineTo(width * 1.02 - shift * 0.6, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    // Subtle engineering grid
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    const step = 64;
    const offset = (elapsedSec * 12) % step;
    for (let x = -step; x < width + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x + offset, 0);
      ctx.lineTo(x + offset, height);
      ctx.stroke();
    }
    for (let y = -step; y < height + step; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y + offset * 0.5);
      ctx.lineTo(width, y + offset * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Floating luminous embers/particles
  ctx.save();
  for (let i = 0; i < 24; i++) {
    const px = ((i * 173 + elapsedSec * (18 + (i % 5) * 6)) % (width + 40)) - 20;
    const py = height - ((i * 97 + elapsedSec * (26 + (i % 4) * 9)) % (height + 40));
    const r = 1.6 + (i % 3) * 1.4;
    ctx.globalAlpha = 0.25 + 0.35 * Math.sin(elapsedSec * 2 + i);
    ctx.fillStyle = scene.accentColor;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Animated accent frame ring
  ctx.save();
  ctx.strokeStyle = `${scene.accentColor}40`;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, width - 72, height - 72);
  ctx.restore();

  // Top scene indicator & brand watermark
  ctx.save();
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.fillStyle = scene.accentColor;
  ctx.font = 'bold 24px Cairo, IBM Plex Sans Arabic, sans-serif';
  ctx.fillText(
    `المشهد ${scene.sceneNumber} من ${storyboard.scenes.length}`,
    width - 68,
    92,
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '600 20px Cairo, IBM Plex Sans Arabic, sans-serif';
  ctx.fillText('صَرْح AI — منصة المعرفة الذكية', 68, 92);
  ctx.restore();

  // Central typography with smooth vertical drift & fade
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  const driftY = (1 - fadeIn) * 26;

  // Heading
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px Cairo, IBM Plex Sans Arabic, sans-serif';
  const headingLines = wrapCanvasText(ctx, scene.heading, width - 190).slice(0, 2);
  const startHeadingY = height * 0.42 + driftY;
  headingLines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startHeadingY + i * 68);
  });

  // Accent divider
  const divY = startHeadingY + headingLines.length * 68 - 22;
  ctx.fillStyle = scene.accentColor;
  ctx.fillRect(width / 2 - 70, divY, 140, 5);

  // Narration lines
  ctx.fillStyle = 'rgba(241,245,249,0.94)';
  ctx.font = '500 30px Cairo, IBM Plex Sans Arabic, sans-serif';
  const bodyLines = wrapCanvasText(ctx, scene.narration, width - 220).slice(0, 4);
  bodyLines.forEach((line, i) => {
    ctx.fillText(line, width / 2, divY + 62 + i * 48);
  });
  ctx.restore();

  // Bottom overall progress bar
  const barX = 68;
  const barY = height - 66;
  const barW = width - 136;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(barX, barY, barW, 8);
  ctx.fillStyle = scene.accentColor;
  ctx.fillRect(barX, barY, barW * (clamped / totalSec), 8);

  // Time stamp
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 18px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(
    `${Math.floor(clamped)}s / ${totalSec}s`,
    barX,
    barY - 12,
  );
  ctx.restore();

  return { sceneIndex, totalSec };
}

export function MediaStudioView({ userUid }: MediaStudioViewProps) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<StudioTab>('images');

  // --- Tab 1: Image/SVG Art State ---
  const [artPrompt, setArtPrompt] = useState('');
  const [artStyle, setArtStyle] = useState<ArtStyle>('pharaonic-anime');
  const [artRatio, setArtRatio] = useState<'16:9' | '1:1' | '4:3'>('16:9');
  const [artBusy, setArtBusy] = useState(false);
  const [artError, setArtError] = useState<string | null>(null);
  const [artworks, setArtworks] = useState<SavedArtworkItem[]>(() =>
    readStoredList<SavedArtworkItem>(`hr_lib_media_svgs::${userUid}`),
  );
  const [selectedArtId, setSelectedArtId] = useState<string | null>(null);

  // --- Tab 2: Video Storyboard State ---
  const [vidPrompt, setVidPrompt] = useState('');
  const [vidStyle, setVidStyle] = useState<VideoStyle>('pharaonic-anime');
  const [vidDuration, setVidDuration] = useState<number>(24);
  const [vidBusy, setVidBusy] = useState(false);
  const [vidError, setVidError] = useState<string | null>(null);
  const [storyboards, setStoryboards] = useState<SavedStoryboardItem[]>(() =>
    readStoredList<SavedStoryboardItem>(`hr_lib_media_videos::${userUid}`),
  );
  const [selectedVidId, setSelectedVidId] = useState<string | null>(null);

  // Playback & WebM Export State
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recording, setRecording] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const loadedArt = readStoredList<SavedArtworkItem>(`hr_lib_media_svgs::${userUid}`);
    const loadedVid = readStoredList<SavedStoryboardItem>(`hr_lib_media_videos::${userUid}`);
    setArtworks(loadedArt);
    setSelectedArtId(loadedArt[0]?.id ?? null);
    setStoryboards(loadedVid);
    setSelectedVidId(loadedVid[0]?.id ?? null);
  }, [userUid]);

  useEffect(() => {
    try {
      localStorage.setItem(`hr_lib_media_svgs::${userUid}`, JSON.stringify(artworks.slice(0, 20)));
    } catch {
      // ignore storage limits
    }
  }, [artworks, userUid]);

  useEffect(() => {
    try {
      localStorage.setItem(
        `hr_lib_media_videos::${userUid}`,
        JSON.stringify(storyboards.slice(0, 12)),
      );
    } catch {
      // ignore storage limits
    }
  }, [storyboards, userUid]);

  const activeArt = artworks.find((a) => a.id === selectedArtId) ?? artworks[0] ?? null;
  const activeVid = storyboards.find((v) => v.id === selectedVidId) ?? storyboards[0] ?? null;
  const totalVidSec = useMemo(
    () => activeVid?.scenes.reduce((s, sc) => s + sc.durationSec, 0) ?? 0,
    [activeVid],
  );

  // Draw current frame on canvas whenever storyboard or elapsedSec changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeVid) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderStoryboardFrame(ctx, canvas.width, canvas.height, activeVid, elapsedSec);
  }, [activeVid, elapsedSec]);

  // Animation playback loop
  useEffect(() => {
    if (!playing || !activeVid || recording) return;
    let raf = 0;
    const startWall = performance.now() - elapsedSec * 1000;
    const tick = (now: number) => {
      const nextElapsed = (now - startWall) / 1000;
      if (nextElapsed >= totalVidSec) {
        setElapsedSec(0);
        setPlaying(false);
        return;
      }
      setElapsedSec(nextElapsed);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, activeVid, totalVidSec, recording]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const handleGenerateArt = async () => {
    const trimmed = artPrompt.trim();
    if (!trimmed || artBusy) return;
    setArtError(null);
    setArtBusy(true);
    try {
      const res = await callCreativeSvgApi({
        prompt: trimmed,
        style: artStyle,
        aspectRatio: artRatio,
      });
      const safeSvg = sanitizeSvgStrict(res.svg);
      const item: SavedArtworkItem = {
        id: `art_${Date.now()}`,
        title: res.title,
        prompt: trimmed,
        style: artStyle,
        aspectRatio: artRatio,
        svg: safeSvg,
        imagePromptHint: res.imagePromptHint,
        createdAtMs: Date.now(),
      };
      setArtworks((prev) => [item, ...prev].slice(0, 20));
      setSelectedArtId(item.id);
    } catch (err) {
      setArtError(err instanceof Error ? err.message : 'تعذر توليد التصميم.');
    } finally {
      setArtBusy(false);
    }
  };

  const downloadSvg = (item: SavedArtworkItem) => {
    const safe = sanitizeSvgStrict(item.svg);
    const blob = new Blob([safe], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${item.title.replace(/[^\w\u0600-\u06FF-]+/g, '_')}.svg`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadPng = (item: SavedArtworkItem) => {
    const safe = sanitizeSvgStrict(item.svg);
    const svgBlob = new Blob([safe], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const w = item.aspectRatio === '1:1' ? 1200 : item.aspectRatio === '4:3' ? 1320 : 1440;
      const h = item.aspectRatio === '1:1' ? 1200 : item.aspectRatio === '4:3' ? 990 : 810;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${item.title.replace(/[^\w\u0600-\u06FF-]+/g, '_')}.png`;
          a.click();
          window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setArtError('تعذر تحويل التصميم إلى PNG في هذا المتصفح، يمكنك تحميله بصيغة SVG.');
    };
    img.src = url;
  };

  const handleGenerateVideo = async () => {
    const trimmed = vidPrompt.trim();
    if (!trimmed || vidBusy) return;
    setVidError(null);
    setPlaying(false);
    setVidBusy(true);
    try {
      const res = await callVideoStoryboardApi({
        prompt: trimmed,
        durationSeconds: vidDuration,
        style: vidStyle,
      });
      const item: SavedStoryboardItem = {
        ...res,
        id: `vid_${Date.now()}`,
        prompt: trimmed,
        style: vidStyle,
        createdAtMs: Date.now(),
      };
      setStoryboards((prev) => [item, ...prev].slice(0, 12));
      setSelectedVidId(item.id);
      setElapsedSec(0);
    } catch (err) {
      setVidError(err instanceof Error ? err.message : 'تعذر توليد سيناريو الفيديو.');
    } finally {
      setVidBusy(false);
    }
  };

  const handleExportWebm = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !activeVid || recording) return;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      setVidError('متصفحك الحالي لا يدعم تصدير الفيديو المباشر بصيغة WebM.');
      return;
    }

    setVidError(null);
    setPlaying(false);
    setRecording(true);
    setElapsedSec(0);

    const mimeTypes = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const chosenMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: chosenMime, videoBitsPerSecond: 2_500_000 });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: chosenMime }));
      };
    });

    recorder.start(250);
    const ctx = canvas.getContext('2d');
    const total = activeVid.scenes.reduce((s, sc) => s + sc.durationSec, 0) || 12;
    const startWall = performance.now();

    await new Promise<void>((resolve) => {
      const drawLoop = (now: number) => {
        const elapsed = (now - startWall) / 1000;
        if (ctx) {
          renderStoryboardFrame(ctx, canvas.width, canvas.height, activeVid, Math.min(elapsed, total));
        }
        setElapsedSec(Math.min(elapsed, total));
        if (elapsed >= total) {
          resolve();
          return;
        }
        requestAnimationFrame(drawLoop);
      };
      requestAnimationFrame(drawLoop);
    });

    recorder.stop();
    const blob = await donePromise;
    stream.getTracks().forEach((t) => t.stop());

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeVid.title.replace(/[^\w\u0600-\u06FF-]+/g, '_')}.webm`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);

    setRecording(false);
    setElapsedSec(0);
  }, [activeVid, recording]);

  const jumpToScene = (idx: number) => {
    if (!activeVid) return;
    let sum = 0;
    for (let i = 0; i < idx; i++) {
      sum += activeVid.scenes[i]?.durationSec ?? 0;
    }
    setElapsedSec(sum + 0.05);
  };

  return (
    <div className="space-y-6 animate-fade-slide-in">
      {/* Studio Header + Mode Switcher */}
      <div className="hr-glass-strong border rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Clapperboard className="w-5 h-5 text-amber-600 dark:text-amber-300 shrink-0" />
            <span>{t('studioHeader')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            {t('studioSub')}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/5 dark:bg-slate-950/60 border border-amber-800/15 dark:border-amber-300/15 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('images')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg cursor-pointer transition-colors ${
              activeTab === 'images'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ImagePlus className="w-4 h-4" />
            {t('studioTabImages')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('videos')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-lg cursor-pointer transition-colors ${
              activeTab === 'videos'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Film className="w-4 h-4" />
            {t('studioTabVideos')}
          </button>
        </div>
      </div>

      {/* Transparent Billing Note */}
      <div className="hr-glass border border-amber-500/30 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
        <Info className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
        <p>
          التصميمات المتجهية (SVG/PNG) وصانع الفيديو المتحرك (Storyboard + WebM) يعملان فوراً ومجاناً داخل المنصة، كما يُولّد لك النظام أوامر إنجليزية احترافية جاهزة لمن يريد لاحقاً تفعيل مفتاح مدفوع لتوليد صور فوتوغرافية أو فيديو عصبي مباشر.
        </p>
      </div>

      {activeTab === 'images' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Controls Column */}
          <div className="lg:col-span-5 hr-glass-strong border rounded-2xl p-5 space-y-4">
            <div>
              <label
                htmlFor="hr-art-prompt"
                className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5"
              >
                صف الصورة أو التصميم أو الإنفوجرافيك المطلوب
              </label>
              <textarea
                id="hr-art-prompt"
                rows={4}
                value={artPrompt}
                onChange={(e) => setArtPrompt(e.target.value)}
                placeholder="مثال: بوستر هندسي بأسلوب أنمي فرعوني مع أهرامات مضيئة وعنوان: رحلة تعلم الذكاء الاصطناعي..."
                className="w-full rounded-xl p-3 text-sm bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                أفكار سريعة:
              </span>
              <div className="flex flex-col gap-1.5">
                {ART_STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setArtPrompt(s)}
                    className="text-start text-xs px-3 py-2 rounded-lg bg-slate-900/5 dark:bg-white/5 hover:bg-teal-600/10 text-slate-700 dark:text-slate-200 border border-transparent hover:border-teal-600/30 cursor-pointer transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5">
                الأسلوب البصري
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ART_STYLES.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setArtStyle(st.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      artStyle === st.key
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'hr-glass text-slate-700 dark:text-slate-200 hover:border-teal-500/40'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5">
                الأبعاد
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['16:9', '4:3', '1:1'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setArtRatio(ratio)}
                    className={`py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer transition-colors ${
                      artRatio === ratio
                        ? 'bg-slate-900 dark:bg-amber-600 text-white border-transparent'
                        : 'hr-glass text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateArt()}
              disabled={artBusy || !artPrompt.trim()}
              className="hr-interactive-btn w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-md"
            >
              <Sparkles className={`w-4 h-4 ${artBusy ? 'animate-spin' : ''}`} />
              <span>{artBusy ? 'جارٍ رسم التصميم...' : 'توليد التصميم الآن'}</span>
            </button>

            {artError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300"
              >
                {artError}
              </div>
            )}
          </div>

          {/* Preview & Gallery Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="hr-glass-strong border rounded-2xl p-5 space-y-4">
              {activeArt ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                        {activeArt.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeArt.aspectRatio} · {ART_STYLES.find((s) => s.key === activeArt.style)?.label || activeArt.style}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => downloadPng(activeArt)}
                        className="hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        تحميل PNG
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadSvg(activeArt)}
                        className="hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hr-glass border text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        SVG
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setArtworks((prev) => prev.filter((a) => a.id !== activeArt.id));
                          setSelectedArtId(null);
                        }}
                        aria-label="حذف التصميم"
                        className="p-1.5 rounded-lg hr-glass border text-slate-500 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <SafeSvgPreview svg={activeArt.svg} title={activeArt.title} />

                  {activeArt.imagePromptHint && (
                    <div className="rounded-xl p-3 bg-slate-900/5 dark:bg-slate-950/60 border border-amber-800/15 dark:border-amber-300/15 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-amber-300">
                        <span>أمر جاهز لمولدات الصور الواقعية (English Prompt):</span>
                        <button
                          type="button"
                          onClick={() => void copyText(activeArt.id, activeArt.imagePromptHint)}
                          className="inline-flex items-center gap-1 text-[11px] hover:underline cursor-pointer"
                        >
                          {copiedKey === activeArt.id ? (
                            <>
                              <Check className="w-3 h-3" /> تم النسخ
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> نسخ
                            </>
                          )}
                        </button>
                      </div>
                      <p dir="ltr" className="text-xs font-mono text-left text-slate-600 dark:text-slate-300 leading-relaxed">
                        {activeArt.imagePromptHint}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-16 text-center space-y-2">
                  <ImagePlus className="w-8 h-8 mx-auto text-teal-600 dark:text-amber-300 opacity-80" />
                  <p className="font-display text-base font-bold text-slate-800 dark:text-white">
                    مساحة عرض تصاميمك جاهزة
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    اكتب وصفاً على اليمين واضغط «توليد التصميم الآن» لتحصل على رسم احترافي قابل للتحميل بصيغة PNG و SVG.
                  </p>
                </div>
              )}
            </div>

            {artworks.length > 0 && (
              <div className="hr-glass border rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  معرضك المحفوظ ({artworks.length})
                </p>
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {artworks.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => setSelectedArtId(art.id)}
                      className={`shrink-0 w-36 rounded-xl p-2 text-start border transition-all cursor-pointer ${
                        activeArt?.id === art.id
                          ? 'bg-teal-700/15 border-teal-600 dark:border-amber-400'
                          : 'hr-glass hover:border-amber-500/40'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {art.title}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {art.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* TAB 2: VIDEO STORYBOARD + WEBM RENDERER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Controls Column */}
          <div className="lg:col-span-5 hr-glass-strong border rounded-2xl p-5 space-y-4">
            <div>
              <label
                htmlFor="hr-vid-prompt"
                className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5"
              >
                اكتب فكرة الفيديو أو الموضوع المطلوب
              </label>
              <textarea
                id="hr-vid-prompt"
                rows={4}
                value={vidPrompt}
                onChange={(e) => setVidPrompt(e.target.value)}
                placeholder="مثال: فيديو قصير يستعرض عظمة الهندسة المصرية القديمة ويربطها بهندسة البرمجيات الحديثة..."
                className="w-full rounded-xl p-3 text-sm bg-white/90 dark:bg-slate-950/80 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                أفكار جاهزة:
              </span>
              <div className="flex flex-col gap-1.5">
                {VIDEO_STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setVidPrompt(s)}
                    className="text-start text-xs px-3 py-2 rounded-lg bg-slate-900/5 dark:bg-white/5 hover:bg-amber-600/10 text-slate-700 dark:text-slate-200 border border-transparent hover:border-amber-500/30 cursor-pointer transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5">
                الأسلوب البصري للفيديو
              </span>
              <div className="flex flex-wrap gap-1.5">
                {VIDEO_STYLES.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setVidStyle(st.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      vidStyle === st.key
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'hr-glass text-slate-700 dark:text-slate-200 hover:border-amber-500/40'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1.5">
                المدة التقريبية: <span className="font-mono text-amber-700 dark:text-amber-300">{vidDuration} ثانية</span>
              </span>
              <div className="grid grid-cols-4 gap-2">
                {[15, 24, 36, 45].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setVidDuration(sec)}
                    className={`py-1.5 rounded-lg text-xs font-mono font-bold border cursor-pointer transition-colors ${
                      vidDuration === sec
                        ? 'bg-slate-900 dark:bg-teal-600 text-white border-transparent'
                        : 'hr-glass text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleGenerateVideo()}
              disabled={vidBusy || !vidPrompt.trim() || recording}
              className="hr-interactive-btn w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-md"
            >
              <Sparkles className={`w-4 h-4 ${vidBusy ? 'animate-spin' : ''}`} />
              <span>{vidBusy ? 'جارٍ إخراج المشاهد...' : 'إنشاء الفيديو المتحرك الآن'}</span>
            </button>

            {vidError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/70 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-300"
              >
                {vidError}
              </div>
            )}
          </div>

          {/* Player & Scenes Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="hr-glass-strong border rounded-2xl p-5 space-y-4">
              {activeVid ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                        {activeVid.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeVid.scenes.length} مشاهد · {totalVidSec} ثانية · {activeVid.overallMood}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleExportWebm()}
                        disabled={recording}
                        className="hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {recording
                          ? `جارٍ التسجيل (${Math.round((elapsedSec / Math.max(1, totalVidSec)) * 100)}%)`
                          : 'تحميل فيديو WebM'}
                      </button>
                      <button
                        type="button"
                        disabled={recording}
                        onClick={() => {
                          setPlaying(false);
                          setStoryboards((prev) => prev.filter((v) => v.id !== activeVid.id));
                          setSelectedVidId(null);
                        }}
                        aria-label="حذف الفيديو"
                        className="p-1.5 rounded-lg hr-glass border text-slate-500 hover:text-red-600 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* HD Canvas Video Player */}
                  <div className="relative rounded-xl overflow-hidden border border-amber-300/30 bg-[#071022] shadow-xl">
                    <canvas
                      ref={canvasRef}
                      width={1280}
                      height={720}
                      className="w-full h-auto block"
                    />
                  </div>

                  {/* Playback Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={recording}
                        onClick={() => {
                          if (elapsedSec >= totalVidSec - 0.1) setElapsedSec(0);
                          setPlaying((p) => !p);
                        }}
                        className="hr-interactive-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {playing ? 'إيقاف مؤقت' : 'تشغيل المعاينة'}
                      </button>
                      <button
                        type="button"
                        disabled={recording}
                        onClick={() => {
                          setPlaying(false);
                          setElapsedSec(0);
                        }}
                        className="hr-interactive-btn inline-flex items-center gap-1 px-3 py-2 rounded-lg hr-glass border text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        إعادة
                      </button>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                      {elapsedSec.toFixed(1)}s / {totalVidSec}s
                    </span>
                  </div>

                  {/* Scene Timeline Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    {activeVid.scenes.map((sc, idx) => (
                      <button
                        key={sc.sceneNumber}
                        type="button"
                        disabled={recording}
                        onClick={() => jumpToScene(idx)}
                        className="text-start p-3 rounded-xl hr-glass border hover:border-amber-500/50 transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span className="inline-flex items-center gap-1.5 text-teal-800 dark:text-amber-300">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: sc.accentColor }}
                            />
                            المشهد {sc.sceneNumber}: {sc.heading}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {sc.durationSec}s
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">
                          {sc.narration}
                        </p>
                      </button>
                    ))}
                  </div>

                  {/* Full Video Prompt */}
                  {activeVid.fullVideoPrompt && (
                    <div className="rounded-xl p-3 bg-slate-900/5 dark:bg-slate-950/60 border border-amber-800/15 dark:border-amber-300/15 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-amber-300">
                        <span>السيناريو الإنجليزي الجاهز لمحركات الفيديو العصبية (Video Prompt):</span>
                        <button
                          type="button"
                          onClick={() => void copyText(activeVid.id, activeVid.fullVideoPrompt)}
                          className="inline-flex items-center gap-1 text-[11px] hover:underline cursor-pointer"
                        >
                          {copiedKey === activeVid.id ? (
                            <>
                              <Check className="w-3 h-3" /> تم النسخ
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> نسخ
                            </>
                          )}
                        </button>
                      </div>
                      <p dir="ltr" className="text-xs font-mono text-left text-slate-600 dark:text-slate-300 leading-relaxed">
                        {activeVid.fullVideoPrompt}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-16 text-center space-y-2">
                  <Film className="w-8 h-8 mx-auto text-amber-600 dark:text-amber-300 opacity-80" />
                  <p className="font-display text-base font-bold text-slate-800 dark:text-white">
                    صانع الفيديو المتحرك جاهز للعمل
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    اكتب فكرتك على اليمين ليقوم النظام بتقسيمها إلى مشاهد متحركة مع تصدير فوري بصيغة WebM.
                  </p>
                </div>
              )}
            </div>

            {storyboards.length > 0 && (
              <div className="hr-glass border rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  فيديوهاتك المحفوظة ({storyboards.length})
                </p>
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {storyboards.map((vid) => (
                    <button
                      key={vid.id}
                      type="button"
                      disabled={recording}
                      onClick={() => {
                        setPlaying(false);
                        setSelectedVidId(vid.id);
                        setElapsedSec(0);
                      }}
                      className={`shrink-0 w-44 rounded-xl p-2.5 text-start border transition-all cursor-pointer ${
                        activeVid?.id === vid.id
                          ? 'bg-amber-600/15 border-amber-500'
                          : 'hr-glass hover:border-amber-500/40'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {vid.title}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {vid.scenes.length} مشاهد
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
