import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Bot,
  Clapperboard,
  Command,
  Copy,
  FolderOpen,
  FolderPlus,
  Home,
  Layers,
  LayoutGrid,
  List,
  LogOut,
  Mail,
  Menu,
  Moon,
  Pencil,
  Search,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimeHeroBanner } from './components/AnimeHeroBanner';
import { AuthGateway, type EmailRegisterPayload } from './components/AuthGateway';
import { BookWorkspace, type BookTabKind } from './components/BookWorkspace';
import { CommandPalette } from './components/CommandPalette';
import { ContactView } from './components/ContactView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingAssistantDock } from './components/FloatingAssistantDock';
import { FocusTimer } from './components/FocusTimer';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { MediaStudioView } from './components/MediaStudioView';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  ANIME_LIBRARY_BANNER,
  PharaonicBackdrop,
} from './components/PharaonicBackdrop';
import { PlatformAssistantView } from './components/PlatformAssistantView';
import { PointerSpotlight } from './components/PointerSpotlight';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SectionModal } from './components/SectionModal';
import { UploadHubModal, type UploadQueueItem } from './components/UploadHubModal';
import { callAnalyzePdfApi, callBookChatApi, callGenerateSvgApi } from './lib/apiClient';
import { auth, googleProvider } from './lib/firebase';
import { LanguageProvider, useLanguage } from './lib/i18n';
import {
  addBookMessage,
  addUserNoteModule,
  createBookRecord,
  createSection,
  deleteBook,
  deleteBookDiagram,
  deleteBookModule,
  deleteSection,
  ensureUserProfile,
  listBookChunks,
  listBookDiagrams,
  listBookMessages,
  listBookModules,
  listBooks,
  listSections,
  saveBookChunks,
  saveBookDiagram,
  saveBookModulesBatch,
  seedDefaultSections,
  updateBookAnalysisStatus,
  updateBookMeta,
  updateBookProgress,
  updateSection,
} from './lib/libraryStore';
import { formatBytes, getFileExtensionLabel, parseAnyLibraryFile } from './lib/pdfTools';
import { getPdfBlobFromVault, savePdfBlobToVault } from './lib/pdfVault';
import {
  makeSafeId,
  type ActiveSessionUser,
  type BookModuleRecord,
  type BookRecord,
  type ChatMessageRecord,
  type LayeredDiagramRecord,
  type LibrarySection,
} from './types/library';

type WorkspaceViewKind = 'library' | 'assistant' | 'studio' | 'contact';

interface NavSnapshot {
  workspaceView?: WorkspaceViewKind;
  sectionId: string;
  bookId: string | null;
  bookTab: BookTabKind;
  label: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  kind: 'history-back' | 'history-forward' | 'book';
  bookId?: string;
}

const EMPTY_SHELF_IMAGE = ANIME_LIBRARY_BANNER;

const TAB_LABELS: Record<BookTabKind, string> = {
  modules: 'خانات الشرح',
  chat: 'اسأل الكتاب',
  pdf: 'معاينة PDF',
  diagrams: 'المخططات التوضيحية',
};

