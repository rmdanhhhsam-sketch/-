import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export interface LanguageOption {
  code: string;
  nativeName: string;
  englishName: string;
  dir: 'rtl' | 'ltr';
  flag: string;
  builtIn?: boolean;
}

export const WORLD_LANGUAGES: LanguageOption[] = [
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', flag: '🇪🇬', builtIn: true },
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', flag: '🇺🇸', builtIn: true },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', flag: '🇫🇷', builtIn: true },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', flag: '🇪🇸', builtIn: true },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', flag: '🇩🇪', builtIn: true },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', dir: 'ltr', flag: '🇹🇷', builtIn: true },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', dir: 'ltr', flag: '🇮🇹' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', dir: 'ltr', flag: '🇧🇷' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', flag: '🇷🇺' },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', dir: 'ltr', flag: '🇨🇳' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', flag: '🇯🇵' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', dir: 'ltr', flag: '🇰🇷' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', flag: '🇮🇳' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', dir: 'rtl', flag: '🇵🇰' },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', dir: 'rtl', flag: '🇮🇷' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', dir: 'ltr', flag: '🇳🇱' },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish', dir: 'ltr', flag: '🇵🇱' },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', dir: 'ltr', flag: '🇮🇩' },
  { code: 'sw', nativeName: 'Kiswahili', englishName: 'Swahili', dir: 'ltr', flag: '🇰🇪' },
];

const RTL_CODES = new Set(['ar', 'fa', 'ur', 'he', 'ps', 'sd', 'ku']);

