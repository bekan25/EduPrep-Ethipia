import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Eye,
  EyeOff,
  MessageSquare,
  RotateCcw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { getLocalizedField, getSubjectTitle } from '../shared/curriculum.ts';
import type { BookmarkItem, Difficulty, Language, QuestionItem, Subject } from '../shared/types.ts';
import type { QuestionAnswer } from '../lib/questionBankApi.ts';
import { AITutorDrawer, type TutorDrawerQuestion } from './AITutorDrawer.tsx';
import { LanguageSelector } from './LanguageSelector.tsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  SectionHeader,
  Select,
} from './ui/index.ts';

interface QuestionBankViewProps {
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  questions: QuestionItem[];
  onRevealAnswer: (questionId: string) => Promise<QuestionAnswer>;
  bookmarks: BookmarkItem[];
  onToggleBookmark: (q: QuestionItem) => Promise<void>;
  onAskTutor: (prompt: string, context: string, subject: string) => void;
}

export function QuestionBankView({
  lang,
  t,
  subjects,
  questions,
  onRevealAnswer,
  bookmarks,
  onToggleBookmark,
  onAskTutor,
}: QuestionBankViewProps) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | Difficulty>('all');
  const [savedOnly, setSavedOnly] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, QuestionAnswer>>({});
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [perItemLang, setPerItemLang] = useState<Record<string, Language>>({});
  const [drawerQuestion, setDrawerQuestion] = useState<TutorDrawerQuestion | null>(null);

  const bookmarkedIds = useMemo(
    () =>
      new Set(
        bookmarks.filter((b) => b.targetType === 'question').map((b) => b.targetId),
      ),
    [bookmarks],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (savedOnly && !bookmarkedIds.has(q.id)) return false;
      if (!term) return true;
      return (
        q.promptEn.toLowerCase().includes(term) ||
        q.topic.toLowerCase().includes(term) ||
        q.chapter.toLowerCase().includes(term) ||
        q.sharedContentId.toLowerCase().includes(term)
      );
    });
  }, [questions, search, subjectFilter, difficultyFilter, savedOnly, bookmarkedIds]);

  const toggleReveal = async (id: string) => {
    if (revealedIds.has(id)) {
      setRevealedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      return;
    }
    try {
      const answer = await onRevealAnswer(id);
      setRevealedAnswers((prev) => ({ ...prev, [id]: answer }));
      setRevealedIds((prev) => new Set(prev).add(id));
    } catch (error) {
      console.error('Could not reveal question answer:', error);
    }
  };

  const handleSelectOption = async (q: QuestionItem, opt: string) => {
    setSelectedAnswers((prev) => ({ ...prev, [q.id]: opt }));
    if (!revealedAnswers[q.id]) {
      try {
        const answer = await onRevealAnswer(q.id);
        setRevealedAnswers((prev) => ({ ...prev, [q.id]: answer }));
        setRevealedIds((prev) => new Set(prev).add(q.id));
      } catch (error) {
        console.error('Could not check selected answer:', error);
      }
    } else {
      setRevealedIds((prev) => new Set(prev).add(q.id));
    }
  };

  const resetQuestion = (id: string) => {
    setSelectedAnswers((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setRevealedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setRevealedAnswers((prev) => { const next = { ...prev }; delete next[id]; return next; });
  };

  const clearFilters = () => {
    setSearch('');
    setSubjectFilter('all');
    setDifficultyFilter('all');
    setSavedOnly(false);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={t.nav.questions}
        subtitle="Tap an option to test yourself with instant feedback, or filter by subject, difficulty, and saved items."
      />

      {/* Filter toolbar */}
      <Card padding="sm" variant="muted">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t.common.search} questions, topics, or ID...`}
              className="pl-10"
              aria-label="Search questions"
            />
          </div>

          <Select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full sm:w-auto sm:min-w-[170px]"
          >
            <option value="all">{t.common.all} Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {getSubjectTitle(s, lang)}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by difficulty"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as 'all' | Difficulty)}
            className="w-full sm:w-auto sm:min-w-[140px]"
          >
            <option value="all">{t.common.all} Levels</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>

          <button
            type="button"
            onClick={() => setSavedOnly((v) => !v)}
            aria-pressed={savedOnly}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--radius-md)] px-4 text-xs font-semibold transition-colors ${
              savedOnly ? 'pill-glow-active' : 'btn-neu-secondary'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Saved ({bookmarkedIds.size})</span>
          </button>
        </div>
      </Card>

      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span className="tabular-nums">
          Showing {filtered.length} of {questions.length} questions
        </span>
        {(search || subjectFilter !== 'all' || difficultyFilter !== 'all' || savedOnly) && (
          <button
            type="button"
            onClick={clearFilters}
            className="font-semibold text-[var(--text-accent)] hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-6 w-6" aria-hidden="true" />}
          title={t.common.noResults}
          description="Try clearing your filters or searching a different Grade 12 topic."
          action={
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((q) => {
            const activeLang = perItemLang[q.id] || (q.approvedLanguages.includes(lang) ? lang : 'en');
            const promptLoc = getLocalizedField(
              activeLang,
              q.promptEn,
              q.promptOm,
              q.promptAm,
              q.approvedLanguages,
            );
            const expLoc = getLocalizedField(
              activeLang,
              revealedAnswers[q.id]?.explanationEn || '',
              revealedAnswers[q.id]?.explanationOm,
              revealedAnswers[q.id]?.explanationAm,
              q.approvedLanguages,
            );
            const options =
              activeLang === 'om' && q.optionsOm?.length
                ? q.optionsOm
                : activeLang === 'am' && q.optionsAm?.length
                  ? q.optionsAm
                  : q.optionsEn || [];
            const subj = subjects.find((s) => s.id === q.subjectId);
            const isSaved = bookmarkedIds.has(q.id);
            const isRevealed = revealedIds.has(q.id);
            const picked = selectedAnswers[q.id] ?? null;
            const enOptions = q.optionsEn || [];
            const pickedIndex = picked ? options.indexOf(picked) : -1;
            const canonicalPicked =
              pickedIndex >= 0 && enOptions[pickedIndex] ? enOptions[pickedIndex] : picked;
            const isPickedCorrect =
              Boolean(canonicalPicked) &&
              (canonicalPicked === revealedAnswers[q.id]?.correctAnswer || picked === revealedAnswers[q.id]?.correctAnswer);

            return (
              <Card key={q.id} padding="lg">
                {/* Meta header */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span className="rounded-md bg-[var(--bg-surface-muted)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                      {q.sharedContentId}
                    </span>
                    <span className="font-medium text-[var(--text-secondary)]">
                      {getSubjectTitle(subj, lang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{q.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{q.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span className={true ? 'text-[var(--text-accent)] font-medium' : ''}>
                      {t.common.verified}
                    </span>
                  </div>

                  <LanguageSelector
                    value={activeLang}
                    onChange={(code) => setPerItemLang((prev) => ({ ...prev, [q.id]: code }))}
                    allowedLanguages={q.approvedLanguages}
                    disabledTitle={t.common.translationUnavailable}
                  />
                </div>

                {/* Question prompt */}
                <p className="mt-4 text-base font-medium leading-relaxed text-[var(--text-primary)] sm:text-[17px]">
                  {promptLoc.text}
                </p>

                {/* Interactive options (min 48px touch target) */}
                {options.length > 0 && (
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    {options.map((opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const canonicalOpt = enOptions[idx] ?? opt;
                      const isCorrectOpt = canonicalOpt === revealedAnswers[q.id]?.correctAnswer || opt === revealedAnswers[q.id]?.correctAnswer;
                      const isSelectedOpt = picked === opt;

                      let stateClasses =
                        'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)]';

                      if (isRevealed) {
                        if (isCorrectOpt) {
                          stateClasses =
                            'border-emerald-500 bg-[var(--success-bg)] text-[var(--text-primary)] font-semibold';
                        } else if (isSelectedOpt && !isCorrectOpt) {
                          stateClasses =
                            'border-red-500 bg-[var(--danger-bg)] text-[var(--text-primary)]';
                        } else {
                          stateClasses =
                            'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-muted)]';
                        }
                      } else if (isSelectedOpt) {
                        stateClasses = 'cbt-option-selected font-semibold';
                      }

                      return (
                        <button
                          key={`${q.id}-${idx}`}
                          type="button"
                          onClick={() => handleSelectOption(q, opt)}
                          className={`flex min-h-[48px] w-full items-center gap-3 rounded-[var(--radius-md)] border px-3.5 py-2.5 text-left text-sm transition-colors ${stateClasses}`}
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--bg-surface-muted)] font-mono text-xs font-bold text-[var(--text-primary)]">
                            {letter}
                          </span>
                          <span className="flex-1">{opt}</span>
                          {isRevealed && isCorrectOpt && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--text-accent)]" aria-hidden="true" />
                          )}
                          {isRevealed && isSelectedOpt && !isCorrectOpt && (
                            <XCircle className="h-4 w-4 shrink-0 text-[var(--danger-text)]" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Instant feedback & explanation */}
                {isRevealed && (
                  <div
                    role="status"
                    className={`mt-4 rounded-[var(--radius-md)] border p-4 text-sm ${
                      picked
                        ? isPickedCorrect
                          ? 'border-[var(--success-border)] bg-[var(--success-bg)]'
                          : 'border-[var(--danger-border)] bg-[var(--danger-bg)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p
                        className={`flex items-center gap-1.5 font-semibold ${
                          picked
                            ? isPickedCorrect
                              ? 'text-[var(--success-text)]'
                              : 'text-[var(--danger-text)]'
                            : 'text-[var(--text-accent)]'
                        }`}
                      >
                        {picked ? (
                          isPickedCorrect ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              <span>Correct! Answer: {revealedAnswers[q.id]?.correctAnswer}</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4" aria-hidden="true" />
                              <span>Not quite. Correct answer: {revealedAnswers[q.id]?.correctAnswer}</span>
                            </>
                          )
                        ) : (
                          <span>Answer: {revealedAnswers[q.id]?.correctAnswer}</span>
                        )}
                      </p>
                      {picked && (
                        <button
                          type="button"
                          onClick={() => resetQuestion(q.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:underline"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>Try again</span>
                        </button>
                      )}
                    </div>
                    <p className="mt-2 leading-relaxed text-[var(--text-primary)]">{expLoc.text}</p>
                    <p className="mt-2 text-xs text-[var(--text-muted)]">Source: {q.sourceLabel}</p>
                  </div>
                )}

                {/* Action row */}
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4">
                  <Button
                    size="sm"
                    variant={isRevealed ? 'secondary' : 'primary'}
                    onClick={() => toggleReveal(q.id)}
                    leftIcon={
                      isRevealed ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )
                    }
                  >
                    {isRevealed ? 'Hide explanation' : 'Show answer'}
                  </Button>

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void onToggleBookmark(q)}
                    leftIcon={<Bookmark className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    {isSaved ? t.common.bookmarked : t.common.bookmark}
                  </Button>

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setDrawerQuestion({
                        promptEn: q.promptEn,
                        promptOm: q.promptOm,
                        promptAm: q.promptAm,
                        optionsEn: q.optionsEn,
                        optionsOm: q.optionsOm,
                        optionsAm: q.optionsAm,
                        correctAnswer: revealedAnswers[q.id]?.correctAnswer || '',
                        selectedAnswer: canonicalPicked,
                        explanationEn: revealedAnswers[q.id]?.explanationEn || '',
                        explanationOm: revealedAnswers[q.id]?.explanationOm,
                        explanationAm: revealedAnswers[q.id]?.explanationAm,
                        whyWrongEn: revealedAnswers[q.id]?.whyWrongEn,
                        whyWrongOm: revealedAnswers[q.id]?.whyWrongOm,
                        whyWrongAm: revealedAnswers[q.id]?.whyWrongAm,
                        subjectId: q.subjectId,
                        topic: q.topic,
                        approvedLanguages: q.approvedLanguages,
                      })
                    }
                    leftIcon={<Sparkles className="h-3.5 w-3.5 text-[var(--text-accent)]" aria-hidden="true" />}
                  >
                    Explain Step-by-Step
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      onAskTutor(
                        `Please explain this question step by step and show why ${revealedAnswers[q.id]?.correctAnswer || 'the correct answer'} is correct.`,
                        `${q.promptEn} Options: ${(q.optionsEn || []).join(', ')}`,
                        subj?.titleEn || q.subjectId,
                      )
                    }
                    leftIcon={<MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Full AI Chat
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AITutorDrawer
        open={Boolean(drawerQuestion)}
        onClose={() => setDrawerQuestion(null)}
        question={drawerQuestion}
        initialLang={lang}
      />
    </div>
  );
}
