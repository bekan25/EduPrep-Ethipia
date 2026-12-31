import { useEffect, useState } from 'react';
import { CheckCircle2, Send, Sparkles, X, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/apiClient.ts';
import { getInstantTrilingualExplanation } from '../lib/offlineCache.ts';
import { getLocalizedField } from '../shared/curriculum.ts';
import type { Language } from '../shared/types.ts';
import { LanguageSelector } from './LanguageSelector.tsx';
import { FormattedAnswer } from './FormattedAnswer.tsx';

export interface TutorDrawerQuestion {
  promptEn: string;
  promptOm?: string;
  promptAm?: string;
  optionsEn?: string[];
  optionsOm?: string[];
  optionsAm?: string[];
  correctAnswer: string;
  selectedAnswer?: string | null;
  explanationEn: string;
  explanationOm?: string;
  explanationAm?: string;
  whyWrongEn?: string;
  whyWrongOm?: string;
  whyWrongAm?: string;
  subjectId: string;
  topic?: string;
  approvedLanguages?: Language[];
}

interface AITutorDrawerProps {
  open: boolean;
  onClose: () => void;
  question: TutorDrawerQuestion | null;
  initialLang: Language;
}

interface FollowUpMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const PRESET_CHIPS: Record<Language, string[]> = {
  om: [
    'Maaliif deebiin sirriin kun ta’ee, filannoon biraa hin taane?',
    'Fakkeenya salphaa tokko naaf kenni',
    'Foormulaa isaa tarkaanfii tarkaanfiin ibsi',
  ],
  am: [
    'ለምን ይህ መልስ ትክክል ሆነ፣ ሌላው ያልሆነው?',
    'ቀለል ያለ ምሳሌ ስጠኝ',
    'ቀመሩን ደረጃ በደረጃ አብራራልኝ',
  ],
  en: [
    'Why is the right answer correct and mine wrong?',
    'Give me a simpler real-life example',
    'Show the formula step-by-step',
  ],
};

export function AITutorDrawer({
  open,
  onClose,
  question,
  initialLang,
}: AITutorDrawerProps) {
  const [tutorLang, setTutorLang] = useState<Language>(initialLang);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<FollowUpMessage[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setTutorLang(initialLang);
    setMessages([]);
    setInput('');
  }, [question, initialLang, open]);

  if (!open || !question) return null;

  const promptLoc = getLocalizedField(
    tutorLang,
    question.promptEn,
    question.promptOm,
    question.promptAm,
  );
  const expLoc = getLocalizedField(
    tutorLang,
    question.explanationEn,
    question.explanationOm,
    question.explanationAm,
  );
  const whyWrongLoc =
    tutorLang === 'om'
      ? question.whyWrongOm || question.whyWrongEn
      : tutorLang === 'am'
        ? question.whyWrongAm || question.whyWrongEn
        : question.whyWrongEn;

  const options =
    tutorLang === 'om' && question.optionsOm?.length
      ? question.optionsOm
      : tutorLang === 'am' && question.optionsAm?.length
        ? question.optionsAm
        : question.optionsEn || [];

  const rightIndex = (question.optionsEn || []).findIndex(
    (o) => o.toLowerCase() === question.correctAnswer.toLowerCase(),
  );
  const rightLetter = rightIndex >= 0 ? String.fromCharCode(65 + rightIndex) : '';
  const selectedIndex = question.selectedAnswer
    ? (question.optionsEn || []).findIndex(
        (o) => o.toLowerCase() === question.selectedAnswer?.toLowerCase(),
      )
    : -1;
  const selectedLetter = selectedIndex >= 0 ? String.fromCharCode(65 + selectedIndex) : '';

  const dynamicPresets = PRESET_CHIPS[tutorLang].map((chip, idx) => {
    if (idx === 0 && rightLetter && selectedLetter && rightLetter !== selectedLetter) {
      if (tutorLang === 'om') {
        return `Maaliif deebiin ${rightLetter} ta'ee, ${selectedLetter} hin taane?`;
      }
      if (tutorLang === 'am') {
        return `ለምን መልሱ ${rightLetter} ሆነ፣ ${selectedLetter} ያልሆነው?`;
      }
      return `Why is ${rightLetter} right and ${selectedLetter} wrong?`;
    }
    return chip;
  });

  const breakdown = getInstantTrilingualExplanation(
    {
      prompt: promptLoc.text,
      correctAnswer: rightLetter ? `${rightLetter}. ${question.correctAnswer}` : question.correctAnswer,
      selectedAnswer: question.selectedAnswer
        ? selectedLetter
          ? `${selectedLetter}. ${question.selectedAnswer}`
          : question.selectedAnswer
        : null,
      baseExplanation: expLoc.text,
      whyWrong: whyWrongLoc,
      topic: question.topic,
    },
    tutorLang,
  );

  const isCorrect =
    Boolean(question.selectedAnswer) &&
    question.selectedAnswer!.trim().toLowerCase() === question.correctAnswer.trim().toLowerCase();

  const handleAsk = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || loading) return;
    setInput('');
    const userMsg: FollowUpMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const res = await apiFetch('/api/ai/tutor', {
        method: 'POST',
        body: JSON.stringify({
          prompt: trimmed,
          language: tutorLang,
          subject: question.subjectId,
          questionContext: `Question: ${question.promptEn}\nOptions: ${options.join(' | ')}\nCorrect: ${question.correctAnswer}\nStudent picked: ${question.selectedAnswer || 'None'}`,
          history: nextHistory.slice(-4).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as { reply?: string };
      if (res.ok && data.reply) {
        setMessages((prev) => [
          ...prev,
          { id: `a-${Date.now()}`, role: 'assistant', text: data.reply! },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: `${breakdown.whyRight}\n\n${breakdown.whyWrongText}\n\n${breakdown.tip}`,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: `${breakdown.whyRight}\n\n${breakdown.whyWrongText}\n\n${breakdown.tip}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Trilingual AI Tutor"
    >
      <button
        type="button"
        aria-label="Close tutor drawer"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      <div className="glass-popover animate-slide-up relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[var(--radius-xl)] sm:rounded-[var(--radius-xl)]">
        {/* Handle bar on mobile */}
        <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-slate-400/40 sm:hidden" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="pill-glow-active flex h-9 w-9 items-center justify-center rounded-xl">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-950 dark:text-[#F8FAFC]">
                {tutorLang === 'om'
                  ? 'Gargaaraa AI Afaan Kootiin'
                  : tutorLang === 'am'
                    ? 'AI አስተማሪ በቋንቋዬ'
                    : 'Explain in My Language'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                Step-by-step tutor · OM · AM · EN
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSelector value={tutorLang} onChange={setTutorLang} />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              className="btn-neu-secondary rounded-xl p-2"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-[#F8FAFC]">
            {promptLoc.text}
          </p>

          {/* 1. Why the correct answer is right */}
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.08] p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-[#34D399]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {tutorLang === 'om'
                  ? '1. Maaliif deebiin sirrii ta’e?'
                  : tutorLang === 'am'
                    ? '1. ለምን ትክክለኛው መልስ ትክክል ሆነ?'
                    : '1. Why the correct answer is right'}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
              {breakdown.whyRight}
            </p>
          </div>

          {/* 2. Why the student's selected choice is wrong (or praise if right) */}
          <div
            className={`rounded-2xl border p-4 ${
              isCorrect
                ? 'border-cyan-500/35 bg-cyan-500/[0.08]'
                : 'border-rose-500/35 bg-rose-500/[0.08]'
            }`}
          >
            <div
              className={`flex items-center gap-2 text-xs font-bold ${
                isCorrect
                  ? 'text-cyan-700 dark:text-[#22D3EE]'
                  : 'text-rose-700 dark:text-rose-300'
              }`}
            >
              {isCorrect ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {tutorLang === 'om'
                  ? '2. Filannoo kee irratti ibsa'
                  : tutorLang === 'am'
                    ? '2. በመረጥከው መልስ ላይ ማብራሪያ'
                    : isCorrect
                      ? '2. Why your choice worked'
                      : '2. Why your selected choice is wrong'}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
              {breakdown.whyWrongText}
            </p>
            <p className="mt-2 text-xs font-medium text-slate-600 dark:text-[#94A3B8]">
              {breakdown.tip}
            </p>
          </div>

          {/* 3. Follow-up thread */}
          {messages.length > 0 && (
            <div className="space-y-3 pt-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      m.role === 'user'
                        ? 'pill-glow-active font-medium'
                        : 'neu-well text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {m.role === 'assistant' ? <FormattedAnswer text={m.text} /> : m.text}
                  </div>
                </div>
              ))}
            </div>
          )}

          {loading && (
            <p className="text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              {tutorLang === 'om'
                ? 'Ibsa qopheessaa jira...'
                : tutorLang === 'am'
                  ? 'ማብራሪያ በማዘጋጀት ላይ...'
                  : 'Preparing step-by-step explanation...'}
            </p>
          )}
        </div>

        {/* Interactive Quick-Ask Bar */}
        <div className="border-t border-slate-200/80 px-5 py-3.5 dark:border-white/10">
          <div className="flex gap-2 overflow-x-auto pb-2.5">
            {dynamicPresets.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void handleAsk(chip)}
                className="btn-neu-secondary shrink-0 rounded-full px-3.5 py-2 text-xs font-medium whitespace-nowrap"
              >
                {chip}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk(input);
            }}
            className="flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={600}
              placeholder={
                tutorLang === 'om'
                  ? 'Gaaffii dabalataa gaafadhu...'
                  : tutorLang === 'am'
                    ? 'ተጨማሪ ጥያቄ ጠይቅ...'
                    : 'Ask a follow-up question...'
              }
              className="neu-input min-h-[44px] flex-1 rounded-xl px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send question"
              className="btn-neu-primary inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
