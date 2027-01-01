import { useCallback, useEffect, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flag,
  Grid3X3,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { apiFetch } from '../lib/apiClient.ts';
import { flushOfflineExamSaves, queueOfflineExamSave } from '../lib/offlineExamSync.ts';
import {
  getOfflinePacks,
  removeOfflinePack,
  saveOfflinePack,
  type OfflinePackRecord,
} from '../lib/offlineCache.ts';
import { getLocalizedField } from '../shared/curriculum.ts';
import type {
  ExamCatalogItem,
  ExamResultPayload,
  ExamSessionState,
  Language,
  MarkingScheme,
  UserProfile,
} from '../shared/types.ts';
import { AITutorDrawer, type TutorDrawerQuestion } from './AITutorDrawer.tsx';
import { ExamToolsDrawer } from './ExamToolsDrawer.tsx';
import { LanguageSelector } from './LanguageSelector.tsx';
import {
  Button,
  Card,
  CardSkeleton,
  ErrorBanner,
  Modal,
  ProgressBar,
  SectionHeader,
  Select,
} from './ui/index.ts';

export interface MicroQuizLaunchRequest {
  subjectId?: string;
  topic?: string;
  nonce: number;
}

interface ExamCenterViewProps {
  profile: UserProfile;
  lang: Language;
  t: TranslationStrings;
  onExamCompleted: (result: ExamResultPayload) => Promise<void>;
  microQuizRequest?: MicroQuizLaunchRequest | null;
  onClearMicroQuizRequest?: () => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${String(h)}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function ExamCenterView({
  profile,
  lang,
  t,
  onExamCompleted,
  microQuizRequest,
  onClearMicroQuizRequest,
}: ExamCenterViewProps) {
  const [catalog, setCatalog] = useState<ExamCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [markingScheme, setMarkingScheme] = useState<MarkingScheme>('standard');
  const [selectedExam, setSelectedExam] = useState<ExamCatalogItem | null>(null);
  const [session, setSession] = useState<ExamSessionState | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [examLang, setExamLang] = useState<Language>(lang);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error' | 'expired'>('saved');
  const [cloudSaveState, setCloudSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ExamResultPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [navModalOpen, setNavModalOpen] = useState(false);
  const [toolMode, setToolMode] = useState<'calculator' | 'formulas' | null>(null);
  const [drawerQuestion, setDrawerQuestion] = useState<TutorDrawerQuestion | null>(null);
  const [offlinePacks, setOfflinePacks] = useState<Record<string, OfflinePackRecord>>(getOfflinePacks);

  const answersRef = useRef<Record<string, string>>({});
  const flaggedRef = useRef<string[]>([]);
  const autoSubmittedRef = useRef(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/exams/catalog').then((r) => r.json()),
      apiFetch('/api/exams/active')
        .then((r) => (r.ok ? r.json() : { session: null }))
        .catch(() => ({ session: null })),
    ])
      .then(
        ([catalogData, activeData]: [
          { exams?: ExamCatalogItem[] },
          { session?: ExamSessionState | null },
        ]) => {
          if (!active) return;
          if (catalogData.exams) setCatalog(catalogData.exams);
          if (activeData.session && activeData.session.sessionId) {
            let mergedAnswers = { ...(activeData.session.answers || {}) };
            let mergedFlags = [...(activeData.session.flaggedIds || [])];
            try {
              const rawBackup = localStorage.getItem(
                `eduprep-backup-${activeData.session.sessionId}`,
              );
              if (rawBackup) {
                const parsed = JSON.parse(rawBackup) as {
                  answers?: Record<string, string>;
                  flaggedIds?: string[];
                };
                if (parsed.answers) {
                  mergedAnswers = { ...mergedAnswers, ...parsed.answers };
                }
                if (
                  Array.isArray(parsed.flaggedIds) &&
                  parsed.flaggedIds.length > mergedFlags.length
                ) {
                  mergedFlags = parsed.flaggedIds;
                }
              }
            } catch {
              // ignore malformed local backup
            }
            answersRef.current = mergedAnswers;
            flaggedRef.current = mergedFlags;
            setSession({
              ...activeData.session,
              answers: mergedAnswers,
              flaggedIds: mergedFlags,
            });
            setRemainingSeconds(activeData.session.remainingSeconds);
            const firstQ = activeData.session.questions[0];
            setExamLang(firstQ?.approvedLanguages.includes(lang) ? lang : 'en');
          }
        },
      )
      .catch(() => {
        if (active) setErrorMsg('Could not load available exams. Please refresh.');
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [lang]);

  const persistToServer = useCallback(async (sess: ExamSessionState) => {
    try {
      localStorage.setItem(
        `eduprep-backup-${sess.sessionId}`,
        JSON.stringify({ answers: answersRef.current, flaggedIds: flaggedRef.current }),
      );
    } catch {
      // Ignore storage quota errors
    }
    setSaveState('saving');
    try {
      const res = await apiFetch(`/api/exams/session/${sess.sessionId}/save`, {
        method: 'POST',
        body: JSON.stringify({
          answers: answersRef.current,
          flaggedIds: flaggedRef.current,
        }),
      });
      if (res.status === 404 || res.status === 409) {
        setSaveState('expired');
        return;
      }
      const data = (await res.json()) as { saved?: boolean; remainingSeconds?: number };
      if (res.ok && data.saved) {
        setSaveState('saved');
        if (typeof data.remainingSeconds === 'number') {
          setRemainingSeconds(data.remainingSeconds);
        }
      } else {
        await queueOfflineExamSave({
          sessionId: sess.sessionId,
          answers: { ...answersRef.current },
          flaggedIds: [...flaggedRef.current],
          updatedAtMs: Date.now(),
        });
        setSaveState('error');
      }
    } catch {
      await queueOfflineExamSave({
        sessionId: sess.sessionId,
        answers: { ...answersRef.current },
        flaggedIds: [...flaggedRef.current],
        updatedAtMs: Date.now(),
      });
      setSaveState('error');
    }
  }, []);

  const syncResultToCloud = useCallback(
    async (resPayload: ExamResultPayload) => {
      setCloudSaveState('saving');
      try {
        await onExamCompleted(resPayload);
        setCloudSaveState('saved');
        try {
          localStorage.removeItem(`eduprep-pending-result-${resPayload.sessionId}`);
        } catch {
          // ignore
        }
      } catch (err) {
        console.error('Failed to persist exam result to Firestore:', err);
        setCloudSaveState('error');
        try {
          localStorage.setItem(
            `eduprep-pending-result-${resPayload.sessionId}`,
            JSON.stringify(resPayload),
          );
        } catch {
          // ignore
        }
      }
    },
    [onExamCompleted],
  );

  const handleSubmitExam = useCallback(
    async (sess: ExamSessionState) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setConfirmOpen(false);
      setNavModalOpen(false);
      setErrorMsg(null);
      try {
        const res = await apiFetch(`/api/exams/session/${sess.sessionId}/submit`, {
          method: 'POST',
          body: JSON.stringify({
            language: examLang,
            answers: answersRef.current,
          }),
        });
        const data = (await res.json()) as { result?: ExamResultPayload; error?: string };
        if (!res.ok || !data.result) {
          setErrorMsg(data.error || 'Submission failed. Please try again.');
          return;
        }
        try {
          localStorage.removeItem(`eduprep-backup-${sess.sessionId}`);
        } catch {
          // ignore
        }
        setResult(data.result);
        setSession(null);
        await syncResultToCloud(data.result);
      } catch {
        setErrorMsg('Connection interrupted during submission. Please retry.');
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [examLang, syncResultToCloud],
  );

  useEffect(() => {
    const onOnline = () => {
      void flushOfflineExamSaves(async (pending) => {
        const response = await apiFetch(`/api/exams/session/${pending.sessionId}/save`, {
          method: 'POST',
          body: JSON.stringify({ answers: pending.answers, flaggedIds: pending.flaggedIds }),
        });
        return response.ok || response.status === 404 || response.status === 409;
      });
      if (session) {
        void persistToServer(session);
      } else if (result && cloudSaveState === 'error') {
        void syncResultToCloud(result);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [session, result, cloudSaveState, persistToServer, syncResultToCloud]);

  useEffect(() => {
    if (!session) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((session.expiresAtMs - Date.now()) / 1000));
      setRemainingSeconds(left);
      if (left === 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleSubmitExam(session);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [session, handleSubmitExam]);

  const resumeActiveSession = async (fallbackMessage: string): Promise<boolean> => {
    try {
      const response = await apiFetch('/api/exams/active');
      const payload = (await response.json()) as { session?: ExamSessionState | null };
      const active = payload.session;
      if (response.ok && active?.sessionId) {
        answersRef.current = { ...(active.answers || {}) };
        flaggedRef.current = [...(active.flaggedIds || [])];
        setSession(active);
        setCurrentIndex(0);
        setRemainingSeconds(active.remainingSeconds);
        const firstQuestion = active.questions[0];
        setExamLang(firstQuestion?.approvedLanguages.includes(lang) ? lang : 'en');
        setSelectedExam(null);
        setErrorMsg('Your existing examination has been resumed.');
        return true;
      }
    } catch {
      // Keep the original start error when the active session cannot be restored.
    }
    setErrorMsg(fallbackMessage);
    return false;
  };

  const handleStartExam = async (exam: ExamCatalogItem) => {
    setErrorMsg(null);
    setResult(null);
    setToolMode(null);
    setNavModalOpen(false);
    autoSubmittedRef.current = false;
    try {
      const res = await apiFetch('/api/exams/start', {
        method: 'POST',
        body: JSON.stringify({
          examId: exam.id,
          gradeLevel: profile.gradeLevel ?? 12,
          stream: profile.stream,
          markingScheme,
          randomize: true,
          language: lang,
        }),
      });
      const data = (await res.json()) as ExamSessionState & { error?: string; code?: string };
      if (!res.ok || !data.sessionId) {
        if (data.code === 'ACTIVE_EXAM_EXISTS') {
          await resumeActiveSession(data.error || 'Unable to resume your active examination.');
        } else {
          setErrorMsg(data.error || 'Unable to start exam.');
        }
        return;
      }
      answersRef.current = {};
      flaggedRef.current = [];
      setSelectedExam(null);
      setSession(data);
      setCurrentIndex(0);
      setRemainingSeconds(data.remainingSeconds);
      const firstQ = data.questions[0];
      setExamLang(firstQ?.approvedLanguages.includes(lang) ? lang : 'en');
    } catch {
      setErrorMsg('Could not connect to the examination server.');
    }
  };

  const handleStartMicroQuiz = useCallback(
    async (req: { subjectId?: string; topic?: string }) => {
      setErrorMsg(null);
      setResult(null);
      setToolMode(null);
      setNavModalOpen(false);
      autoSubmittedRef.current = false;
      try {
        const res = await apiFetch('/api/exams/micro-quiz', {
          method: 'POST',
          body: JSON.stringify({
            subjectId: req.subjectId,
            topic: req.topic,
            gradeLevel: profile.gradeLevel ?? 12,
            stream: profile.stream,
            language: lang,
          }),
        });
        const data = (await res.json()) as ExamSessionState & { error?: string; code?: string };
        if (!res.ok || !data.sessionId) {
          if (data.code === 'ACTIVE_EXAM_EXISTS') {
            await resumeActiveSession(data.error || 'Unable to resume your active examination.');
          } else {
            setErrorMsg(data.error || 'Unable to launch micro-quiz.');
          }
          return;
        }
        answersRef.current = {};
        flaggedRef.current = [];
        setSelectedExam(null);
        setSession(data);
        setCurrentIndex(0);
        setRemainingSeconds(data.remainingSeconds);
        const firstQ = data.questions[0];
        setExamLang(firstQ?.approvedLanguages.includes(lang) ? lang : 'en');
      } catch {
        setErrorMsg('Could not connect to the examination server.');
      }
    },
    [lang],
  );

  useEffect(() => {
    if (microQuizRequest) {
      void handleStartMicroQuiz({
        subjectId: microQuizRequest.subjectId,
        topic: microQuizRequest.topic,
      });
      onClearMicroQuizRequest?.();
    }
  }, [microQuizRequest, handleStartMicroQuiz, onClearMicroQuizRequest]);

  const toggleExamOfflineCache = async (exam: ExamCatalogItem) => {
    const key = `exam:${exam.id}`;
    if (offlinePacks[key]) {
      setOfflinePacks(removeOfflinePack(key));
      return;
    }
    try {
      const params = new URLSearchParams({
        examId: exam.id,
        gradeLevel: String(profile.gradeLevel ?? 12),
        stream: profile.stream,
      });
      const response = await apiFetch(`/api/exams/offline-pack?${params.toString()}`);
      const payload = (await response.json()) as { questions?: import('../shared/types.ts').PublicExamQuestion[]; error?: string };
      if (!response.ok || !payload.questions?.length) {
        setErrorMsg(payload.error || 'Could not download this offline examination pack.');
        return;
      }
      const questions = payload.questions;
      const sizeKb = Math.max(24, Math.round(JSON.stringify(questions).length / 1024) + 12);
      setOfflinePacks(
        saveOfflinePack({
          id: key,
          type: 'exam',
          title: exam.titleEn,
          itemCount: questions.length,
          sizeKb,
          downloadedAtIso: new Date().toISOString(),
          questions,
        }),
      );
    } catch {
      setErrorMsg('Could not connect to download the offline examination pack.');
    }
  };

  // Distraction-Free Active CBT Examination UI
  if (session) {
    const q = session.questions[currentIndex];
    const allowedLangs = q.approvedLanguages;
    const safeLang = allowedLangs.includes(examLang) ? examLang : 'en';
    const promptLoc = getLocalizedField(safeLang, q.promptEn, q.promptOm, q.promptAm, allowedLangs);
    const options =
      safeLang === 'om' && q.optionsOm?.length
        ? q.optionsOm
        : safeLang === 'am' && q.optionsAm?.length
          ? q.optionsAm
          : q.optionsEn || [];
    const answeredCount = Object.values(session.answers).filter((v) => v.trim() !== '').length;
    const unansweredCount = session.questions.length - answeredCount;
    const currentAnswer = session.answers[q.id] || '';
    const isFlagged = session.flaggedIds.includes(q.id);
    const pct = Math.round(((currentIndex + 1) / session.questions.length) * 100);
    const lowTime = remainingSeconds < 300;

    const selectOption = (opt: string) => {
      const nextAnswers = { ...session.answers, [q.id]: opt };
      answersRef.current = nextAnswers;
      setSession({ ...session, answers: nextAnswers });
      void persistToServer(session);
    };

    const toggleFlag = () => {
      const nextFlags = isFlagged
        ? session.flaggedIds.filter((id) => id !== q.id)
        : [...session.flaggedIds, q.id];
      flaggedRef.current = nextFlags;
      setSession({ ...session, flaggedIds: nextFlags });
      void persistToServer(session);
    };

    const goToQuestion = (idx: number) => {
      const bounded = Math.max(0, Math.min(session.questions.length - 1, idx));
      setCurrentIndex(bounded);
      const nextQ = session.questions[bounded];
      setExamLang(nextQ.approvedLanguages.includes(examLang) ? examLang : 'en');
      setNavModalOpen(false);
    };

    const renderQuestionGrid = () => (
      <div>
        <div className="grid grid-cols-5 gap-2">
          {session.questions.map((item, idx) => {
            const isCur = idx === currentIndex;
            const isAns = Boolean(session.answers[item.id]?.trim());
            const isFlg = session.flaggedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-label={`Question ${idx + 1}${isFlg ? ', flagged' : isAns ? ', answered' : ''}`}
                aria-current={isCur ? 'true' : undefined}
                onClick={() => goToQuestion(idx)}
                className={`flex h-11 items-center justify-center rounded-[var(--radius-sm)] font-mono text-xs font-bold tabular-nums transition-colors ${
                  isCur
                    ? 'pill-glow-active'
                    : isFlg
                      ? 'badge-amber'
                      : isAns
                        ? 'border border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success-text)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-r from-[#10B981] to-[#06B6D4]" />
            Current
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[var(--success-border)] bg-[var(--success-bg)]" />
            Answered ({answeredCount})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-[var(--amber-border)] bg-[var(--amber-bg)]" />
            Flagged ({session.flaggedIds.length})
          </span>
        </div>
      </div>
    );

    return (
      <div className="space-y-4 pb-8 animate-fade-up">
        {/* Sticky Timer Header */}
        <div className="sticky top-16 z-10 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                {session.examTitle}
              </p>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {t.exam.questionOf
                  .replace('{current}', String(currentIndex + 1))
                  .replace('{total}', String(session.questions.length))}{' '}
                ·{' '}
                {saveState === 'saving'
                  ? 'Saving…'
                  : saveState === 'expired'
                    ? 'Session expired'
                    : saveState === 'error'
                      ? 'Saved offline'
                      : 'Saved'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div
                aria-live="off"
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 font-mono text-sm font-bold tabular-nums ${
                  lowTime
                    ? 'countdown-pill'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>{formatTimer(remainingSeconds)}</span>
              </div>

              <button
                type="button"
                aria-label="Open question navigator"
                onClick={() => setNavModalOpen(true)}
                className="btn-neu-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-semibold lg:hidden"
              >
                <Grid3X3 className="h-4 w-4 text-[var(--text-accent)]" aria-hidden="true" />
                <span className="tabular-nums">
                  {answeredCount}/{session.questions.length}
                </span>
              </button>
            </div>
          </div>
          <ProgressBar value={pct} size="sm" className="mt-2.5" label="Exam progress" />
        </div>

        {/* Low time alert */}
        {lowTime && remainingSeconds > 0 && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-xs font-semibold text-[var(--danger-text)]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Less than 5 minutes left ({formatTimer(remainingSeconds)}). Your exam auto-submits at 00:00.
            </span>
          </div>
        )}

        {/* Main Exam Grid: Question Area + Desktop Sticky Navigator */}
        <div className="grid gap-5 lg:grid-cols-12">
          <Card padding="lg" className="lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <LanguageSelector
                value={safeLang}
                onChange={(code) => setExamLang(code)}
                allowedLanguages={allowedLangs}
                disabledTitle={t.exam.languageDisabledHint}
              />

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setToolMode(toolMode === 'calculator' ? null : 'calculator')}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-semibold transition-colors ${
                    toolMode === 'calculator' ? 'pill-glow-active' : 'btn-neu-secondary'
                  }`}
                >
                  <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Calc</span>
                </button>
                <button
                  type="button"
                  onClick={() => setToolMode(toolMode === 'formulas' ? null : 'formulas')}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-semibold transition-colors ${
                    toolMode === 'formulas' ? 'pill-glow-active' : 'btn-neu-secondary'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Formulas</span>
                </button>
                <button
                  type="button"
                  onClick={toggleFlag}
                  aria-pressed={isFlagged}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-md)] px-3 text-xs font-semibold transition-colors ${
                    isFlagged ? 'badge-amber' : 'btn-neu-secondary'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
                </button>
              </div>
            </div>

            <p className="mt-4 text-xs font-medium text-[var(--text-muted)]">{q.topic}</p>
            <p className="mt-2 text-lg font-medium leading-relaxed text-[var(--text-primary)]">
              {promptLoc.text}
            </p>

            {/* Large min 52px tap targets */}
            <div className="mt-5 space-y-3">
              {options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const selected = currentAnswer === opt;
                return (
                  <button
                    key={`${q.id}-${idx}`}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectOption(opt)}
                    className={`flex min-h-[54px] w-full items-center gap-3.5 rounded-[var(--radius-md)] border px-4 py-3 text-left text-sm transition-colors ${
                      selected
                        ? 'cbt-option-selected font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                        selected
                          ? 'pill-glow-active'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="flex-1 leading-snug">{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5">
              <Button
                variant="secondary"
                disabled={currentIndex === 0}
                onClick={() => goToQuestion(currentIndex - 1)}
                leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              >
                {t.common.previous}
              </Button>
              {currentIndex < session.questions.length - 1 ? (
                <Button
                  variant="secondary"
                  onClick={() => goToQuestion(currentIndex + 1)}
                  rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
                >
                  {t.common.next}
                </Button>
              ) : (
                <Button disabled={submitting} onClick={() => setConfirmOpen(true)}>
                  {submitting ? 'Submitting…' : t.exam.submitExam}
                </Button>
              )}
            </div>

            {errorMsg && (
              <p role="alert" className="mt-3 text-xs font-medium text-[var(--danger-text)]">
                {errorMsg}
              </p>
            )}
          </Card>

          {/* Desktop Sidebar Question Navigator */}
          <aside className="hidden lg:col-span-4 lg:block">
            <Card padding="md" className="sticky top-[156px] space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Question Navigator
                </h2>
                <span className="font-mono text-xs font-medium text-[var(--text-muted)] tabular-nums">
                  {unansweredCount} left
                </span>
              </div>
              {renderQuestionGrid()}
              <Button
                fullWidth
                disabled={submitting}
                onClick={() => setConfirmOpen(true)}
              >
                {submitting ? 'Submitting…' : t.exam.submitExam}
              </Button>
            </Card>
          </aside>
        </div>

        {/* Mobile Submit CTA */}
        <div className="lg:hidden">
          <Button
            fullWidth
            size="lg"
            disabled={submitting}
            onClick={() => setConfirmOpen(true)}
          >
            {submitting ? 'Submitting…' : `${t.exam.submitExam} (${answeredCount}/${session.questions.length})`}
          </Button>
        </div>

        <ExamToolsDrawer
          mode={toolMode}
          subjectId={session.subjectId}
          onSwitchMode={setToolMode}
        />

        {/* Mobile Question Navigator Sheet */}
        <Modal
          open={navModalOpen}
          onClose={() => setNavModalOpen(false)}
          title="Question Navigator"
          description={`${answeredCount} answered · ${unansweredCount} remaining · ${session.flaggedIds.length} flagged`}
        >
          {renderQuestionGrid()}
        </Modal>

        {/* Submit Confirmation Modal */}
        <Modal
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          title={t.exam.confirmTitle}
          description={t.exam.confirmBody}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
                {t.exam.keepWorking}
              </Button>
              <Button loading={submitting} onClick={() => void handleSubmitExam(session)}>
                {t.exam.confirmSubmit}
              </Button>
            </>
          }
        >
          {unansweredCount > 0 ? (
            <p className="rounded-[var(--radius-md)] border border-[var(--amber-border)] bg-[var(--amber-bg)] p-3 text-sm font-medium text-[var(--amber-text)]">
              {t.exam.confirmUnanswered.replace('{count}', String(unansweredCount))}
            </p>
          ) : (
            <p className="rounded-[var(--radius-md)] border border-[var(--success-border)] bg-[var(--success-bg)] p-3 text-sm font-medium text-[var(--success-text)]">
              All {session.questions.length} questions answered. Ready to submit!
            </p>
          )}
        </Modal>
      </div>
    );
  }

  // Graded Result View
  if (result) {
    return (
      <div className="space-y-6 animate-fade-up">
        <SectionHeader
          title={`${t.exam.resultTitle}: ${result.examTitle}`}
          subtitle={
            cloudSaveState === 'saving'
              ? 'Saving result to your account…'
              : cloudSaveState === 'error'
                ? 'Graded & saved locally — pending cloud sync.'
                : 'Server-verified and saved to your account.'
          }
          action={
            <>
              {cloudSaveState === 'error' && (
                <Button size="sm" onClick={() => void syncResultToCloud(result)}>
                  Retry sync
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setResult(null);
                  setCloudSaveState('idle');
                }}
              >
                {t.exam.backToExams}
              </Button>
            </>
          }
        />

        {cloudSaveState === 'error' && (
          <ErrorBanner
            title="Cloud sync pending"
            message="Your score is saved on this device and will sync automatically when you reconnect."
            onRetry={() => void syncResultToCloud(result)}
            retryLabel="Retry sync"
          />
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Card padding="md">
            <p className="text-xs text-[var(--text-muted)]">{t.exam.totalScore}</p>
            <p className="mt-1 font-mono text-3xl font-bold text-[var(--text-accent)] tabular-nums">
              {result.scorePercent}%
            </p>
          </Card>
          <Card padding="md">
            <p className="text-xs text-[var(--text-muted)]">{t.exam.correct}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {result.correctCount}
            </p>
          </Card>
          <Card padding="md">
            <p className="text-xs text-[var(--text-muted)]">{t.exam.incorrect}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--danger-text)] tabular-nums">
              {result.incorrectCount}
            </p>
          </Card>
          <Card padding="md">
            <p className="text-xs text-[var(--text-muted)]">{t.exam.unanswered}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-muted)] tabular-nums">
              {result.unansweredCount}
            </p>
          </Card>
          <Card padding="md" className="col-span-2 sm:col-span-1">
            <p className="text-xs text-[var(--text-muted)]">{t.exam.timeSpent}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
              {formatTimer(result.timeSpentSeconds)}
            </p>
          </Card>
        </div>

        <Card padding="lg">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t.exam.topicBreakdown}
          </h2>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.topicSummary} margin={{ top: 8, right: 16, left: -12, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis
                  dataKey="topic"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  interval={0}
                  angle={-12}
                  textAnchor="end"
                />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                <Tooltip />
                <Bar dataKey="percent" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {t.exam.reviewExplanations}
          </h2>
          {result.reviews.map((rev, idx) => {
            const pLoc = getLocalizedField(
              lang,
              rev.promptEn,
              rev.promptOm,
              rev.promptAm,
              rev.approvedLanguages,
            );
            const eLoc = getLocalizedField(
              lang,
              rev.explanationEn,
              rev.explanationOm,
              rev.explanationAm,
              rev.approvedLanguages,
            );
            return (
              <Card key={rev.id} padding="md">
                <div className="flex items-start justify-between gap-4">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {idx + 1}. {pLoc.text}
                  </p>
                  {rev.isCorrect ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--success-border)] bg-[var(--success-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--success-text)]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.exam.correct}
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--danger-text)]">
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {rev.isUnanswered ? t.exam.unanswered : t.exam.incorrect}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  Your answer:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {rev.selectedAnswer || '—'}
                  </strong>{' '}
                  · Correct:{' '}
                  <strong className="text-[var(--text-accent)]">{rev.correctAnswer}</strong>
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {eLoc.text}
                </p>
                <Button
                  size="sm"
                  className="mt-4"
                  leftIcon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => {
                    setDrawerQuestion({
                      promptEn: rev.promptEn,
                      promptOm: rev.promptOm,
                      promptAm: rev.promptAm,
                      optionsEn: rev.optionsEn,
                      optionsOm: rev.optionsOm,
                      optionsAm: rev.optionsAm,
                      correctAnswer: rev.correctAnswer,
                      selectedAnswer: rev.selectedAnswer,
                      explanationEn: rev.explanationEn,
                      explanationOm: rev.explanationOm,
                      explanationAm: rev.explanationAm,
                      subjectId: rev.subjectId,
                      topic: rev.topic,
                      approvedLanguages: rev.approvedLanguages,
                    });
                  }}
                >
                  {rev.isCorrect ? 'Explain Step-by-Step' : 'Explain My Mistake (OM · AM · EN)'}
                </Button>
              </Card>
            );
          })}
        </div>

        <AITutorDrawer
          open={Boolean(drawerQuestion)}
          onClose={() => setDrawerQuestion(null)}
          question={drawerQuestion}
          initialLang={lang}
        />
      </div>
    );
  }

  // Exam Catalog View
  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={t.nav.exams}
        subtitle="Timed CBT simulations with server-owned clocks, question flagging, and automatic answer saving."
        action={
          <div className="flex items-center gap-2">
            <label htmlFor="marking-scheme" className="text-xs font-medium text-[var(--text-muted)]">
              {t.exam.markingScheme}
            </label>
            <Select
              id="marking-scheme"
              value={markingScheme}
              onChange={(e) => setMarkingScheme(e.target.value as MarkingScheme)}
              className="w-auto min-w-[155px]"
            >
              <option value="standard">{t.exam.standardScheme}</option>
              <option value="negative_marking">{t.exam.negativeScheme}</option>
            </Select>
          </div>
        }
      />

      {errorMsg && <ErrorBanner message={errorMsg} />}

      {loadingCatalog ? (
        <div className="grid gap-4 md:grid-cols-2">
          <CardSkeleton lines={4} />
          <CardSkeleton lines={4} />
          <CardSkeleton lines={4} />
          <CardSkeleton lines={4} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {catalog.map((exam) => {
            const title =
              lang === 'om' ? exam.titleOm : lang === 'am' ? exam.titleAm : exam.titleEn;
            const mins = Math.round(exam.durationSeconds / 60);
            const isCached = Boolean(offlinePacks[`exam:${exam.id}`]);
            return (
              <Card key={exam.id} variant="interactive" padding="lg" className="flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                    {exam.stream === 'common'
                      ? 'Both Streams'
                      : exam.stream === 'natural'
                        ? 'Natural Science'
                        : 'Social Science'}{' '}
                    · {exam.questionCount} questions · {mins} min
                  </p>
                  <h2 className="mt-1.5 text-lg font-bold text-[var(--text-primary)]">{title}</h2>
                  <p className="mt-2 text-sm text-[var(--text-muted)]">{exam.descriptionEn}</p>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => toggleExamOfflineCache(exam)}
                    leftIcon={
                      isCached ? (
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )
                    }
                  >
                    {isCached ? 'Ready Offline' : 'Save Offline'}
                  </Button>
                  <Button size="sm" onClick={() => setSelectedExam(exam)}>
                    {t.exam.startExam}
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Exam Instructions Modal */}
      <Modal
        open={Boolean(selectedExam)}
        onClose={() => setSelectedExam(null)}
        title={t.exam.instructionsTitle}
        description={
          selectedExam
            ? lang === 'om'
              ? selectedExam.titleOm
              : lang === 'am'
                ? selectedExam.titleAm
                : selectedExam.titleEn
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedExam(null)}>
              {t.common.cancel}
            </Button>
            {selectedExam && (
              <Button onClick={() => void handleStartExam(selectedExam)}>
                {t.exam.startExam}
              </Button>
            )}
          </>
        }
      >
        {selectedExam && (
          <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
            <li>• Questions: {selectedExam.questionCount} randomized items</li>
            <li>• Duration: {Math.round(selectedExam.durationSeconds / 60)} minutes (server-owned clock)</li>
            <li>
              • Scheme:{' '}
              {markingScheme === 'standard' ? t.exam.standardScheme : t.exam.negativeScheme}
            </li>
            <li>• {t.exam.languageDisabledHint}</li>
          </ul>
        )}
      </Modal>
    </div>
  );
}
