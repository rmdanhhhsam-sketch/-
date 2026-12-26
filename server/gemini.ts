import { GoogleGenAI } from '@google/genai';

const MODEL = 'gemini-helium';

export const ai = new GoogleGenAI({
  apiKey: process.env['GEMINI_API_KEY'],
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export interface StructuredModule {
  moduleType: 'summary' | 'concepts' | 'chapter' | 'formulas' | 'quiz' | 'checklist';
  title: string;
  pageRange: string;
  content: string;
}

export interface PdfAnalysisResult {
  executiveSummary: string;
  suggestedSection: string;
  modules: StructuredModule[];
}

function getReadableApiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || msg.includes('403')) {
    return 'يرجى التحقق من مفتاح Gemini API في لوحة Settings > Secrets.';
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return 'تم بلوغ حد الاستخدام المؤقت لنموذج الذكاء الاصطناعي. يرجى المحاولة بعد قليل أو الترقية لخطة مدفوعة.';
  }
  return 'حدث خطأ أثناء معالجة الطلب عبر الذكاء الاصطناعي. يرجى المحاولة مرة أخرى.';
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw new Error(getReadableApiError(lastErr));
}

export async function analyzePdfDocument(params: {
  title: string;
  pageCount: number;
  pdfBase64?: string;
  extractedText?: string;
  availableSections: string[];
}): Promise<PdfAnalysisResult> {
  const systemInstruction = `أنت أستاذ أكاديمي وخبير هندسي محترف تعمل ضمن «صَرْح AI — منصة المعرفة والإبداع الذكي».
مهمتك تحليل ملف PDF المرفوع بدقة علمية ومهنية فائقة باللغة العربية الفصحى السلسة، وتقسيمه إلى خانات منظمة واحترافية تسهّل الفهم والمراجعة السريعة والعميقة.
- التزم التزاماً صارماً بالمحتوى الفعلي للمستند ولا تخترع حقائق غير موجودة فيه.
- حافظ على المصطلحات التقنية والهندسية الدقيقة بالإنجليزية بين قوسين بجانب معناها العربي الواضح عند الحاجة.
- استخدم تنسيق Markdown غني (عناوين فرعية، نقاط منظمة، خطوات مرقمة، جداول مقارنة عند الحاجة) داخل حقل content لكل خانة.
- أنشئ من 5 إلى 8 خانات متكاملة تغطي:
  1) summary: الملخص التنفيذي الشامل والهدف الرئيسي للكتاب/الملف.
  2) concepts: المفاهيم والمصطلحات المحورية مع تعريف دقيق ومثال تطبيقي.
  3) chapter: شرح تفصيلي لأهم الفصول أو الأقسام بالترتيب المنطقي مع الإشارة لأرقام الصفحات إن توفرت (يمكن إنشاء أكثر من خانة chapter للملفات الكبيرة).
  4) formulas: القوانين أو الأطر العملية أو خطوات التنفيذ أو الأكواد/النماذج المذكورة في المستند.
  5) quiz: 5 إلى 7 أسئلة مراجعة واختبار فهم مع الإجابات النموذجية الدقيقة.
  6) checklist: خطة تطبيق عملية ونقاط مراجعة سريعة مرتبة.
- اختر suggestedSection من القائمة المتاحة إن كان هناك تطابق واضح، أو اقترح اسماً مناسباً وقصيراً.`;

  const userPrompt = `عنوان الملف: ${params.title}
عدد الصفحات: ${params.pageCount}
الخانات المتوفرة حالياً في مكتبة المستخدم: ${params.availableSections.join('، ') || 'لا توجد خانات مخصصة بعد'}

حلّل المستند التالي وقدّم شرحاً احترافياً دقيقاً ومقسماً إلى خانات واضحة.`;

  const inputBlocks: Array<
    | { type: 'document'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];

  if (params.pdfBase64) {
    inputBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: params.pdfBase64,
    });
    inputBlocks.push({
      type: 'text',
      text: userPrompt,
    });
  } else {
    const trimmedText = (params.extractedText || '').slice(0, 120_000);
    inputBlocks.push({
      type: 'text',
      text: `${userPrompt}\n\n--- النص المستخرج من ملف PDF ---\n${trimmedText}`,
    });
  }

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: inputBlocks,
      generation_config: {
        thinking_level: 'medium',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executiveSummary: {
              type: 'string',
              description: 'ملخص تنفيذي شامل ودقيق في فقرة أو فقرتين باللغة العربية.',
            },
            suggestedSection: {
              type: 'string',
              description: 'أنسب خانة/تصنيف لهذا الملف.',
            },
            modules: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  moduleType: {
                    type: 'string',
                    enum: ['summary', 'concepts', 'chapter', 'formulas', 'quiz', 'checklist'],
                  },
                  title: { type: 'string' },
                  pageRange: { type: 'string' },
                  content: { type: 'string' },
                },
                required: ['moduleType', 'title', 'pageRange', 'content'],
              },
            },
          },
          required: ['executiveSummary', 'suggestedSection', 'modules'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty response from model');
    const parsed = JSON.parse(raw) as PdfAnalysisResult;
    if (!parsed.executiveSummary || !Array.isArray(parsed.modules) || parsed.modules.length === 0) {
      throw new Error('Incomplete structured output');
    }
    return {
      executiveSummary: String(parsed.executiveSummary).slice(0, 11500),
      suggestedSection: String(parsed.suggestedSection || '').slice(0, 80),
      modules: parsed.modules.slice(0, 12).map((m) => ({
        moduleType: ['summary', 'concepts', 'chapter', 'formulas', 'quiz', 'checklist'].includes(
          m.moduleType,
        )
          ? m.moduleType
          : 'chapter',
        title: String(m.title || 'قسم بدون عنوان').slice(0, 190),
        pageRange: String(m.pageRange || '').slice(0, 50),
        content: String(m.content || '').slice(0, 55000),
      })),
    };
  });
}

