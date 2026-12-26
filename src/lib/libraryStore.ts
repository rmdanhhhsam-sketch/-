import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import { deletePdfBlobFromVault } from './pdfVault';
import {
  DEFAULT_SECTION_PRESETS,
  HEX_COLOR_REGEX,
  makeSafeId,
  type ActiveSessionUser,
  type BookChunkRecord,
  type BookModuleRecord,
  type BookRecord,
  type BookStatus,
  type ChatMessageRecord,
  type LayeredDiagramRecord,
  type LibrarySection,
  type ModuleType,
} from '../types/library';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function localKey(uid: string, slice: string): string {
  return `hr_lib_v1::${uid}::${slice}`;
}

function readLocal<T>(uid: string, slice: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(localKey(uid, slice));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(uid: string, slice: string, value: T): void {
  try {
    localStorage.setItem(localKey(uid, slice), JSON.stringify(value));
  } catch (err) {
    console.warn('Local storage write failed:', err);
  }
}

function clampColor(color: string): string {
  return HEX_COLOR_REGEX.test(color) ? color : '#0f766e';
}

// ---------- Profile Sync ----------
export async function ensureUserProfile(user: ActiveSessionUser): Promise<void> {
  if (!user.isCloudSynced) return;
  const profilePath = `users/${user.uid}/private/profile`;
  const ref = doc(db, 'users', user.uid, 'private', 'profile');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        email: (user.email || 'user@example.com').slice(0, 254),
        displayName: (user.displayName || 'مستخدم').slice(0, 120),
        provider: user.provider,
        ...(user.photoUrl ? { photoUrl: user.photoUrl.slice(0, 500) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: (user.email || 'user@example.com').slice(0, 254),
        displayName: (user.displayName || 'مستخدم').slice(0, 120),
        ...(user.photoUrl ? { photoUrl: user.photoUrl.slice(0, 500) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

// ---------- Sections (خانات) ----------
export async function listSections(user: ActiveSessionUser): Promise<LibrarySection[]> {
  if (!user.isCloudSynced) {
    return readLocal<LibrarySection[]>(user.uid, 'sections', []);
  }
  const path = `users/${user.uid}/sections`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'sections'),
      where('ownerId', '==', user.uid),
      orderBy('order', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || user.uid),
        name: String(data.name || ''),
        description: String(data.description || ''),
        color: clampColor(String(data.color || '#0f766e')),
        order: Number(data.order ?? 0),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function seedDefaultSections(user: ActiveSessionUser): Promise<LibrarySection[]> {
  const existing = await listSections(user);
  if (existing.length > 0) return existing;

  const created: LibrarySection[] = [];
  if (!user.isCloudSynced) {
    const now = Date.now();
    DEFAULT_SECTION_PRESETS.forEach((preset, idx) => {
      created.push({
        id: makeSafeId('sec'),
        ownerId: user.uid,
        name: preset.name,
        description: preset.description,
        color: preset.color,
        order: idx,
        createdAtMs: now,
        updatedAtMs: now,
      });
    });
    writeLocal(user.uid, 'sections', created);
    return created;
  }

  const path = `users/${user.uid}/sections`;
  try {
    const batch = writeBatch(db);
    DEFAULT_SECTION_PRESETS.forEach((preset, idx) => {
      const id = makeSafeId('sec');
      const ref = doc(db, 'users', user.uid, 'sections', id);
      batch.set(ref, {
        ownerId: user.uid,
        name: preset.name,
        description: preset.description,
        color: preset.color,
        order: idx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const now = Date.now();
      created.push({
        id,
        ownerId: user.uid,
        name: preset.name,
        description: preset.description,
        color: preset.color,
        order: idx,
        createdAtMs: now,
        updatedAtMs: now,
      });
    });
    await batch.commit();
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createSection(
  user: ActiveSessionUser,
  input: { name: string; description: string; color: string; order: number },
): Promise<LibrarySection> {
  const id = makeSafeId('sec');
  const name = input.name.trim().slice(0, 80);
  const description = input.description.trim().slice(0, 300);
  const color = clampColor(input.color);
  const order = Math.max(0, Math.min(10000, Math.round(input.order)));
  const now = Date.now();

  const record: LibrarySection = {
    id,
    ownerId: user.uid,
    name,
    description,
    color,
    order,
    createdAtMs: now,
    updatedAtMs: now,
  };

  if (!user.isCloudSynced) {
    const current = readLocal<LibrarySection[]>(user.uid, 'sections', []);
    writeLocal(user.uid, 'sections', [...current, record]);
    return record;
  }

  const path = `users/${user.uid}/sections/${id}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'sections', id), {
      ownerId: user.uid,
      name,
      description,
      color,
      order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSection(
  user: ActiveSessionUser,
  sectionId: string,
  input: { name: string; description: string; color: string; order: number },
): Promise<void> {
  const name = input.name.trim().slice(0, 80);
  const description = input.description.trim().slice(0, 300);
  const color = clampColor(input.color);
  const order = Math.max(0, Math.min(10000, Math.round(input.order)));

  if (!user.isCloudSynced) {
    const current = readLocal<LibrarySection[]>(user.uid, 'sections', []);
    writeLocal(
      user.uid,
      'sections',
      current.map((s) =>
        s.id === sectionId ? { ...s, name, description, color, order, updatedAtMs: Date.now() } : s,
      ),
    );
    return;
  }

  const path = `users/${user.uid}/sections/${sectionId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'sections', sectionId), {
      name,
      description,
      color,
      order,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSection(user: ActiveSessionUser, sectionId: string): Promise<void> {
  if (!user.isCloudSynced) {
    const current = readLocal<LibrarySection[]>(user.uid, 'sections', []);
    writeLocal(
      user.uid,
      'sections',
      current.filter((s) => s.id !== sectionId),
    );
    const books = readLocal<BookRecord[]>(user.uid, 'books', []);
    writeLocal(
      user.uid,
      'books',
      books.map((b) => ({
        ...b,
        sectionIds: b.sectionIds.filter((id) => id !== sectionId),
      })),
    );
    return;
  }

  const path = `users/${user.uid}/sections/${sectionId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'sections', sectionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Books ----------
export async function listBooks(user: ActiveSessionUser): Promise<BookRecord[]> {
  if (!user.isCloudSynced) {
    return readLocal<BookRecord[]>(user.uid, 'books', []).sort(
      (a, b) => b.createdAtMs - a.createdAtMs,
    );
  }
  const path = `users/${user.uid}/books`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'books'),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || user.uid),
        title: String(data.title || ''),
        author: String(data.author || ''),
        fileName: String(data.fileName || ''),
        fileSizeBytes: Number(data.fileSizeBytes ?? 0),
        pageCount: Number(data.pageCount ?? 1),
        sectionIds: Array.isArray(data.sectionIds)
          ? data.sectionIds.filter((x): x is string => typeof x === 'string').slice(0, 10)
          : [],
        status: (['uploaded', 'analyzing', 'ready', 'error'].includes(String(data.status))
          ? String(data.status)
          : 'uploaded') as BookStatus,
        readingProgress: Number(data.readingProgress ?? 0),
        extractedTextLength: Number(data.extractedTextLength ?? 0),
        chunkCount: Number(data.chunkCount ?? 0),
        aiExecutiveSummary: String(data.aiExecutiveSummary || ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createBookRecord(
  user: ActiveSessionUser,
  input: {
    id?: string;
    title: string;
    author: string;
    fileName: string;
    fileSizeBytes: number;
    pageCount: number;
    sectionIds: string[];
    extractedTextLength: number;
    chunkCount: number;
    status?: BookStatus;
  },
): Promise<BookRecord> {
  const id = input.id || makeSafeId('book');
  const title = input.title.trim().slice(0, 200) || 'كتاب جديد';
  const author = input.author.trim().slice(0, 120);
  const fileName = input.fileName.trim().slice(0, 240) || 'document.pdf';
  const fileSizeBytes = Math.max(1, Math.min(52428800, Math.round(input.fileSizeBytes)));
  const pageCount = Math.max(1, Math.min(5000, Math.round(input.pageCount)));
  const sectionIds = Array.from(new Set(input.sectionIds)).slice(0, 10);
  const status: BookStatus = input.status || 'uploaded';
  const extractedTextLength = Math.max(0, Math.min(20000000, Math.round(input.extractedTextLength)));
  const chunkCount = Math.max(0, Math.min(500, Math.round(input.chunkCount)));
  const now = Date.now();

  const record: BookRecord = {
    id,
    ownerId: user.uid,
    title,
    author,
    fileName,
    fileSizeBytes,
    pageCount,
    sectionIds,
    status,
    readingProgress: 0,
    extractedTextLength,
    chunkCount,
    aiExecutiveSummary: '',
    createdAtMs: now,
    updatedAtMs: now,
  };

  if (!user.isCloudSynced) {
    const current = readLocal<BookRecord[]>(user.uid, 'books', []);
    writeLocal(user.uid, 'books', [record, ...current]);
    return record;
  }

  const path = `users/${user.uid}/books/${id}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'books', id), {
      ownerId: user.uid,
      title,
      author,
      fileName,
      fileSizeBytes,
      pageCount,
      sectionIds,
      status,
      readingProgress: 0,
      extractedTextLength,
      chunkCount,
      aiExecutiveSummary: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateBookMeta(
  user: ActiveSessionUser,
  bookId: string,
  input: { title: string; author: string; sectionIds: string[] },
): Promise<void> {
  const title = input.title.trim().slice(0, 200);
  const author = input.author.trim().slice(0, 120);
  const sectionIds = Array.from(new Set(input.sectionIds)).slice(0, 10);

  if (!user.isCloudSynced) {
    const current = readLocal<BookRecord[]>(user.uid, 'books', []);
    writeLocal(
      user.uid,
      'books',
      current.map((b) =>
        b.id === bookId ? { ...b, title, author, sectionIds, updatedAtMs: Date.now() } : b,
      ),
    );
    return;
  }

  const path = `users/${user.uid}/books/${bookId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'books', bookId), {
      title,
      author,
      sectionIds,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateBookProgress(
  user: ActiveSessionUser,
  bookId: string,
  readingProgress: number,
): Promise<void> {
  const bounded = Math.max(0, Math.min(100, Math.round(readingProgress)));
  if (!user.isCloudSynced) {
    const current = readLocal<BookRecord[]>(user.uid, 'books', []);
    writeLocal(
      user.uid,
      'books',
      current.map((b) =>
        b.id === bookId ? { ...b, readingProgress: bounded, updatedAtMs: Date.now() } : b,
      ),
    );
    return;
  }

  const path = `users/${user.uid}/books/${bookId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'books', bookId), {
      readingProgress: bounded,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateBookAnalysisStatus(
  user: ActiveSessionUser,
  bookId: string,
  input: {
    status: BookStatus;
    aiExecutiveSummary: string;
    extractedTextLength: number;
    chunkCount: number;
    pageCount: number;
  },
): Promise<void> {
  const aiExecutiveSummary = input.aiExecutiveSummary.slice(0, 12000);
  const extractedTextLength = Math.max(0, Math.min(20000000, Math.round(input.extractedTextLength)));
  const chunkCount = Math.max(0, Math.min(500, Math.round(input.chunkCount)));
  const pageCount = Math.max(1, Math.min(5000, Math.round(input.pageCount)));

  if (!user.isCloudSynced) {
    const current = readLocal<BookRecord[]>(user.uid, 'books', []);
    writeLocal(
      user.uid,
      'books',
      current.map((b) =>
        b.id === bookId
          ? {
              ...b,
              status: input.status,
              aiExecutiveSummary,
              extractedTextLength,
              chunkCount,
              pageCount,
              updatedAtMs: Date.now(),
            }
          : b,
      ),
    );
    return;
  }

  const path = `users/${user.uid}/books/${bookId}`;
  try {
    await updateDoc(doc(db, 'users', user.uid, 'books', bookId), {
      status: input.status,
      aiExecutiveSummary,
      extractedTextLength,
      chunkCount,
      pageCount,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteBook(user: ActiveSessionUser, bookId: string): Promise<void> {
  await deletePdfBlobFromVault(user.uid, bookId);

  if (!user.isCloudSynced) {
    const books = readLocal<BookRecord[]>(user.uid, 'books', []);
    writeLocal(
      user.uid,
      'books',
      books.filter((b) => b.id !== bookId),
    );
    localStorage.removeItem(localKey(user.uid, `chunks_${bookId}`));
    localStorage.removeItem(localKey(user.uid, `modules_${bookId}`));
    localStorage.removeItem(localKey(user.uid, `messages_${bookId}`));
    localStorage.removeItem(localKey(user.uid, `diagrams_${bookId}`));
    return;
  }

  const path = `users/${user.uid}/books/${bookId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'books', bookId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Chunks ----------
export async function saveBookChunks(
  user: ActiveSessionUser,
  bookId: string,
  chunks: Array<{ chunkIndex: number; pageStart: number; pageEnd: number; content: string }>,
): Promise<void> {
  const limited = chunks.slice(0, 30).filter((c) => c.content.trim().length > 0);
  if (limited.length === 0) return;

  if (!user.isCloudSynced) {
    const now = Date.now();
    const records: BookChunkRecord[] = limited.map((c) => ({
      id: `chunk_${c.chunkIndex}`,
      ownerId: user.uid,
      bookId,
      chunkIndex: c.chunkIndex,
      pageStart: c.pageStart,
      pageEnd: c.pageEnd,
      content: c.content.slice(0, 80000),
      createdAtMs: now,
    }));
    writeLocal(user.uid, `chunks_${bookId}`, records);
    return;
  }

  const path = `users/${user.uid}/books/${bookId}/chunks`;
  try {
    const batch = writeBatch(db);
    for (const c of limited) {
      const id = `chunk_${c.chunkIndex}`;
      batch.set(doc(db, 'users', user.uid, 'books', bookId, 'chunks', id), {
        ownerId: user.uid,
        bookId,
        chunkIndex: c.chunkIndex,
        pageStart: Math.max(1, Math.round(c.pageStart)),
        pageEnd: Math.max(Math.max(1, Math.round(c.pageStart)), Math.round(c.pageEnd)),
        content: c.content.slice(0, 80000),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listBookChunks(
  user: ActiveSessionUser,
  bookId: string,
): Promise<BookChunkRecord[]> {
  if (!user.isCloudSynced) {
    return readLocal<BookChunkRecord[]>(user.uid, `chunks_${bookId}`, []);
  }
  const path = `users/${user.uid}/books/${bookId}/chunks`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'books', bookId, 'chunks'),
      where('ownerId', '==', user.uid),
      where('bookId', '==', bookId),
      orderBy('chunkIndex', 'asc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || user.uid),
        bookId: String(data.bookId || bookId),
        chunkIndex: Number(data.chunkIndex ?? 0),
        pageStart: Number(data.pageStart ?? 1),
        pageEnd: Number(data.pageEnd ?? 1),
        content: String(data.content || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------- AI Explanation Modules (خانات الشرح) ----------
export async function saveBookModulesBatch(
  user: ActiveSessionUser,
  bookId: string,
  modules: Array<{
    moduleType: ModuleType;
    title: string;
    pageRange: string;
    content: string;
  }>,
  replaceAiModules = true,
): Promise<BookModuleRecord[]> {
  const now = Date.now();
  const created: BookModuleRecord[] = modules.slice(0, 15).map((m, idx) => ({
    id: makeSafeId('mod'),
    ownerId: user.uid,
    bookId,
    moduleType: m.moduleType,
    title: m.title.trim().slice(0, 200) || 'خانة شرح',
    order: idx,
    content: m.content.trim().slice(0, 60000) || '—',
    pageRange: m.pageRange.trim().slice(0, 60),
    createdAtMs: now,
    updatedAtMs: now,
  }));

  if (!user.isCloudSynced) {
    const existing = replaceAiModules
      ? readLocal<BookModuleRecord[]>(user.uid, `modules_${bookId}`, []).filter(
          (m) => m.moduleType === 'notes',
        )
      : readLocal<BookModuleRecord[]>(user.uid, `modules_${bookId}`, []);
    const merged = [...created, ...existing];
    writeLocal(user.uid, `modules_${bookId}`, merged);
    return merged;
  }

  const path = `users/${user.uid}/books/${bookId}/modules`;
  try {
    const batch = writeBatch(db);
    if (replaceAiModules) {
      const existingSnap = await getDocs(
        query(
          collection(db, 'users', user.uid, 'books', bookId, 'modules'),
          where('ownerId', '==', user.uid),
          where('bookId', '==', bookId),
          limit(50),
        ),
      );
      existingSnap.docs.forEach((d) => {
        if (d.data().moduleType !== 'notes') {
          batch.delete(d.ref);
        }
      });
    }
    created.forEach((m) => {
      batch.set(doc(db, 'users', user.uid, 'books', bookId, 'modules', m.id), {
        ownerId: user.uid,
        bookId,
        moduleType: m.moduleType,
        title: m.title,
        order: m.order,
        content: m.content,
        pageRange: m.pageRange,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return await listBookModules(user, bookId);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listBookModules(
  user: ActiveSessionUser,
  bookId: string,
): Promise<BookModuleRecord[]> {
  if (!user.isCloudSynced) {
    return readLocal<BookModuleRecord[]>(user.uid, `modules_${bookId}`, []).sort(
      (a, b) => a.order - b.order,
    );
  }
  const path = `users/${user.uid}/books/${bookId}/modules`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'books', bookId, 'modules'),
      where('ownerId', '==', user.uid),
      where('bookId', '==', bookId),
      orderBy('order', 'asc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || user.uid),
        bookId: String(data.bookId || bookId),
        moduleType: String(data.moduleType || 'chapter') as ModuleType,
        title: String(data.title || ''),
        order: Number(data.order ?? 0),
        content: String(data.content || ''),
        pageRange: String(data.pageRange || ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addUserNoteModule(
  user: ActiveSessionUser,
  bookId: string,
  title: string,
  content: string,
  order: number,
): Promise<BookModuleRecord> {
  const id = makeSafeId('note');
  const now = Date.now();
  const record: BookModuleRecord = {
    id,
    ownerId: user.uid,
    bookId,
    moduleType: 'notes',
    title: title.trim().slice(0, 200) || 'ملاحظة شخصية',
    order: Math.max(0, Math.min(10000, Math.round(order))),
    content: content.trim().slice(0, 60000),
    pageRange: '',
    createdAtMs: now,
    updatedAtMs: now,
  };

  if (!user.isCloudSynced) {
    const current = readLocal<BookModuleRecord[]>(user.uid, `modules_${bookId}`, []);
    writeLocal(user.uid, `modules_${bookId}`, [...current, record]);
    return record;
  }

  const path = `users/${user.uid}/books/${bookId}/modules/${id}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'books', bookId, 'modules', id), {
      ownerId: user.uid,
      bookId,
      moduleType: 'notes',
      title: record.title,
      order: record.order,
      content: record.content,
      pageRange: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteBookModule(
  user: ActiveSessionUser,
  bookId: string,
  moduleId: string,
): Promise<void> {
  if (!user.isCloudSynced) {
    const current = readLocal<BookModuleRecord[]>(user.uid, `modules_${bookId}`, []);
    writeLocal(
      user.uid,
      `modules_${bookId}`,
      current.filter((m) => m.id !== moduleId),
    );
    return;
  }
  const path = `users/${user.uid}/books/${bookId}/modules/${moduleId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'books', bookId, 'modules', moduleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Chat Messages ----------
export async function listBookMessages(
  user: ActiveSessionUser,
  bookId: string,
): Promise<ChatMessageRecord[]> {
  if (!user.isCloudSynced) {
    return readLocal<ChatMessageRecord[]>(user.uid, `messages_${bookId}`, []);
  }
  const path = `users/${user.uid}/books/${bookId}/messages`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'books', bookId, 'messages'),
      where('ownerId', '==', user.uid),
      where('bookId', '==', bookId),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || user.uid),
        bookId: String(data.bookId || bookId),
        role: data.role === 'assistant' ? 'assistant' : 'user',
        content: String(data.content || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addBookMessage(
  user: ActiveSessionUser,
  bookId: string,
  role: 'user' | 'assistant',
  content: string,
): Promise<ChatMessageRecord> {
  const id = makeSafeId('msg');
  const trimmed = content.trim().slice(0, 30000);
  const now = Date.now();
  const record: ChatMessageRecord = {
    id,
    ownerId: user.uid,
    bookId,
    role,
    content: trimmed,
    createdAtMs: now,
  };

  if (!user.isCloudSynced) {
    const current = readLocal<ChatMessageRecord[]>(user.uid, `messages_${bookId}`, []);
    writeLocal(user.uid, `messages_${bookId}`, [...current, record]);
    return record;
  }

  const path = `users/${user.uid}/books/${bookId}/messages/${id}`;
  try {
    await setDoc(doc(db, 'users', user.uid, 'books', bookId, 'messages', id), {
      ownerId: user.uid,
      bookId,
      role,
      content: trimmed,
      createdAt: serverTimestamp(),
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------- Editable Layered SVG Diagrams ----------
export async function listBookDiagrams(
  user: ActiveSessionUser,
  bookId: string,
): Promise<LayeredDiagramRecord[]> {
  if (!user.isCloudSynced) {
    return readLocal<LayeredDiagramRecord[]>(user.uid, `diagrams_${bookId}`, []);
  }
  const path = `users/${user.uid}/books/${bookId}/diagrams`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'books', bookId, 'diagrams'),
      where('ownerId', '==', user.uid),
      where('bookId', '==', bookId),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || user.uid),
        bookId: String(data.bookId || bookId),
        title: String(data.title || ''),
        prompt: String(data.prompt || ''),
        svgContent: String(data.svgContent || ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveBookDiagram(
  user: ActiveSessionUser,
  bookId: string,
  input: { id?: string; title: string; prompt: string; svgContent: string },
): Promise<LayeredDiagramRecord> {
  const id = input.id || makeSafeId('svg');
  const title = input.title.trim().slice(0, 160) || 'مخطط توضيحي';
  const prompt = input.prompt.trim().slice(0, 600) || title;
  const svgContent = input.svgContent.slice(0, 150000);
  const now = Date.now();

  const record: LayeredDiagramRecord = {
    id,
    ownerId: user.uid,
    bookId,
    title,
    prompt,
    svgContent,
    createdAtMs: now,
    updatedAtMs: now,
  };

  if (!user.isCloudSynced) {
    const current = readLocal<LayeredDiagramRecord[]>(user.uid, `diagrams_${bookId}`, []);
    const exists = current.some((d) => d.id === id);
    writeLocal(
      user.uid,
      `diagrams_${bookId}`,
      exists ? current.map((d) => (d.id === id ? record : d)) : [record, ...current],
    );
    return record;
  }

  const path = `users/${user.uid}/books/${bookId}/diagrams/${id}`;
  try {
    if (input.id) {
      await updateDoc(doc(db, 'users', user.uid, 'books', bookId, 'diagrams', id), {
        title,
        svgContent,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', user.uid, 'books', bookId, 'diagrams', id), {
        ownerId: user.uid,
        bookId,
        title,
        prompt,
        svgContent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBookDiagram(
  user: ActiveSessionUser,
  bookId: string,
  diagramId: string,
): Promise<void> {
  if (!user.isCloudSynced) {
    const current = readLocal<LayeredDiagramRecord[]>(user.uid, `diagrams_${bookId}`, []);
    writeLocal(
      user.uid,
      `diagrams_${bookId}`,
      current.filter((d) => d.id !== diagramId),
    );
    return;
  }
  const path = `users/${user.uid}/books/${bookId}/diagrams/${diagramId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'books', bookId, 'diagrams', diagramId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
