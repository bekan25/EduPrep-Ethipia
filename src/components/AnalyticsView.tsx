import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BarChart3, Clock, Target, TrendingUp, Zap } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { getSubjectTitle } from '../shared/curriculum.ts';
import type { ExamAttemptRecord, Language, Subject } from '../shared/types.ts';
import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ProgressBar,
  SectionHeader,
} from './ui/index.ts';

interface AnalyticsViewProps {
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  attempts: ExamAttemptRecord[];
  completedLessonsCount: number;
  totalLessonsCount: number;
  onStartMicroQuiz?: (target: { subjectId?: string; topic?: string }) => void;
}

export function AnalyticsView({
  lang,
  t,
  subjects,
  attempts,
  completedLessonsCount,
  totalLessonsCount,
  onStartMicroQuiz,
}: AnalyticsViewProps) {
  const avgScore =
    attempts.length > 0
      ? Math.round(attempts.reduce((s, a) => s + a.scorePercent, 0) / attempts.length)
      : 0;

  const totalQuestionsAnswered = attempts.reduce((s, a) => s + a.answeredCount, 0);
  const totalCorrect = attempts.reduce((s, a) => s + a.correctCount, 0);
  const totalMinutesSpent = Math.round(
    attempts.reduce((s, a) => s + (a.timeSpentSeconds || 0), 0) / 60,
  );
  const accuracy =
    totalQuestionsAnswered > 0 ? Math.round((totalCorrect / totalQuestionsAnswered) * 100) : 0;

  const chronological = [...attempts].reverse();

  // 1. Score trend data + plain-language takeaway
  const trendData = chronological.map((a, idx) => ({
    label: `#${idx + 1}`,
    exam: a.examTitle,
    score: a.scorePercent,
  }));

  const trendTakeaway = (() => {
    if (trendData.length === 0) {
      return 'Complete a mock exam or 10-minute quiz to start tracking your score trend.';
    }
    if (trendData.length === 1) {
      return `Your baseline score is ${trendData[0].score}%. Take one more quiz to see whether you are trending up.`;
    }
    const first = trendData[0].score;
    const latest = trendData[trendData.length - 1].score;
    const delta = latest - first;
    if (delta >= 5) {
      return `Strong upward trend: your latest score (${latest}%) is ${delta} points higher than your first attempt (${first}%).`;
    }
    if (delta <= -5) {
      return `Your latest score (${latest}%) dipped ${Math.abs(delta)} points below your first attempt (${first}%). Focus on your weakest topic below to rebound.`;
    }
    return `Your scores are steady around ${avgScore}%. Try a targeted 10-minute drill on a weaker topic to break through to the next level.`;
  })();

  // 2. Subject mastery + topic breakdown + plain-language takeaway
  const subjectMap = new Map<string, { correct: number; total: number }>();
  const topicMap = new Map<string, { subjectId: string; correct: number; total: number }>();
  for (const att of attempts) {
    for (const tm of att.topicSummary ?? []) {
      const prevT = topicMap.get(tm.topic) ?? { subjectId: tm.subjectId, correct: 0, total: 0 };
      prevT.correct += tm.correct;
      prevT.total += tm.total;
      topicMap.set(tm.topic, prevT);

      const prevS = subjectMap.get(tm.subjectId) ?? { correct: 0, total: 0 };
      prevS.correct += tm.correct;
      prevS.total += tm.total;
      subjectMap.set(tm.subjectId, prevS);
    }
  }

  const subjectData = Array.from(subjectMap.entries())
    .map(([subjectId, v]) => {
      const subj = subjects.find((s) => s.id === subjectId);
      return {
        subjectId,
        subject: getSubjectTitle(subj, lang).split(' ')[0],
        percent: Math.round((v.correct / Math.max(1, v.total)) * 100),
      };
    })
    .sort((a, b) => b.percent - a.percent);

  const subjectTakeaway = (() => {
    if (subjectData.length === 0) {
      return 'Once you submit an exam, we will show which subjects you already master and which need revision.';
    }
    const best = subjectData[0];
    const worst = subjectData[subjectData.length - 1];
    if (best.subjectId === worst.subjectId) {
      return `You have practiced ${best.subject} so far (${best.percent}% accuracy). Try another subject next for balanced prep.`;
    }
    return `You are strongest in ${best.subject} (${best.percent}%). Spending extra revision time on ${worst.subject} (${worst.percent}%) will give the biggest score boost.`;
  })();

  // 3. Time spent data + plain-language takeaway
  const timeData = chronological.map((a, idx) => ({
    label: `#${idx + 1}`,
    minutes: Math.max(1, Math.round((a.timeSpentSeconds || 0) / 60)),
  }));

  const timeTakeaway = (() => {
    if (timeData.length === 0) {
      return 'Your exam pacing and total study minutes will appear here after your first attempt.';
    }
    const avgMin = Math.round(
      timeData.reduce((sum, item) => sum + item.minutes, 0) / timeData.length,
    );
    return `You have spent ${totalMinutesSpent} total minute(s) in timed exams, averaging ${avgMin} min per session. Regular short sessions help build calm exam pacing.`;
  })();

  const topicData = Array.from(topicMap.entries())
    .map(([topic, v]) => ({
      topic,
      subjectId: v.subjectId,
      percent: Math.round((v.correct / Math.max(1, v.total)) * 100),
    }))
    .sort((a, b) => a.percent - b.percent);

  const weakestTopic = topicData[0];
  const recommendedQuizTarget = weakestTopic
    ? { subjectId: weakestTopic.subjectId, topic: weakestTopic.topic }
    : { subjectId: 'physics', topic: 'Electromagnetism' };

  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={t.nav.analytics}
        subtitle="Simple charts summarizing your real practice attempts, each with a clear next step."
      />

      {/* Focused 10-Minute Micro-Quiz CTA */}
      <Card padding="lg" className="border-[var(--success-border)]">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-accent)]">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>10-Minute Micro-Quiz</span>
            </p>
            <h2 className="mt-1.5 text-lg font-bold text-[var(--text-primary)] sm:text-xl">
              {weakestTopic
                ? `Focus next on: ${weakestTopic.topic} (${weakestTopic.percent}%)`
                : 'Take a quick 10-minute diagnostic quiz'}
            </h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              {weakestTopic
                ? 'A short 5-question drill targets your lowest-scoring topic right away.'
                : 'Start with a quick timed quiz so these charts fill in with your real results.'}
            </p>
          </div>

          <Button
            onClick={() => onStartMicroQuiz?.(recommendedQuizTarget)}
            leftIcon={<Target className="h-4 w-4" aria-hidden="true" />}
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            className="shrink-0"
          >
            Start 10-Min Quiz
          </Button>
        </div>
      </Card>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Card padding="md">
          <p className="text-xs text-[var(--text-muted)]">Average Score</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums sm:text-3xl">
            {attempts.length > 0 ? `${avgScore}%` : '—'}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[var(--text-muted)]">Answer Accuracy</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-accent)] tabular-nums sm:text-3xl">
            {totalQuestionsAnswered > 0 ? `${accuracy}%` : '—'}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[var(--text-muted)]">Exam Time</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-accent-cyan)] tabular-nums sm:text-3xl">
            {totalMinutesSpent}m
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[var(--text-muted)]">Lessons Done</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums sm:text-3xl">
            {completedLessonsCount}/{totalLessonsCount}
          </p>
        </Card>
      </div>

      {attempts.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" aria-hidden="true" />}
          title="No analytics data yet"
          description="Complete your first mock exam or 10-minute micro-quiz to unlock your score trend, subject mastery, and time-spent charts."
          action={
            onStartMicroQuiz ? (
              <Button onClick={() => onStartMicroQuiz(recommendedQuizTarget)}>
                Start diagnostic quiz
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {/* 3 Clean Charts with Plain-Language Takeaways */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card padding="lg">
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-[var(--text-accent)]" aria-hidden="true" />
                    <span>Score Trend</span>
                  </CardTitle>
                  <CardDescription>How your exam percentages changed over time</CardDescription>
                </div>
              </CardHeader>
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="score"
                      stroke="#06B6D4"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#10B981' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Takeaway:</strong> {trendTakeaway}
              </p>
            </Card>

            <Card padding="lg">
              <CardHeader>
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[var(--text-accent)]" aria-hidden="true" />
                    <span>Subject Mastery</span>
                  </CardTitle>
                  <CardDescription>Accuracy percentage by subject</CardDescription>
                </div>
              </CardHeader>
              <div className="mt-4 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                    <XAxis dataKey="subject" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                    <Tooltip />
                    <Bar dataKey="percent" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Takeaway:</strong> {subjectTakeaway}
              </p>
            </Card>
          </div>

          <Card padding="lg">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--text-accent-cyan)]" aria-hidden="true" />
                  <span>Time Spent</span>
                </CardTitle>
                <CardDescription>Minutes spent per completed mock exam or quiz</CardDescription>
              </div>
            </CardHeader>
            <div className="mt-4 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={timeData} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="m" />
                  <Tooltip />
                  <Bar dataKey="minutes" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-3 rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Takeaway:</strong> {timeTakeaway}
            </p>
          </Card>

          {/* Topic Breakdown List */}
          {topicData.length > 0 && (
            <Card padding="lg">
              <CardHeader>
                <div>
                  <CardTitle>Topic Breakdown</CardTitle>
                  <CardDescription>Lowest-scoring topics appear first for quick revision</CardDescription>
                </div>
              </CardHeader>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {topicData.map((item) => {
                  const subj = subjects.find((s) => s.id === item.subjectId);
                  return (
                    <div
                      key={`${item.subjectId}-${item.topic}`}
                      className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {item.topic}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {getSubjectTitle(subj, lang)}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                          {item.percent}%
                        </span>
                      </div>
                      <ProgressBar
                        value={item.percent}
                        size="sm"
                        tone={item.percent < 55 ? 'amber' : 'primary'}
                      />
                      {onStartMicroQuiz && (
                        <Button
                          variant="secondary"
                          size="sm"
                          fullWidth
                          onClick={() =>
                            onStartMicroQuiz({ subjectId: item.subjectId, topic: item.topic })
                          }
                        >
                          Practice topic
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      <p className="text-xs text-[var(--text-muted)]">
        Analytics summarize observed practice results only and do not predict university admission or official exam outcomes.
      </p>
    </div>
  );
}
