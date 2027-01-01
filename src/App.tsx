import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Award,
  BrainCircuit,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FolderOpen,
  Gauge,
  GraduationCap,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PenTool,
  Settings,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { BrandMark } from './components/BrandMark.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import type { MicroQuizLaunchRequest } from './components/ExamCenterView.tsx';
import { GradeSelectorModal } from './components/GradeSelectorModal.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { LanguageSelector } from './components/LanguageSelector.tsx';
import { OfflineIndicator, PWAInstallBanner, PWAInstallButton } from './components/PWAControls.tsx';
import {
  Button,
  CardSkeleton,
  EmptyState,
  Skeleton,
  ToastProvider,
} from './components/ui/index.ts';
import { TRANSLATIONS } from './i18n/translations.ts';
import { auth, logOut, signInWithGoogle, signInWithTelegram, testConnection } from './lib/firebase.ts';
import { readDataSaver, writeDataSaver } from './lib/offlineCache.ts';
import {
  createLessonItem,
  createQuestionItem,
  createStudyPlanItem,
  deleteStudyPlanItem,
  ensureUserProfile,
  fetchBookmarks,
  fetchExamAttemptsByGrade,
  fetchLeaderboard,
  fetchLessonProgressByGrade,
  fetchLessonsByGrade,
  fetchNotifications,
  fetchQuestionsByGrade,
  fetchResources,
  fetchStudyPlans,
  fetchSubjectsForGrade,
  fetchUserProfile,
  markNotificationRead,
  saveExamResultToFirestore,
  setLessonCompleted,
  toggleBookmark,
  toggleStudyPlanItem,
  updateQuestionStatus,
  updateUserProfile,
  updateUserProfileAndLeaderboard,
} from './lib/firestoreService.ts';
import { getEffectiveGrade, isGradeWithStreams } from './shared/curriculum.ts';
import type {
  AppRoute,
  BookmarkItem,
  ExamAttemptRecord,
  ExamResultPayload,
  GradeLevel,
  Language,
  LeaderboardEntry,
  Lesson,
  LessonProgressEntry,
  NotificationItem,
  QuestionItem,
  RegionLanguage,
  ResourceItem,
  StudyPlanItem,
  StudyStream,
  Subject,
  UserProfile,
} from './shared/types.ts';

// Lazy-loaded route screens for fast mobile initial load
const DashboardView = lazy(() =>
  import('./components/DashboardView.tsx').then((m) => ({ default: m.DashboardView })),
);
const LearnLMSView = lazy(() =>
  import('./components/LearnLMSView.tsx').then((m) => ({ default: m.LearnLMSView })),
);
const QuestionBankView = lazy(() =>
  import('./components/QuestionBankView.tsx').then((m) => ({ default: m.QuestionBankView })),
);
const ExamCenterView = lazy(() =>
  import('./components/ExamCenterView.tsx').then((m) => ({ default: m.ExamCenterView })),
);
const ExamCoachView = lazy(() =>
  import('./components/ExamCoachView.tsx').then((m) => ({ default: m.ExamCoachView })),
);
const AnalyticsView = lazy(() =>
  import('./components/AnalyticsView.tsx').then((m) => ({ default: m.AnalyticsView })),
);
const StudyPlannerView = lazy(() =>
  import('./components/StudyPlannerView.tsx').then((m) => ({ default: m.StudyPlannerView })),
);
const AITutorView = lazy(() =>
  import('./components/AITutorView.tsx').then((m) => ({ default: m.AITutorView })),
);
const ResourcesView = lazy(() =>
  import('./components/ResourcesView.tsx').then((m) => ({ default: m.ResourcesView })),
);
const CommunityView = lazy(() =>
  import('./components/CommunityView.tsx').then((m) => ({ default: m.CommunityView })),
);
const TeacherStudioView = lazy(() =>
  import('./components/TeacherStudioView.tsx').then((m) => ({ default: m.TeacherStudioView })),
);
const AdminConsoleView = lazy(() =>
  import('./components/AdminConsoleView.tsx').then((m) => ({ default: m.AdminConsoleView })),
);
const SettingsView = lazy(() =>
  import('./components/SettingsView.tsx').then((m) => ({ default: m.SettingsView })),
);

