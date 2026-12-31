import { useState } from 'react';
import {
  ArrowRight,
  Atom,
  BookOpen,
  BookOpenText,
  Brain,
  Calculator,
  CheckCircle2,
  Clock,
  Dna,
  FlaskConical,
  Globe,
  Globe2,
  Landmark,
  Menu,
  Monitor,
  Moon,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { CORE_SUBJECTS, getSubjectTitle } from '../shared/curriculum.ts';
import type { Language } from '../shared/types.ts';
import { BrandMark } from './BrandMark.tsx';
import { LanguageSelector } from './LanguageSelector.tsx';
import { PWAInstallButton } from './PWAControls.tsx';

interface LandingPageProps {
  lang: Language;
  setLang: (lang: Language) => void;
  t: TranslationStrings;
  darkMode: boolean;
  onToggleTheme: () => void;
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
}

const DEMO_QUESTION: Record<Language, { title: string; prompt: string; options: string[] }> = {
  en: {
    title: 'Mathematics mock',
    prompt: 'If 2x + 6 = 14, what is x?',
    options: ['2', '4', '6', '10'],
  },
  om: {
    title: 'Qormaata Herregaa',
    prompt: 'Yoo 2x + 6 = 14 ta’e, gatiin x meeqa?',
    options: ['2', '4', '6', '10'],
  },
  am: {
    title: 'የሂሳብ ሞክ ፈተና',
    prompt: '2x + 6 = 14 ከሆነ፣ የx ዋጋ ስንት ነው?',
    options: ['2', '4', '6', '10'],
  },
};

const SUBJECT_ICONS: Record<string, typeof Calculator> = {
  math: Calculator,
  physics: Atom,
  chemistry: FlaskConical,
  biology: Dna,
  english: BookOpenText,
  aptitude: Brain,
  history: Landmark,
  geography: Globe2,
  economics: TrendingUp,
};

export function LandingPage({
  lang,
  setLang,
  t,
  darkMode,
  onToggleTheme,
  onSignIn,
  signingIn,
  authError,
}: LandingPageProps) {
  const [demoLang, setDemoLang] = useState<Language>(lang);
  const [demoSelected, setDemoSelected] = useState<string>('4');
  const [demoMarked, setDemoMarked] = useState<boolean>(false);
  const [streamFilter, setStreamFilter] = useState<'all' | 'natural' | 'social'>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const demo = DEMO_QUESTION[demoLang];
  const visibleSubjects = CORE_SUBJECTS.filter((s) =>
    streamFilter === 'all' ? true : s.stream === streamFilter || s.stream === 'common',
  );

  const navLinks = [
    { href: '#features', label: t.nav.features },
    { href: '#cbt-preview', label: t.nav.examEngine },
    { href: '#subjects', label: t.nav.subjects },
    { href: '#languages', label: t.nav.languages },
  ];

  return (
    <div className="eduprep-canvas min-h-screen text-slate-900 dark:text-[#F8FAFC]">
      {/* Ambient fixed-layer mesh glows so glass panels catch emerald & cyan light */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 left-[-8%] h-[520px] w-[520px] rounded-full bg-[#10B981]/[0.08] blur-[120px] dark:bg-[#10B981]/[0.12]" />
        <div className="absolute top-[8%] right-[-6%] h-[460px] w-[460px] rounded-full bg-[#06B6D4]/[0.07] blur-[120px] dark:bg-[#06B6D4]/[0.10]" />
        <div className="absolute top-[52%] left-[32%] h-[480px] w-[480px] rounded-full bg-[#10B981]/[0.05] blur-[140px] dark:bg-[#10B981]/[0.08]" />
      </div>

      {/* Sticky 3-Zone Glass Navbar */}
      <header className="glass-nav sticky top-0 z-40 border-b border-white/10 bg-[#08152E]/95 shadow-[0_8px_30px_rgba(2,8,23,0.18)] backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-950 dark:text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <BrandMark className="h-8 w-8 shrink-0" />
            <span>{t.brand}</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-[#94A3B8]"
          >
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="relative py-1 hover:text-slate-950 dark:hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:origin-left after:scale-x-0 after:rounded-full after:bg-gradient-to-r after:from-[#10B981] after:to-[#06B6D4] after:transition-transform after:duration-200 hover:after:scale-x-100"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="btn-neu-primary hidden sm:inline-flex min-h-[38px] items-center rounded-xl px-4 py-2 text-xs disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {signingIn ? t.auth.signingIn : t.auth.signIn}
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="btn-neu-secondary inline-flex h-10 w-10 items-center justify-center rounded-xl md:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Clean Responsive Glass Mobile Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-4 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-200/60 dark:text-[#F8FAFC] dark:hover:bg-white/[0.06] transition-colors"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignIn();
                }}
                disabled={signingIn}
                className="btn-neu-primary mt-2 min-h-[44px] w-full rounded-xl px-4 py-2.5 text-sm disabled:opacity-60"
              >
                {signingIn ? t.auth.signingIn : t.auth.signIn}
              </button>
            </nav>
          </div>
        )}
      </header>

      <main id="top" className="relative z-10">
        {/* Hero Section */}
        <section className="relative overflow-hidden">
          <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-7 sm:px-6 lg:px-8 lg:pb-20 lg:pt-10">
            {/* Frosted Language & Utility Bar */}
            <div className="animate-fade-up mb-9 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-4 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-3">
                <LanguageSelector
                  value={lang}
                  onChange={(code) => {
                    setLang(code);
                    setDemoLang(code);
                  }}
                />
                <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
                  Afaan Oromoo · Afaan Amaaraa · English
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <PWAInstallButton label={t.common.installApp} />
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={darkMode ? t.common.lightMode : t.common.darkMode}
                  className="btn-neu-secondary inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
                >
                  {darkMode ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  )}
                  <span>{darkMode ? t.common.lightMode : t.common.darkMode}</span>
                </button>
              </div>
            </div>

            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              <div className="animate-fade-up delay-75 flex flex-col justify-center lg:col-span-6 lg:py-8">
                <p className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#0D7A5F] dark:text-[#6EE7B7]">
                  {t.tagline}
                </p>
                <h1 className="mt-5 max-w-[13ch] text-[2.65rem] font-extrabold leading-[1.04] tracking-[-0.055em] text-slate-950 dark:text-white sm:text-6xl lg:text-[4.15rem]">
                  {t.landing.heroTitle}
                </h1>
                <p className="mt-6 max-w-[36rem] text-base leading-8 text-slate-600 dark:text-slate-300 sm:text-lg">
                  {t.landing.heroSubtitle}
                </p>

                <div className="mt-9 flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={signingIn}
                    className="btn-neu-primary inline-flex min-h-[54px] items-center gap-2.5 rounded-2xl px-7 py-3.5 text-sm font-bold shadow-[0_14px_35px_rgba(16,185,129,0.22)] transition duration-200 hover:-translate-y-0.5 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <span>{signingIn ? t.auth.signingIn : t.landing.primaryCta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <a
                    href="#subjects"
                    className="btn-neu-secondary inline-flex min-h-[54px] items-center rounded-2xl border-white/15 bg-white/5 px-7 py-3.5 text-sm font-semibold backdrop-blur whitespace-nowrap shrink-0"
                  >
                    {t.landing.secondaryCta}
                  </a>
                </div>

                {authError && (
                  <p role="alert" className="mt-4 text-sm font-medium text-rose-600 dark:text-rose-400">
                    {authError}
                  </p>
                )}

                <p className="mt-6 text-xs text-slate-500 dark:text-[#94A3B8]">
                  {t.landing.disclaimer}
                </p>
              </div>

              {/* Glassmorphic Bezel Hero Frame with Ambient Emerald-Teal Halo Glow */}
              <div className="animate-fade-up delay-150 relative lg:col-span-6 lg:pl-2">
                <div className="relative rounded-[32px] border border-white/15 bg-gradient-to-br from-white/20 via-white/[0.06] to-emerald-300/10 p-2.5 shadow-[0_30px_90px_rgba(2,8,23,0.35)] ring-1 ring-white/10">
                  <div className="relative aspect-[1.12/1] min-h-[310px] overflow-hidden rounded-[24px] bg-slate-200 dark:bg-[#0B1224] sm:aspect-[1.2/1]">
                    <img
                      src="/src/assets/images/hero_ethiopia_students_1798728250428.jpg"
                      alt="Ethiopian Grade 12 students studying together on laptops in a modern sunlit library"
                      loading="eager"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.035]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060B19]/75 via-[#060B19]/15 to-transparent" />
                    {/* Solid Readable Caption Badge */}
                    <div className="absolute inset-x-3.5 bottom-3.5 rounded-2xl border border-white/15 bg-[#0B1120]/90 px-4 py-3 shadow-[var(--shadow-md)]">
                      <p className="text-xs sm:text-sm font-medium text-[#F8FAFC]">
                        Natural &amp; Social Science preparation · Nationwide digital access
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width Glassmorphic 4-Column Metric Strip */}
            <div className="animate-fade-up delay-225 mt-14 grid grid-cols-2 gap-6 rounded-[28px] border border-white/10 bg-white/[0.045] px-7 py-7 shadow-[0_18px_50px_rgba(2,8,23,0.12)] backdrop-blur-xl md:grid-cols-4">
              <div>
                <p className="text-2xl font-bold tracking-tight text-slate-950 dark:text-[#F8FAFC] tabular-nums">
                  9
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-[#94A3B8]">
                  {t.landing.metricSubjects}
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight text-[#059669] dark:text-[#34D399] tabular-nums">
                  3
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-[#94A3B8]">
                  {t.landing.metricLanguages}
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight text-slate-950 dark:text-[#F8FAFC]">
                  CBT
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-[#94A3B8]">
                  {t.landing.metricModes}
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight text-[#0891B2] dark:text-[#22D3EE]">
                  PWA
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-[#94A3B8]">
                  {t.landing.metricOffline}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Core Platform Features */}
        <section id="features" className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-[-0.025em] text-slate-950 dark:text-[#F8FAFC] sm:text-3xl">
              {t.landing.sectionFeaturesTitle}
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-[#94A3B8]">
              {t.landing.sectionFeaturesDesc}
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: BookOpen,
                title: '01. Structured LMS & Question Bank',
                body: 'Browse chapters, key formulas, revision notes, and searchable practice questions with instant explanations and bookmarking.',
                accent: 'text-[#10B981]',
              },
              {
                icon: Monitor,
                title: '02. Server-Timed CBT Engine',
                body: 'Timed mock exams with automatic answer saving, review flags, confirmation before submission, and accurate server-graded results.',
                accent: 'text-[#06B6D4]',
              },
              {
                icon: Globe,
                title: '03. Multilingual AI Tutor & Analytics',
                body: 'Step-by-step explanations in Afaan Oromoo, Amharic, or English paired with topic-level analytics and a smart study planner.',
                accent: 'text-[#10B981]',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="glass-panel glass-panel-hover rounded-3xl p-7"
                >
                  <div className="neu-icon-socket inline-flex h-11 w-11 items-center justify-center rounded-2xl">
                    <Icon className={`h-5 w-5 ${feat.accent}`} aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 text-base font-semibold text-slate-950 dark:text-[#F8FAFC]">
                    {feat.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                    {feat.body}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Interactive CBT Examination Preview */}
        <section
          id="cbt-preview"
          className="relative border-y border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] py-16"
        >
          <div className="relative mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-[#0D7A5F] dark:text-[#34D399]">
                Computer-Based Testing
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-slate-950 dark:text-[#F8FAFC] sm:text-3xl">
                {t.landing.sectionCbtTitle}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                {t.landing.sectionCbtDesc}
              </p>
              <div className="glass-panel mt-6 overflow-hidden rounded-[24px] p-2">
                <div className="overflow-hidden rounded-[18px] bg-slate-200 dark:bg-[#0B1224]">
                  <img
                    src="/src/assets/images/cbt_focus_banner_1798728251661.jpg"
                    alt="Calm modern study desk prepared for focused computer-based examination practice"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="aspect-video w-full object-cover"
                  />
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-500 dark:text-[#94A3B8]">
                {t.exam.languageDisabledHint}
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="glass-panel mx-auto max-w-md rounded-3xl p-6 sm:p-7">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-base font-bold text-slate-950 dark:text-[#F8FAFC]">
                    {demo.title}
                  </h3>
                  <span className="countdown-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold tabular-nums">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>42:15</span>
                  </span>
                </div>

                <div className="mt-4">
                  <LanguageSelector
                    value={demoLang}
                    onChange={setDemoLang}
                    allowedLanguages={['om', 'am', 'en']}
                  />
                </div>

                <div className="mt-4 flex items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                  <span>Question 3 of 10 (sample)</span>
                  <span aria-hidden="true">·</span>
                  <span>2 answered</span>
                </div>
                <div className="neu-well mt-2 h-2 w-full overflow-hidden rounded-full p-[1px]">
                  <div className="h-full w-3/10 rounded-full bg-gradient-to-r from-[#10B981] to-[#06B6D4] shadow-[0_0_12px_rgba(16,185,129,0.55)]" />
                </div>

                <p className="mt-5 text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">
                  {demo.prompt}
                </p>

                <div className="mt-4 space-y-2.5">
                  {demo.options.map((opt, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    const selected = demoSelected === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDemoSelected(opt)}
                        className={`flex min-h-[46px] w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-sm transition-all duration-200 active:scale-[0.985] ${
                          selected
                            ? 'cbt-option-selected font-semibold text-emerald-950 dark:text-[#F8FAFC]'
                            : 'btn-neu-secondary'
                        }`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-lg font-mono text-xs font-bold ${
                            selected
                              ? 'pill-glow-active'
                              : 'neu-well text-[#059669] dark:text-[#34D399]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-center justify-between text-xs">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={demoMarked}
                      onChange={(e) => setDemoMarked(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-400/50 text-[#10B981] accent-[#10B981]"
                    />
                    <span>{t.exam.markForReview}</span>
                  </label>
                  <span className="font-semibold text-[#059669] dark:text-[#34D399]">
                    {t.common.saved}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                    <div
                      key={num}
                      className={`flex h-8 items-center justify-center rounded-xl text-xs font-semibold tabular-nums transition-all ${
                        num === 3
                          ? 'pill-glow-active'
                          : num <= 2
                            ? 'border border-[#10B981]/35 bg-[#10B981]/12 text-[#059669] dark:bg-[#10B981]/18 dark:text-[#34D399]'
                            : 'neu-well text-slate-600 dark:text-[#94A3B8]'
                      }`}
                    >
                      {num}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onSignIn}
                  className="btn-neu-primary mt-5 min-h-[46px] w-full rounded-2xl py-2.5 text-sm"
                >
                  {t.exam.startExam}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Natural & Social Science Subject Exploration Cards */}
        <section id="subjects" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-[-0.025em] text-slate-950 dark:text-[#F8FAFC] sm:text-3xl">
                {t.landing.sectionSubjectsTitle}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                {t.landing.sectionSubjectsDesc}
              </p>
            </div>
            <div
              role="group"
              aria-label="Filter academic pathway"
              className="neu-well inline-flex items-center gap-1 rounded-2xl p-1"
            >
              {(['all', 'natural', 'social'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStreamFilter(key)}
                  aria-pressed={streamFilter === key}
                  className={`min-h-[34px] rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 active:scale-[0.97] ${
                    streamFilter === key
                      ? 'pill-glow-active'
                      : 'text-slate-600 hover:text-slate-950 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  {key === 'all' ? t.common.all : key === 'natural' ? 'Natural Science' : 'Social Science'}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSubjects.map((subj) => {
              const Icon = SUBJECT_ICONS[subj.id] || BookOpen;
              
              return (
                <button
                  key={subj.id}
                  type="button"
                  onClick={onSignIn}
                  className="glass-panel glass-panel-hover group flex flex-col justify-between rounded-3xl p-6 text-left"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="neu-icon-socket inline-flex h-11 w-11 items-center justify-center rounded-2xl text-[#059669] dark:text-[#34D399] transition-colors group-hover:text-[#06B6D4]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span className="font-mono text-xs text-slate-500 dark:text-[#94A3B8] tabular-nums">
                        {subj.chaptersCount} chapters
                      </span>
                    </div>

                    <h3 className="mt-5 text-lg font-semibold text-slate-950 dark:text-[#F8FAFC]">
                      {getSubjectTitle(subj, lang)}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                      {lang === 'om' && subj.descriptionOm
                        ? subj.descriptionOm
                        : lang === 'am' && subj.descriptionAm
                          ? subj.descriptionAm
                          : subj.descriptionEn}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-slate-200/75 pt-4 dark:border-white/10">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#94A3B8]">
                      <span className="capitalize">
                        {subj.stream === 'common' ? 'Both streams' : `${subj.stream} science`}
                      </span>
                      <span className="font-semibold text-[#059669] dark:text-[#22D3EE] inline-flex items-center gap-1 tabular-nums">
                        <span>Explore · {pct}%</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="neu-well mt-2.5 h-2 w-full overflow-hidden rounded-full p-[1px]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#06B6D4] shadow-[0_0_10px_rgba(16,185,129,0.45)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Languages Section */}
        <section id="languages" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="glass-panel rounded-3xl p-8">
            <div className="grid gap-8 md:grid-cols-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#10B981]">OM</p>
                <h3 className="mt-1 text-lg font-bold text-slate-950 dark:text-[#F8FAFC]">
                  Afaan Oromoo
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                  Barnoota, qormaata fakkeessaa fi gargaarsa AI Afaan Oromootiin qindaa’e.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-semibold text-[#06B6D4]">AM</p>
                <h3 className="mt-1 text-lg font-bold text-slate-950 dark:text-[#F8FAFC]">
                  Afaan Amaaraa · አማርኛ
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                  የትምህርት ይዘቶች፣ ሞክ ፈተናዎች እና የAI አስተማሪ በተፈጥሮ አማርኛ።
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-semibold text-[#10B981]">EN</p>
                <h3 className="mt-1 text-lg font-bold text-slate-950 dark:text-[#F8FAFC]">
                  English
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-[#94A3B8]">
                  Full international academic curriculum terminology, formulas, and explanations.
                </p>
              </div>
            </div>
            <div className="mt-6 flex items-center gap-2.5 border-t border-slate-200/75 pt-5 text-xs text-slate-600 dark:border-white/10 dark:text-[#94A3B8]">
              <CheckCircle2 className="h-4 w-4 text-[#10B981] shrink-0" aria-hidden="true" />
              <span>
                Every multilingual item uses a shared content identifier and clearly indicates when an approved translation is unavailable.
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8 dark:text-[#94A3B8]">
          <div className="inline-flex items-center gap-2">
            <BrandMark className="h-6 w-6 shrink-0" />
            <p>{t.landing.footerNote}</p>
          </div>
          <p>© {new Date().getFullYear()} EduPrep Ethiopia</p>
        </div>
      </footer>
    </div>
  );
}
