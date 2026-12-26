import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { checkRateLimit, requireVerifiedAuth } from './server/authMiddleware.ts';
import {
  analyzePdfDocument,
  answerBookQuestion,
  answerPlatformAssistant,
  generateCreativeSvgGraphic,
  generateLayeredSvgDiagram,
  generateVideoStoryboard,
  translateUiDictionary,
} from './server/gemini.ts';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Hardened security headers (iframe-compatible for AI Studio preview & Google Auth popup)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  next();
});

app.use(express.json({ limit: '28mb' }));

function isPdfMagicBytes(base64: string): boolean {
  try {
    const sample = Buffer.from(base64.slice(0, 16), 'base64').toString('ascii');
    return sample.startsWith('%PDF-');
  } catch {
    return false;
  }
}

// ---------- Health Check (Rate-limited) ----------
app.get('/api/health', (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(`ip:${clientIp}`, 60)) {
    res.status(429).json({ error: 'طلبات كثيرة جداً، يرجى المحاولة لاحقاً.' });
    return;
  }
  res.json({ ok: true, authProviders: ['google', 'password'] });
});

// Rate-limited static UI dictionary translator (only translates server's own hardcoded UI keys)
app.post('/api/translate-ui', async (req, res) => {
  try {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`translate:${clientIp}`, 12)) {
      res.status(429).json({ error: 'Too many translation requests. Please wait a minute.' });
      return;
    }
    const body = req.body as { targetLanguage?: unknown };
    const rawLang = typeof body.targetLanguage === 'string' ? body.targetLanguage.trim() : '';
    if (
      rawLang.length < 2 ||
      rawLang.length > 40 ||
      !/^[\p{L}\s\-()]+$/u.test(rawLang)
    ) {
      res.status(400).json({ error: 'Please enter a valid language name.' });
      return;
    }
    const result = await translateUiDictionary(rawLang);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Translation failed.';
    res.status(502).json({ error: message });
  }
});

