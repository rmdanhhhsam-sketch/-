import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB vault limit
export const MAX_INLINE_AI_PDF_BYTES = 18 * 1024 * 1024; // 18 MB direct multimodal PDF limit
const CHUNK_CHAR_LIMIT = 65_000; // safely below 80k blueprint bound
const MAX_TEXT_READ_BYTES = 4 * 1024 * 1024; // 4 MB UTF-8 text extraction cap

export type LibraryFileKind = 'pdf' | 'text' | 'image' | 'video' | 'audio' | 'other';

const BLOCKED_EXEC_EXTENSIONS = new Set([
  'exe',
  'msi',
  'bat',
  'cmd',
  'com',
  'scr',
  'ps1',
  'vbs',
  'vbe',
  'jsfl',
  'dll',
  'sys',
  'sh',
  'app',
  'dmg',
  'pkg',
]);

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'xml',
  'html',
  'htm',
  'css',
  'scss',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'java',
  'c',
  'h',
  'cpp',
  'hpp',
  'cs',
  'go',
  'rs',
  'php',
  'rb',
  'swift',
  'kt',
  'sql',
  'yaml',
  'yml',
  'toml',
  'ini',
  'cfg',
  'log',
  'tex',
  'rtf',
]);

const IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'bmp',
  'ico',
  'avif',
  'svg',
]);

const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'mkv', 'avi', 'ogv', 'm4v']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus']);

export interface ParsedPdfResult {
  pageCount: number;
  extractedText: string;
  chunks: Array<{
    chunkIndex: number;
    pageStart: number;
    pageEnd: number;
    content: string;
  }>;
  pdfBase64ForAi?: string;
}

export interface ParsedLibraryFileResult extends ParsedPdfResult {
  fileKind: LibraryFileKind;
}

export function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return '';
  return fileName.slice(dot + 1).trim().toLowerCase();
}

export function getFileExtensionLabel(fileName: string): string {
  const ext = getFileExtension(fileName);
  if (!ext) return 'FILE';
  return ext.slice(0, 6).toUpperCase();
}

export function isBlockedFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  return BLOCKED_EXEC_EXTENSIONS.has(ext);
}

export function getLibraryFileKind(fileName: string, mimeType = ''): LibraryFileKind {
  const ext = getFileExtension(fileName);
  const mime = mimeType.toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (IMAGE_EXTENSIONS.has(ext) || mime.startsWith('image/')) return 'image';
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith('video/')) return 'video';
  if (AUDIO_EXTENSIONS.has(ext) || mime.startsWith('audio/')) return 'audio';
  if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
    return 'text';
  }
  return 'other';
}

export function stripFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  return base.replace(/[_-]+/g, ' ').trim();
}

export async function validatePdfHeader(file: File): Promise<boolean> {
  if (file.size === 0 || file.size > MAX_PDF_BYTES) return false;
  const headerBuf = await file.slice(0, 8).arrayBuffer();
  const headerText = new TextDecoder('ascii').decode(headerBuf);
  return headerText.startsWith('%PDF-');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export async function parsePdfFile(file: File): Promise<ParsedPdfResult> {
  const buffer = await file.arrayBuffer();
  const copyForPdfJs = buffer.slice(0);
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(copyForPdfJs) });
  const pdfDoc = await loadingTask.promise;

  const pageCount = Math.max(1, Math.min(5000, pdfDoc.numPages));
  const pagesToExtract = Math.min(pageCount, 300);

  const chunks: ParsedPdfResult['chunks'] = [];
  let currentText = '';
  let currentPageStart = 1;
  let totalExtracted = '';

  for (let pageNum = 1; pageNum <= pagesToExtract; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    const stamped = pageText ? `[صفحة ${pageNum}]\n${pageText}\n\n` : '';
    if (stamped) {
      totalExtracted += stamped;
      if (currentText.length + stamped.length > CHUNK_CHAR_LIMIT && currentText.trim()) {
        chunks.push({
          chunkIndex: chunks.length,
          pageStart: currentPageStart,
          pageEnd: Math.max(currentPageStart, pageNum - 1),
          content: currentText.trim().slice(0, CHUNK_CHAR_LIMIT),
        });
        currentText = '';
        currentPageStart = pageNum;
      }
      currentText += stamped;
    }
  }

  if (currentText.trim() && chunks.length < 40) {
    chunks.push({
      chunkIndex: chunks.length,
      pageStart: currentPageStart,
      pageEnd: pagesToExtract,
      content: currentText.trim().slice(0, CHUNK_CHAR_LIMIT),
    });
  }

  const pdfBase64ForAi =
    file.size <= MAX_INLINE_AI_PDF_BYTES ? arrayBufferToBase64(buffer) : undefined;

  return {
    pageCount,
    extractedText: totalExtracted.trim(),
    chunks,
    pdfBase64ForAi,
  };
}

export async function parseAnyLibraryFile(file: File): Promise<ParsedLibraryFileResult> {
  const kind = getLibraryFileKind(file.name, file.type);

  if (kind === 'pdf') {
    const isRealPdf = await validatePdfHeader(file).catch(() => false);
    if (isRealPdf) {
      const parsed = await parsePdfFile(file);
      return { ...parsed, fileKind: 'pdf' };
    }
    return {
      pageCount: 1,
      extractedText: '',
      chunks: [],
      fileKind: 'other',
    };
  }

  if (kind === 'text') {
    const slice = file.size > MAX_TEXT_READ_BYTES ? file.slice(0, MAX_TEXT_READ_BYTES) : file;
    const rawText = (await slice.text()).replace(/\u0000/g, '').trim();
    const chunks: ParsedPdfResult['chunks'] = [];
    if (rawText) {
      for (let i = 0; i < rawText.length && chunks.length < 40; i += CHUNK_CHAR_LIMIT) {
        const piece = rawText.slice(i, i + CHUNK_CHAR_LIMIT).trim();
        if (!piece) continue;
        const pageStart = Math.floor(i / 2200) + 1;
        const pageEnd = Math.max(pageStart, Math.ceil((i + piece.length) / 2200));
        chunks.push({
          chunkIndex: chunks.length,
          pageStart,
          pageEnd,
          content: piece,
        });
      }
    }
    const pageCount = Math.max(1, Math.min(5000, Math.ceil(rawText.length / 2200)));
    return {
      pageCount,
      extractedText: rawText,
      chunks,
      fileKind: 'text',
    };
  }

  // Binary, office, images, audio, video, archives: stored safely in vault without crashing AI parsing
  return {
    pageCount: 1,
    extractedText: '',
    chunks: [],
    fileKind: kind,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} م.ب`;
}