export async function answerBookQuestion(params: {
  bookTitle: string;
  question: string;
  contextText: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  explanationDepth: 'concise' | 'detailed' | 'step-by-step';
}): Promise<string> {
  const depthInstruction =
    params.explanationDepth === 'concise'
      ? 'قدّم إجابة مختصرة ومركّزة ومباشرة دون إطالة.'
      : params.explanationDepth === 'step-by-step'
        ? 'اشرح الإجابة خطوة بخطوة بأسلوب تعليمي واضح مع أمثلة عملية وترتيب مرقم.'
        : 'قدّم شرحاً تفصيلياً احترافياً دقيقاً يغطي كل الجوانب والأدلة الواردة في المستند.';

  const systemInstruction = `أنت مساعد الشرح الذكي داخل «صَرْح AI — منصة المعرفة والإبداع الذكي».
تجيب عن أسئلة المستخدم بدقة عالية باللغة العربية استناداً إلى محتوى الكتاب/الملف: «${params.bookTitle}».
- ${depthInstruction}
- اذكر أرقام الصفحات أو الأقسام إن وجدت في النص المرجعي.
- إذا لم ترد المعلومة في النص المرجعي، وضّح ذلك بأمانة ثم أضف شرحاً عاماً موجزاً مع التنبيه الصريح أنه إضافة معرفية خارج نص الملف.
- استخدم Markdown واضح ومنسق.`;

  const historyLines = params.history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'المستخدم' : 'المساعد'}: ${h.content.slice(0, 1200)}`)
    .join('\n\n');

  const prompt = `النص المرجعي من الكتاب:
${params.contextText.slice(0, 95_000)}

${historyLines ? `--- سياق المحادثة السابقة ---\n${historyLines}\n` : ''}
--- سؤال المستخدم الحالي ---
${params.question.slice(0, 4000)}`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      generation_config: { thinking_level: 'medium' },
      store: false,
    });
    const text = interaction.output_text?.trim();
    if (!text) throw new Error('Empty chat response');
    return text.slice(0, 29000);
  });
}

export async function generateLayeredSvgDiagram(params: {
  bookTitle: string;
  prompt: string;
  contextExcerpt: string;
}): Promise<{ title: string; svg: string }> {
  const systemInstruction = `أنت مصمم رسوم هندسية وتعليمية متجهية (SVG) محترف تعمل ضمن «صَرْح AI — منصة المعرفة والإبداع الذكي».
