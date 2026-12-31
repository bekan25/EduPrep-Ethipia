import { useMemo, useState } from 'react';
import { DashboardStudyHub } from './DashboardStudyHub.tsx';
import heroStudents from '../assets/images/hero_ethiopia_students_1798728250428.jpg';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Clock,
  Target,
  Zap,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import {
  readDailyChecklist,
  writeDailyChecklist,
  type DailyPlanCheckState,
} from '../lib/offlineCache.ts';
import {
  getEffectiveGrade,
  getLocalizedField,
  getSubjectTitle,
  isGradeWithStreams,
} from '../shared/curriculum.ts';
import type {
  AppRoute,
  ExamAttemptRecord,
  GradeLevel,
  Language,
  Lesson,
  LessonProgressEntry,
  StudyPlanItem,
  Subject,
  UserProfile,
} from '../shared/types.ts';
import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ProgressBar,
  StreakBadge,
} from './ui/index.ts';

interface DashboardViewProps {
  profile: UserProfile;
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  lessons?: Lesson[];
  lessonProgress?: LessonProgressEntry[];
  attempts: ExamAttemptRecord[];
  plans: StudyPlanItem[];
  completedLessonsCount: number;
  totalLessonsCount: number;
  onNavigate: (route: AppRoute) => void;
  onStartMicroQuiz?: (target: { subjectId?: string; topic?: string }) => void;
  onOpenGradeSelector?: () => void;
}

const DAILY_30_MIN_TASKS = [
  {
    id: 'lesson-10',
    minutes: 10,
    xp: 15,
    label: 'Read 1 offline-ready Grade 12 summary note',
    route: 'learn' as const,
  },
  {
    id: 'micro-10',
    minutes: 10,
    xp: 25,
    label: 'Complete a 10-minute weakness micro-quiz',
    route: 'micro' as const,
  },
  {
    id: 'tutor-5',
    minutes: 5,
    xp: 10,
    label: 'Ask the Trilingual AI Tutor about 1 tricky step',
    route: 'tutor' as const,
  },
  {
    id: 'review-5',
    minutes: 5,
    xp: 10,
    label: 'Bookmark 2 formulas or key definitions',
    route: 'questions' as const,
  },
];

function DailyGoalRing({
  completed,
  total,
  minutesDone,
}: {
  completed: number;
  total: number;
  minutesDone: number;
}) {
  const size = 104;
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = total > 0 ? Math.min(1, completed / total) : 0;
  const offset = circumference * (1 - pct);

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id="daily-goal-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-surface-muted)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#daily-goal-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 300ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-lg font-bold leading-none text-[var(--text-primary)] tabular-nums">
          {minutesDone}m
        </span>
        <span className="mt-1 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
          of 30m
        </span>
      </div>
    </div>
  );
}

