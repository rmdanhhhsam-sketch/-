import { auth } from './firebase';

async function getAuthHeaders(forceRefresh = false): Promise<HeadersInit> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('يرجى تسجيل الدخول بحساب موثّق أولاً.');
  }
  const token = await currentUser.getIdToken(forceRefresh);
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

// Automatically refreshes the Firebase ID token once silently if the server responds 401
async function authedPostJson<T>(url: string, body: unknown): Promise<{ res: Response; data: T & { error?: string } }> {
  let headers = await getAuthHeaders(false);
  let res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (res.status === 401 && auth.currentUser) {
    headers = await getAuthHeaders(true);
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  }

  const data = (await res.json()) as T & { error?: string };
  return { res, data };
}

export interface ApiAnalyzePdfResponse {
  executiveSummary: string;
  suggestedSection: string;
  modules: Array<{
    moduleType: 'summary' | 'concepts' | 'chapter' | 'formulas' | 'quiz' | 'checklist';
    title: string;
    pageRange: string;
    content: string;
  }>;
}

export async function callAnalyzePdfApi(payload: {
  title: string;
  pageCount: number;
  pdfBase64?: string;
  extractedText?: string;
  availableSections: string[];
}): Promise<ApiAnalyzePdfResponse> {
  const { res, data } = await authedPostJson<ApiAnalyzePdfResponse>('/api/ai/analyze-pdf', payload);
  if (!res.ok) {
    throw new Error(data.error || 'تعذر تحليل ملف PDF.');
  }
  return data;
}

export async function callBookChatApi(payload: {
  bookTitle: string;
  question: string;
  contextText: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  explanationDepth: 'concise' | 'detailed' | 'step-by-step';
}): Promise<string> {
  const { res, data } = await authedPostJson<{ answer?: string }>('/api/ai/chat', payload);
  if (!res.ok || !data.answer) {
    throw new Error(data.error || 'تعذر الحصول على إجابة.');
  }
  return data.answer;
}

export async function callGenerateSvgApi(payload: {
  bookTitle: string;
  prompt: string;
  contextExcerpt: string;
}): Promise<{ title: string; svg: string }> {
  const { res, data } = await authedPostJson<{ title?: string; svg?: string }>(
    '/api/ai/generate-svg-diagram',
    payload,
  );
  if (!res.ok || !data.svg) {
    throw new Error(data.error || 'تعذر إنشاء المخطط التوضيحي.');
  }
  return { title: data.title || payload.prompt, svg: data.svg };
}

export async function callPlatformAssistantApi(payload: {
  question: string;
  librarySummary: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  preferredLanguage?: string;
}): Promise<string> {
  const { res, data } = await authedPostJson<{ answer?: string }>('/api/ai/assistant', payload);
  if (!res.ok || !data.answer) {
    throw new Error(data.error || 'تعذر الحصول على رد من مساعد صَرْح الذكي.');
  }
  return data.answer;
}

export interface ApiCreativeSvgResponse {
  title: string;
  svg: string;
  imagePromptHint: string;
}

export async function callCreativeSvgApi(payload: {
  prompt: string;
  style: 'pharaonic-anime' | 'engineering' | 'poster' | 'minimal' | 'infographic';
  aspectRatio: '16:9' | '1:1' | '4:3';
}): Promise<ApiCreativeSvgResponse> {
  const { res, data } = await authedPostJson<Partial<ApiCreativeSvgResponse>>(
    '/api/ai/creative-svg',
    payload,
  );
  if (!res.ok || !data.svg) {
    throw new Error(data.error || 'تعذر توليد التصميم.');
  }
  return {
    title: data.title || payload.prompt,
    svg: data.svg,
    imagePromptHint: data.imagePromptHint || '',
  };
}

export interface ApiVideoStoryboardScene {
  sceneNumber: number;
  heading: string;
  narration: string;
  visualPrompt: string;
  durationSec: number;
  bgFrom: string;
  bgTo: string;
  accentColor: string;
}

export interface ApiVideoStoryboardResponse {
  title: string;
  overallMood: string;
  fullVideoPrompt: string;
  scenes: ApiVideoStoryboardScene[];
}

export async function callVideoStoryboardApi(payload: {
  prompt: string;
  durationSeconds: number;
  style: 'pharaonic-anime' | 'educational' | 'cinematic' | 'tech';
}): Promise<ApiVideoStoryboardResponse> {
  const { res, data } = await authedPostJson<Partial<ApiVideoStoryboardResponse>>(
    '/api/ai/video-storyboard',
    payload,
  );
  if (!res.ok || !Array.isArray(data.scenes) || data.scenes.length === 0) {
    throw new Error(data.error || 'تعذر توليد سيناريو الفيديو.');
  }
  return {
    title: data.title || payload.prompt,
    overallMood: data.overallMood || '',
    fullVideoPrompt: data.fullVideoPrompt || '',
    scenes: data.scenes,
  };
}