أنشئ مخططاً تعليمياً أو خريطة ذهنية أو معمارية واضحة وعالية الجودة بصيغة SVG متوافقة تماماً مع اللغة العربية (اتجاه RTL ونصوص عربية واضحة قصيرة).
قواعد إلزامية لتوليد SVG قابل للتعديل بالطبقات:
1. استخدم viewBox="0 0 960 560" و width="960" height="560" و xmlns="http://www.w3.org/2000/svg".
2. قسّم المحتوى إلى 4 إلى 6 طبقات <g> مستقلة ومنظمة، كل طبقة تحتوي على سمة id فريدة و data-layer-name باسم عربي واضح (مثال: id="layer-bg" data-layer-name="الخلفية والشبكة"، id="layer-title" data-layer-name="العنوان الرئيسي"، id="layer-nodes" data-layer-name="العقد والمفاهيم"، id="layer-arrows" data-layer-name="الروابط والأسهم"، id="layer-notes" data-layer-name="ملاحظات وتفاصيل").
3. ممنوع تماماً استخدام <script> أو <foreignObject> أو روابط خارجية (href/xlink:href إلى http) أو event handlers (onclick إلخ).
4. استخدم خط font-family="Cairo, IBM Plex Sans Arabic, sans-serif" ونصوصاً مقروءة وواضحة بألوان متناسقة احترافية: خلفية هادئة (#f8fafc أو #0f172a)، كحلي (#0f172a / #1e293b)، أخضر فيروزي هندسي (#0f766e / #14b8a6)، وأبيض أو رمادي فاتح للتفاصيل.
5. اجعل المسافات منظمة بدون تداخل بين النصوص أو الصناديق.
6. أرجع JSON يحتوي على title و svg فقط.`;

  const userPrompt = `الكتاب: ${params.bookTitle}
المطلوب رسمه: ${params.prompt.slice(0, 500)}
مقتطف سياقي من المحتوى:
${params.contextExcerpt.slice(0, 18000)}`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: userPrompt,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            svg: { type: 'string', description: 'Complete valid <svg>...</svg> markup with layered <g data-layer-name="..."> groups.' },
          },
          required: ['title', 'svg'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty SVG response');
    const parsed = JSON.parse(raw) as { title?: string; svg?: string };
    const svg = (parsed.svg || '').trim();
    if (!svg.startsWith('<svg') || !svg.includes('</svg>')) {
      throw new Error('Model returned invalid SVG markup');
    }
    return {
      title: String(parsed.title || params.prompt.slice(0, 60)).slice(0, 150),
      svg: svg.slice(0, 145000),
    };
  });
}

export async function answerPlatformAssistant(params: {
  userName: string;
  question: string;
  librarySummary: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  preferredLanguage?: string;
}): Promise<string> {
  const langRule = params.preferredLanguage
    ? `\n- أجب دائماً بنفس لغة المستخدم المطلوبة أو لغة الواجهة الحالية (${params.preferredLanguage}).`
    : '';
  const systemInstruction = `أنت «مساعد صَرْح الذكي» الرسمي داخل «صَرْح AI — منصة المعرفة والإبداع الذكي».
دورك مساعدة المستخدم (${params.userName}) في أي سؤال يتعلق بـ:
1. استخدام المنصة (رفع ملفات PDF متعددة، تنظيم الخانات والتصنيفات، البحث السريع، مؤقت التركيز الدراسي، الوضع الداكن والفاتح، شرح الكتب والمخططات، واستوديو الصور والفيديو).
2. الشرح الهندسي والأكاديمي والعلمي والبرمجي بأسلوب واضح ومبسّط واحترافي مع أمثلة عملية.
3. صياغة أفكار وخطط دراسية وتلخيص مواضيع أو كتابة أوامر (Prompts) احترافية لتوليد الصور والفيديوهات والمخططات.
4. الإجابة عن الاستفسارات العامة بأمانة ودقة.${langRule}
- استخدم تنسيق Markdown منظم (عناوين، نقاط، خطوات مرقمة، أمثلة) عند الحاجة.
- إذا طلب المستخدم توليد صورة أو تصميم مرئي أو فيديو، ساعده بصياغة فكرة أو سكريبت/أمر احترافي واضح، وأرشده لاستخدام قسم «استوديو الصور والفيديو» في القائمة الجانبية لتوليد الرسوم المتجهية (SVG) أو الفيديو المتحرك (Storyboard + WebM) مباشرة.`;

  const historyLines = params.history
    .slice(-10)
    .map((h) => `${h.role === 'user' ? 'المستخدم' : 'المساعد'}: ${h.content.slice(0, 1500)}`)
    .join('\n\n');

  const prompt = `${params.librarySummary ? `--- ملخص مكتبة المستخدم الحالية ---\n${params.librarySummary.slice(0, 2500)}\n\n` : ''}${
    historyLines ? `--- سياق المحادثة السابقة ---\n${historyLines}\n\n` : ''
  }--- رسالة المستخدم الحالية ---\n${params.question.slice(0, 4000)}`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: prompt,
      generation_config: { thinking_level: 'medium' },
      store: false,
    });
    const text = interaction.output_text?.trim();
    if (!text) throw new Error('Empty assistant response');
    return text.slice(0, 29000);
  });
}

export interface CreativeSvgResult {
  title: string;
  svg: string;
  imagePromptHint: string;
}

export async function generateCreativeSvgGraphic(params: {
  prompt: string;
  style: 'pharaonic-anime' | 'engineering' | 'poster' | 'minimal' | 'infographic';
  aspectRatio: '16:9' | '1:1' | '4:3';
}): Promise<CreativeSvgResult> {
  const dimensions =
    params.aspectRatio === '1:1'
      ? { width: 800, height: 800 }
      : params.aspectRatio === '4:3'
        ? { width: 880, height: 660 }
        : { width: 960, height: 540 };

  const styleDescriptions: Record<typeof params.style, string> = {
    'pharaonic-anime':
      'أسلوب فني فرعوني عصري بروح الأنمي: سماء غروب ذهبية أو ليل أزرق كحلي مع أهرامات، هالات ضوئية ناعمة، نجوم، ذهبي دافئ (#fbbf24) وفيروزي (#14b8a6).',
    engineering:
      'تصميم هندسي معماري/تقني نظيف: شبكة خفيفة، بطاقات منظمة، أيقونات هندسية وأسهم دقيقة، كحلي وفيروزي وأبيض.',
    poster:
      'بوستر احترافي جريء ومتوازن بألوان غنية وتدرجات لونية (linearGradient / radialGradient) مع عنوان عربي واضح وبارز.',
    minimal:
      'تصميم عصري بسيط (Minimalist) بمساحات بيضاء مريحة، أشكال هندسية متوازنة وألوان هادئة راقية.',
    infographic:
      'إنفوجرافيك تعليمي مرتب يقسم الفكرة إلى خطوات أو بطاقات بصرية متناسقة سهلة القراءة باللغة العربية.',
  };

  const systemInstruction = `أنت مصمم جرافيك ورسوم متجهية (SVG) فائق الاحتراف في «صَرْح AI — منصة المعرفة والإبداع الذكي».
مهمتك إنشاء لوحة بصرية أو تصميم فني أو إنفوجرافيك متكامل بصيغة SVG متوافق مع العربية (RTL) وفق الوصف والأسلوب المطلوبين.
قواعد إلزامية:
1. استخدم viewBox="0 0 ${dimensions.width} ${dimensions.height}" و width="${dimensions.width}" height="${dimensions.height}" و xmlns="http://www.w3.org/2000/svg".
2. استخدم <defs> لتعريف تدرجات لونية (linearGradient / radialGradient) وظلال خفيفة تضفي عمقاً وجودة بصرية حقيقية.
3. أضف طبقات <g> غنية بالتفاصيل (خلفية متدرجة، عناصر فنية/هندسية، زخارف وإضاءة، نصوص عربية واضحة قصيرة بخط font-family="Cairo, IBM Plex Sans Arabic, sans-serif").
4. ممنوع تماماً استخدام <script> أو <foreignObject> أو روابط خارجية (href/xlink:href إلى http) أو event handlers أو <image>.
5. تجنب تداخل النصوص مع الحواف أو بعضها البعض؛ حافظ على هوامش مريحة (padding >= 40px).
6. أرجع JSON يحتوي على:
   - title: عنوان عربي قصير وجذاب للتصميم.
   - svg: كود <svg>...</svg> كامل وصحيح.
   - imagePromptHint: وصف إنجليزي احترافي جاهز للاستخدام في مولدات الصور الواقعية لمن أراد توليد نسخة فوتوغرافية.`;

  const userPrompt = `الوصف المطلوب: ${params.prompt.slice(0, 700)}
الأسلوب البصري: ${styleDescriptions[params.style]}
الأبعاد: ${dimensions.width}×${dimensions.height}`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: userPrompt,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            svg: { type: 'string' },
            imagePromptHint: { type: 'string' },
          },
          required: ['title', 'svg', 'imagePromptHint'],
        },
      },
      store: false,
    });
    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty SVG response');
    const parsed = JSON.parse(raw) as Partial<CreativeSvgResult>;
    const svg = (parsed.svg || '').trim();
    if (!svg.startsWith('<svg') || !svg.includes('</svg>')) {
      throw new Error('Model returned invalid SVG markup');
    }
    return {
      title: String(parsed.title || params.prompt.slice(0, 60)).slice(0, 120),
      svg: svg.slice(0, 145000),
      imagePromptHint: String(parsed.imagePromptHint || '').slice(0, 1200),
    };
  });
}

export interface VideoStoryboardScene {
  sceneNumber: number;
  heading: string;
  narration: string;
  visualPrompt: string;
  durationSec: number;
  bgFrom: string;
  bgTo: string;
  accentColor: string;
}

export interface VideoStoryboardResult {
  title: string;
  overallMood: string;
  fullVideoPrompt: string;
  scenes: VideoStoryboardScene[];
}

export async function generateVideoStoryboard(params: {
  prompt: string;
  durationSeconds: number;
  style: 'pharaonic-anime' | 'educational' | 'cinematic' | 'tech';
}): Promise<VideoStoryboardResult> {
  const clampedDuration = Math.max(12, Math.min(60, Math.round(params.durationSeconds)));
  const sceneCount = clampedDuration <= 18 ? 3 : clampedDuration <= 32 ? 4 : 5;
  const perScene = Math.max(4, Math.round(clampedDuration / sceneCount));

  const systemInstruction = `أنت مخرج فيديو وسيناريست محترف في «صَرْح AI — منصة المعرفة والإبداع الذكي».
أنشئ سيناريو فيديو (Storyboard) احترافياً وممتعاً باللغة العربية جاهزاً للعرض المتحرك والتصدير كفيديو WebM عبر لوحة العرض التفاعلية.
- أنشئ بالضبط ${sceneCount} مشاهد مترابطة، مدة كل مشهد نحو ${perScene} ثوانٍ.
- اختر ألوان خلفية Hex دقيقة ومتناسقة (مثل #071022 و #134e4a أو #1e1b4b و #78350f) مع لون تمييز accentColor متباين وواضح (مثل #fbbf24 أو #2dd4bf أو #38bdf8).
- اجعل العنوان heading قصيراً وجذاباً (3 إلى 7 كلمات) والنص narration واضحاً وقابلاً للقراءة أثناء العرض (جملتان كحد أقصى).
- اكتب visualPrompt بالإنجليزية بدقة سينمائية جاهزاً لأي نموذج توليد فيديو بالذكاء الاصطناعي.
- اكتب fullVideoPrompt بالإنجليزية يلخّص الفيديو كاملاً.`;

  const styleLabels: Record<typeof params.style, string> = {
    'pharaonic-anime': 'أنمي حضارة فرعونية مصرية بأهرامات وإضاءة ذهبية سحرية',
    educational: 'فيديو تعليمي هندسي واضح ومرتب بألوان احترافية هادئة',
    cinematic: 'أسلوب سينمائي درامي بإضاءة عميقة وانتقالات ناعمة',
    tech: 'أسلوب تقني حديث (Tech Motion Graphics) بألوان كحلي وفيروزي مضيء',
  };

  const userPrompt = `فكرة الفيديو: ${params.prompt.slice(0, 700)}
المدة الإجمالية التقريبية: ${clampedDuration} ثانية
الأسلوب البصري: ${styleLabels[params.style]}`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: userPrompt,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            overallMood: { type: 'string' },
            fullVideoPrompt: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sceneNumber: { type: 'number' },
                  heading: { type: 'string' },
                  narration: { type: 'string' },
                  visualPrompt: { type: 'string' },
                  durationSec: { type: 'number' },
                  bgFrom: { type: 'string' },
                  bgTo: { type: 'string' },
                  accentColor: { type: 'string' },
                },
                required: [
                  'sceneNumber',
                  'heading',
                  'narration',
                  'visualPrompt',
                  'durationSec',
                  'bgFrom',
                  'bgTo',
                  'accentColor',
                ],
              },
            },
          },
          required: ['title', 'overallMood', 'fullVideoPrompt', 'scenes'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty storyboard response');
    const parsed = JSON.parse(raw) as Partial<VideoStoryboardResult>;
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
    if (rawScenes.length === 0) throw new Error('No scenes returned');

    const safeHex = (val: unknown, fallback: string) =>
      typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;

    return {
      title: String(parsed.title || params.prompt.slice(0, 60)).slice(0, 140),
      overallMood: String(parsed.overallMood || styleLabels[params.style]).slice(0, 120),
      fullVideoPrompt: String(parsed.fullVideoPrompt || '').slice(0, 2000),
      scenes: rawScenes.slice(0, 8).map((s, idx) => ({
        sceneNumber: idx + 1,
        heading: String(s.heading || `المشهد ${idx + 1}`).slice(0, 90),
        narration: String(s.narration || '').slice(0, 420),
        visualPrompt: String(s.visualPrompt || '').slice(0, 600),
        durationSec: Math.max(3, Math.min(15, Math.round(Number(s.durationSec) || perScene))),
        bgFrom: safeHex(s.bgFrom, '#071022'),
        bgTo: safeHex(s.bgTo, '#134e4a'),
        accentColor: safeHex(s.accentColor, '#fbbf24'),
      })),
    };
  });
}

// Static base English dictionary for safe, prompt-injection-free translation into any language
const UI_DICT_BASE_EN: Record<string, string> = {
  brandName: 'SARH',
  brandSubtitle: 'Smart Knowledge & Creative Platform',
  navFeatures: 'Features',
  navStudio: 'AI & Studio',
  navSecurity: 'Security',
  navContact: 'Contact',
  googleSignInBtn: 'Sign in with Google',
  googleContinueBtn: 'Continue quickly with Google (Gmail)',
  emailTabLogin: 'Sign In',
  emailTabRegister: 'Create Account',
  emailLoginBtn: 'Sign in with Email',
  emailRegisterBtn: 'Create Account & Send Verification',
  emailResetBtn: 'Send Password Reset Link',
  forgotPassword: 'Forgot password?',
  backToLogin: 'Back to sign in',
  orDivider: 'OR',
  fullNameLabel: 'Full Name *',
  specialtyLabel: 'Specialty / Title (optional)',
  emailLabel: 'Email Address *',
  passwordLabel: 'Password *',
  confirmPasswordLabel: 'Confirm Password *',
  heroEyebrow: 'Egyptian Pyramids Heritage · Knowledge & AI in One Place',
  heroTitle: 'SARH AI — Smart Knowledge & Creative Platform',
  heroDesc: 'Sign in with Google or create a new email account to access your library, smart AI assistant, and image & video studio.',
  sidebarAllBooks: 'All Books',
  sidebarFavorites: 'Favorites',
  sidebarAiGroup: 'AI & Contact',
  sidebarAssistant: 'Sarh AI Assistant',
  sidebarStudio: 'Image & Video Studio',
  sidebarContact: 'Contact Us (Gmail)',
  sidebarSections: 'Sections & Categories',
  sidebarAddSection: 'Add',
  logout: 'Sign Out',
  uploadPdf: 'Upload PDF',
  searchPlaceholder: 'Search your books & summaries...',
  filterAll: 'All',
  filterReady: 'Analyzed',
  filterPending: 'Pending',
  filterFav: 'Favorites',
  sortNewest: 'Newest',
  sortProgress: 'Highest Progress',
  sortPages: 'Most Pages',
  sortTitle: 'A–Z',
  statusReady: 'Ready & Split',
  statusAnalyzing: 'Analyzing...',
  statusError: 'Retry Analysis',
  statusUploaded: 'Uploaded',
  emptyTitle: 'Start by uploading your first book or PDF',
  emptyDesc: 'Upload one or multiple files at once, organize them into custom sections, and let AI split each PDF into summary, concepts, chapters, and quizzes.',
  emptyNoMatch: 'No books match your search or filter',
  emptyBtn: 'Upload PDFs Now',
  bannerWelcome: 'Welcome back,',
  bannerTagline: 'SARH AI · Timeless Heritage Meets Intelligent Creation',
  bannerBooks: 'books',
  bannerReady: 'AI analyzed',
  bannerSections: 'sections',
  bannerPages: 'pages',
  bannerAvgProgress: 'Average Reading Progress',
  bannerChatbotBtn: 'AI Chat',
  bannerStudioBtn: 'Image & Video',
  backTitle: 'Go Back (right-click for history)',
  forwardTitle: 'Go Forward (right-click for history)',
  homeTitle: 'Return Home',
  stayInsideNotice: 'You are safely inside the platform — use the navigation arrows at the top to move between pages.',
  lightMode: 'Light Mode',
  darkMode: 'Dark Mode',
  langTitle: 'Change Language',
  langSearchPlaceholder: 'Search any language...',
  langCustomPlaceholder: 'Type any other language (e.g. Urdu, Swedish)...',
  langTranslateBtn: 'Translate',
  langTranslating: 'Translating...',
  assistantHeader: 'Sarh AI Assistant',
  assistantSub: 'Interactive AI chatbot ready to help with study, engineering, books, and creative ideas',
  assistantPlaceholder: 'Type your question or request here... (Enter to send)',
  assistantSend: 'Send',
  assistantClear: 'Clear',
  studioHeader: 'AI Image & Video Studio',
  studioSub: 'Generate instant SVG/PNG artwork & posters, or build animated videos downloadable as WebM.',
  studioTabImages: 'Images & Artwork',
  studioTabVideos: 'Animated Video Maker',
  contactEyebrow: 'Our Official Gmail Contact Channel',
  contactTitle: 'Contact us directly anytime',
  contactDesc: 'Have a question, feature request, support need, or partnership idea? Send a message directly via Gmail and we will reply promptly.',
  contactFormTitle: 'Compose & send via Gmail',
  contactName: 'Your Name',
  contactTopic: 'Topic',
  contactSubject: 'Subject',
  contactMessage: 'Message Details',
  contactGmailBtn: 'Send directly via Gmail',
  contactMailAppBtn: 'Mail App',
  contactFaqTitle: 'Quick FAQ',
  footerCopy: '© 2026 SARH AI — Smart Knowledge & Creative Platform',
  footerTag: 'Fully secured digital study, library & creative workspace',
  quickActionsTitle: 'Quick Actions',
  verifiedGoogle: 'Verified Google Account',
  verifiedEmail: 'Verified Email Account',
};

const translatedDictCache = new Map<string, { dir: 'rtl' | 'ltr'; dict: Record<string, string> }>();

export async function translateUiDictionary(targetLanguage: string): Promise<{
  dir: 'rtl' | 'ltr';
  dict: Record<string, string>;
}> {
  const key = targetLanguage.trim().toLowerCase();
  const cached = translatedDictCache.get(key);
  if (cached) return cached;

  const systemInstruction = `You are a professional software localization translator.
Translate every string value in the provided JSON UI dictionary into the requested target language accurately, naturally, and concisely (keep UI button labels short).
Keep the exact same JSON keys unchanged. Keep "SARH", "AI", "PDF", "Gmail", "SVG", "PNG", "WebM" intact where appropriate.
Also indicate whether the target language is written right-to-left ("rtl") or left-to-right ("ltr").`;

  const userPrompt = `Target language: ${targetLanguage}\n\nBase UI dictionary JSON:\n${JSON.stringify(UI_DICT_BASE_EN)}`;

  return withRetry(async () => {
    const interaction = await ai.interactions.create({
      model: MODEL,
      system_instruction: systemInstruction,
      input: userPrompt,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            dir: { type: 'string', enum: ['rtl', 'ltr'] },
            translations: {
              type: 'object',
              description: 'Object with the exact same keys as the base dictionary mapped to translated strings.',
            },
          },
          required: ['dir', 'translations'],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error('Empty translation response');
    const parsed = JSON.parse(raw) as { dir?: 'rtl' | 'ltr'; translations?: Record<string, unknown> };
    const safeDict: Record<string, string> = { ...UI_DICT_BASE_EN };
    if (parsed.translations && typeof parsed.translations === 'object') {
      for (const dictKey of Object.keys(UI_DICT_BASE_EN)) {
        const candidate = parsed.translations[dictKey];
        if (typeof candidate === 'string' && candidate.trim()) {
          safeDict[dictKey] = candidate.trim().slice(0, 300);
        }
      }
    }
    const result = {
      dir: (parsed.dir === 'rtl' ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
      dict: safeDict,
    };
    if (translatedDictCache.size < 60) {
      translatedDictCache.set(key, result);
    }
    return result;
  });
}