export const BASE_AR = {
  brandName: 'صَرْح',
  brandSubtitle: 'منصة المعرفة والإبداع الذكي',
  navFeatures: 'المميزات',
  navStudio: 'المساعد والاستوديو',
  navSecurity: 'الأمان',
  navContact: 'تواصل معنا',
  googleSignInBtn: 'دخول بجوجل',
  googleContinueBtn: 'المتابعة السريعة عبر جوجل (Gmail)',
  emailTabLogin: 'تسجيل الدخول',
  emailTabRegister: 'إنشاء حساب جديد',
  emailLoginBtn: 'دخول بالبريد الإلكتروني',
  emailRegisterBtn: 'إنشاء الحساب وإرسال التفعيل',
  emailResetBtn: 'إرسال رابط استعادة كلمة المرور',
  forgotPassword: 'نسيت كلمة المرور؟',
  backToLogin: 'العودة إلى تسجيل الدخول',
  orDivider: 'أو',
  fullNameLabel: 'الاسم الكامل *',
  specialtyLabel: 'التخصص / المسمى (اختياري)',
  emailLabel: 'البريد الإلكتروني *',
  passwordLabel: 'كلمة المرور *',
  confirmPasswordLabel: 'تأكيد كلمة المرور *',
  heroEyebrow: 'أهرامات الحضارة المصرية · المعرفة والذكاء الاصطناعي في مكان واحد',
  heroTitle: 'صَرْح AI — منصة المعرفة والإبداع الذكي',
  heroDesc: 'سجّل الدخول بحساب جوجل أو أنشئ حساباً جديداً ببريدك الإلكتروني للوصول إلى مكتبتك، مساعد صَرْح الذكي، واستوديو الصور والفيديو.',
  sidebarAllBooks: 'جميع الكتب',
  sidebarFavorites: 'المفضلة',
  sidebarAiGroup: 'الذكاء الاصطناعي والتواصل',
  sidebarAssistant: 'مساعد صَرْح الذكي',
  sidebarStudio: 'استوديو الصور والفيديو',
  sidebarContact: 'تواصل معنا (Gmail)',
  sidebarSections: 'الخانات والتصنيفات',
  sidebarAddSection: 'إضافة',
  logout: 'تسجيل الخروج',
  uploadPdf: 'رفع PDF',
  searchPlaceholder: 'ابحث في كتبك وملخصاتك...',
  filterAll: 'الكل',
  filterReady: 'مشروحة',
  filterPending: 'بانتظار الشرح',
  filterFav: 'المفضلة',
  sortNewest: 'الأحدث',
  sortProgress: 'الأعلى تقدماً',
  sortPages: 'الأكثر صفحات',
  sortTitle: 'أبجدياً',
  statusReady: 'جاهز ومقسّم',
  statusAnalyzing: 'جارٍ الشرح...',
  statusError: 'أعد التحليل',
  statusUploaded: 'مرفوع',
  emptyTitle: 'ابدأ برفع أول كتاب أو ملف PDF',
  emptyDesc: 'ارفع ملفاً أو عدة ملفات دفعة واحدة، وزّعها على خاناتك المخصصة، وسيقوم النظام بتقسيم كل ملف تلقائياً إلى ملخص، مفاهيم، فصول مشروحة، واختبارات مراجعة.',
  emptyNoMatch: 'لا توجد نتائج مطابقة للبحث أو التصفية',
  emptyBtn: 'رفع ملفات PDF الآن',
  bannerWelcome: 'أهلاً بك يا',
  bannerTagline: 'صَرْح AI · بين عراقة الأهرامات وقوة الذكاء الاصطناعي',
  bannerBooks: 'كتاب',
  bannerReady: 'مشروح ذكياً',
  bannerSections: 'خانات',
  bannerPages: 'صفحة',
  bannerAvgProgress: 'متوسط التقدم في القراءة',
  bannerChatbotBtn: 'الشات بوت',
  bannerStudioBtn: 'صور وفيديو',
  backTitle: 'رجوع للخلف (كليك يمين لعرض السجل)',
  forwardTitle: 'تقدم للأمام (كليك يمين لعرض السجل)',
  homeTitle: 'العودة للرئيسية',
  stayInsideNotice: 'أنت داخل المنصة بأمان — استخدم أزرار الرجوع والتقدم بالأعلى للتنقل بين الصفحات.',
  lightMode: 'الوضع العادي',
  darkMode: 'الوضع الداكن',
  langTitle: 'تغيير اللغة',
  langSearchPlaceholder: 'ابحث عن أي لغة...',
  langCustomPlaceholder: 'اكتب اسم أي لغة أخرى (مثل: اليابانية، السواحلية)...',
  langTranslateBtn: 'ترجمة',
  langTranslating: 'جارٍ الترجمة...',
  assistantHeader: 'مساعد صَرْح الذكي',
  assistantSub: 'شات بوت ذكي يجيب عن كل أسئلتك ويساعدك في الدراسة، الهندسة، الكتب، والأفكار الإبداعية',
  assistantPlaceholder: 'اكتب سؤالك أو طلبك هنا... (Enter للإرسال)',
  assistantSend: 'إرسال',
  assistantClear: 'مسح',
  studioHeader: 'استوديو الصور والفيديو بالذكاء الاصطناعي',
  studioSub: 'ولّد تصاميم وبوسترات SVG/PNG فورية، أو أنشئ فيديوهات متحركة قابلة للتحميل بصيغة WebM.',
  studioTabImages: 'توليد الصور والرسوم',
  studioTabVideos: 'صانع الفيديو المتحرك',
  contactEyebrow: 'قناتنا الرسمية للتواصل عبر Gmail',
  contactTitle: 'تواصل معنا مباشرة في أي وقت',
  contactDesc: 'هل لديك استفسار، اقتراح تطوير، طلب دعم فني، أو فرصة تعاون؟ أرسل رسالتك مباشرة عبر Gmail وسنكون سعداء بالرد عليك.',
  contactFormTitle: 'جهّز رسالتك وأرسلها عبر Gmail',
  contactName: 'اسمك',
  contactTopic: 'نوع التواصل',
  contactSubject: 'عنوان الرسالة',
  contactMessage: 'تفاصيل الرسالة',
  contactGmailBtn: 'إرسال عبر Gmail مباشرة',
  contactMailAppBtn: 'تطبيق البريد',
  contactFaqTitle: 'أسئلة شائعة وسريعة',
  footerCopy: '© 2026 صَرْح AI — منصة المعرفة والإبداع الذكي',
  footerTag: 'بيئة دراسة ومراجع وإبداع رقمي مؤمنة بالكامل',
  quickActionsTitle: 'إجراءات سريعة',
  verifiedGoogle: 'حساب جوجل موثّق',
  verifiedEmail: 'بريد إلكتروني موثّق',
} as const;

export type TranslationKey = keyof typeof BASE_AR;
export type TranslationDict = Record<TranslationKey, string>;

