import { useMemo, useState } from 'react';
import {
  Atom,
  Bookmark,
  BookOpen,
  Brain,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Dna,
  Download,
  FlaskConical,
  Globe2,
  HardDrive,
  Landmark,
  Languages,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { apiFetch } from '../lib/apiClient.ts';
import { FormattedAnswer } from './FormattedAnswer.tsx';
import {
  getOfflinePacks,
  getTotalOfflineSizeKb,
  removeOfflinePack,
  saveOfflinePack,
  type OfflinePackRecord,
} from '../lib/offlineCache.ts';
import {
  getLocalizedField,
  getSubjectTitle,
  isGradeWithStreams,
  isPilotSubjectForGrade,
} from '../shared/curriculum.ts';
import type {
  BookmarkItem,
  GradeLevel,
  Language,
  Lesson,
  LessonProgressEntry,
  Subject,
} from '../shared/types.ts';
import { LanguageSelector } from './LanguageSelector.tsx';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  ProgressBar,
  SectionHeader,
  Tabs,
} from './ui/index.ts';

interface LearnLMSViewProps {
  activeGrade: GradeLevel;
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  lessons: Lesson[];
  progress: LessonProgressEntry[];
  bookmarks: BookmarkItem[];
  onToggleComplete: (lesson: Lesson, completed: boolean) => Promise<void>;
  onToggleBookmark: (lesson: Lesson) => Promise<void>;
  onOpenGradeSelector?: () => void;
}

type StreamFilter = 'all' | 'natural' | 'social';

function getSubjectIcon(subjectId: string) {
  switch (subjectId) {
    case 'math':
      return Calculator;
    case 'physics':
      return Atom;
    case 'chemistry':
      return FlaskConical;
    case 'biology':
      return Dna;
    case 'english':
      return Languages;
    case 'aptitude':
      return Brain;
    case 'history':
      return Landmark;
    case 'geography':
      return Globe2;
    case 'economics':
      return TrendingUp;
    default:
      return BookOpen;
  }
}

