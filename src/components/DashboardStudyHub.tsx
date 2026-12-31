import {
  ArrowRight, Atom, BookOpen, BrainCircuit, Calculator, FlaskConical,
  Globe2, Landmark, Languages, Leaf, Microscope, Sparkles,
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
  { match: /math/i, Icon: Calculator, tint: 'from-blue-500/20 to-cyan-400/10', accent: 'text-cyan-300' },
  { match: /physics/i, Icon: Atom, tint: 'from-violet-500/20 to-indigo-400/10', accent: 'text-violet-300' },
  { match: /chem/i, Icon: FlaskConical, tint: 'from-emerald-500/20 to-teal-400/10', accent: 'text-emerald-300' },
  { match: /bio/i, Icon: Microscope, tint: 'from-lime-500/20 to-green-400/10', accent: 'text-lime-300' },
  { match: /english|language/i, Icon: Languages, tint: 'from-amber-500/20 to-orange-400/10', accent: 'text-amber-300' },
  { match: /history|civics/i, Icon: Landmark, tint: 'from-rose-500/20 to-pink-400/10', accent: 'text-rose-300' },
  { match: /geograph/i, Icon: Globe2, tint: 'from-sky-500/20 to-blue-400/10', accent: 'text-sky-300' },
  { match: /econom/i, Icon: Leaf, tint: 'from-teal-500/20 to-emerald-400/10', accent: 'text-teal-300' },
];

export function DashboardStudyHub({ subjects, lessons, lessonProgress, lang, onNavigate }: DashboardStudyHubProps) {
  const completed = new Set(lessonProgress.filter((item) => item.completed).map((item) => item.lessonId));
  const localizedName = (subject: Subject) =>
    lang === 'om' ? (subject.titleOm || subject.titleEn) : lang === 'am' ? (subject.titleAm || subject.titleEn) : subject.titleEn;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-accent)]">Your learning space</p>
          <h2 className="mt-1 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">Explore your subjects</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">Choose a subject and continue building your confidence.</p>
        </div>
        <button type="button" onClick={() => onNavigate('learn')} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[var(--text-accent)] hover:underline">
          All subjects <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {subjects.slice(0, 6).map((subject, index) => {
          const visual = subjectVisuals.find((item) => item.match.test(subject.titleEn)) ?? subjectVisuals[index % subjectVisuals.length];
          const Icon = visual.Icon;
          const subjectLessons = lessons.filter((lesson) => lesson.subjectId === subject.id);
          const done = subjectLessons.filter((lesson) => completed.has(lesson.id)).length;
          const percent = subjectLessons.length ? Math.round((done / subjectLessons.length) * 100) : 0;
          return (
            <button key={subject.id} type="button" onClick={() => onNavigate('learn')} className="group min-h-[158px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-cyan-400/50 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">
              <div className="flex items-start justify-between gap-3">
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${visual.tint} ${visual.accent}`}>
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-muted)]">{subjectLessons.length} lessons</span>
              </div>
              <h3 className="mt-4 font-bold text-[var(--text-primary)]">{localizedName(subject)}</h3>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>{done} of {subjectLessons.length} completed</span><span className="font-mono">{percent}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface-muted)]">
                <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400" style={{ width: `${percent}%` }} />
              </div>
            </button>
          );
        })}
      </div>

      <button type="button" onClick={() => onNavigate('tutor')} className="group relative w-full overflow-hidden rounded-2xl border border-blue-400/25 bg-gradient-to-r from-[#102b69] via-[#183b86] to-[#312b79] p-5 text-left shadow-lg transition hover:shadow-xl sm:p-6">
        <div className="pointer-events-none absolute -right-8 -top-12 h-44 w-44 rounded-full bg-cyan-300/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 sm:gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-cyan-200"><BrainCircuit className="h-6 w-6" aria-hidden="true" /></span>
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-200"><Sparkles className="h-3.5 w-3.5" /> Your personal AI learning partner</span>
              <h3 className="mt-1 text-xl font-bold text-white sm:text-2xl">Meet your AI Tutor</h3>
              <p className="mt-1 max-w-xl text-sm text-blue-100">Get step-by-step explanations, practice questions, and study support in Afaan Oromoo, Amharic, or English.</p>
            </div>
          </div>
          <span className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-blue-900 transition group-hover:bg-cyan-100">Ask AI Tutor <ArrowRight className="h-4 w-4" /></span>
        </div>
      </button>
    </section>
  );
}
