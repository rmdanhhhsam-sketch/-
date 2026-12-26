export type AuthProviderKind = 'google' | 'password';

export interface ActiveSessionUser {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  provider: AuthProviderKind;
  isCloudSynced: boolean;
}

export interface LibrarySection {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  color: string;
  order: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type BookStatus = 'uploaded' | 'analyzing' | 'ready' | 'error';

export interface BookRecord {
  id: string;
  ownerId: string;
  title: string;
  author: string;
  fileName: string;
  fileSizeBytes: number;
  pageCount: number;
  sectionIds: string[];
  status: BookStatus;
  readingProgress: number;
  extractedTextLength: number;
  chunkCount: number;
  aiExecutiveSummary: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BookChunkRecord {
  id: string;
  ownerId: string;
  bookId: string;
  chunkIndex: number;
  pageStart: number;
  pageEnd: number;
  content: string;
  createdAtMs: number;
}

export type ModuleType =
  | 'summary'
  | 'concepts'
  | 'chapter'
  | 'formulas'
  | 'quiz'
  | 'checklist'
  | 'notes';

export interface BookModuleRecord {
  id: string;
  ownerId: string;
  bookId: string;
  moduleType: ModuleType;
  title: string;
  order: number;
  content: string;
  pageRange: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessageRecord {
  id: string;
  ownerId: string;
  bookId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtMs: number;
}

export interface LayeredDiagramRecord {
  id: string;
  ownerId: string;
  bookId: string;
  title: string;
  prompt: string;
  svgContent: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export const MODULE_TYPE_LABELS: Record<ModuleType, string> = {
  summary: 'الملخص التنفيذي',
  concepts: 'المفاهيم الأساسية',
  chapter: 'شرح الفصول',
  formulas: 'القوانين والخطوات',
  quiz: 'اختبار ومراجعة',
  checklist: 'خطة تطبيق',
  notes: 'ملاحظات شخصية',
};

export const DEFAULT_SECTION_PRESETS = [
  { name: 'الهندسة والبرمجيات', description: 'كتب التصميم المعماري والأنظمة وهندسة البرمجيات', color: '#0f766e' },
  { name: 'الذكاء الاصطناعي والبيانات', description: 'أبحاث وتطبيقات تعلم الآلة والنماذج اللغوية', color: '#1d4ed8' },
  { name: 'الأمن السيبراني', description: 'مراجع حماية الأنظمة والتشفير وأمن المعلومات', color: '#334155' },
  { name: 'الإدارة والتطوير الذاتي', description: 'القيادة الهندسية وإدارة المشاريع والمراجع العامة', color: '#b45309' },
];

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function makeSafeId(prefix = 'id'): string {
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`.slice(0, 64);
}
