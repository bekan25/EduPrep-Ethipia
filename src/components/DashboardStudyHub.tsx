import {
  ArrowRight, Atom, BookOpen, BrainCircuit, Calculator, FlaskConical,
  Globe2, Landmark, Languages, Leaf, Microscope, Sparkles, GraduationCap,
} from 'lucide-react';
import type { Language, Lesson, LessonProgressEntry, Subject } from '../shared/types.ts';
import type { AppRoute } from '../shared/types.ts';

interface DashboardStudyHubProps {
  subjects: Subject[];
  lessons: Lesson[];
  lessonProgress: LessonProgressEntry[];
  lang: Language;
  onNavigate: (route: AppRoute) => void;
}

const subjectVisuals = [
  { match: /math/i, Icon: Calculator, tint: 'from-blue-500/20 to-cyan-400/10', accent: 'text-cyan-300', light: 'bg-blue-500/10' },
  { match: /physics/i, Icon: Atom, tint: 'from-violet-500/20 to-indigo-400/10', accent: 'text-violet-300', light: 'bg-violet-500/10' },
  { match: /chem/i, Icon: FlaskConical, tint: 'from-emerald-500/20 to-teal-400/10', accent: 'text-emerald-300', light: 'bg-emerald-500/10' },
  { match: /bio/i, Icon: Microscope, tint: 'from-lime-500/20 to-green-400/10', accent: 'text-lime-300', light: 'bg-lime-500/10' },
  { match: /english|language/i, Icon: Languages, tint: 'from-amber-500/20 to-orange-400/10', accent: 'text-amber-300', light: 'bg-amber-500/10' },
  { match: /history|civics/i, Icon: Landmark, tint: 'from-rose-500/20 to-pink-400/10', accent: 'text-rose-300', light: 'bg-rose-500/10' },
  { match: /geograph/i, Icon: Globe2, tint: 'from-sky-500/20 to-blue-400/10', accent: 'text-sky-300', light: 'bg-sky-500/10' },
  { match: /econom/i, Icon: Leaf, tint: 'from-teal-500/20 to-emerald-400/10', accent: 'text-teal-300', light: 'bg-teal-500/10' },
];

export function DashboardStudyHub({ subjects, lessons, lessonProgress, lang, onNavigate }: DashboardStudyHubProps) {
  const completed = new Set(lessonProgress.filter((item) => item.completed).map((item) => item.lessonId));
  const localizedName = (subject: Subject) =>
    lang === 'om' ? (subject.titleOm || subject.titleEn) : lang === 'am' ? (subject.titleAm || subject.titleEn) : subject.titleEn;
  const totalLessons = lessons.length;
  const completedLessons = lessons.filter((lesson) => completed.has(lesson.id)).length;

  return (
    <section className="space-y-5" aria-labelledby="learning-space-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.19em] text-[var(--text-accent)]">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> YOUR LEARNING SPACE
          </p>
          <h2 id="learning-space-title" className="mt-1 text-xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-2xl">Explore your subjects</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">A clear path from understanding concepts to exam confidence.</p>
        </div>
        <button type="button" onClick={() => onNavigate('learn')} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-secondary)] shadow-sm transition hover:border-cyan-400/50 hover:text-[var(--text-accent)]">
          View all subjects <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {subjects.map((subject, index) => {
          const visual = subjectVisuals.find((item) => item.match.test(subject.titleEn)) ?? subjectVisuals[index % subjectVisuals.length];
          const Icon = visual.Icon;
          const subjectLessons = lessons.filter((lesson) => lesson.subjectId === subject.id);
          const done = subjectLessons.filter((lesson) => completed.has(lesson.id)).length;
          const percent = subjectLessons.length ? Math.round((done / subjectLessons.length) * 100) : 0;
          return (
            <button key={subject.id} type="button" onClick={() => onNavigate('learn')} className="group relative min-h-[174px] overflow-hidden rounded-[1.25rem] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:border-cyan-400/45 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:p-5">
              <span className={`pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-gradient-to-br ${visual.tint} opacity-70 blur-2xl transition group-hover:opacity-100`} />
              <div className="relative flex items-start justify-between gap-3">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl border border-white/5 bg-gradient-to-br ${visual.tint} ${visual.accent}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-2.5 py-1 text-[10px] font-bold text-[var(--text-muted)]">{subjectLessons.length} lessons</span>
              </div>
              <div className="relative mt-4 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-extrabold tracking-tight text-[var(--text-primary)]">{localizedName(subject)}</h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{done} of {subjectLessons.length} lessons completed</p>
                </div>
                <span className="font-mono text-xs font-bold text-[var(--text-accent)] tabular-nums">{percent}%</span>
              </div>
              <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-[width] duration-500" style={{ width: `${percent}%` }} />
              </div>
              <span className="relative mt-3 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-accent)] opacity-80 transition group-hover:gap-2 group-hover:opacity-100">Open subject <ArrowRight className="h-3 w-3" /></span>
            </button>
          );
        })}
        {subjects.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-8 text-center">
            <GraduationCap className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
            <p className="mt-3 text-sm font-semibold text-[var(--text-primary)]">Your subjects are being prepared</p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">Verified curriculum subjects will appear here when available.</p>
          </div>
        )}
      </div>

      <div className="group relative isolate overflow-hidden rounded-[1.5rem] border border-blue-400/25 bg-[#0b1b46] p-5 shadow-[0_18px_45px_-25px_rgba(30,91,210,0.7)] sm:p-6">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_85%_10%,rgba(34,211,238,0.2),transparent_35%),radial-gradient(ellipse_at_10%_100%,rgba(99,102,241,0.25),transparent_45%)]" />
        <div className="pointer-events-none absolute -right-8 -top-12 -z-10 h-48 w-48 rounded-full border border-white/5" />
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-200/20 bg-cyan-300/10 text-cyan-200 shadow-inner">
              <BrainCircuit className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.17em] text-cyan-200"><Sparkles className="h-3.5 w-3.5" /> PERSONAL AI LEARNING PARTNER</span>
              <h3 className="mt-1 text-xl font-extrabold tracking-tight text-white sm:text-2xl">Learn smarter with AI Tutor</h3>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-blue-100/85">Get step-by-step explanations, ask follow-up questions, and practise in Afaan Oromoo, Amharic, or English.</p>
              <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-semibold text-blue-50/90">
                <span className="rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-1">Concept help</span>
                <span className="rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-1">Exam practice</span>
                <span className="rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-1">3 languages</span>
              </div>
            </div>
          </div>
          <button type="button" onClick={() => onNavigate('tutor')} className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-extrabold text-[#102b69] shadow-lg transition hover:-translate-y-0.5 hover:bg-cyan-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <Sparkles className="h-4 w-4" /> Ask AI Tutor <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <p className="sr-only">{completedLessons} of {totalLessons} lessons completed across all subjects.</p>
    </section>
  );
}