// ---------- Protected AI Endpoints (Require Verified Auth) ----------
app.post('/api/ai/analyze-pdf', requireVerifiedAuth, async (req, res) => {
  try {
    const body = req.body as {
      title?: unknown;
      pageCount?: unknown;
      pdfBase64?: unknown;
      extractedText?: unknown;
      availableSections?: unknown;
    };

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
    const pageCount =
      typeof body.pageCount === 'number' && Number.isFinite(body.pageCount)
        ? Math.max(1, Math.min(5000, Math.round(body.pageCount)))
        : 1;
    const pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64 : undefined;
    const extractedText =
      typeof body.extractedText === 'string' ? body.extractedText.trim().slice(0, 120_000) : undefined;
    const availableSections = Array.isArray(body.availableSections)
      ? body.availableSections
          .filter((s): s is string => typeof s === 'string')
          .map((s) => s.trim().slice(0, 80))
          .slice(0, 25)
      : [];

    if (!title) {
      res.status(400).json({ error: 'عنوان الملف مطلوب.' });
      return;
    }

    if (pdfBase64) {
      if (pdfBase64.length > 26 * 1024 * 1024) {
        res.status(400).json({
          error: 'حجم ملف PDF المباشر كبير جداً للتحليل السحابي. سيتم استخدام النص المستخرج.',
        });
        return;
      }
      if (!isPdfMagicBytes(pdfBase64)) {
        res.status(400).json({ error: 'الملف المرسل ليس ملف PDF صالحاً.' });
        return;
      }
    }

    if (!pdfBase64 && (!extractedText || extractedText.length < 15)) {
      res.status(400).json({
        error:
          'تعذر قراءة محتوى نصي كافٍ من هذا الملف. يرجى رفع ملف PDF نصي أو أصغر حجماً (أقل من 18 ميجابايت).',
      });
      return;
    }

    const result = await analyzePdfDocument({
      title,
      pageCount,
      pdfBase64,
      extractedText,
      availableSections,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'حدث خطأ أثناء تحليل الملف.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/chat', requireVerifiedAuth, async (req, res) => {
  try {
    const body = req.body as {
      bookTitle?: unknown;
      question?: unknown;
      contextText?: unknown;
      history?: unknown;
      explanationDepth?: unknown;
    };

    const bookTitle =
      typeof body.bookTitle === 'string' ? body.bookTitle.trim().slice(0, 200) : 'الكتاب';
    const question =
      typeof body.question === 'string' ? body.question.trim().slice(0, 4000) : '';
    const contextText =
      typeof body.contextText === 'string' ? body.contextText.slice(0, 100_000) : '';
    const explanationDepth =
      body.explanationDepth === 'concise' ||
      body.explanationDepth === 'detailed' ||
      body.explanationDepth === 'step-by-step'
        ? body.explanationDepth
        : 'detailed';
    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is { role: 'user' | 'assistant'; content: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.content === 'string',
          )
          .map((item) => ({
            role: item.role,
            content: item.content.slice(0, 8000),
          }))
          .slice(-8)
      : [];

    if (!question) {
      res.status(400).json({ error: 'يرجى كتابة سؤالك أولاً.' });
      return;
    }

    const answer = await answerBookQuestion({
      bookTitle,
      question,
      contextText,
      history,
      explanationDepth,
    });
    res.json({ answer });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'تعذر توليد الإجابة.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/generate-svg-diagram', requireVerifiedAuth, async (req, res) => {
  try {
    const body = req.body as {
      bookTitle?: unknown;
      prompt?: unknown;
      contextExcerpt?: unknown;
    };

    const bookTitle =
      typeof body.bookTitle === 'string' ? body.bookTitle.trim().slice(0, 200) : 'الكتاب';
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 500) : '';
    const contextExcerpt =
      typeof body.contextExcerpt === 'string' ? body.contextExcerpt.slice(0, 20_000) : '';

    if (!prompt) {
      res.status(400).json({ error: 'يرجى وصف المخطط التوضيحي المطلوب.' });
      return;
    }

    const diagram = await generateLayeredSvgDiagram({
      bookTitle,
      prompt,
      contextExcerpt,
    });
    res.json(diagram);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'تعذر إنشاء المخطط التوضيحي.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/assistant', requireVerifiedAuth, async (req, res) => {
  try {
    const body = req.body as {
      question?: unknown;
      librarySummary?: unknown;
      history?: unknown;
      preferredLanguage?: unknown;
    };

    const question =
      typeof body.question === 'string' ? body.question.trim().slice(0, 4000) : '';
    const librarySummary =
      typeof body.librarySummary === 'string' ? body.librarySummary.trim().slice(0, 3000) : '';
    const preferredLanguage =
      typeof body.preferredLanguage === 'string'
        ? body.preferredLanguage.trim().slice(0, 40)
        : undefined;
    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is { role: 'user' | 'assistant'; content: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.content === 'string',
          )
          .map((item) => ({
            role: item.role,
            content: item.content.slice(0, 6000),
          }))
          .slice(-10)
      : [];

    if (!question) {
      res.status(400).json({ error: 'يرجى كتابة رسالتك أولاً.' });
      return;
    }

    const answer = await answerPlatformAssistant({
      userName: req.verifiedUser?.name || 'مستخدم',
      question,
      librarySummary,
      history,
      preferredLanguage,
    });
    res.json({ answer });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'تعذر الحصول على رد من المساعد الذكي.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/creative-svg', requireVerifiedAuth, async (req, res) => {
  try {
    const body = req.body as {
      prompt?: unknown;
      style?: unknown;
      aspectRatio?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 700) : '';
    const allowedStyles = new Set([
      'pharaonic-anime',
      'engineering',
      'poster',
      'minimal',
      'infographic',
    ]);
    const style =
      typeof body.style === 'string' && allowedStyles.has(body.style)
        ? (body.style as 'pharaonic-anime' | 'engineering' | 'poster' | 'minimal' | 'infographic')
        : 'pharaonic-anime';
    const aspectRatio =
      body.aspectRatio === '1:1' || body.aspectRatio === '4:3' || body.aspectRatio === '16:9'
        ? body.aspectRatio
        : '16:9';

    if (!prompt) {
      res.status(400).json({ error: 'يرجى كتابة وصف الصورة أو التصميم المطلوب.' });
      return;
    }

    const result = await generateCreativeSvgGraphic({ prompt, style, aspectRatio });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'تعذر توليد التصميم.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/ai/video-storyboard', requireVerifiedAuth, async (req, res) => {
  try {
    const body = req.body as {
      prompt?: unknown;
      durationSeconds?: unknown;
      style?: unknown;
    };

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 700) : '';
    const durationSeconds =
      typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)
        ? Math.max(12, Math.min(60, Math.round(body.durationSeconds)))
        : 24;
    const allowedStyles = new Set(['pharaonic-anime', 'educational', 'cinematic', 'tech']);
    const style =
      typeof body.style === 'string' && allowedStyles.has(body.style)
        ? (body.style as 'pharaonic-anime' | 'educational' | 'cinematic' | 'tech')
        : 'pharaonic-anime';

    if (!prompt) {
      res.status(400).json({ error: 'يرجى وصف فكرة الفيديو المطلوب.' });
      return;
    }

    const result = await generateVideoStoryboard({ prompt, durationSeconds, style });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'تعذر توليد سيناريو الفيديو.';
    res.status(502).json({ error: message });
  }
});

// Prevent API fallthrough to SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'المسار غير موجود.' });
});

// Safe global error handler (never leaks stack traces to clients)
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error('Unhandled server error:', err.message);
    res.status(400).json({ error: 'طلب غير صالح.' });
  },
);

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