function readInitialTheme(): boolean {
  try {
    const saved = localStorage.getItem('hr_lib_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

function LibraryApp() {
  const { dir, t } = useLanguage();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<ActiveSessionUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [userSpecialty, setUserSpecialty] = useState<string>('');

  // Theme preference (Pyramids background is permanently fixed)
  const [isDark, setIsDark] = useState<boolean>(readInitialTheme);

  // Sync `.dark` on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('hr_lib_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  const [sections, setSections] = useState<LibrarySection[]>([]);
  const [books, setBooks] = useState<BookRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Interactive navigation history stack synced with Browser History API
  const [historyStack, setHistoryStack] = useState<NavSnapshot[]>([
    { workspaceView: 'library', sectionId: 'all', bookId: null, bookTab: 'modules', label: 'جميع الكتب' },
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentNav = historyStack[historyIndex] ?? historyStack[0];
  const workspaceView: WorkspaceViewKind = currentNav.workspaceView ?? 'library';
  const activeSectionId = currentNav.sectionId;
  const selectedBookId = workspaceView === 'library' ? currentNav.bookId : null;
  const activeBookTab = currentNav.bookTab;

  // Library UI controls
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'uploaded' | 'favorites'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'progress' | 'pages' | 'title'>('newest');
  const [viewMode, setViewMode] = useState<'grouped' | 'grid' | 'table'>('grouped');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [pomodoroCount, setPomodoroCount] = useState<number>(0);

  // Modals & Interactive menus
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTargetSectionId, setUploadTargetSectionId] = useState<string | null>(null);
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<LibrarySection | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  // Active Book Workspace data
  const [bookModules, setBookModules] = useState<BookModuleRecord[]>([]);
  const [bookMessages, setBookMessages] = useState<ChatMessageRecord[]>([]);
  const [bookDiagrams, setBookDiagrams] = useState<LayeredDiagramRecord[]>([]);
  const [bookPdfBlob, setBookPdfBlob] = useState<Blob | null>(null);
  const [bookContextText, setBookContextText] = useState('');
  const [analyzingIds, setAnalyzingIds] = useState<string[]>([]);
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Load user UI prefs (favorites & daily timer count)
  useEffect(() => {
    if (!user) return;
    try {
      const savedFavs = localStorage.getItem(`hr_lib_favs::${user.uid}`);
      setFavorites(savedFavs ? (JSON.parse(savedFavs) as string[]) : []);
      const todayKey = new Date().toISOString().slice(0, 10);
      const savedTimer = localStorage.getItem(`hr_lib_pomo::${user.uid}::${todayKey}`);
      setPomodoroCount(savedTimer ? Number(savedTimer) || 0 : 0);
      const savedSpec = localStorage.getItem(`hr_lib_specialty::${user.uid}`);
      setUserSpecialty(savedSpec || '');
    } catch {
      // ignore
    }
  }, [user]);

  const toggleFavorite = useCallback(
    (bookId: string) => {
      if (!user) return;
      setFavorites((prev) => {
        const next = prev.includes(bookId)
          ? prev.filter((id) => id !== bookId)
          : [...prev, bookId];
        try {
          localStorage.setItem(`hr_lib_favs::${user.uid}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [user],
  );

  const handleCompletePomodoro = useCallback(
    (durationMinutes: number) => {
      if (!user) return;
      setPomodoroCount((prev) => {
        const next = prev + 1;
        try {
          const todayKey = new Date().toISOString().slice(0, 10);
          localStorage.setItem(`hr_lib_pomo::${user.uid}::${todayKey}`, String(next));
        } catch {
          // ignore
        }
        return next;
      });
      showToast(`أحسنت! اكتملت جلسة تركيز دراسي (${durationMinutes} دقيقة).`);
    },
    [user, showToast],
  );

  const handleCardMouseMove = useCallback((e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  }, []);

  // Navigate helper pushing real browser History API + in-app stack
  const navigateTo = useCallback(
    (next: Omit<NavSnapshot, 'label'>, explicitLabel?: string) => {
      const targetView: WorkspaceViewKind = next.workspaceView ?? 'library';
      const secName =
        targetView === 'assistant'
          ? 'مساعد صَرْح الذكي'
          : targetView === 'studio'
            ? 'استوديو الصور والفيديو'
            : targetView === 'contact'
              ? 'تواصل معنا'
              : next.sectionId === 'all'
                ? 'جميع الكتب'
                : sections.find((s) => s.id === next.sectionId)?.name || 'خانة';
      const bookObj =
        targetView === 'library' && next.bookId
          ? books.find((b) => b.id === next.bookId)
          : null;
      const computedLabel =
        explicitLabel ||
        (bookObj ? `${bookObj.title} · ${TAB_LABELS[next.bookTab]}` : secName);

      const snapshot: NavSnapshot = {
        ...next,
        workspaceView: targetView,
        label: computedLabel,
      };

      setHistoryStack((prev) => {
        const base = prev.slice(0, historyIndex + 1);
        const last = base[base.length - 1];
        if (
          last &&
          (last.workspaceView ?? 'library') === targetView &&
          last.sectionId === snapshot.sectionId &&
          last.bookId === snapshot.bookId &&
          last.bookTab === snapshot.bookTab
        ) {
          return prev;
        }
        const nextIndex = base.length;
        try {
          const hashTarget =
            targetView === 'library' ? (next.bookId ?? next.sectionId) : targetView;
          window.history.pushState(
            { hrIdx: nextIndex },
            '',
            `#view=${encodeURIComponent(hashTarget)}&tab=${next.bookTab}`,
          );
        } catch {
          // ignore in constrained frames
        }
        setHistoryIndex(nextIndex);
        return [...base, snapshot].slice(-30);
      });
    },
    [books, historyIndex, sections],
  );

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < historyStack.length - 1;

  const jumpToHistoryIndex = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= historyStack.length) return;
      setHistoryIndex(idx);
      setContextMenu(null);
      setMobileMenuOpen(false);
    },
    [historyStack.length],
  );

  // Keep a live ref to history stack/index for History API popstate sentinel guard
  const historyRef = useRef({ stack: historyStack, index: historyIndex });
  historyRef.current = { stack: historyStack, index: historyIndex };
  const sentinelInstalledRef = useRef(false);

  // Install a History API sentinel beneath index 0 so browser/Google Back NEVER kicks the user out of the platform
  useEffect(() => {
    if (sentinelInstalledRef.current) return;
    sentinelInstalledRef.current = true;
    try {
      const savedHash = sessionStorage.getItem('sarh_return_hash');
      if (savedHash) {
        sessionStorage.removeItem('sarh_return_hash');
      }
      window.history.replaceState({ hrSentinel: true, hrIdx: -1 }, '', window.location.pathname + window.location.search);
      window.history.pushState(
        { hrIdx: 0 },
        '',
        savedHash || window.location.hash || '#view=all&tab=modules',
      );
    } catch {
      // ignore in constrained iframes
    }
  }, []);

  // Sync browser Back / Forward buttons (popstate) and keep user safely inside platform
  useEffect(() => {
    const handlePop = (event: PopStateEvent) => {
      if (event.state?.hrSentinel === true) {
        // User pressed browser/Google Back at the root screen — stay inside safely!
        try {
          window.history.pushState({ hrIdx: 0 }, '', window.location.hash || '#view=all&tab=modules');
        } catch {
          // ignore
        }
        setHistoryIndex(0);
        showToast(t('stayInsideNotice'));
        return;
      }
      const hrIdx = event.state?.hrIdx;
      const len = historyRef.current.stack.length;
      if (typeof hrIdx === 'number' && hrIdx >= 0 && hrIdx < len) {
        setHistoryIndex(hrIdx);
      }
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [showToast, t]);

  // Global keyboard shortcuts (Ctrl+K / Cmd+K for Command Palette, Alt+Left/Right dir-aware history, Esc to close menus)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setContextMenu(null);
        setCommandOpen(false);
      } else if (e.altKey && e.key === (dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft') && canGoBack) {
        e.preventDefault();
        jumpToHistoryIndex(historyIndex - 1);
      } else if (e.altKey && e.key === (dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight') && canGoForward) {
        e.preventDefault();
        jumpToHistoryIndex(historyIndex + 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [canGoBack, canGoForward, dir, historyIndex, jumpToHistoryIndex]);

  // Close custom right-click context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    const handleOutside = (e: globalThis.MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [contextMenu]);

  const openContextMenu = (
    e: MouseEvent,
    kind: ContextMenuState['kind'],
    bookId?: string,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 260);
    const y = Math.min(e.clientY, window.innerHeight - 260);
    setContextMenu({ x: Math.max(8, x), y: Math.max(8, y), kind, bookId });
  };

  // Strictly verified Auth session listener (Google + Email/Password with mandatory email verification)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        if (!fbUser.emailVerified) {
          setPendingVerificationEmail(fbUser.email || '');
          setAuthError(null);
          setUser(null);
          setAuthReady(true);
          return;
        }
        const isGoogle = fbUser.providerData.some((p) => p.providerId === 'google.com');
        setPendingVerificationEmail(null);
        setAuthError(null);
        setUser({
          uid: fbUser.uid,
          email: fbUser.email || '',
          displayName: fbUser.displayName || fbUser.email || 'عضو صَرْح AI',
          photoUrl: fbUser.photoURL || undefined,
          provider: isGoogle ? 'google' : 'password',
          isCloudSynced: true,
        });
        setAuthReady(true);
      } else {
        setPendingVerificationEmail(null);
        setUser(null);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Load user's library
  useEffect(() => {
    if (!user) {
      setSections([]);
      setBooks([]);
      return;
    }
    let cancelled = false;
    setLoadingData(true);
    (async () => {
      try {
        await ensureUserProfile(user);
        let loadedSections = await listSections(user);
        if (loadedSections.length === 0) {
          loadedSections = await seedDefaultSections(user);
        }
        const loadedBooks = await listBooks(user);
        if (!cancelled) {
          setSections(loadedSections);
          setBooks(loadedBooks);
        }
      } catch (err) {
        if (!cancelled) {
          showToast(
            err instanceof Error ? err.message : 'تعذر تحميل بيانات المكتبة.',
            'error',
          );
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, showToast]);

  // Load active book details
  useEffect(() => {
    if (!user || !selectedBookId) {
      setBookModules([]);
      setBookMessages([]);
      setBookDiagrams([]);
      setBookPdfBlob(null);
      setBookContextText('');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [mods, msgs, diags, chunks, blob] = await Promise.all([
          listBookModules(user, selectedBookId),
          listBookMessages(user, selectedBookId),
          listBookDiagrams(user, selectedBookId),
          listBookChunks(user, selectedBookId),
          getPdfBlobFromVault(user.uid, selectedBookId),
        ]);
        if (!cancelled) {
          setBookModules(mods);
          setBookMessages(msgs);
          setBookDiagrams(diags);
          setBookPdfBlob(blob);
          setBookContextText(chunks.map((c) => c.content).join('\n\n'));
        }
      } catch {
        if (!cancelled) showToast('تعذر تحميل تفاصيل الكتاب.', 'error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, selectedBookId, showToast]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      sessionStorage.setItem('sarh_return_hash', window.location.hash || '#view=all&tab=modules');
    } catch {
      // ignore storage errors
    }
    await signInWithPopup(auth, googleProvider);
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    const cred = await signInWithEmailAndPassword(auth, email, password);
    if (!cred.user.emailVerified) {
      setPendingVerificationEmail(cred.user.email || email);
    }
  };

  const handleEmailRegister = async (payload: EmailRegisterPayload) => {
    setAuthError(null);
    const cred = await createUserWithEmailAndPassword(auth, payload.email, payload.password);
    await updateProfile(cred.user, { displayName: payload.fullName });
    if (payload.specialty) {
      try {
        localStorage.setItem(`hr_lib_specialty::${cred.user.uid}`, payload.specialty);
      } catch {
        // ignore storage errors
      }
    }
    await sendEmailVerification(cred.user);
    setPendingVerificationEmail(cred.user.email || payload.email);
  };

  const handlePasswordReset = async (email: string) => {
    setAuthError(null);
    await sendPasswordResetEmail(auth, email);
  };

  const handleResendVerification = async () => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('يرجى تسجيل الدخول مجدداً لإعادة إرسال رابط التفعيل.');
    }
    await sendEmailVerification(current);
  };

  const handleCheckVerification = async () => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('يرجى تسجيل الدخول مجدداً للتحقق من التفعيل.');
    }
    await current.reload();
    if (!current.emailVerified) {
      throw new Error('لم يتم تفعيل البريد الإلكتروني بعد. افتح رابط التحقق من صندوق بريدك ثم حاول مجدداً.');
    }
    await current.getIdToken(true);
    const isGoogle = current.providerData.some((p) => p.providerId === 'google.com');
    setPendingVerificationEmail(null);
    setAuthError(null);
    setUser({
      uid: current.uid,
      email: current.email || '',
      displayName: current.displayName || current.email || 'عضو صَرْح AI',
      photoUrl: current.photoURL || undefined,
      provider: isGoogle ? 'google' : 'password',
      isCloudSynced: true,
    });
  };

  const handleSignOutPending = async () => {
    await signOut(auth);
    setPendingVerificationEmail(null);
    setAuthError(null);
  };

  const handleLogout = async () => {
    await signOut(auth);
    setUser(null);
    setPendingVerificationEmail(null);
    setHistoryStack([
      { workspaceView: 'library', sectionId: 'all', bookId: null, bookTab: 'modules', label: 'جميع الكتب' },
    ]);
    setHistoryIndex(0);
  };

  const runAnalysisForBook = useCallback(
    async (
      targetUser: ActiveSessionUser,
      book: BookRecord,
      parsed?: {
        pageCount: number;
        extractedText: string;
        pdfBase64ForAi?: string;
        chunkCount: number;
      },
    ) => {
      setAnalyzingIds((prev) => [...new Set([...prev, book.id])]);
      setBooks((prev) =>
        prev.map((b) => (b.id === book.id ? { ...b, status: 'analyzing' } : b)),
      );
      try {
        await updateBookAnalysisStatus(targetUser, book.id, {
          status: 'analyzing',
          aiExecutiveSummary: book.aiExecutiveSummary,
          extractedTextLength: parsed?.extractedText.length ?? book.extractedTextLength,
          chunkCount: parsed?.chunkCount ?? book.chunkCount,
          pageCount: parsed?.pageCount ?? book.pageCount,
        });

        let textForAi = parsed?.extractedText;
        if (!textForAi && !parsed?.pdfBase64ForAi) {
          const chunks = await listBookChunks(targetUser, book.id);
          textForAi = chunks.map((c) => c.content).join('\n\n');
        }

        const analysis = await callAnalyzePdfApi({
          title: book.title,
          pageCount: parsed?.pageCount ?? book.pageCount,
          pdfBase64: parsed?.pdfBase64ForAi,
          extractedText: textForAi,
          availableSections: sections.map((s) => s.name),
        });

        const savedMods = await saveBookModulesBatch(
          targetUser,
          book.id,
          analysis.modules,
          true,
        );

        await updateBookAnalysisStatus(targetUser, book.id, {
          status: 'ready',
          aiExecutiveSummary: analysis.executiveSummary,
          extractedTextLength: parsed?.extractedText.length ?? book.extractedTextLength,
          chunkCount: parsed?.chunkCount ?? book.chunkCount,
          pageCount: parsed?.pageCount ?? book.pageCount,
        });

        setBooks((prev) =>
          prev.map((b) =>
            b.id === book.id
              ? {
                  ...b,
                  status: 'ready',
                  aiExecutiveSummary: analysis.executiveSummary,
                  pageCount: parsed?.pageCount ?? b.pageCount,
                }
              : b,
          ),
        );
        if (selectedBookId === book.id) {
          setBookModules(savedMods);
        }
        showToast(`تم تقسيم وشرح «${book.title}» بنجاح إلى ${savedMods.length} خانات.`);
      } catch (err) {
        await updateBookAnalysisStatus(targetUser, book.id, {
          status: 'error',
          aiExecutiveSummary: book.aiExecutiveSummary,
          extractedTextLength: parsed?.extractedText.length ?? book.extractedTextLength,
          chunkCount: parsed?.chunkCount ?? book.chunkCount,
          pageCount: parsed?.pageCount ?? book.pageCount,
        }).catch(() => {});
        setBooks((prev) =>
          prev.map((b) => (b.id === book.id ? { ...b, status: 'error' } : b)),
        );
        showToast(err instanceof Error ? err.message : 'تعذر تحليل ملف PDF.', 'error');
      } finally {
        setAnalyzingIds((prev) => prev.filter((id) => id !== book.id));
      }
    },
    [sections, selectedBookId, showToast],
  );

  const handleUploadBatch = async (items: UploadQueueItem[], autoAnalyze: boolean) => {
    if (!user) return;
    let analyzedCount = 0;
    for (const item of items) {
      const bookId = makeSafeId('book');
      await savePdfBlobToVault(user.uid, bookId, item.file);

      let pageCount = 1;
      let extractedText = '';
      let chunks: Array<{
        chunkIndex: number;
        pageStart: number;
        pageEnd: number;
        content: string;
      }> = [];
      let pdfBase64ForAi: string | undefined;

      try {
        const parsed = await parseAnyLibraryFile(item.file);
        pageCount = parsed.pageCount;
        extractedText = parsed.extractedText;
        chunks = parsed.chunks;
        pdfBase64ForAi = parsed.pdfBase64ForAi;
      } catch (parseErr) {
        console.warn('File text extraction partial failure:', parseErr);
      }

      const canAutoAnalyze = autoAnalyze && (Boolean(pdfBase64ForAi) || extractedText.trim().length > 0);
      const created = await createBookRecord(user, {
        id: bookId,
        title: item.title,
        author: item.author,
        fileName: item.file.name,
        fileSizeBytes: item.file.size,
        pageCount,
        sectionIds: item.sectionIds,
        extractedTextLength: extractedText.length,
        chunkCount: chunks.length,
        status: canAutoAnalyze ? 'analyzing' : 'uploaded',
      });

      if (chunks.length > 0) {
        await saveBookChunks(user, bookId, chunks);
      }

      setBooks((prev) => [created, ...prev]);

      if (items.length === 1) {
        navigateTo(
          { sectionId: item.sectionIds[0] || activeSectionId, bookId: created.id, bookTab: canAutoAnalyze ? 'modules' : 'pdf' },
          `${created.title} · ${canAutoAnalyze ? TAB_LABELS.modules : TAB_LABELS.pdf}`,
        );
        setBookPdfBlob(item.file);
        setBookContextText(extractedText);
      }

      if (canAutoAnalyze) {
        analyzedCount += 1;
        void runAnalysisForBook(user, created, {
          pageCount,
          extractedText,
          pdfBase64ForAi,
          chunkCount: chunks.length,
        });
      }
    }
    showToast(
      analyzedCount > 0
        ? `تم رفع وتنظيم ${items.length} ملف بنجاح (جارٍ شرح ${analyzedCount} بالذكاء الاصطناعي).`
        : `تم رفع وتنظيم ${items.length} ملف بنجاح في خاناته المخصصة.`,
    );
  };

  const openUploadForSection = useCallback((sectionId: string | null) => {
    setUploadTargetSectionId(sectionId);
    setUploadOpen(true);
  }, []);

  // Filter + sort books
  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = books.filter((b) => {
      if (activeSectionId !== 'all' && !b.sectionIds.includes(activeSectionId)) return false;
      if (statusFilter === 'ready' && b.status !== 'ready') return false;
      if (statusFilter === 'uploaded' && b.status !== 'uploaded' && b.status !== 'error') return false;
      if (statusFilter === 'favorites' && !favorites.includes(b.id)) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.fileName.toLowerCase().includes(q) ||
        b.aiExecutiveSummary.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'progress') return b.readingProgress - a.readingProgress;
      if (sortBy === 'pages') return b.pageCount - a.pageCount;
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'ar');
      return b.createdAtMs - a.createdAtMs;
    });
  }, [books, activeSectionId, statusFilter, favorites, searchQuery, sortBy]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === selectedBookId) ?? null,
    [books, selectedBookId],
  );

  const totalPages = useMemo(() => books.reduce((sum, b) => sum + b.pageCount, 0), [books]);
  const readyCount = useMemo(() => books.filter((b) => b.status === 'ready').length, [books]);
  const avgProgress = useMemo(() => {
    if (books.length === 0) return 0;
    return Math.round(books.reduce((sum, b) => sum + b.readingProgress, 0) / books.length);
  }, [books]);

  const librarySummary = useMemo(() => {
    const secNames = sections.map((s) => s.name).join('، ') || 'لا توجد خانات مخصصة بعد';
    const recentTitles = books
      .slice(0, 6)
      .map((b) => b.title)
      .join('، ');
    return `إجمالي الكتب: ${books.length}، المشروحة بالذكاء الاصطناعي: ${readyCount}، إجمالي الصفحات: ${totalPages}، الخانات: ${secNames}${recentTitles ? `، أحدث الكتب: ${recentTitles}` : ''}.`;
  }, [books, readyCount, sections, totalPages]);

  if (!authReady) {
    return (
      <div dir={dir} className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600 dark:text-slate-300 font-medium">
          ...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGateway
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailRegister={handleEmailRegister}
        onPasswordReset={handlePasswordReset}
        pendingVerificationEmail={pendingVerificationEmail}
        onResendVerification={handleResendVerification}
        onCheckVerification={handleCheckVerification}
        onSignOutPending={handleSignOutPending}
        authError={authError}
        isDark={isDark}
        onToggleTheme={() => setIsDark((v) => !v)}
      />
    );
  }

  const activeSectionObj = sections.find((s) => s.id === activeSectionId) ?? null;
  const backHistoryItems = historyStack
    .slice(0, historyIndex)
    .map((item, idx) => ({ item, idx }))
    .reverse();
  const forwardHistoryItems = historyStack
    .slice(historyIndex + 1)
    .map((item, i) => ({ item, idx: historyIndex + 1 + i }));
  const contextBook = contextMenu?.bookId
    ? books.find((b) => b.id === contextMenu.bookId) ?? null
    : null;

  return (
    <div dir={dir} className="min-h-screen relative text-slate-900 dark:text-slate-100 flex">
      <PharaonicBackdrop isDark={isDark} />
      <PointerSpotlight isDark={isDark} />

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Persistent Sidebar (flips automatically for RTL / LTR) */}
      <aside
        className={`fixed lg:sticky top-0 z-50 h-screen w-[264px] hr-glass-strong flex flex-col shrink-0 transition-transform lg:translate-x-0 ${
          dir === 'rtl'
            ? `right-0 border-l ${mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'}`
            : `left-0 border-r ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`
        }`}
      >
        <div className="px-5 h-16 border-b border-amber-800/15 dark:border-amber-300/15 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              navigateTo(
                { workspaceView: 'library', sectionId: 'all', bookId: null, bookTab: 'modules' },
                'جميع الكتب',
              );
              setMobileMenuOpen(false);
            }}
            className="font-display text-base font-extrabold text-slate-900 dark:text-amber-50 leading-tight text-start cursor-pointer flex items-center gap-2"
          >
            <span>{t('brandName')}</span>
            <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-teal-700 text-white dark:bg-amber-500 dark:text-slate-950">
              AI
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-500 cursor-pointer"
            aria-label="إغلاق القائمة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                navigateTo(
                  { workspaceView: 'library', sectionId: 'all', bookId: null, bookTab: 'modules' },
                  'جميع الكتب',
                );
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                workspaceView === 'library' &&
                activeSectionId === 'all' &&
                !selectedBookId &&
                statusFilter !== 'favorites'
                  ? 'bg-slate-900 dark:bg-teal-700 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <BookOpen className="w-4 h-4" />
                {t('sidebarAllBooks')}
              </span>
              <span className="font-mono tabular-nums text-xs opacity-75">{books.length}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter('favorites');
                navigateTo(
                  { workspaceView: 'library', sectionId: 'all', bookId: null, bookTab: 'modules' },
                  t('sidebarFavorites'),
                );
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                workspaceView === 'library' && statusFilter === 'favorites' && !selectedBookId
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Bookmark className="w-4 h-4" />
                {t('sidebarFavorites')}
              </span>
              <span className="font-mono tabular-nums text-xs opacity-75">{favorites.length}</span>
            </button>

            <div className="pt-2 mt-2 border-t border-amber-800/15 dark:border-amber-300/15 space-y-1">
              <p className="px-2 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t('sidebarAiGroup')}
              </p>
              <button
                type="button"
                onClick={() => {
                  navigateTo(
                    { workspaceView: 'assistant', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
                    t('sidebarAssistant'),
                  );
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  workspaceView === 'assistant'
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <Bot className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('sidebarAssistant')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  navigateTo(
                    { workspaceView: 'studio', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
                    t('sidebarStudio'),
                  );
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  workspaceView === 'studio'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <Clapperboard className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('sidebarStudio')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  navigateTo(
                    { workspaceView: 'contact', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
                    t('sidebarContact'),
                  );
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  workspaceView === 'contact'
                    ? 'bg-slate-900 dark:bg-teal-700 text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('sidebarContact')}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('sidebarSections')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingSection(null);
                  setSectionModalOpen(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-900 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                {t('sidebarAddSection')}
              </button>
            </div>

            <div className="space-y-1">
              {sections.map((sec) => {
                const count = books.filter((b) => b.sectionIds.includes(sec.id)).length;
                const isActive = activeSectionId === sec.id && !selectedBookId;
                return (
                  <div
                    key={sec.id}
                    className={`group flex items-center justify-between rounded-lg transition-colors ${
                      isActive
                        ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setStatusFilter('all');
                        navigateTo({ sectionId: sec.id, bookId: null, bookTab: 'modules' }, sec.name);
                        setMobileMenuOpen(false);
                      }}
                      className="flex-1 flex items-center gap-2.5 px-3 py-2 text-sm font-medium min-w-0 cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: sec.color }}
                      />
                      <span className="truncate">{sec.name}</span>
                    </button>
                    <div className="flex items-center gap-0.5 ps-2 shrink-0">
                      <span className="font-mono tabular-nums text-xs text-slate-400 group-hover:hidden px-1">
                        {count}
                      </span>
                      <button
                        type="button"
                        aria-label={`تعديل ${sec.name}`}
                        onClick={() => {
                          setEditingSection(sec);
                          setSectionModalOpen(true);
                        }}
                        className="hidden group-hover:inline-flex p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`حذف ${sec.name}`}
                        onClick={async () => {
                          await deleteSection(user, sec.id);
                          setSections((prev) => prev.filter((s) => s.id !== sec.id));
                          setBooks((prev) =>
                            prev.map((b) => ({
                              ...b,
                              sectionIds: b.sectionIds.filter((id) => id !== sec.id),
                            })),
                          );
                          if (activeSectionId === sec.id) {
                            navigateTo({ sectionId: 'all', bookId: null, bookTab: 'modules' }, 'جميع الكتب');
                          }
                        }}
                        className="hidden group-hover:inline-flex p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Account Footer */}
        <div className="p-4 border-t border-amber-800/15 dark:border-amber-300/15 bg-amber-50/40 dark:bg-[#060f20]/60 space-y-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {user.displayName.slice(0, 1)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{user.displayName}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {userSpecialty
                  ? `${userSpecialty} · `
                  : ''}
                {user.provider === 'google' ? t('verifiedGoogle') : t('verifiedEmail')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="hr-interactive-btn w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('logout')}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Interactive Workspace Header */}
        <header className="sticky top-0 z-30 h-16 hr-glass-strong border-b px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              aria-label="فتح القائمة"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Browser-like Back, Forward & Home Navigation Arrows (dir-aware + right-click history menu!) */}
            <div className="inline-flex items-center gap-1 border hr-glass rounded-lg p-0.5 shrink-0">
              <button
                type="button"
                disabled={!canGoBack}
                onClick={() => jumpToHistoryIndex(historyIndex - 1)}
                onContextMenu={(e) => openContextMenu(e, 'history-back')}
                title={t('backTitle')}
                aria-label={t('backTitle')}
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                {dir === 'rtl' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              </button>
              <button
                type="button"
                disabled={!canGoForward}
                onClick={() => jumpToHistoryIndex(historyIndex + 1)}
                onContextMenu={(e) => openContextMenu(e, 'history-forward')}
                title={t('forwardTitle')}
                aria-label={t('forwardTitle')}
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                {dir === 'rtl' ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  navigateTo(
                    { workspaceView: 'library', sectionId: 'all', bookId: null, bookTab: 'modules' },
                    t('sidebarAllBooks'),
                  );
                }}
                title={t('homeTitle')}
                aria-label={t('homeTitle')}
                className="p-1.5 rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer transition-colors"
              >
                <Home className="w-4 h-4" />
              </button>
            </div>

            <h1 className="font-display text-sm sm:text-base lg:text-lg font-bold text-slate-900 dark:text-white truncate ms-1">
              {workspaceView === 'assistant'
                ? t('sidebarAssistant')
                : workspaceView === 'studio'
                  ? t('sidebarStudio')
                  : workspaceView === 'contact'
                    ? t('sidebarContact')
                    : activeBook
                      ? activeBook.title
                      : statusFilter === 'favorites'
                        ? t('sidebarFavorites')
                        : activeSectionObj
                          ? activeSectionObj.name
                          : t('sidebarAllBooks')}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Ctrl+K"
              aria-label="Ctrl+K"
              className="hr-interactive-btn hidden xl:inline-flex items-center gap-1.5 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hr-glass border rounded-lg hover:border-amber-500/45 cursor-pointer"
            >
              <Command className="w-3.5 h-3.5" />
              <span className="font-mono">Ctrl+K</span>
            </button>

            <FocusTimer
              completedSessions={pomodoroCount}
              onCompleteSession={handleCompletePomodoro}
            />

            <LanguageSwitcher />
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setIsDark((v) => !v)}
              title={isDark ? t('lightMode') : t('darkMode')}
              aria-label={isDark ? t('lightMode') : t('darkMode')}
              className="hr-interactive-btn p-2 rounded-lg border hr-glass text-slate-800 dark:text-amber-300 hover:border-amber-500/50 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => openUploadForSection(activeSectionId === 'all' ? null : activeSectionId)}
              className="hr-interactive-btn inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold bg-teal-700 dark:bg-teal-600 text-white rounded-lg hover:bg-teal-800 dark:hover:bg-teal-500 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Upload className="w-4 h-4" />
              <span className="hidden sm:inline">{dir === 'rtl' ? 'رفع ملفات' : t('uploadPdf')}</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-6xl w-full mx-auto">
          {toast && (
            <div
              role="status"
              className={`mb-5 px-4 py-3 text-sm font-medium rounded-lg border flex items-center justify-between gap-3 backdrop-blur-md ${
                toast.kind === 'error'
                  ? 'bg-red-50/95 dark:bg-red-950/85 text-red-800 dark:text-red-200 border-red-200 dark:border-red-900'
                  : 'bg-teal-50/95 dark:bg-teal-950/85 text-teal-900 dark:text-teal-200 border-teal-200 dark:border-teal-800'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="إغلاق التنبيه"
                className="p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {workspaceView === 'assistant' ? (
            <PlatformAssistantView
              userUid={user.uid}
              userName={user.displayName}
              librarySummary={librarySummary}
              onOpenMediaStudio={() =>
                navigateTo(
                  { workspaceView: 'studio', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
                  'استوديو الصور والفيديو',
                )
              }
            />
          ) : workspaceView === 'studio' ? (
            <MediaStudioView userUid={user.uid} />
          ) : workspaceView === 'contact' ? (
            <ContactView defaultName={user.displayName} />
          ) : activeBook ? (
            <BookWorkspace
              book={activeBook}
              sections={sections}
              modules={bookModules}
              messages={bookMessages}
              diagrams={bookDiagrams}
              pdfBlob={bookPdfBlob}
              analyzing={analyzingIds.includes(activeBook.id)}
              isFavorite={favorites.includes(activeBook.id)}
              activeTab={activeBookTab}
              onTabChange={(tab) =>
                navigateTo(
                  { sectionId: activeSectionId, bookId: activeBook.id, bookTab: tab },
                  `${activeBook.title} · ${TAB_LABELS[tab]}`,
                )
              }
              onToggleFavorite={() => toggleFavorite(activeBook.id)}
              onBack={() =>
                canGoBack
                  ? jumpToHistoryIndex(historyIndex - 1)
                  : navigateTo({ sectionId: activeSectionId, bookId: null, bookTab: 'modules' })
              }
              onUpdateSections={async (nextIds) => {
                await updateBookMeta(user, activeBook.id, {
                  title: activeBook.title,
                  author: activeBook.author,
                  sectionIds: nextIds,
                });
                setBooks((prev) =>
                  prev.map((b) => (b.id === activeBook.id ? { ...b, sectionIds: nextIds } : b)),
                );
              }}
              onUpdateProgress={async (progress) => {
                await updateBookProgress(user, activeBook.id, progress);
                setBooks((prev) =>
                  prev.map((b) => (b.id === activeBook.id ? { ...b, readingProgress: progress } : b)),
                );
              }}
              onReanalyze={async () => {
                let parsed:
                  | {
                      pageCount: number;
                      extractedText: string;
                      pdfBase64ForAi?: string;
                      chunkCount: number;
                    }
                  | undefined;
                if (bookPdfBlob) {
                  const file = new File([bookPdfBlob], activeBook.fileName, {
                    type: bookPdfBlob.type || 'application/octet-stream',
                  });
                  const res = await parseAnyLibraryFile(file);
                  parsed = {
                    pageCount: res.pageCount,
                    extractedText: res.extractedText,
                    pdfBase64ForAi: res.pdfBase64ForAi,
                    chunkCount: res.chunks.length,
                  };
                  if (res.chunks.length > 0 && activeBook.chunkCount === 0) {
                    await saveBookChunks(user, activeBook.id, res.chunks);
                    setBookContextText(res.extractedText);
                  }
                }
                await runAnalysisForBook(user, activeBook, parsed);
              }}
              onDeleteBook={async () => {
                await deleteBook(user, activeBook.id);
                setBooks((prev) => prev.filter((b) => b.id !== activeBook.id));
                navigateTo({ sectionId: activeSectionId, bookId: null, bookTab: 'modules' });
                showToast('تم حذف الكتاب من المكتبة.');
              }}
              onAddNote={async (title, content) => {
                const created = await addUserNoteModule(
                  user,
                  activeBook.id,
                  title,
                  content,
                  bookModules.length,
                );
                setBookModules((prev) => [...prev, created]);
              }}
              onDeleteModule={async (moduleId) => {
                await deleteBookModule(user, activeBook.id, moduleId);
                setBookModules((prev) => prev.filter((m) => m.id !== moduleId));
              }}
              onSendChat={async (question, depth) => {
                const userMsg = await addBookMessage(user, activeBook.id, 'user', question);
                setBookMessages((prev) => [...prev, userMsg]);
                const fallbackContext = bookModules
                  .map((m) => `## ${m.title}\n${m.content}`)
                  .join('\n\n');
                const answer = await callBookChatApi({
                  bookTitle: activeBook.title,
                  question,
                  contextText: bookContextText || fallbackContext || activeBook.aiExecutiveSummary,
                  history: bookMessages.map((m) => ({ role: m.role, content: m.content })),
                  explanationDepth: depth,
                });
                const assistantMsg = await addBookMessage(user, activeBook.id, 'assistant', answer);
                setBookMessages((prev) => [...prev, assistantMsg]);
              }}
              onGenerateDiagram={async (prompt) => {
                const excerpt =
                  bookContextText.slice(0, 14_000) ||
                  activeBook.aiExecutiveSummary ||
                  bookModules.map((m) => m.content).join('\n').slice(0, 14_000);
                const result = await callGenerateSvgApi({
                  bookTitle: activeBook.title,
                  prompt,
                  contextExcerpt: excerpt,
                });
                const saved = await saveBookDiagram(user, activeBook.id, {
                  title: result.title,
                  prompt,
                  svgContent: result.svg,
                });
                setBookDiagrams((prev) => [saved, ...prev]);
                return saved;
              }}
              onSaveDiagram={async (diagram, updatedSvg) => {
                const saved = await saveBookDiagram(user, activeBook.id, {
                  id: diagram.id,
                  title: diagram.title,
                  prompt: diagram.prompt,
                  svgContent: updatedSvg,
                });
                setBookDiagrams((prev) => prev.map((d) => (d.id === saved.id ? saved : d)));
                showToast('تم حفظ تعديلات المخطط.');
              }}
              onDeleteDiagram={async (diagramId) => {
                await deleteBookDiagram(user, activeBook.id, diagramId);
                setBookDiagrams((prev) => prev.filter((d) => d.id !== diagramId));
              }}
              onReattachPdf={async (file) => {
                await savePdfBlobToVault(user.uid, activeBook.id, file);
                setBookPdfBlob(file);
                try {
                  const res = await parseAnyLibraryFile(file);
                  if (res.chunks.length > 0 && activeBook.chunkCount === 0) {
                    await saveBookChunks(user, activeBook.id, res.chunks);
                    setBookContextText(res.extractedText);
                  }
                } catch {
                  // ignore partial text extraction
                }
                showToast('تم ربط الملف للمعاينة والتحميل الفوري.');
              }}
            />
          ) : (
            <div className="space-y-6">
              {/* Animated Anime Egyptian Library Hero Banner */}
              <AnimeHeroBanner
                userName={user.displayName}
                booksCount={books.length}
                readyCount={readyCount}
                sectionsCount={sections.length}
                totalPages={totalPages}
                avgProgress={avgProgress}
                onUploadClick={() => openUploadForSection(activeSectionId === 'all' ? null : activeSectionId)}
                onOpenAssistant={() =>
                  navigateTo(
                    { workspaceView: 'assistant', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
                    'مساعد صَرْح الذكي',
                  )
                }
                onOpenStudio={() =>
                  navigateTo(
                    { workspaceView: 'studio', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
                    'استوديو الصور والفيديو',
                  )
                }
              />

              {/* Search, Filter, Sort & View Toolbar */}
              <div className="hr-glass border rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                  <div className="relative flex-1 min-w-[180px] max-w-sm">
                    <Search
                      className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        dir === 'rtl' ? 'right-3' : 'left-3'
                      }`}
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('searchPlaceholder')}
                      className={`w-full py-1.5 text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:border-teal-700 focus:outline-none ${
                        dir === 'rtl' ? 'pr-9 pl-3' : 'pl-9 pr-3'
                      }`}
                    />
                  </div>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
                    {(
                      [
                        ['all', t('filterAll')],
                        ['ready', t('filterReady')],
                        ['uploaded', t('filterPending')],
                        ['favorites', t('filterFav')],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={`px-2.5 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          statusFilter === key
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    aria-label="Sort"
                    className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none cursor-pointer"
                  >
                    <option value="newest">{t('sortNewest')}</option>
                    <option value="progress">{t('sortProgress')}</option>
                    <option value="pages">{t('sortPages')}</option>
                    <option value="title">{t('sortTitle')}</option>
                  </select>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setViewMode('grouped')}
                      title={dir === 'rtl' ? 'مقسّم بالخانات' : 'Organized Shelves'}
                      aria-label={dir === 'rtl' ? 'مقسّم بالخانات' : 'Organized Shelves'}
                      className={`p-1.5 rounded-md cursor-pointer ${
                        viewMode === 'grouped'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Layers className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      title={dir === 'rtl' ? 'عرض شبكي' : 'Grid'}
                      aria-label={dir === 'rtl' ? 'عرض شبكي' : 'Grid'}
                      className={`p-1.5 rounded-md cursor-pointer ${
                        viewMode === 'grid'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('table')}
                      title={dir === 'rtl' ? 'عرض جدول' : 'Table'}
                      aria-label={dir === 'rtl' ? 'عرض جدول' : 'Table'}
                      className={`p-1.5 rounded-md cursor-pointer ${
                        viewMode === 'table'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <List className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Loading / Empty / Organized Shelves / Grid / Table */}
              {loadingData ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-44 bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredBooks.length === 0 ? (
                <div className="hr-glass-strong border rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch animate-fade-slide-in">
                  <div className="md:col-span-7 p-8 lg:p-10 flex flex-col justify-center">
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-2">
                      {searchQuery || statusFilter !== 'all'
                        ? t('emptyNoMatch')
                        : activeSectionObj
                          ? `${activeSectionObj.name} — ${dir === 'rtl' ? 'ارفع ملفات هذه الخانة' : 'Upload files to this shelf'}`
                          : t('emptyTitle')}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6 max-w-md">
                      {dir === 'rtl'
                        ? 'ارفع أي نوع ملفات (PDF، Word، صور، فيديو، صوت، نصوص، كود، ZIP...) دفعة واحدة حتى 40 ملفاً، وضع كل مجموعة داخل خانتها المنظمة وحدها.'
                        : t('emptyDesc')}
                    </p>
                    <div>
                      <button
                        type="button"
                        onClick={() => openUploadForSection(activeSectionId === 'all' ? null : activeSectionId)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        {dir === 'rtl' ? 'رفع الملفات الآن' : t('emptyBtn')}
                      </button>
                    </div>
                  </div>
                  <div className="md:col-span-5 min-h-[200px] bg-slate-100 dark:bg-slate-800">
                    <img
                      src={EMPTY_SHELF_IMAGE}
                      alt={t('brandName')}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              ) : viewMode === 'grouped' && activeSectionId === 'all' && statusFilter !== 'favorites' ? (
                <div className="space-y-6 animate-fade-slide-in">
                  {sections.map((sec) => {
                    const secBooks = filteredBooks.filter((b) => b.sectionIds.includes(sec.id));
                    if (searchQuery && secBooks.length === 0) return null;
                    return (
                      <section
                        key={sec.id}
                        className="hr-glass-strong border rounded-2xl overflow-hidden shadow-sm"
                        style={{
                          borderTopWidth: '3px',
                          borderTopColor: sec.color,
                        }}
                      >
                        <div className="px-5 py-4 border-b border-amber-800/10 dark:border-amber-300/10 flex flex-wrap items-center justify-between gap-3 bg-white/40 dark:bg-slate-950/35">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white shadow-xs"
                              style={{ backgroundColor: sec.color }}
                            >
                              <FolderOpen className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                                  {sec.name}
                                </h2>
                                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                                  {secBooks.length}
                                </span>
                              </div>
                              {sec.description && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {sec.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openUploadForSection(sec.id)}
                              className="hr-interactive-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 cursor-pointer whitespace-nowrap"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {dir === 'rtl' ? 'رفع في هذه الخانة' : 'Upload Here'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setStatusFilter('all');
                                navigateTo({ sectionId: sec.id, bookId: null, bookTab: 'modules' }, sec.name);
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg hover:border-teal-600 cursor-pointer whitespace-nowrap"
                            >
                              {dir === 'rtl' ? 'فتح الخانة' : 'Open Shelf'}
                            </button>
                          </div>
                        </div>

                        <div className="p-5">
                          {secBooks.length === 0 ? (
                            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300/70 dark:border-slate-700/70 rounded-xl">
                              <p className="mb-2.5">
                                {dir === 'rtl'
                                  ? `لا توجد ملفات في خانة «${sec.name}» بعد.`
                                  : `No files in "${sec.name}" yet.`}
                              </p>
                              <button
                                type="button"
                                onClick={() => openUploadForSection(sec.id)}
                                className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" />
                                {dir === 'rtl' ? 'ارفع أول ملف داخل هذه الخانة' : 'Upload first file here'}
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {secBooks.map((book) => {
                                const fav = favorites.includes(book.id);
                                const extBadge = getFileExtensionLabel(book.fileName);
                                return (
                                  <article
                                    key={`${sec.id}_${book.id}`}
                                    onClick={() =>
                                      navigateTo(
                                        { sectionId: sec.id, bookId: book.id, bookTab: book.status === 'ready' ? 'modules' : 'pdf' },
                                        `${book.title} · ${book.status === 'ready' ? TAB_LABELS.modules : TAB_LABELS.pdf}`,
                                      )
                                    }
                                    onMouseMove={handleCardMouseMove}
                                    onContextMenu={(e) => openContextMenu(e, 'book', book.id)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        navigateTo(
                                          { sectionId: sec.id, bookId: book.id, bookTab: book.status === 'ready' ? 'modules' : 'pdf' },
                                          book.title,
                                        );
                                      }
                                    }}
                                    className="hr-interactive-card hr-glass border rounded-xl p-4 flex flex-col justify-between hover:border-teal-600/80 dark:hover:border-amber-400/55 hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                                  >
                                    <div className="relative z-10">
                                      <div className="flex items-center justify-between gap-2 text-xs mb-2">
                                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                          {extBadge}
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <span className="font-medium text-teal-700 dark:text-teal-400">
                                            {book.status === 'ready'
                                              ? t('statusReady')
                                              : book.status === 'analyzing'
                                                ? t('statusAnalyzing')
                                                : book.status === 'error'
                                                  ? t('statusError')
                                                  : t('statusUploaded')}
                                          </span>
                                          <button
                                            type="button"
                                            aria-label={fav ? 'Remove favorite' : 'Favorite'}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              toggleFavorite(book.id);
                                            }}
                                            className="text-slate-400 hover:text-amber-500 cursor-pointer"
                                          >
                                            <Bookmark
                                              className={`w-3.5 h-3.5 ${fav ? 'text-amber-500' : ''}`}
                                              fill={fav ? 'currentColor' : 'none'}
                                            />
                                          </button>
                                        </div>
                                      </div>
                                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white leading-snug mb-1.5 line-clamp-2">
                                        {book.title}
                                      </h3>
                                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2 mb-3">
                                        {book.aiExecutiveSummary ||
                                          (book.author ? `${book.author}` : book.fileName)}
                                      </p>
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums pt-2.5 border-t border-slate-100 dark:border-slate-800">
                                      <span className="font-mono">{formatBytes(book.fileSizeBytes)}</span>
                                      <span>{book.readingProgress}%</span>
                                    </div>
                                  </article>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </section>
                    );
                  })}

                  {/* Unassigned / Other files shelf */}
                  {(() => {
                    const unassigned = filteredBooks.filter(
                      (b) => b.sectionIds.length === 0 || !b.sectionIds.some((id) => sections.some((s) => s.id === id)),
                    );
                    if (unassigned.length === 0) return null;
                    return (
                      <section className="hr-glass-strong border rounded-2xl overflow-hidden shadow-sm">
                        <div className="px-5 py-4 border-b border-amber-800/10 dark:border-amber-300/10 flex items-center justify-between gap-3 bg-white/40 dark:bg-slate-950/35">
                          <div className="flex items-center gap-2.5">
                            <FolderOpen className="w-5 h-5 text-slate-500" />
                            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                              {dir === 'rtl' ? 'ملفات أخرى غير مصنفة' : 'Unassigned Files'}
                            </h2>
                            <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                              {unassigned.length}
                            </span>
                          </div>
                        </div>
                        <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {unassigned.map((book) => {
                            const extBadge = getFileExtensionLabel(book.fileName);
                            return (
                              <article
                                key={book.id}
                                onClick={() =>
                                  navigateTo(
                                    { sectionId: 'all', bookId: book.id, bookTab: book.status === 'ready' ? 'modules' : 'pdf' },
                                    book.title,
                                  )
                                }
                                onContextMenu={(e) => openContextMenu(e, 'book', book.id)}
                                role="button"
                                tabIndex={0}
                                className="hr-interactive-card hr-glass border rounded-xl p-4 flex flex-col justify-between hover:border-teal-600/80 cursor-pointer"
                              >
                                <div>
                                  <div className="flex items-center justify-between mb-2 text-xs">
                                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                      {extBadge}
                                    </span>
                                    <span className="text-teal-700 dark:text-teal-400 font-medium">
                                      {book.status === 'ready' ? t('statusReady') : t('statusUploaded')}
                                    </span>
                                  </div>
                                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white line-clamp-2 mb-1">
                                    {book.title}
                                  </h3>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                    {book.fileName}
                                  </p>
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                                  <span className="font-mono">{formatBytes(book.fileSizeBytes)}</span>
                                  <span>{book.readingProgress}%</span>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })()}
                </div>
              ) : viewMode === 'grid' || (activeSectionId !== 'all' && viewMode !== 'table') || statusFilter === 'favorites' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredBooks.map((book) => {
                    const secNames = book.sectionIds
                      .map((id) => sections.find((s) => s.id === id)?.name)
                      .filter(Boolean)
                      .join(' · ');
                    const fav = favorites.includes(book.id);
                    const extBadge = getFileExtensionLabel(book.fileName);
                    return (
                      <article
                        key={book.id}
                        onClick={() =>
                          navigateTo(
                            { sectionId: activeSectionId, bookId: book.id, bookTab: book.status === 'ready' ? 'modules' : 'pdf' },
                            `${book.title} · ${book.status === 'ready' ? TAB_LABELS.modules : TAB_LABELS.pdf}`,
                          )
                        }
                        onMouseMove={handleCardMouseMove}
                        onContextMenu={(e) => openContextMenu(e, 'book', book.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            navigateTo(
                              { sectionId: activeSectionId, bookId: book.id, bookTab: book.status === 'ready' ? 'modules' : 'pdf' },
                              book.title,
                            );
                          }
                        }}
                        className="hr-interactive-card hr-glass border rounded-2xl p-6 flex flex-col justify-between hover:border-teal-600/80 dark:hover:border-amber-400/55 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer animate-fade-slide-in"
                      >
                        <div className="relative z-10">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                                {extBadge}
                              </span>
                              <span className="truncate">{secNames || (dir === 'rtl' ? 'عام' : 'General')}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-medium text-teal-700 dark:text-teal-400">
                                {book.status === 'ready'
                                  ? t('statusReady')
                                  : book.status === 'analyzing'
                                    ? t('statusAnalyzing')
                                    : book.status === 'error'
                                      ? t('statusError')
                                      : t('statusUploaded')}
                              </span>
                              <button
                                type="button"
                                aria-label={fav ? 'Remove favorite' : 'Add favorite'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavorite(book.id);
                                }}
                                className="text-slate-400 hover:text-amber-500 cursor-pointer"
                              >
                                <Bookmark
                                  className={`w-3.5 h-3.5 ${fav ? 'text-amber-500' : ''}`}
                                  fill={fav ? 'currentColor' : 'none'}
                                />
                              </button>
                            </div>
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white leading-snug mb-2 line-clamp-2">
                            {book.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 mb-5">
                            {book.aiExecutiveSummary ||
                              (book.author ? `${book.author}` : book.fileName)}
                          </p>
                        </div>

                        <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-teal-700 dark:bg-teal-400 transition-all"
                              style={{ width: `${book.readingProgress}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>{book.pageCount} {t('bannerPages')}</span>
                            <span className="font-mono">{formatBytes(book.fileSizeBytes)}</span>
                            <span>{book.readingProgress}%</span>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="hr-glass-strong border rounded-2xl overflow-x-auto animate-fade-slide-in">
                  <table className="w-full text-sm">
                    <thead className="bg-amber-50/45 dark:bg-[#060f20]/65 border-b border-amber-800/15 dark:border-amber-300/15 text-xs text-slate-700 dark:text-slate-300">
                      <tr>
                        <th className="text-start px-5 py-3 font-semibold">{dir === 'rtl' ? 'الملف / الكتاب' : 'File / Book'}</th>
                        <th className="text-start px-3 py-3 font-semibold">{dir === 'rtl' ? 'النوع' : 'Type'}</th>
                        <th className="text-start px-4 py-3 font-semibold">{t('sidebarSections')}</th>
                        <th className="text-start px-4 py-3 font-semibold">{dir === 'rtl' ? 'الحالة' : 'Status'}</th>
                        <th className="text-end px-4 py-3 font-semibold">{t('bannerPages')}</th>
                        <th className="text-end px-4 py-3 font-semibold">{dir === 'rtl' ? 'الحجم' : 'Size'}</th>
                        <th className="text-end px-5 py-3 font-semibold">{dir === 'rtl' ? 'التقدم' : 'Progress'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredBooks.map((book) => {
                        const secNames = book.sectionIds
                          .map((id) => sections.find((s) => s.id === id)?.name)
                          .filter(Boolean)
                          .join(' · ');
                        const extBadge = getFileExtensionLabel(book.fileName);
                        return (
                          <tr
                            key={book.id}
                            onClick={() =>
                              navigateTo(
                                { sectionId: activeSectionId, bookId: book.id, bookTab: book.status === 'ready' ? 'modules' : 'pdf' },
                                book.title,
                              )
                            }
                            onContextMenu={(e) => openContextMenu(e, 'book', book.id)}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer"
                          >
                            <td className="px-5 py-3.5 font-semibold text-slate-900 dark:text-white">
                              {book.title}
                            </td>
                            <td className="px-3 py-3.5">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                {extBadge}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                              {secNames || (dir === 'rtl' ? 'عام' : 'General')}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-teal-700 dark:text-teal-400 font-medium">
                              {book.status === 'ready'
                                ? t('statusReady')
                                : book.status === 'analyzing'
                                  ? t('statusAnalyzing')
                                  : book.status === 'error'
                                    ? t('statusError')
                                    : t('statusUploaded')}
                            </td>
                            <td className="px-4 py-3.5 text-end font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                              {book.pageCount}
                            </td>
                            <td className="px-4 py-3.5 text-end font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                              {formatBytes(book.fileSizeBytes)}
                            </td>
                            <td className="px-5 py-3.5 text-end font-mono tabular-nums text-xs text-slate-700 dark:text-slate-200">
                              {book.readingProgress}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Custom Right-Click Context Menu (Arrows History + Book Card Actions) */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-60 hr-glass-strong border rounded-xl shadow-2xl py-1.5 text-xs animate-fade-slide-in"
          role="menu"
        >
          {(contextMenu.kind === 'history-back' || contextMenu.kind === 'history-forward') && (
            <>
              <p className="px-3 py-1.5 font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                {contextMenu.kind === 'history-back' ? 'سجل الرجوع للخلف' : 'سجل التقدم للأمام'}
              </p>
              {(contextMenu.kind === 'history-back' ? backHistoryItems : forwardHistoryItems)
                .length === 0 ? (
                <p className="px-3 py-2.5 text-slate-400">لا توجد صفحات أخرى في هذا الاتجاه</p>
              ) : (
                (contextMenu.kind === 'history-back' ? backHistoryItems : forwardHistoryItems).map(
                  ({ item, idx }) => (
                    <button
                      key={`${item.sectionId}_${item.bookId}_${idx}`}
                      type="button"
                      onClick={() => jumpToHistoryIndex(idx)}
                      className="w-full text-start px-3 py-2 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 truncate cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ),
                )
              )}
            </>
          )}

          {contextMenu.kind === 'book' && contextBook && (
            <>
              <p className="px-3 py-1.5 font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 truncate">
                {contextBook.title}
              </p>
              <button
                type="button"
                onClick={() => {
                  navigateTo(
                    { sectionId: activeSectionId, bookId: contextBook.id, bookTab: 'modules' },
                    `${contextBook.title} · خانات الشرح`,
                  );
                  setContextMenu(null);
                }}
                className="w-full text-start px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                فتح خانات الشرح
              </button>
              <button
                type="button"
                onClick={() => {
                  navigateTo(
                    { sectionId: activeSectionId, bookId: contextBook.id, bookTab: 'chat' },
                    `${contextBook.title} · اسأل الكتاب`,
                  );
                  setContextMenu(null);
                }}
                className="w-full text-start px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                اسأل الكتاب بالذكاء الاصطناعي
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleFavorite(contextBook.id);
                  setContextMenu(null);
                }}
                className="w-full text-start px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                {favorites.includes(contextBook.id) ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(contextBook.title).catch(() => {});
                  showToast('تم نسخ عنوان الكتاب.');
                  setContextMenu(null);
                }}
                className="w-full text-start px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                نسخ عنوان الكتاب
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteBook(user, contextBook.id);
                  setBooks((prev) => prev.filter((b) => b.id !== contextBook.id));
                  setContextMenu(null);
                  showToast('تم حذف الكتاب.');
                }}
                className="w-full text-start px-3 py-2 flex items-center gap-2 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border-t border-slate-100 dark:border-slate-800 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف الكتاب
              </button>
            </>
          )}
        </div>
      )}

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandOpen}
        books={books}
        sections={sections}
        isDark={isDark}
        onClose={() => setCommandOpen(false)}
        onSelectBook={(bookId) => {
          const b = books.find((x) => x.id === bookId);
          navigateTo(
            { workspaceView: 'library', sectionId: activeSectionId, bookId, bookTab: 'modules' },
            b ? `${b.title} · خانات الشرح` : 'الكتاب',
          );
        }}
        onSelectSection={(secId) => {
          setStatusFilter('all');
          navigateTo({ workspaceView: 'library', sectionId: secId, bookId: null, bookTab: 'modules' });
        }}
        onOpenUpload={() => openUploadForSection(activeSectionId === 'all' ? null : activeSectionId)}
        onOpenNewSection={() => {
          setEditingSection(null);
          setSectionModalOpen(true);
        }}
        onOpenAssistant={() =>
          navigateTo(
            { workspaceView: 'assistant', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
            'مساعد صَرْح الذكي',
          )
        }
        onOpenMediaStudio={() =>
          navigateTo(
            { workspaceView: 'studio', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
            'استوديو الصور والفيديو',
          )
        }
        onOpenContact={() =>
          navigateTo(
            { workspaceView: 'contact', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
            'تواصل معنا',
          )
        }
        onToggleTheme={() => setIsDark((v) => !v)}
      />

      {/* Global Floating Quick-Chat Chatbot Button */}
      {workspaceView !== 'assistant' && (
        <FloatingAssistantDock
          librarySummary={librarySummary}
          onExpandFullChat={() =>
            navigateTo(
              { workspaceView: 'assistant', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
              'مساعد صَرْح الذكي',
            )
          }
          onOpenStudio={() =>
            navigateTo(
              { workspaceView: 'studio', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
              'استوديو الصور والفيديو',
            )
          }
          onOpenContact={() =>
            navigateTo(
              { workspaceView: 'contact', sectionId: activeSectionId, bookId: null, bookTab: 'modules' },
              'تواصل معنا',
            )
          }
        />
      )}

      {/* Modals */}
      {uploadOpen && (
        <UploadHubModal
          sections={sections}
          defaultSectionId={uploadTargetSectionId ?? (activeSectionId === 'all' ? null : activeSectionId)}
          onClose={() => {
            setUploadOpen(false);
            setUploadTargetSectionId(null);
          }}
          onSubmitBatch={handleUploadBatch}
        />
      )}

      {sectionModalOpen && (
        <SectionModal
          initial={editingSection}
          onClose={() => {
            setSectionModalOpen(false);
            setEditingSection(null);
          }}
          onSave={async (data) => {
            if (editingSection) {
              await updateSection(user, editingSection.id, {
                ...data,
                order: editingSection.order,
              });
              setSections((prev) =>
                prev.map((s) => (s.id === editingSection.id ? { ...s, ...data } : s)),
              );
            } else {
              const created = await createSection(user, {
                ...data,
                order: sections.length,
              });
              setSections((prev) => [...prev, created]);
            }
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <LibraryApp />
        <OfflineIndicator />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