function readInitialTheme(): boolean {
  try {
    const saved = localStorage.getItem('eduprep-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return false;
  }
}

function readInitialSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem('eduprep-sidebar-collapsed') === '1';
  } catch {
    return false;
  }
}

function readInitialLang(): Language {
  try {
    const saved = localStorage.getItem('eduprep-lang');
    if (saved === 'om' || saved === 'am' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

function readInitialRoute(): AppRoute {
  try {
    const { pathname, hash, search } = window.location;
    if (pathname === '/admin' || pathname.startsWith('/admin/') || hash === '#/admin') {
      return 'admin';
    }
    const params = new URLSearchParams(search);
    const view = params.get('view');
    if (
      view === 'exams' ||
      view === 'learn' ||
      view === 'questions' ||
      view === 'analytics' ||
      view === 'coach' ||
      view === 'planner' ||
      view === 'tutor' ||
      view === 'resources' ||
      view === 'community' ||
      view === 'settings'
    ) {
      return view;
    }
  } catch {
    // ignore
  }
  return 'dashboard';
}

function RouteFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 md:grid-cols-2">
        <CardSkeleton lines={4} />
        <CardSkeleton lines={4} />
      </div>
    </div>
  );
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(readInitialTheme);
  const [dataSaver, setDataSaver] = useState<boolean>(readDataSaver);
  const [microQuizRequest, setMicroQuizRequest] = useState<MicroQuizLaunchRequest | null>(null);
  const [lang, setLangState] = useState<Language>(readInitialLang);
  const [authReady, setAuthReady] = useState(false);
  const [telegramAuthPending, setTelegramAuthPending] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.Telegram?.WebApp?.initData),
  );
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [route, setRoute] = useState<AppRoute>(readInitialRoute);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readInitialSidebarCollapsed);
  const [notifOpen, setNotifOpen] = useState(false);
  const [gradeModalOpen, setGradeModalOpen] = useState(false);

  // Domain state
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [attempts, setAttempts] = useState<ExamAttemptRecord[]>([]);
  const [plans, setPlans] = useState<StudyPlanItem[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [lessonProgress, setLessonProgress] = useState<LessonProgressEntry[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [tutorPrefill, setTutorPrefill] = useState<{
    prompt: string;
    context: string;
    subject: string;
  } | null>(null);

  const t = TRANSLATIONS[lang];

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('eduprep-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Persist desktop sidebar collapse state
  useEffect(() => {
    try {
      localStorage.setItem('eduprep-sidebar-collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  // Sync Data Saver class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('data-saver', dataSaver);
    writeDataSaver(dataSaver);
  }, [dataSaver]);

  // Listen to browser navigation for hidden /admin route
  useEffect(() => {
    const onPopState = () => {
      setRoute(readInitialRoute());
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onPopState);
    };
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  // Test Firestore connectivity once on startup
  useEffect(() => {
    void testConnection();
  }, []);

  const loadWorkspaceData = useCallback(async (userProfile: UserProfile) => {
    const isStaff = userProfile.role === 'teacher' || userProfile.role === 'admin';
    const activeGrade = getEffectiveGrade(userProfile);
    const [subj, les, qs, res, att, pl, bm, lp, nt, lb] = await Promise.all([
      fetchSubjectsForGrade(activeGrade, userProfile.stream),
      fetchLessonsByGrade(activeGrade, isStaff),
      fetchQuestionsByGrade(activeGrade, isStaff),
      fetchResources(),
      fetchExamAttemptsByGrade(userProfile.uid, activeGrade),
      fetchStudyPlans(userProfile.uid),
      fetchBookmarks(userProfile.uid),
      fetchLessonProgressByGrade(userProfile.uid, activeGrade),
      fetchNotifications(userProfile.uid),
      fetchLeaderboard(),
    ]);
    setSubjects(subj);
    setLessons(les);
    setQuestions(qs);
    setResources(res);
    setAttempts(att);
    setPlans(pl);
    setBookmarks(bm);
    setLessonProgress(lp);
    setNotifications(nt);
    setLeaderboard(lb);
  }, []);

  const loadAuthenticatedUser = useCallback(
    async (user: User) => {
      try {
        setAuthError(null);
        const prof = await ensureUserProfile(user, readInitialLang());
        setProfile(prof);
        setLangState(prof.preferredLanguage);
        if (prof.onboardingCompleted === false) {
          setGradeModalOpen(true);
        }
        await loadWorkspaceData(prof);
      } catch (err) {
        console.error('Failed to load profile/workspace:', err);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('email must be verified')) {
          setAuthError('Please verify your Google account email address before signing in.');
        } else if (
          msg.includes('offline') ||
          msg.includes('unavailable') ||
          msg.includes('Could not reach')
        ) {
          setAuthError('Unable to reach the database right now. Check your connection and try again.');
        } else {
          setAuthError('Could not load your account data. Please try signing in again.');
        }
      }
    },
    [loadWorkspaceData],
  );

  // Re-test Firestore and recover user workspace automatically when returning online
  useEffect(() => {
    const handleOnline = () => {
      void testConnection();
      if (auth.currentUser && !profile) {
        void loadAuthenticatedUser(auth.currentUser);
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [loadAuthenticatedUser, profile]);

  // Telegram WebViews may partition sessionStorage and lose Firebase OAuth
  // redirect state. Authenticate with a server-verified Telegram custom token.
  useEffect(() => {
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) {
      setTelegramAuthPending(false);
      return;
    }

    let active = true;
    void signInWithTelegram(initData)
      .catch((err) => {
        console.error('Telegram sign-in failed:', err);
        setAuthError('Telegram sign-in could not be completed. Reopen EduPrep from the official bot and try again.');
      })
      .finally(() => {
        if (active) {
          setTelegramAuthPending(false);
          setAuthReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (telegramAuthPending) return;
      setFirebaseUser(user);
      if (user) {
        await loadAuthenticatedUser(user);
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadAuthenticatedUser, telegramAuthPending]);

  const setLang = async (next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem('eduprep-lang', next);
    } catch {
      // ignore
    }
    if (profile) {
      setProfile({ ...profile, preferredLanguage: next });
      try {
        await updateUserProfile(profile.uid, { preferredLanguage: next });
      } catch (err) {
        console.warn('Language preference will sync when online:', err);
      }
    }
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      if (auth.currentUser) {
        await loadAuthenticatedUser(auth.currentUser);
        return;
      }
      const telegramInitData = window.Telegram?.WebApp?.initData;
      if (telegramInitData) {
        await signInWithTelegram(telegramInitData);
      } else {
        await signInWithGoogle();
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not authorized for Google Sign-In. Please check your Firebase Auth authorized domains.',
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error during sign-in. Please check your internet connection and try again.');
      } else {
        setAuthError(t.auth.authError);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setRoute('dashboard');
    setNotifOpen(false);
    setDrawerOpen(false);
  };

  const handleExamCompleted = async (result: ExamResultPayload) => {
    if (!profile || !firebaseUser) return;
    await saveExamResultToFirestore(profile, result);
    const activeGrade = getEffectiveGrade(profile);
    const [refreshedProf, att, nt, lb] = await Promise.all([
      fetchUserProfile(profile.uid),
      fetchExamAttemptsByGrade(profile.uid, activeGrade),
      fetchNotifications(profile.uid),
      fetchLeaderboard(),
    ]);
    if (refreshedProf) setProfile(refreshedProf);
    setAttempts(att);
    setNotifications(nt);
    setLeaderboard(lb);
  };

  const handleSaveGradeSelection = async (selection: {
    gradeLevel: GradeLevel;
    stream: StudyStream;
    regionLanguage?: RegionLanguage;
  }) => {
    if (!profile) return;
    const patch: Parameters<typeof updateUserProfile>[1] = {
      gradeLevel: selection.gradeLevel,
      stream: selection.stream,
      onboardingCompleted: true,
    };
    if (selection.regionLanguage !== undefined) {
      patch.regionLanguage = selection.regionLanguage;
    }
    await updateUserProfile(profile.uid, patch);
    const nextProfile: UserProfile = {
      ...profile,
      gradeLevel: selection.gradeLevel,
      stream: selection.stream,
      regionLanguage: selection.regionLanguage ?? profile.regionLanguage,
      onboardingCompleted: true,
    };
    setProfile(nextProfile);
    await loadWorkspaceData(nextProfile);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const completedLessonsCount = lessonProgress.filter((p) => p.completed).length;

  if (!authReady) {
    return (
      <div className="eduprep-canvas flex min-h-screen flex-col items-center justify-center gap-4 px-4">
        <BrandMark className="h-10 w-10" />
        <p className="text-sm font-medium text-[var(--text-muted)]">{t.common.loading}</p>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <ErrorBoundary>
        <ToastProvider>
          <LandingPage
            lang={lang}
            setLang={(code) => void setLang(code)}
            t={t}
            darkMode={darkMode}
            onToggleTheme={() => setDarkMode((d) => !d)}
            onSignIn={() => void handleSignIn()}
            signingIn={signingIn}
            authError={authError}
          />
          <PWAInstallBanner />
          <OfflineIndicator message={t.common.offlineBanner} />
        </ToastProvider>
      </ErrorBoundary>
    );
  }

  const navItems: {
    id: AppRoute;
    label: string;
    icon: typeof Home;
    staffOnly?: boolean;
    adminOnly?: boolean;
    section: 'primary' | 'secondary';
  }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: Home, section: 'primary' },
    { id: 'learn', label: t.nav.learn, icon: BookOpen, section: 'primary' },
    { id: 'exams', label: t.nav.exams, icon: ClipboardCheck, section: 'primary' },
    { id: 'analytics', label: t.nav.analytics, icon: BarChart3, section: 'primary' },
    { id: 'coach', label: lang === 'om' ? 'Leellistuu Qormaataa' : lang === 'am' ? 'የፈተና አሰልጣኝ' : 'Exam Coach', icon: BrainCircuit, section: 'primary' },
    { id: 'questions', label: t.nav.questions, icon: HelpCircle, section: 'secondary' },
    { id: 'planner', label: t.nav.planner, icon: Calendar, section: 'secondary' },
    { id: 'tutor', label: t.nav.tutor, icon: MessageSquare, section: 'secondary' },
    { id: 'resources', label: t.nav.resources, icon: FolderOpen, section: 'secondary' },
    { id: 'community', label: t.nav.community, icon: Award, section: 'secondary' },
    { id: 'teacher', label: t.nav.teacher, icon: PenTool, staffOnly: true, section: 'secondary' },
    { id: 'admin', label: t.nav.admin, icon: Database, adminOnly: true, section: 'secondary' },
    { id: 'settings', label: t.nav.settings, icon: Settings, section: 'secondary' },
  ];

  const visibleNav = navItems.filter((item) => {
    if (item.adminOnly) return profile.role === 'admin';
    if (item.staffOnly) return profile.role === 'teacher' || profile.role === 'admin';
    return true;
  });

  const secondaryNav = visibleNav.filter((i) => i.section === 'secondary');
  const isSecondaryRouteActive = secondaryNav.some((i) => i.id === route);

  const navigate = (next: AppRoute) => {
    setRoute(next);
    setDrawerOpen(false);
    setNotifOpen(false);
    try {
      const targetUrl = next === 'admin' ? '/admin' : '/';
      if (window.location.pathname !== targetUrl) {
        window.history.replaceState(null, '', targetUrl);
      }
    } catch {
      // ignore
    }
  };

  const handleStartMicroQuiz = (target: { subjectId?: string; topic?: string }) => {
    setMicroQuizRequest({
      subjectId: target.subjectId,
      topic: target.topic,
      nonce: Date.now(),
    });
    navigate('exams');
  };

  const mobileTabs: { id: AppRoute; label: string; icon: typeof Home }[] = [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'learn', label: 'Subjects', icon: BookOpen },
    { id: 'exams', label: 'Mock Exam', icon: ClipboardCheck },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  ];

  const currentPageLabel =
    visibleNav.find((n) => n.id === route)?.label ??
    (route === 'admin' ? t.nav.admin : t.nav.dashboard);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <div className="eduprep-canvas flex min-h-screen text-[var(--text-primary)]">
          {/* Solid Mobile "More" Drawer Backdrop */}
          {drawerOpen && (
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
            />
          )}

          {/* Solid Mobile Secondary Drawer */}
          <aside
            aria-label="More navigation options"
            className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-lg)] transition-transform duration-200 lg:hidden ${
              drawerOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[var(--text-primary)]"
              >
                <BrandMark className="h-8 w-8 shrink-0" />
                <span className="whitespace-nowrap">{t.brand}</span>
              </button>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Explore
              </p>
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-[var(--radius-md)] px-3.5 text-sm transition-colors ${
                      active
                        ? 'pill-glow-active'
                        : item.id === 'tutor' ? 'border border-cyan-400/20 bg-cyan-400/5 font-semibold text-[var(--text-accent)] hover:bg-cyan-400/10' : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[var(--border-subtle)] p-4 space-y-3">
              <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {profile.displayName}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  Grade {getEffectiveGrade(profile)}
                  {isGradeWithStreams(getEffectiveGrade(profile))
                    ? ` · ${profile.stream === 'natural' ? 'Natural Science' : 'Social Science'}`
                    : ' · Core'}
                </p>
              </div>
              <Button
                variant="secondary"
                fullWidth
                leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void handleSignOut()}
              >
                {t.auth.signOut}
              </Button>
            </div>
          </aside>

          {/* Desktop Collapsible Sidebar (NO bottom bar on desktop) */}
          <aside
            aria-label="Primary sidebar navigation"
            className={`hidden shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen ${
              sidebarCollapsed ? 'w-[76px]' : 'w-64'
            }`}
          >
            <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="flex min-w-0 items-center gap-2.5 text-left"
                title={t.brand}
              >
                <BrandMark className="h-8 w-8 shrink-0" />
                {!sidebarCollapsed && (
                  <span className="truncate text-base font-bold tracking-tight text-[var(--text-primary)]">
                    {t.brand}
                  </span>
                )}
              </button>
              <button
                type="button"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    title={sidebarCollapsed ? item.label : undefined}
                    onClick={() => navigate(item.id)}
                    className={`flex min-h-[44px] w-full items-center rounded-[var(--radius-md)] text-sm transition-colors ${
                      sidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                    } ${
                      active
                        ? 'pill-glow-active'
                        : item.id === 'tutor' ? 'border border-cyan-400/20 bg-cyan-400/5 font-semibold text-[var(--text-accent)] hover:bg-cyan-400/10' : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[var(--border-subtle)] p-3 space-y-2.5">
              {!sidebarCollapsed && (
                <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {profile.displayName}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    Grade {getEffectiveGrade(profile)}
                    {isGradeWithStreams(getEffectiveGrade(profile))
                      ? ` · ${profile.stream === 'natural' ? 'Natural' : 'Social'}`
                      : ' · Core'}
                  </p>
                </div>
              )}
              <button
                type="button"
                title={t.auth.signOut}
                onClick={() => void handleSignOut()}
                className={`btn-neu-secondary inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] px-3 text-xs font-semibold`}
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && <span>{t.auth.signOut}</span>}
              </button>
            </div>
          </aside>

          {/* Main Workspace */}
          <div className="flex min-w-0 flex-1 flex-col">
            <header className="glass-nav sticky top-0 z-20 flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="lg:hidden">
                  <BrandMark className="h-7 w-7 shrink-0" />
                </span>
                <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {currentPageLabel}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setGradeModalOpen(true)}
                  aria-label="Switch grade and stream"
                  className="btn-neu-secondary inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-md)] px-2.5 text-xs font-semibold transition-colors"
                >
                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[var(--text-accent)]" aria-hidden="true" />
                  <span>G{getEffectiveGrade(profile)}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDataSaver((v) => !v)}
                  aria-pressed={dataSaver}
                  title={dataSaver ? 'Data Saver ON' : 'Enable Data Saver Mode'}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[var(--radius-md)] px-2.5 text-xs font-semibold transition-colors ${
                    dataSaver ? 'pill-glow-active' : 'btn-neu-secondary'
                  }`}
                >
                  <Gauge className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden md:inline">
                    {dataSaver ? 'Saver ON' : 'Data Saver'}
                  </span>
                </button>

                <div className="hidden sm:block">
                  <PWAInstallButton label={t.common.installApp} />
                </div>

                <LanguageSelector value={lang} onChange={(code) => void setLang(code)} />

                <button
                  type="button"
                  aria-label={darkMode ? t.common.lightMode : t.common.darkMode}
                  onClick={() => setDarkMode((d) => !d)}
                  className="btn-neu-secondary flex h-[38px] w-[38px] items-center justify-center rounded-[var(--radius-md)]"
                >
                  {darkMode ? (
                    <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  ) : (
                    <Moon className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                  )}
                </button>

                <div className="relative">
                  <button
                    type="button"
                    aria-label="Notifications"
                    onClick={() => setNotifOpen((o) => !o)}
                    className="btn-neu-secondary relative flex h-[38px] w-[38px] items-center justify-center rounded-[var(--radius-md)]"
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span className="pill-glow-active absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                  {notifOpen && (
                    <div className="glass-popover absolute right-0 mt-2.5 w-80 max-w-[90vw] rounded-[var(--radius-lg)] p-4">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          Notifications
                        </p>
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
                          aria-label="Close notifications"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="mt-3 text-xs text-[var(--text-muted)]">
                          No notifications yet.
                        </p>
                      ) : (
                        <ul className="mt-2.5 max-h-72 space-y-2 overflow-y-auto">
                          {notifications.map((n) => (
                            <li
                              key={n.id}
                              className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-[var(--text-primary)]">
                                  {n.title}
                                </p>
                                {!n.read && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await markNotificationRead(n.id);
                                      setNotifications((prev) =>
                                        prev.map((x) =>
                                          x.id === n.id ? { ...x, read: true } : x,
                                        ),
                                      );
                                    }}
                                    className="shrink-0 text-[11px] font-semibold text-[var(--text-accent)] hover:underline"
                                  >
                                    Mark read
                                  </button>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-[var(--text-muted)]">{n.body}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </header>

            <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:py-8">
              <Suspense fallback={<RouteFallback />}>
                {route === 'dashboard' && (
                  <DashboardView
                    profile={profile}
                    lang={lang}
                    t={t}
                    subjects={subjects}
                    lessons={lessons}
                    lessonProgress={lessonProgress}
                    attempts={attempts}
                    plans={plans}
                    completedLessonsCount={completedLessonsCount}
                    totalLessonsCount={lessons.length}
                    onNavigate={navigate}
                    onStartMicroQuiz={handleStartMicroQuiz}
                    onOpenGradeSelector={() => setGradeModalOpen(true)}
                  />
                )}

                {route === 'learn' && (
                  <LearnLMSView
                    activeGrade={getEffectiveGrade(profile)}
                    lang={lang}
                    t={t}
                    subjects={subjects}
                    lessons={lessons}
                    progress={lessonProgress}
                    bookmarks={bookmarks}
                    onOpenGradeSelector={() => setGradeModalOpen(true)}
                    onToggleComplete={async (lesson, completed) => {
                      const activeGrade = getEffectiveGrade(profile);
                      await setLessonCompleted(
                        profile.uid,
                        lesson.id,
                        lesson.subjectId,
                        completed,
                        activeGrade,
                      );
                      const updated = await fetchLessonProgressByGrade(profile.uid, activeGrade);
                      setLessonProgress(updated);
                    }}
                    onToggleBookmark={async (lesson) => {
                      const existing = bookmarks.find(
                        (b) => b.targetId === lesson.id && b.targetType === 'lesson',
                      );
                      await toggleBookmark(
                        profile.uid,
                        lesson.id,
                        'lesson',
                        lesson.subjectId,
                        lesson.titleEn,
                        existing?.id,
                      );
                      setBookmarks(await fetchBookmarks(profile.uid));
                    }}
                  />
                )}

                {route === 'questions' && (
                  <QuestionBankView
                    lang={lang}
                    t={t}
                    subjects={subjects}
                    questions={questions}
                    bookmarks={bookmarks}
                    onToggleBookmark={async (q) => {
                      const existing = bookmarks.find(
                        (b) => b.targetId === q.id && b.targetType === 'question',
                      );
                      await toggleBookmark(
                        profile.uid,
                        q.id,
                        'question',
                        q.subjectId,
                        q.promptEn,
                        existing?.id,
                      );
                      setBookmarks(await fetchBookmarks(profile.uid));
                    }}
                    onAskTutor={(prompt, context, subject) => {
                      setTutorPrefill({ prompt, context, subject });
                      navigate('tutor');
                    }}
                  />
                )}

                {route === 'exams' && (
                  <ExamCenterView
                    profile={profile}
                    lang={lang}
                    t={t}
                    onExamCompleted={handleExamCompleted}
                    microQuizRequest={microQuizRequest}
                    onClearMicroQuizRequest={() => setMicroQuizRequest(null)}
                  />
                )}

                {route === 'coach' && (
                  <ExamCoachView profile={profile} attempts={attempts} subjects={subjects} questions={questions} lang={lang} onStartMicroQuiz={handleStartMicroQuiz} onDiagnosticStarted={() => navigate('exams')} />
                )}

                {route === 'analytics' && (
                  <AnalyticsView
                    lang={lang}
                    t={t}
                    subjects={subjects}
                    attempts={attempts}
                    completedLessonsCount={completedLessonsCount}
                    totalLessonsCount={lessons.length}
                    onStartMicroQuiz={handleStartMicroQuiz}
                  />
                )}

                {route === 'planner' && (
                  <StudyPlannerView
                    profile={profile}
                    lang={lang}
                    t={t}
                    subjects={subjects}
                    plans={plans}
                    onCreatePlan={async (item) => {
                      await createStudyPlanItem(profile.uid, item);
                      setPlans(await fetchStudyPlans(profile.uid));
                    }}
                    onTogglePlan={async (id, completed) => {
                      await toggleStudyPlanItem(id, completed);
                      setPlans((prev) =>
                        prev.map((p) => (p.id === id ? { ...p, completed } : p)),
                      );
                    }}
                    onDeletePlan={async (id) => {
                      await deleteStudyPlanItem(id);
                      setPlans((prev) => prev.filter((p) => p.id !== id));
                    }}
                  />
                )}

                {route === 'tutor' && (
                  <AITutorView
                    lang={lang}
                    t={t}
                    subjects={subjects}
                    prefillPrompt={tutorPrefill}
                    onClearPrefill={() => setTutorPrefill(null)}
                  />
                )}

                {route === 'resources' && (
                  <ResourcesView
                    lang={lang}
                    t={t}
                    subjects={subjects}
                    gradeLevel={profile.gradeLevel ?? 12}
                    stream={profile.stream}
                  />
                )}

                {route === 'community' && (
                  <CommunityView
                    profile={profile}
                    t={t}
                    leaderboard={leaderboard}
                    completedLessonsCount={completedLessonsCount}
                  />
                )}

                {route === 'teacher' &&
                  (profile.role === 'teacher' || profile.role === 'admin' ? (
                    <TeacherStudioView
                      profile={profile}
                      t={t}
                      subjects={subjects}
                      questions={questions}
                      onCreateQuestion={async (payload) => {
                        await createQuestionItem(profile, payload);
                        setQuestions(await fetchQuestionsByGrade(getEffectiveGrade(profile), true));
                      }}
                      onCreateLesson={async (payload) => {
                        await createLessonItem(profile, payload);
                        setLessons(await fetchLessonsByGrade(getEffectiveGrade(profile), true));
                      }}
                      onReviewQuestion={async (id, verificationStatus, publicationStatus) => {
                        await updateQuestionStatus(
                          profile,
                          id,
                          verificationStatus,
                          publicationStatus,
                        );
                        setQuestions(await fetchQuestionsByGrade(getEffectiveGrade(profile), true));
                      }}
                    />
                  ) : (
                    <EmptyState
                      icon={<ShieldAlert className="h-6 w-6" aria-hidden="true" />}
                      title="Teacher access required"
                      description="This studio is restricted to verified teachers and platform administrators."
                      action={
                        <Button onClick={() => navigate('dashboard')}>Back to Home</Button>
                      }
                    />
                  ))}

                {route === 'admin' &&
                  (profile.role === 'admin' ? (
                    <AdminConsoleView
                      profile={profile}
                      t={t}
                      subjectsCount={subjects.length}
                      lessonsCount={lessons.length}
                      questionsCount={questions.length}
                      onDataRefreshed={() => loadWorkspaceData(profile)}
                    />
                  ) : (
                    <EmptyState
                      icon={<ShieldAlert className="h-6 w-6" aria-hidden="true" />}
                      title="Administrator access required"
                      description="You do not have permission to view the admin console. Access is enforced by both the app and database security rules."
                      action={
                        <Button onClick={() => navigate('dashboard')}>Back to Home</Button>
                      }
                    />
                  ))}

                {route === 'settings' && (
                  <SettingsView
                    profile={profile}
                    lang={lang}
                    t={t}
                    darkMode={darkMode}
                    onToggleTheme={() => setDarkMode((d) => !d)}
                    onSave={async (updates) => {
                      const prevGrade = getEffectiveGrade(profile);
                      await updateUserProfileAndLeaderboard(profile, {
                        ...updates,
                        onboardingCompleted: true,
                      });
                      const nextProfile: UserProfile = {
                        ...profile,
                        ...updates,
                        onboardingCompleted: true,
                      };
                      setProfile(nextProfile);
                      setLangState(updates.preferredLanguage);
                      if (updates.gradeLevel !== prevGrade || updates.stream !== profile.stream) {
                        await loadWorkspaceData(nextProfile);
                      } else if (updates.displayName !== profile.displayName) {
                        try {
                          setLeaderboard(await fetchLeaderboard());
                        } catch (err) {
                          console.warn('Leaderboard refresh skipped:', err);
                        }
                      }
                      try {
                        localStorage.setItem('eduprep-lang', updates.preferredLanguage);
                      } catch {
                        // ignore
                      }
                    }}
                  />
                )}
              </Suspense>
            </main>
          </div>

          {/* Mobile 5-Tab Bottom Bar: Home, Subjects, Mock Exam, Analytics, More */}
          <nav
            aria-label="Primary mobile navigation"
            className="fixed bottom-0 left-0 right-0 z-30 flex items-stretch justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(15,23,42,0.06)] lg:hidden"
          >
            {mobileTabs.map((tab) => {
              const Icon = tab.icon;
              const active = route === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(tab.id)}
                  className={`flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                    active ? 'text-[var(--text-accent)] font-semibold' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                      active ? 'pill-glow-active' : ''
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="max-w-full truncate leading-none">{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-expanded={drawerOpen}
              aria-label="Open more navigation options"
              onClick={() => setDrawerOpen(true)}
              className={`flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                drawerOpen || isSecondaryRouteActive
                  ? 'text-[var(--text-accent)] font-semibold'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  drawerOpen || isSecondaryRouteActive ? 'pill-glow-active' : ''
                }`}
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="max-w-full truncate leading-none">More</span>
            </button>
          </nav>

          <GradeSelectorModal
            open={gradeModalOpen}
            onClose={() => setGradeModalOpen(false)}
            initialGrade={getEffectiveGrade(profile)}
            initialStream={profile.stream}
            initialRegionLanguage={profile.regionLanguage ?? 'om'}
            isOnboarding={profile.onboardingCompleted === false}
            onSave={handleSaveGradeSelection}
          />

          <PWAInstallBanner hasBottomNav />
          <OfflineIndicator message={t.common.offlineBanner} />
        </div>
      </ToastProvider>
    </ErrorBoundary>
  );
}
