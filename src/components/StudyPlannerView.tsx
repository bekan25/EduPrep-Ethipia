import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Circle, Plus, Trash2 } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { getSubjectTitle } from '../shared/curriculum.ts';
import type { Language, StudyPlanItem, Subject, UserProfile } from '../shared/types.ts';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  FormField,
  Input,
  SectionHeader,
  Select,
  Tabs,
} from './ui/index.ts';

interface StudyPlannerViewProps {
  profile: UserProfile;
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  plans: StudyPlanItem[];
  onCreatePlan: (item: Omit<StudyPlanItem, 'id' | 'userId'>) => Promise<void>;
  onTogglePlan: (id: string, completed: boolean) => Promise<void>;
  onDeletePlan: (id: string) => Promise<void>;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getCurrentWeekDates(): { iso: string; day: string; dateNum: number; isToday: boolean }[] {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const jsDay = now.getDay(); // 0 = Sun
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);
  return WEEKDAYS.map((day, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const iso = d.toISOString().slice(0, 10);
    return { iso, day, dateNum: d.getDate(), isToday: iso === todayIso };
  });
}

export function StudyPlannerView({
  profile,
  lang,
  t,
  subjects,
  plans,
  onCreatePlan,
  onTogglePlan,
  onDeletePlan,
}: StudyPlannerViewProps) {
  const weekDays = useMemo(() => getCurrentWeekDates(), []);
  const [viewMode, setViewMode] = useState<'week' | 'list'>('week');
  const [subjectId, setSubjectId] = useState('math');
  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const daysUntilExam = (() => {
    const raw = profile.targetExamDate || '2027-06-15';
    const diff = new Date(raw).getTime() - Date.now();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  })();

  const totalScheduledMinutes = plans
    .filter((p) => !p.completed)
    .reduce((sum, p) => sum + p.durationMinutes, 0);

  const visiblePlans = plans.filter((p) => {
    if (filter === 'active') return !p.completed;
    if (filter === 'done') return p.completed;
    return true;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onCreatePlan({
        subjectId,
        title: title.trim(),
        notes: '',
        targetDate,
        durationMinutes: Math.max(5, Math.min(600, Number(durationMinutes) || 45)),
        priority,
        completed: false,
      });
      setTitle('');
    } catch {
      setErrorMsg('Could not save this study session. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (id: string, completed: boolean) => {
    setErrorMsg(null);
    try {
      await onTogglePlan(id, completed);
    } catch {
      setErrorMsg('Could not update session status. Please try again.');
    }
  };

  const handleDelete = async (id: string) => {
    setErrorMsg(null);
    try {
      await onDeletePlan(id);
    } catch {
      setErrorMsg('Could not delete this session. Please try again.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={t.planner.title}
        subtitle={t.planner.subtitle}
        action={
          <div className="flex items-center gap-5 text-right">
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                {t.planner.countdownLabel}
              </p>
              <p className="font-mono text-lg font-bold text-[var(--text-accent)] tabular-nums">
                {daysUntilExam} {t.planner.daysLeft}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                {t.planner.goalHours}
              </p>
              <p className="font-mono text-lg font-bold text-[var(--text-primary)] tabular-nums">
                {profile.studyGoalHoursPerWeek ?? 12}h/wk
              </p>
            </div>
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Add Session Form */}
        <Card padding="lg" className="lg:col-span-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t.planner.addSession}
            </h2>

            <FormField label={t.planner.sessionTitle} htmlFor="plan-title">
              <Input
                id="plan-title"
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Derivatives practice set"
              />
            </FormField>

            <FormField label="Subject" htmlFor="plan-subject">
              <Select
                id="plan-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {getSubjectTitle(s, lang)}
                  </option>
                ))}
              </Select>
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Date" htmlFor="plan-date">
                <Input
                  id="plan-date"
                  type="date"
                  required
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </FormField>
              <FormField label={t.planner.minutes} htmlFor="plan-mins">
                <Input
                  id="plan-mins"
                  type="number"
                  min={5}
                  max={600}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="tabular-nums"
                />
              </FormField>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                {t.planner.priority}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['low', 'medium', 'high'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={priority === p}
                    onClick={() => setPriority(p)}
                    className={`min-h-[40px] rounded-[var(--radius-md)] text-xs font-semibold capitalize transition-colors ${
                      priority === p ? 'pill-glow-active' : 'btn-neu-secondary'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <Button
              type="submit"
              fullWidth
              loading={saving}
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            >
              {t.planner.addSession}
            </Button>

            {errorMsg && <ErrorBanner message={errorMsg} />}
          </form>
        </Card>

        {/* Weekly View & List View */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs<'week' | 'list'>
              ariaLabel="Planner layout"
              value={viewMode}
              onChange={setViewMode}
              items={[
                { id: 'week', label: 'Weekly view' },
                { id: 'list', label: 'All tasks' },
              ]}
            />
            <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
              {totalScheduledMinutes} min left
            </span>
          </div>

          {viewMode === 'week' ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {weekDays.map((wd) => {
                const dayPlans = plans.filter((p) => p.targetDate === wd.iso);
                return (
                  <Card
                    key={wd.iso}
                    padding="md"
                    className={wd.isToday ? 'border-[var(--color-brand-emerald)]' : ''}
                  >
                    <CardHeader className="mb-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums ${
                            wd.isToday
                              ? 'pill-glow-active'
                              : 'bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                          }`}
                        >
                          {wd.dateNum}
                        </span>
                        <div>
                          <CardTitle className="text-sm">{wd.day}</CardTitle>
                          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {wd.iso}
                            {wd.isToday ? ' · Today' : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTargetDate(wd.iso)}
                        className="text-xs font-semibold text-[var(--text-accent)] hover:underline"
                      >
                        + Add
                      </button>
                    </CardHeader>

                    {dayPlans.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">No tasks scheduled</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {dayPlans.map((plan) => {
                          const subj = subjects.find((s) => s.id === plan.subjectId);
                          return (
                            <li
                              key={plan.id}
                              className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--bg-surface-muted)] px-2.5 py-2"
                            >
                              <button
                                type="button"
                                onClick={() => void handleToggle(plan.id, !plan.completed)}
                                className="flex min-h-[36px] flex-1 items-center gap-2 text-left"
                              >
                                {plan.completed ? (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--text-accent)]" aria-hidden="true" />
                                ) : (
                                  <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                                )}
                                <span className="min-w-0">
                                  <span
                                    className={`block truncate text-xs font-medium ${
                                      plan.completed
                                        ? 'line-through text-[var(--text-muted)]'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {plan.title}
                                  </span>
                                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                    {getSubjectTitle(subj, lang)} · {plan.durationMinutes}m
                                  </span>
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${plan.title}`}
                                onClick={() => void handleDelete(plan.id)}
                                className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <Tabs<'all' | 'active' | 'done'>
                ariaLabel="Filter study tasks"
                value={filter}
                onChange={setFilter}
                items={[
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'done', label: 'Completed' },
                ]}
              />

              {visiblePlans.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-6 w-6" aria-hidden="true" />}
                  title="No tasks here"
                  description={t.dashboard.noTasks}
                />
              ) : (
                <Card padding="none" className="divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {visiblePlans.map((plan) => {
                    const subj = subjects.find((s) => s.id === plan.subjectId);
                    return (
                      <div
                        key={plan.id}
                        className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--bg-surface-muted)] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggle(plan.id, !plan.completed)}
                          className="flex min-h-[44px] flex-1 items-center gap-3 text-left"
                        >
                          {plan.completed ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--text-accent)]" aria-hidden="true" />
                          ) : (
                            <Circle className="h-5 w-5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                          )}
                          <div className="min-w-0">
                            <p
                              className={`truncate text-sm font-medium ${
                                plan.completed
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {plan.title}
                            </p>
                            <p className="text-xs text-[var(--text-muted)] tabular-nums">
                              {getSubjectTitle(subj, lang)} · {plan.targetDate} ·{' '}
                              {plan.durationMinutes} min ·{' '}
                              <span className="capitalize">{plan.priority}</span>
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${plan.title}`}
                          onClick={() => void handleDelete(plan.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-text)]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