export function DashboardView({
  profile,
  lang,
  t,
  subjects,
  lessons = [],
  lessonProgress = [],
  attempts,
  plans,
  completedLessonsCount,
  totalLessonsCount,
  onNavigate,
  onStartMicroQuiz,
  onOpenGradeSelector,
}: DashboardViewProps) {
  const [checklist, setChecklist] = useState<DailyPlanCheckState>(() => readDailyChecklist());
  const activeGrade: GradeLevel = getEffectiveGrade(profile);
  const showStreams = isGradeWithStreams(activeGrade);

  const avgScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + a.scorePercent, 0) / attempts.length)
      : 0;

  const upcomingPlans = plans.filter((p) => !p.completed).slice(0, 4);

  const weakTopics = useMemo(() => {
    const topicAgg = new Map<string, { correct: number; total: number; subjectId: string }>();
    for (const att of attempts) {
      for (const tm of att.topicSummary ?? []) {
        const prev = topicAgg.get(tm.topic) ?? { correct: 0, total: 0, subjectId: tm.subjectId };
        prev.correct += tm.correct;
        prev.total += tm.total;
        topicAgg.set(tm.topic, prev);
      }
    }
    return Array.from(topicAgg.entries())
      .map(([topic, v]) => ({
        topic,
        subjectId: v.subjectId,
        percent: Math.round((v.correct / Math.max(1, v.total)) * 100),
        total: v.total,
      }))
      .sort((a, b) => a.percent - b.percent)
      .slice(0, 3);
  }, [attempts]);

  const nextLesson = useMemo(() => {
    const doneSet = new Set(lessonProgress.filter((p) => p.completed).map((p) => p.lessonId));
    return lessons.find((l) => !doneSet.has(l.id)) ?? lessons[0] ?? null;
  }, [lessons, lessonProgress]);

  const nextLessonSubject = nextLesson
    ? subjects.find((s) => s.id === nextLesson.subjectId)
    : undefined;

  const progressPct =
    totalLessonsCount > 0 ? Math.round((completedLessonsCount / totalLessonsCount) * 100) : 0;

  const targetDateStr = profile.targetExamDate || '2027-06-15';
  const targetMs = new Date(`${targetDateStr}T08:00:00`).getTime();
  const daysUntilExam = Number.isNaN(targetMs)
    ? 166
    : Math.max(0, Math.ceil((targetMs - Date.now()) / (1000 * 60 * 60 * 24)));

  const completedDailyCount = checklist.completedIds.length;
  const minutesDone = DAILY_30_MIN_TASKS.reduce(
    (sum, task) => (checklist.completedIds.includes(task.id) ? sum + task.minutes : sum),
    0,
  );
  const activeStreak = Math.max(profile.streak, completedDailyCount > 0 ? 1 : 0);
  const totalXp = profile.points + checklist.bonusXpClaimed;
  const level = Math.max(1, Math.floor(totalXp / 150) + 1);
  const levelProgressPct = Math.round(((totalXp % 150) / 150) * 100);

  const weakestTarget = weakTopics[0]
    ? { subjectId: weakTopics[0].subjectId, topic: weakTopics[0].topic }
    : {
        subjectId: profile.stream === 'social' ? 'economics' : 'physics',
        topic: profile.stream === 'social' ? 'Inflation' : 'Electromagnetism',
      };

  const toggleDailyTask = (taskId: string, xp: number) => {
    const alreadyDone = checklist.completedIds.includes(taskId);
    const nextIds = alreadyDone
      ? checklist.completedIds.filter((id) => id !== taskId)
      : [...checklist.completedIds, taskId];
    const nextBonus = Math.max(0, checklist.bonusXpClaimed + (alreadyDone ? -xp : xp));
    const nextState: DailyPlanCheckState = {
      ...checklist,
      completedIds: nextIds,
      bonusXpClaimed: nextBonus,
    };
    setChecklist(nextState);
    writeDailyChecklist(nextState);
  };

  const badges = [
    { label: 'First Step', earned: completedLessonsCount > 0 || completedDailyCount > 0 },
    { label: 'Streak Keeper', earned: activeStreak >= 3 || completedDailyCount >= 2 },
    { label: 'CBT Ready', earned: profile.examsCompleted >= 1 },
    { label: 'Scholar', earned: totalXp >= 300 },
  ];

  const greetingFirstName = profile.displayName.split(' ')[0] || profile.displayName;
  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Ethiopian student welcome banner */}
      <section className="eduprep-welcome relative isolate flex min-h-[210px] items-end overflow-hidden rounded-3xl border border-cyan-300/20 p-5 shadow-xl sm:min-h-[250px] sm:p-8 lg:items-center">
        <img src={heroStudents} alt="" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#07163e]/95 via-[#092c72]/80 to-[#123c9b]/25" />
        <div className="max-w-2xl">
          <p className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-cyan-100 backdrop-blur-sm">
            ETHIOPIAN LEARNING, UNLIMITED POSSIBILITIES
          </p>
          <h2 className="text-2xl font-extrabold leading-tight text-white sm:text-4xl">
            Welcome to <span className="text-cyan-300">EduPrep Ethiopia</span>
          </h2>
          <p className="mt-2 max-w-xl text-sm font-medium text-blue-50 sm:text-base">
            Your smart learning partner for Grade 9–12. Study, practice, and prepare with confidence.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-white/95 sm:text-sm">
            <span className="rounded-full bg-white/15 px-3 py-1.5">Learn</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5">Practice</span>
            <span className="rounded-full bg-white/15 px-3 py-1.5">Excel</span>
          </div>
        </div>
      </section>
      {/* Greeting header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Grade {activeGrade}
              {showStreams
                ? ` · ${profile.stream === 'natural' ? 'Natural Science' : 'Social Science'}`
                : ' · Core Curriculum'}
            </span>
            {onOpenGradeSelector && (
              <button
                type="button"
                onClick={onOpenGradeSelector}
                className="text-xs font-semibold text-[var(--text-accent)] hover:underline"
              >
                Change
              </button>
            )}
            <StreakBadge days={activeStreak} label="day streak" />
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {timeGreeting}, {greetingFirstName}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">{t.dashboard.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => onNavigate('exams')}
            leftIcon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
          >
            {t.dashboard.startMockExam}
          </Button>
          {onStartMicroQuiz && (
            <Button
              variant="secondary"
              onClick={() => onStartMicroQuiz(weakestTarget)}
              leftIcon={<Zap className="h-4 w-4 text-[var(--text-accent)]" aria-hidden="true" />}
            >
              10-Min Quiz
            </Button>
          )}
        </div>
      </div>

      {/* Primary Hero Bento: Continue Studying + Daily Goal Ring */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Continue Studying Card */}
        <Card className="flex flex-col justify-between gap-5 lg:col-span-7" padding="lg">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-accent)]">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.dashboard.continueLearning}</span>
              </p>
              <h2 className="mt-2 text-xl font-bold text-[var(--text-primary)]">
                {nextLesson
                  ? getLocalizedField(
                      lang,
                      nextLesson.titleEn,
                      nextLesson.titleOm,
                      nextLesson.titleAm,
                      nextLesson.approvedLanguages,
                    ).text
                  : activeGrade === 9
                    ? 'Grade 9 Mathematics Pilot'
                    : `Explore Grade ${activeGrade} Subjects`}
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {nextLesson
                  ? `${getSubjectTitle(nextLessonSubject, lang)} · Chapter ${nextLesson.chapterNumber}: ${nextLesson.chapterTitle}`
                  : activeGrade === 9
                    ? 'Content coming soon — units and quizzes will appear as verified textbook material is uploaded.'
                    : `${subjects.length} curriculum subjects configured for Grade ${activeGrade}`}
              </p>
            </div>
            <span className="font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums shrink-0">
              {progressPct}%
            </span>
          </div>

          <div className="space-y-3">
            <ProgressBar value={progressPct} label="Overall lesson completion" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {completedLessonsCount} of {totalLessonsCount} lessons completed
              </p>
              <Button
                variant="secondary"
                size="sm"
                rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => onNavigate('learn')}
              >
                {nextLesson ? 'Continue' : 'Browse Subjects'}
              </Button>
            </div>
          </div>
        </Card>

        {/* Daily Goal Ring & Streak Card */}
        <Card className="flex flex-col justify-between gap-4 lg:col-span-5" padding="lg">
          <div className="flex items-center justify-between gap-4">
            <DailyGoalRing
              completed={completedDailyCount}
              total={DAILY_30_MIN_TASKS.length}
              minutesDone={minutesDone}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Daily goal
              </p>
              <p className="text-lg font-bold text-[var(--text-primary)] tabular-nums">
                {completedDailyCount} / {DAILY_30_MIN_TASKS.length} tasks
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Level {level} ·{' '}
                <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {totalXp} XP
                </span>
              </p>
              <ProgressBar
                value={Math.max(4, levelProgressPct)}
                size="sm"
                tone="amber"
                label="XP level progress"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {badges.map((b) => (
              <span
                key={b.label}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  b.earned
                    ? 'badge-amber'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-muted)]'
                }`}
              >
                <Award className="h-3 w-3" aria-hidden="true" />
                {b.label}
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card padding="md">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t.dashboard.avgScore}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums sm:text-3xl">
            {attempts.length > 0 ? `${avgScore}%` : '—'}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {attempts.length > 0 ? `${attempts.length} attempt(s)` : 'No attempts yet'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t.dashboard.examsTaken}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums sm:text-3xl">
            {profile.examsCompleted}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Timed CBT mocks</p>
        </Card>

        <Card padding="md">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t.dashboard.studyStreak}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--amber-text)] tabular-nums sm:text-3xl">
            {activeStreak}d
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Keep daily habit</p>
        </Card>

        <Card padding="md">
          <p className="text-xs font-medium text-[var(--text-muted)]">{t.dashboard.pointsEarned}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-accent)] tabular-nums sm:text-3xl">
            {totalXp}
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">Level {level}</p>
        </Card>
      </div>

      {/* Subject cards and prominent AI Tutor entry point */}
      <DashboardStudyHub
        subjects={subjects}
        lessons={lessons}
        lessonProgress={lessonProgress}
        lang={lang}
        onNavigate={onNavigate}
      />

      {/* Weak Topics + Next Mock Exam */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Weak Topics */}
        <Card className="lg:col-span-7" padding="lg">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Target className="h-4 w-4 text-[var(--text-accent)]" aria-hidden="true" />
                <span>Weak topics to focus on</span>
              </CardTitle>
              <CardDescription>Derived from your real mock exam answers</CardDescription>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[var(--text-accent)] hover:underline"
            >
              <span>View analytics</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </CardHeader>

          {weakTopics.length === 0 ? (
            <div className="mt-4 rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-5 text-center">
              <p className="text-sm text-[var(--text-secondary)]">
                Complete your first mock exam or 10-minute quiz to pinpoint weak topics automatically.
              </p>
              {onStartMicroQuiz && (
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => onStartMicroQuiz(weakestTarget)}
                >
                  Start starter quiz
                </Button>
              )}
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
              {weakTopics.map((wt) => {
                const subj = subjects.find((s) => s.id === wt.subjectId);
                return (
                  <li
                    key={wt.topic}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{wt.topic}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {getSubjectTitle(subj, lang)} · {wt.total} answered
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {wt.percent}%
                      </span>
                      {onStartMicroQuiz && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            onStartMicroQuiz({ subjectId: wt.subjectId, topic: wt.topic })
                          }
                        >
                          Practice
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Next Mock Exam Countdown */}
        <Card className="flex flex-col justify-between lg:col-span-5" padding="lg">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-accent-cyan)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Next mock exam &amp; countdown</span>
            </p>
            <p className="mt-2 font-mono text-4xl font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
              {daysUntilExam}{' '}
              <span className="font-sans text-base font-medium text-[var(--text-muted)]">
                days left
              </span>
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              ESSLCE target date: {targetDateStr}
            </p>
            <div className="mt-4 rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3.5">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Recommended:{' '}
                {profile.stream === 'natural'
                  ? 'Full Natural Science CBT Mock'
                  : 'Full Social Science CBT Mock'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Server-timed, auto-saving, trilingual explanations after submission.
              </p>
            </div>
          </div>

          <Button
            className="mt-5"
            fullWidth
            leftIcon={<ClipboardCheck className="h-4 w-4" aria-hidden="true" />}
            onClick={() => onNavigate('exams')}
          >
            Open Mock Exam Center
          </Button>
        </Card>
      </div>

      {/* Today's 30-Min Checklist + Upcoming Study Tasks */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7" padding="lg">
          <CardHeader>
            <div>
              <CardTitle>Today&apos;s 30-minute plan</CardTitle>
              <CardDescription>
                {checklist.bonusXpClaimed > 0
                  ? `+${checklist.bonusXpClaimed} bonus XP earned today`
                  : 'Small daily sessions build lasting memory'}
              </CardDescription>
            </div>
          </CardHeader>

          <ul className="mt-4 space-y-2">
            {DAILY_30_MIN_TASKS.map((task) => {
              const checked = checklist.completedIds.includes(task.id);
              return (
                <li
                  key={task.id}
                  className={`flex items-center gap-3 rounded-[var(--radius-md)] border p-2.5 transition-colors ${
                    checked
                      ? 'border-[var(--success-border)] bg-[var(--success-bg)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={checked ? `Mark incomplete: ${task.label}` : `Mark done: ${task.label}`}
                    onClick={() => toggleDailyTask(task.id, task.xp)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-accent)] hover:bg-[var(--bg-surface-muted)]"
                  >
                    {checked ? (
                      <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Circle className="h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        checked
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {task.label}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] tabular-nums">
                      {task.minutes} min · +{task.xp} XP
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (task.route === 'micro') onStartMicroQuiz?.(weakestTarget);
                      else onNavigate(task.route);
                    }}
                  >
                    Go
                  </Button>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="lg:col-span-5" padding="lg">
          <CardHeader>
            <CardTitle>{t.dashboard.upcomingTasks}</CardTitle>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[var(--text-accent)] hover:underline"
            >
              <span>{t.nav.planner}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </CardHeader>

          {upcomingPlans.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" aria-hidden="true" />}
              title="No scheduled tasks"
              description={t.dashboard.noTasks}
              className="mt-4 border-0 bg-[var(--bg-surface-muted)] py-6"
              action={
                <Button variant="secondary" size="sm" onClick={() => onNavigate('planner')}>
                  {t.planner.addSession}
                </Button>
              }
            />
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
              {upcomingPlans.map((p) => {
                const subj = subjects.find((s) => s.id === p.subjectId);
                return (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-3 first:pt-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {p.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {getSubjectTitle(subj, lang)} · {p.targetDate} · {p.durationMinutes} min
                      </p>
                    </div>
                    <span className="rounded-md bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[11px] font-medium capitalize text-[var(--text-secondary)] shrink-0">
                      {p.priority}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent Exam Attempts */}
      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t.dashboard.recentAttempts}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('analytics')}
            className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[var(--text-accent)] hover:underline"
          >
            <span>{t.nav.analytics}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {attempts.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm text-[var(--text-muted)]">{t.dashboard.noAttempts}</p>
            <Button className="mt-4" size="sm" onClick={() => onNavigate('exams')}>
              {t.dashboard.startMockExam}
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-xs font-medium text-[var(--text-muted)]">
                <tr>
                  <th className="px-5 py-3">Examination</th>
                  <th className="px-5 py-3">Scheme</th>
                  <th className="px-5 py-3 text-right">Score</th>
                  <th className="px-5 py-3 text-right">Correct</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {attempts.slice(0, 6).map((a) => (
                  <tr key={a.id} className="hover:bg-[var(--bg-surface-muted)] transition-colors">
                    <td className="px-5 py-3.5 font-medium text-[var(--text-primary)]">
                      {a.examTitle}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[var(--text-muted)]">
                      {a.markingScheme === 'negative_marking' ? 'Strict' : 'Standard'}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-[var(--text-accent)] tabular-nums">
                      {a.scorePercent}%
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-[var(--text-muted)] tabular-nums">
                      {a.correctCount}/{a.questionCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