export function LearnLMSView({
  activeGrade,
  lang,
  t,
  subjects,
  lessons,
  progress,
  bookmarks,
  onToggleComplete,
  onToggleBookmark,
  onOpenGradeSelector,
}: LearnLMSViewProps) {
  const showStreams = isGradeWithStreams(activeGrade);
  const [streamFilter, setStreamFilter] = useState<StreamFilter>('all');
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string>(lessons[0]?.id || '');
  const [lessonLang, setLessonLang] = useState<Language>(lang);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [offlinePacks, setOfflinePacks] = useState<Record<string, OfflinePackRecord>>(getOfflinePacks);

  const totalCachedKb = getTotalOfflineSizeKb(offlinePacks);

  const toggleSubjectOffline = (subj: Subject) => {
    const key = `subject:${subj.id}`;
    if (offlinePacks[key]) {
      setOfflinePacks(removeOfflinePack(key));
      return;
    }
    const unitLessons = lessons.filter((l) => l.subjectId === subj.id);
    const sizeKb = Math.max(18, Math.round(JSON.stringify(unitLessons).length / 1024) + 10);
    setOfflinePacks(
      saveOfflinePack({
        id: key,
        type: 'subject',
        title: subj.titleEn,
        itemCount: unitLessons.length,
        sizeKb,
        downloadedAtIso: new Date().toISOString(),
        lessons: unitLessons,
      }),
    );
  };

  const completedLessonIds = useMemo(
    () => new Set(progress.filter((p) => p.completed).map((p) => p.lessonId)),
    [progress],
  );

  const visibleSubjects = useMemo(
    () =>
      subjects.filter((s) => {
        if (!showStreams || streamFilter === 'all') return true;
        return s.stream === streamFilter || s.stream === 'common' || s.stream === 'general';
      }),
    [subjects, streamFilter, showStreams],
  );

  const isCompleted = (id: string) => completedLessonIds.has(id);
  const isBookmarked = (id: string) =>
    bookmarks.some((b) => b.targetId === id && b.targetType === 'lesson');

  const handleOpenSubject = (subjectId: string) => {
    setSelectedSubject(subjectId);
    const first = lessons.find((l) => l.subjectId === subjectId);
    setActiveLessonId(first?.id || '');
    setSummaryText(null);
    setSummaryError(null);
    setActionError(null);
  };

  const handleGenerateSummary = async (activeLesson: Lesson) => {
    setSummaryLoading(true);
    setSummaryError(null);
    setSummaryText(null);
    const subj = subjects.find((s) => s.id === activeLesson.subjectId);
    try {
      const res = await apiFetch('/api/ai/summary', {
        method: 'POST',
        body: JSON.stringify({
          subject: subj?.titleEn || activeLesson.subjectId,
          topic: `${activeLesson.chapterTitle} — ${activeLesson.topicTitle}`,
          language: lessonLang,
        }),
      });
      const data = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok) {
        setSummaryError(data.error || 'Could not generate revision summary.');
      } else {
        setSummaryText(data.summary || '');
      }
    } catch {
      setSummaryError('Network error while contacting the revision summary service.');
    } finally {
      setSummaryLoading(false);
    }
  };

  // Lesson Reader View for a selected subject
  if (selectedSubject) {
    const subj = subjects.find((s) => s.id === selectedSubject);
    const subjectLessons = lessons.filter((l) => l.subjectId === selectedSubject);
    const activeLesson =
      subjectLessons.find((l) => l.id === activeLessonId) || subjectLessons[0] || null;
    const completedInSubject = subjectLessons.filter((l) => isCompleted(l.id)).length;
    const subjectPct =
      subjectLessons.length > 0
        ? Math.round((completedInSubject / subjectLessons.length) * 100)
        : 0;
    const isCached = Boolean(offlinePacks[`subject:${selectedSubject}`]);

    return (
      <div className="space-y-6 animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setSelectedSubject(null)}
            >
              Subjects
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                {getSubjectTitle(subj, lang)}
              </h1>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {subj?.chaptersCount ?? subjectLessons.length} chapters · {completedInSubject}/
                {subjectLessons.length} lessons done ({subjectPct}%)
              </p>
            </div>
          </div>

          {subj && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => toggleSubjectOffline(subj)}
              leftIcon={
                isCached ? (
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {isCached ? 'Ready Offline' : 'Download Unit'}
            </Button>
          )}
        </div>

        <ProgressBar value={subjectPct} label={`${getSubjectTitle(subj, lang)} progress`} />

        {subjectLessons.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
            title={
              isPilotSubjectForGrade(subj, activeGrade)
                ? 'Coming soon — Grade 9 Mathematics pilot'
                : `Coming soon — Grade ${activeGrade} ${getSubjectTitle(subj, lang)}`
            }
            description={
              isPilotSubjectForGrade(subj, activeGrade)
                ? 'Unit notes and practice questions for Grade 9 Mathematics will appear here as soon as verified textbook content is uploaded. No placeholder facts are fabricated.'
                : `No Grade ${activeGrade} lessons have been uploaded for this subject yet. Check back after curriculum content is added.`
            }
            action={
              <Button variant="secondary" onClick={() => setSelectedSubject(null)}>
                Back to Subjects
              </Button>
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Chapter / Lesson List */}
            <div className="space-y-2 lg:col-span-4">
              {subjectLessons.map((lesson) => {
                const done = isCompleted(lesson.id);
                const active = activeLesson?.id === lesson.id;
                const loc = getLocalizedField(
                  lang,
                  lesson.titleEn,
                  lesson.titleOm,
                  lesson.titleAm,
                  lesson.approvedLanguages,
                );
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => {
                      setActiveLessonId(lesson.id);
                      setSummaryText(null);
                      setSummaryError(null);
                    }}
                    className={`min-h-[64px] w-full rounded-[var(--radius-md)] border p-3.5 text-left transition-colors ${
                      active
                        ? 'cbt-option-selected'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <span>Chapter {lesson.chapterNumber}</span>
                      {done && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-accent)]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Done
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                      {loc.text}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                      {lesson.estimatedMinutes} min ·{' '}
                      {lesson.approvedLanguages.map((c) => c.toUpperCase()).join(' / ')}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Active Lesson Content */}
            <div className="lg:col-span-8">
              {activeLesson &&
                (() => {
                  const titleLoc = getLocalizedField(
                    lessonLang,
                    activeLesson.titleEn,
                    activeLesson.titleOm,
                    activeLesson.titleAm,
                    activeLesson.approvedLanguages,
                  );
                  const bodyLoc = getLocalizedField(
                    lessonLang,
                    activeLesson.summaryEn,
                    activeLesson.summaryOm,
                    activeLesson.summaryAm,
                    activeLesson.approvedLanguages,
                  );
                  const done = isCompleted(activeLesson.id);
                  const saved = isBookmarked(activeLesson.id);

                  return (
                    <Card padding="lg">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>
                            Chapter {activeLesson.chapterNumber}: {activeLesson.chapterTitle}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {activeLesson.estimatedMinutes} min
                          </span>
                        </div>
                        <LanguageSelector
                          value={lessonLang}
                          onChange={setLessonLang}
                          allowedLanguages={activeLesson.approvedLanguages}
                          disabledTitle={t.common.translationUnavailable}
                        />
                      </div>

                      {bodyLoc.isFallback && (
                        <p className="mt-4 rounded-[var(--radius-sm)] border border-[var(--amber-border)] bg-[var(--amber-bg)] px-3 py-2 text-xs font-medium text-[var(--amber-text)]">
                          {t.common.showingFallback}
                        </p>
                      )}

                      <h2 className="mt-4 text-2xl font-bold text-[var(--text-primary)]">
                        {titleLoc.text}
                      </h2>
                      <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">
                        {activeLesson.topicTitle}
                      </p>

                      <p className="mt-5 text-[15px] leading-relaxed text-[var(--text-secondary)]">
                        {bodyLoc.text}
                      </p>

                      {activeLesson.formulas && activeLesson.formulas.length > 0 && (
                        <div className="mt-6 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4">
                          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                            Key Formulas &amp; Definitions
                          </h3>
                          <ul className="mt-2.5 space-y-1.5 font-mono text-sm text-[var(--text-accent)]">
                            {activeLesson.formulas.map((f) => (
                              <li key={f}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-5">
                        <Button
                          size="sm"
                          leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                          onClick={async () => {
                            setActionError(null);
                            try {
                              await onToggleComplete(activeLesson, !done);
                            } catch {
                              setActionError('Could not update lesson progress.');
                            }
                          }}
                        >
                          {done ? t.common.completed : 'Mark lesson complete'}
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Bookmark className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={async () => {
                            setActionError(null);
                            try {
                              await onToggleBookmark(activeLesson);
                            } catch {
                              setActionError('Could not update bookmark.');
                            }
                          }}
                        >
                          {saved ? t.common.bookmarked : 'Bookmark'}
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          loading={summaryLoading}
                          leftIcon={<Sparkles className="h-3.5 w-3.5 text-[var(--text-accent-cyan)]" aria-hidden="true" />}
                          onClick={() => void handleGenerateSummary(activeLesson)}
                        >
                          AI Summary
                        </Button>
                      </div>

                      {actionError && <ErrorBanner className="mt-4" message={actionError} />}
                      {summaryError && <ErrorBanner className="mt-4" message={summaryError} />}

                      {summaryText && (
                        <div className="mt-5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4">
                          <h3 className="text-xs font-semibold text-[var(--text-accent)]">
                            Revision Summary ({lessonLang.toUpperCase()})
                          </h3>
                          <div className="mt-3 text-[var(--text-secondary)]">
                            <FormattedAnswer text={summaryText} />
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })()}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Subjects Card Grid View
  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={`Grade ${activeGrade} ${t.nav.learn}`}
        subtitle={
          showStreams
            ? `Browse Grade ${activeGrade} subjects by stream, track your lesson progress, and download units for offline study.`
            : `All ${subjects.length} Ethiopian New Curriculum subjects for Grade ${activeGrade} (no stream selection required).`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenGradeSelector && (
              <Button variant="secondary" size="sm" onClick={onOpenGradeSelector}>
                Switch Grade
              </Button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2 font-mono text-xs font-medium text-[var(--text-secondary)] tabular-nums">
              <HardDrive className="h-3.5 w-3.5 text-[var(--text-accent)]" aria-hidden="true" />
              {Object.keys(offlinePacks).length} saved · {totalCachedKb} KB
            </span>
          </div>
        }
      />

      {/* Natural / Social Stream Filter (ONLY shown for Grades 11-12) */}
      {showStreams && (
        <Tabs<StreamFilter>
          ariaLabel="Filter subjects by stream"
          value={streamFilter}
          onChange={setStreamFilter}
          items={[
            { id: 'all', label: `All (${subjects.length})` },
            {
              id: 'natural',
              label: 'Natural Science',
            },
            {
              id: 'social',
              label: 'Social Science',
            },
          ]}
        />
      )}

      {/* Subject Card Grid */}
      {visibleSubjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title="No subjects found"
          description="Try switching streams to view all Grade 12 subjects."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleSubjects.map((subj) => {
            const Icon = getSubjectIcon(subj.id);
            const subjLessons = lessons.filter((l) => l.subjectId === subj.id);
            const doneCount = subjLessons.filter((l) => isCompleted(l.id)).length;
            const pct =
              subjLessons.length > 0 ? Math.round((doneCount / subjLessons.length) * 100) : 0;
            const cached = Boolean(offlinePacks[`subject:${subj.id}`]);
            const streamLabel = !showStreams
              ? subj.regionSpecific
                ? 'Regional'
                : 'Core'
              : subj.stream === 'common' || subj.stream === 'general'
                ? subj.isSat
                  ? 'SAT'
                  : 'Common'
                : subj.stream === 'natural'
                  ? 'Natural'
                  : 'Social';
            const isPilot = isPilotSubjectForGrade(subj, activeGrade);
            const hasContent = subjLessons.length > 0;

            return (
              <Card
                key={subj.id}
                variant="interactive"
                padding="md"
                className="flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] text-[var(--text-accent)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-[var(--text-primary)]">
                        {getSubjectTitle(subj, lang)}
                      </h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        {streamLabel} ·{' '}
                        {hasContent
                          ? `${subj.chaptersCount || subjLessons.length} chapters`
                          : 'Coming soon'}
                      </p>
                    </div>
                  </div>
                  {isPilot ? (
                    <span className="shrink-0 rounded-md border border-[var(--border-accent)] bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-accent)]">
                      Pilot
                    </span>
                  ) : cached ? (
                    <span className="shrink-0 rounded-full border border-[var(--success-border)] bg-[var(--success-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--success-text)]">
                      Offline
                    </span>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                    <span>
                      {doneCount}/{subjLessons.length} lessons
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {pct}%
                    </span>
                  </div>
                  <ProgressBar value={pct} size="sm" label={`${getSubjectTitle(subj, lang)} progress`} />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    fullWidth
                    onClick={() => handleOpenSubject(subj.id)}
                  >
                    Open lessons
                  </Button>
                  <button
                    type="button"
                    aria-label={
                      cached
                        ? `Remove offline copy of ${subj.titleEn}`
                        : `Download ${subj.titleEn} for offline use`
                    }
                    onClick={() => toggleSubjectOffline(subj)}
                    className="btn-neu-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)]"
                    title={cached ? 'Remove offline copy' : 'Download for offline'}
                  >
                    {cached ? (
                      <Trash2 className="h-4 w-4 text-[var(--text-accent)]" aria-hidden="true" />
                    ) : (
                      <Download className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