export const BASE_EN: TranslationDict = {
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

const BUILT_IN_DICTS: Record<string, TranslationDict> = {
  ar: BASE_AR,
  en: BASE_EN,
  fr: {
    ...BASE_EN,
    brandSubtitle: 'Plateforme Intelligente de Savoir & Création',
    navFeatures: 'Fonctionnalités',
    navStudio: 'IA & Studio',
    navSecurity: 'Sécurité',
    navContact: 'Contact',
    googleSignInBtn: 'Connexion Google',
    googleContinueBtn: 'Continuer avec Google (Gmail)',
    emailTabLogin: 'Connexion',
    emailTabRegister: 'Créer un compte',
    emailLoginBtn: 'Se connecter par e-mail',
    emailRegisterBtn: 'Créer le compte',
    emailResetBtn: 'Envoyer le lien de réinitialisation',
    forgotPassword: 'Mot de passe oublié ?',
    backToLogin: 'Retour à la connexion',
    orDivider: 'OU',
    fullNameLabel: 'Nom complet *',
    specialtyLabel: 'Spécialité (optionnel)',
    emailLabel: 'Adresse e-mail *',
    passwordLabel: 'Mot de passe *',
    confirmPasswordLabel: 'Confirmer le mot de passe *',
    heroTitle: 'SARH AI — Savoir & Création Intelligente',
    heroDesc: 'Importez vos PDF, discutez avec l’assistant IA et créez des images et vidéos animées.',
    sidebarAllBooks: 'Tous les livres',
    sidebarFavorites: 'Favoris',
    sidebarAiGroup: 'IA & Contact',
    sidebarAssistant: 'Assistant Sarh IA',
    sidebarStudio: 'Studio Image & Vidéo',
    sidebarContact: 'Contact (Gmail)',
    sidebarSections: 'Catégories',
    sidebarAddSection: 'Ajouter',
    logout: 'Déconnexion',
    uploadPdf: 'Importer PDF',
    searchPlaceholder: 'Rechercher vos livres...',
    filterAll: 'Tous',
    filterReady: 'Analysés',
    filterPending: 'En attente',
    filterFav: 'Favoris',
    bannerWelcome: 'Bienvenue,',
    bannerChatbotBtn: 'Chatbot IA',
    bannerStudioBtn: 'Image & Vidéo',
    assistantHeader: 'Assistant Sarh IA',
    studioHeader: 'Studio Image & Vidéo IA',
    contactTitle: 'Contactez-nous via Gmail',
    contactGmailBtn: 'Envoyer via Gmail',
    lightMode: 'Mode clair',
    darkMode: 'Mode sombre',
    langTitle: 'Changer la langue',
    stayInsideNotice: 'Vous êtes toujours dans la plateforme — utilisez les flèches en haut pour naviguer.',
  },
  es: {
    ...BASE_EN,
    brandSubtitle: 'Plataforma Inteligente de Conocimiento y Creación',
    navFeatures: 'Funciones',
    navStudio: 'IA y Estudio',
    navSecurity: 'Seguridad',
    navContact: 'Contacto',
    googleSignInBtn: 'Entrar con Google',
    googleContinueBtn: 'Continuar con Google (Gmail)',
    emailTabLogin: 'Iniciar sesión',
    emailTabRegister: 'Crear cuenta',
    emailLoginBtn: 'Entrar con correo',
    emailRegisterBtn: 'Crear cuenta y verificar',
    forgotPassword: '¿Olvidaste tu contraseña?',
    backToLogin: 'Volver al inicio',
    orDivider: 'O',
    fullNameLabel: 'Nombre completo *',
    specialtyLabel: 'Especialidad (opcional)',
    emailLabel: 'Correo electrónico *',
    passwordLabel: 'Contraseña *',
    confirmPasswordLabel: 'Confirmar contraseña *',
    heroTitle: 'SARH AI — Conocimiento y Creación Inteligente',
    sidebarAllBooks: 'Todos los libros',
    sidebarFavorites: 'Favoritos',
    sidebarAiGroup: 'IA y Contacto',
    sidebarAssistant: 'Asistente Sarh IA',
    sidebarStudio: 'Estudio Imagen y Video',
    sidebarContact: 'Contacto (Gmail)',
    sidebarSections: 'Categorías',
    sidebarAddSection: 'Añadir',
    logout: 'Cerrar sesión',
    uploadPdf: 'Subir PDF',
    searchPlaceholder: 'Buscar libros y resúmenes...',
    filterAll: 'Todos',
    filterReady: 'Analizados',
    filterPending: 'Pendientes',
    filterFav: 'Favoritos',
    bannerWelcome: 'Bienvenido,',
    bannerChatbotBtn: 'Chat IA',
    bannerStudioBtn: 'Imagen y Video',
    assistantHeader: 'Asistente Sarh IA',
    studioHeader: 'Estudio de Imagen y Video IA',
    contactTitle: 'Contáctanos por Gmail',
    contactGmailBtn: 'Enviar por Gmail',
    lightMode: 'Modo claro',
    darkMode: 'Modo oscuro',
    langTitle: 'Cambiar idioma',
    stayInsideNotice: 'Sigues dentro de la plataforma — usa las flechas superiores para navegar.',
  },
  de: {
    ...BASE_EN,
    brandSubtitle: 'Intelligente Wissens- & Kreativplattform',
    navFeatures: 'Funktionen',
    navStudio: 'KI & Studio',
    navSecurity: 'Sicherheit',
    navContact: 'Kontakt',
    googleSignInBtn: 'Mit Google anmelden',
    googleContinueBtn: 'Weiter mit Google (Gmail)',
    emailTabLogin: 'Anmelden',
    emailTabRegister: 'Konto erstellen',
    emailLoginBtn: 'Mit E-Mail anmelden',
    forgotPassword: 'Passwort vergessen?',
    orDivider: 'ODER',
    heroTitle: 'SARH AI — Wissen & Kreative KI',
    sidebarAllBooks: 'Alle Bücher',
    sidebarFavorites: 'Favoriten',
    sidebarAssistant: 'Sarh KI-Assistent',
    sidebarStudio: 'Bild- & Videostudio',
    sidebarContact: 'Kontakt (Gmail)',
    sidebarSections: 'Kategorien',
    sidebarAddSection: 'Neu',
    logout: 'Abmelden',
    uploadPdf: 'PDF hochladen',
    searchPlaceholder: 'Bücher durchsuchen...',
    bannerWelcome: 'Willkommen,',
    bannerChatbotBtn: 'KI-Chat',
    bannerStudioBtn: 'Bild & Video',
    contactTitle: 'Kontakt per Gmail',
    contactGmailBtn: 'Per Gmail senden',
    lightMode: 'Heller Modus',
    darkMode: 'Dunkler Modus',
    langTitle: 'Sprache ändern',
    stayInsideNotice: 'Du bist sicher in der Plattform — nutze die Pfeile oben zur Navigation.',
  },
  tr: {
    ...BASE_EN,
    brandSubtitle: 'Akıllı Bilgi ve Üretim Platformu',
    navFeatures: 'Özellikler',
    navStudio: 'Yapay Zeka & Stüdyo',
    navSecurity: 'Güvenlik',
    navContact: 'İletişim',
    googleSignInBtn: 'Google ile Giriş',
    googleContinueBtn: 'Google ile Hızlı Devam (Gmail)',
    emailTabLogin: 'Giriş Yap',
    emailTabRegister: 'Hesap Oluştur',
    emailLoginBtn: 'E-posta ile Giriş',
    forgotPassword: 'Şifremi unuttum?',
    orDivider: 'VEYA',
    heroTitle: 'SARH AI — Akıllı Bilgi ve Yaratıcılık',
    sidebarAllBooks: 'Tüm Kitaplar',
    sidebarFavorites: 'Favoriler',
    sidebarAssistant: 'Sarh Yapay Zeka',
    sidebarStudio: 'Görsel & Video Stüdyo',
    sidebarContact: 'İletişim (Gmail)',
    sidebarSections: 'Kategoriler',
    sidebarAddSection: 'Ekle',
    logout: 'Çıkış Yap',
    uploadPdf: 'PDF Yükle',
    searchPlaceholder: 'Kitaplarda ara...',
    bannerWelcome: 'Hoş geldin,',
    bannerChatbotBtn: 'AI Sohbet',
    bannerStudioBtn: 'Görsel & Video',
    contactTitle: 'Gmail ile Bize Ulaşın',
    contactGmailBtn: 'Gmail ile Gönder',
    lightMode: 'Açık Mod',
    darkMode: 'Koyu Mod',
    langTitle: 'Dili Değiştir',
    stayInsideNotice: 'Platformun içindesiniz — sayfalar arasında üstteki okları kullanın.',
  },
};

interface LanguageContextValue {
  lang: string;
  dir: 'rtl' | 'ltr';
  nativeName: string;
  isTranslating: boolean;
  translateError: string | null;
  t: (key: TranslationKey) => string;
  setLanguage: (codeOrCustom: string, customLabel?: string) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_LANG_KEY = 'sarh_ai_lang_v1';
const STORAGE_CUSTOM_DICTS_KEY = 'sarh_ai_custom_dicts_v1';

function readCachedDicts(): Record<string, TranslationDict> {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_DICTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, TranslationDict>) : {};
  } catch {
    return {};
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [langState, setLangState] = useState<{ code: string; nativeName: string; dir: 'rtl' | 'ltr' }>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LANG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { code?: string; nativeName?: string; dir?: 'rtl' | 'ltr' };
        if (parsed.code) {
          return {
            code: parsed.code,
            nativeName: parsed.nativeName || parsed.code.toUpperCase(),
            dir: parsed.dir === 'ltr' ? 'ltr' : parsed.dir === 'rtl' ? 'rtl' : RTL_CODES.has(parsed.code) ? 'rtl' : 'ltr',
          };
        }
      }
    } catch {
      // ignore
    }
    return { code: 'ar', nativeName: 'العربية', dir: 'rtl' };
  });

  const [cachedDicts, setCachedDicts] = useState<Record<string, TranslationDict>>(readCachedDicts);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = langState.code;
    document.documentElement.dir = langState.dir;
    try {
      localStorage.setItem(STORAGE_LANG_KEY, JSON.stringify(langState));
    } catch {
      // ignore
    }
  }, [langState]);

  const setLanguage = useCallback(
    async (codeOrCustom: string, customLabel?: string) => {
      const clean = codeOrCustom.trim();
      if (!clean) return;
      setTranslateError(null);

      const lower = clean.toLowerCase();
      const preset = WORLD_LANGUAGES.find(
        (l) => l.code === lower || l.englishName.toLowerCase() === lower || l.nativeName === clean,
      );
      const code = preset?.code || lower.slice(0, 24);
      const nativeName = customLabel?.trim() || preset?.nativeName || clean;
      const guessedDir: 'rtl' | 'ltr' =
        preset?.dir || (RTL_CODES.has(code) || /[\u0600-\u06FF]/.test(clean) && !clean.includes(' ') ? 'ltr' : 'ltr');

      if (BUILT_IN_DICTS[code]) {
        setLangState({ code, nativeName: preset?.nativeName || nativeName, dir: preset?.dir || 'ltr' });
        return;
      }

      if (cachedDicts[code]) {
        setLangState({ code, nativeName, dir: preset?.dir || guessedDir });
        return;
      }

      // Dynamic AI translation for ANY world language via server-side cached static-key translator
      setIsTranslating(true);
      try {
        const res = await fetch('/api/translate-ui', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetLanguage: preset?.englishName || clean }),
        });
        const data = (await res.json()) as {
          dict?: Partial<TranslationDict>;
          dir?: 'rtl' | 'ltr';
          error?: string;
        };
        if (!res.ok || !data.dict) {
          throw new Error(data.error || 'Could not translate interface right now.');
        }
        const merged: TranslationDict = { ...BASE_EN };
        for (const k of Object.keys(BASE_EN) as TranslationKey[]) {
          const val = data.dict[k];
          if (typeof val === 'string' && val.trim()) {
            merged[k] = val.trim().slice(0, 300);
          }
        }
        const nextDir: 'rtl' | 'ltr' = data.dir === 'rtl' || preset?.dir === 'rtl' ? 'rtl' : 'ltr';
        setCachedDicts((prev) => {
          const next = { ...prev, [code]: merged };
          try {
            localStorage.setItem(STORAGE_CUSTOM_DICTS_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
        setLangState({ code, nativeName, dir: nextDir });
      } catch (err) {
        setTranslateError(err instanceof Error ? err.message : 'Translation failed');
      } finally {
        setIsTranslating(false);
      }
    },
    [cachedDicts],
  );

  const activeDict = useMemo<TranslationDict>(() => {
    return BUILT_IN_DICTS[langState.code] || cachedDicts[langState.code] || BASE_EN;
  }, [cachedDicts, langState.code]);

  const t = useCallback(
    (key: TranslationKey): string => activeDict[key] || BASE_EN[key] || key,
    [activeDict],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang: langState.code,
      dir: langState.dir,
      nativeName: langState.nativeName,
      isTranslating,
      translateError,
      t,
      setLanguage,
    }),
    [isTranslating, langState, setLanguage, t, translateError],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
