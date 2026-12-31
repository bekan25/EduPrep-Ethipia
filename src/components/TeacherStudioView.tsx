import { useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { TeacherClassroomPanel } from './TeacherClassroomPanel.tsx';
import type { TranslationStrings } from '../i18n/translations.ts';
import type {
  Difficulty,
  Language,
  Lesson,
  QuestionItem,
  Subject,
  UserProfile,
} from '../shared/types.ts';

interface TeacherStudioViewProps {
  profile: UserProfile;
  t: TranslationStrings;
  subjects: Subject[];
  questions: QuestionItem[];
  onCreateQuestion: (payload: Omit<QuestionItem, 'id' | 'authorId'>) => Promise<void>;
  onCreateLesson: (payload: Omit<Lesson, 'id' | 'authorId'>) => Promise<void>;
  onReviewQuestion: (
    questionId: string,
    verificationStatus: 'pending' | 'verified' | 'rejected',
    publicationStatus: 'draft' | 'published',
  ) => Promise<void>;
}

export function TeacherStudioView({
  profile,
  t,
  subjects,
  questions,
  onCreateQuestion,
  onCreateLesson,
  onReviewQuestion,
}: TeacherStudioViewProps) {
  const [tab, setTab] = useState<'question' | 'lesson' | 'queue' | 'classroom'>(profile.role === 'reviewer' ? 'queue' : 'question');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Question form state
  const [subjectId, setSubjectId] = useState('math');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [promptEn, setPromptEn] = useState('');
  const [promptOm, setPromptOm] = useState('');
  const [promptAm, setPromptAm] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState('');
  const [explanationEn, setExplanationEn] = useState('');

  // Lesson form state
  const [lessonSubj, setLessonSubj] = useState('math');
  const [chapterNum, setChapterNum] = useState(1);
  const [lessonChapterTitle, setLessonChapterTitle] = useState('');
  const [lessonTopicTitle, setLessonTopicTitle] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonTitleOm, setLessonTitleOm] = useState('');
  const [lessonTitleAm, setLessonTitleAm] = useState('');
  const [lessonSummaryEn, setLessonSummaryEn] = useState('');
  const [lessonFormulas, setLessonFormulas] = useState('');

  const isStaff = profile.role === 'teacher' || profile.role === 'reviewer' || profile.role === 'admin';
  if (!isStaff) {
    return (
      <div className="glass-panel rounded-2xl p-8 animate-fade-up">
        <h1 className="text-xl font-bold text-slate-950 dark:text-[#F8FAFC]">{t.teacher.title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#94A3B8]">
          This studio is restricted to approved Teachers, Reviewers, and Administrators. Contact an administrator to request content creator access.
        </p>
      </div>
    );
  }

  const submitQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const optionsEn = [optA, optB, optC, optD].map((s) => s.trim()).filter(Boolean);
      const approvedLanguages: Language[] = ['en'];
      if (promptOm.trim()) approvedLanguages.push('om');
      if (promptAm.trim()) approvedLanguages.push('am');

      await onCreateQuestion({
        sharedContentId: `${subjectId.toUpperCase()}-${Date.now().toString().slice(-5)}`,
        subjectId,
        chapter: chapter.trim() || 'General',
        topic: topic.trim() || 'Core Concept',
        difficulty,
        questionType: 'mcq',
        promptEn: promptEn.trim(),
        promptOm: promptOm.trim(),
        promptAm: promptAm.trim(),
        optionsEn,
        optionsOm: [],
        optionsAm: [],
        correctAnswer: correctAnswer.trim() || optionsEn[0] || '',
        explanationEn: explanationEn.trim(),
        explanationOm: '',
        explanationAm: '',
        approvedLanguages,
        sourceLabel: 'EduPrep Teacher Authored',
        verificationStatus: profile.role === 'admin' ? 'verified' : 'pending',
        publicationStatus: 'draft',
      });
      setPromptEn('');
      setPromptOm('');
      setPromptAm('');
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setCorrectAnswer('');
      setExplanationEn('');
      setStatusMsg('Question saved to Firestore and added to the review queue.');
    } catch {
      setErrorMsg('Could not save question. Please check your permissions and connection.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const approvedLanguages: Language[] = ['en'];
      if (lessonTitleOm.trim()) approvedLanguages.push('om');
      if (lessonTitleAm.trim()) approvedLanguages.push('am');
      await onCreateLesson({
        subjectId: lessonSubj,
        chapterNumber: Math.max(1, Number(chapterNum) || 1),
        chapterTitle: lessonChapterTitle.trim() || 'Chapter',
        topicTitle: lessonTopicTitle.trim() || 'Topic',
        estimatedMinutes: 25,
        titleEn: lessonTitleEn.trim(),
        titleOm: lessonTitleOm.trim(),
        titleAm: lessonTitleAm.trim(),
        summaryEn: lessonSummaryEn.trim(),
        summaryOm: '',
        summaryAm: '',
        formulas: lessonFormulas
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 15),
        approvedLanguages,
        published: true,
      });
      setLessonTitleEn('');
      setLessonTitleOm('');
      setLessonTitleAm('');
      setLessonSummaryEn('');
      setLessonFormulas('');
      setStatusMsg('Multilingual lesson published to the Learning Management System.');
    } catch {
      setErrorMsg('Could not publish lesson. Please check your permissions and connection.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (id: string, decision: 'verified' | 'rejected') => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onReviewQuestion(id, decision, decision === 'verified' ? 'published' : 'draft');
      setStatusMsg(decision === 'verified' ? 'Question verified and published.' : 'Question rejected and returned to draft.');
    } catch {
      setErrorMsg('Could not update question verification status.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-5 dark:border-white/10">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-[#F8FAFC]">
            {t.teacher.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#94A3B8]">
            {t.teacher.subtitle}
          </p>
        </div>

        <div className="neu-well inline-flex items-center gap-1 rounded-xl p-1">
          {(profile.role === 'reviewer' ? (['queue'] as const) : (['question', 'lesson', 'classroom', 'queue'] as const)).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setStatusMsg(null);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                tab === k
                  ? 'pill-glow-active'
                  : 'text-slate-600 hover:text-slate-950 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {k === 'question'
                ? t.teacher.createQuestion
                : k === 'lesson'
                  ? t.teacher.createLesson
                  : k === 'classroom'
                    ? 'Classes & Assignments'
                    : t.teacher.reviewQueue}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div className="glass-panel flex items-center gap-2 rounded-xl border-emerald-400/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#34D399]" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <p role="alert" className="glass-panel rounded-xl border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
          {errorMsg}
        </p>
      )}

      {tab === 'classroom' && <TeacherClassroomPanel profile={profile} subjects={subjects} />}

      {tab === 'question' && (
        <form
          onSubmit={submitQuestion}
          className="glass-panel space-y-4 rounded-2xl p-6"
        >
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Subject</label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id} className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">{s.titleEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Chapter</label>
              <input
                type="text"
                required
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="e.g., Vectors"
                className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Topic</label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Dot Product"
                className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="easy" className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">Easy</option>
                <option value="medium" className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">Medium</option>
                <option value="hard" className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Question Prompt (English — required)</label>
            <textarea
              required
              rows={2}
              value={promptEn}
              onChange={(e) => setPromptEn(e.target.value)}
              className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Afaan Oromoo translation (optional)</label>
              <textarea
                rows={2}
                value={promptOm}
                onChange={(e) => setPromptOm(e.target.value)}
                className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Amharic translation (optional)</label>
              <textarea
                rows={2}
                value={promptAm}
                onChange={(e) => setPromptAm(e.target.value)}
                className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <input required placeholder="Option A" value={optA} onChange={(e) => setOptA(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
            <input required placeholder="Option B" value={optB} onChange={(e) => setOptB(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
            <input required placeholder="Option C" value={optC} onChange={(e) => setOptC(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
            <input required placeholder="Option D" value={optD} onChange={(e) => setOptD(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Correct Answer (must match one option verbatim)</label>
              <input required value={correctAnswer} onChange={(e) => setCorrectAnswer(e.target.value)} className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8]">Explanation (English)</label>
              <input required value={explanationEn} onChange={(e) => setExplanationEn(e.target.value)} className="neu-input mt-1 w-full rounded-xl px-3 py-2 text-sm" />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-neu-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Saving...' : t.teacher.createQuestion}</span>
          </button>
        </form>
      )}

      {tab === 'lesson' && (
        <form
          onSubmit={submitLesson}
          className="glass-panel space-y-4 rounded-2xl p-6"
        >
          <div className="grid gap-4 sm:grid-cols-4">
            <select value={lessonSubj} onChange={(e) => setLessonSubj(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm">
              {subjects.map((s) => (
                <option key={s.id} value={s.id} className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">{s.titleEn}</option>
              ))}
            </select>
            <input type="number" min={1} max={50} value={chapterNum} onChange={(e) => setChapterNum(Number(e.target.value))} placeholder="Chapter #" className="neu-input rounded-xl px-3 py-2 text-sm tabular-nums" />
            <input required placeholder="Chapter Title" value={lessonChapterTitle} onChange={(e) => setLessonChapterTitle(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
            <input required placeholder="Topic Title" value={lessonTopicTitle} onChange={(e) => setLessonTopicTitle(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <input required placeholder="Lesson Title (English)" value={lessonTitleEn} onChange={(e) => setLessonTitleEn(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
            <input placeholder="Title (Afaan Oromoo)" value={lessonTitleOm} onChange={(e) => setLessonTitleOm(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
            <input placeholder="Title (Amharic)" value={lessonTitleAm} onChange={(e) => setLessonTitleAm(e.target.value)} className="neu-input rounded-xl px-3 py-2 text-sm" />
          </div>
          <textarea required rows={4} placeholder="Lesson study notes & explanation (English)" value={lessonSummaryEn} onChange={(e) => setLessonSummaryEn(e.target.value)} className="neu-input w-full rounded-xl px-3 py-2 text-sm" />
          <textarea rows={3} placeholder="Key formulas (one per line)" value={lessonFormulas} onChange={(e) => setLessonFormulas(e.target.value)} className="neu-input w-full rounded-xl px-3 py-2 font-mono text-xs" />
          <button type="submit" disabled={submitting} className="btn-neu-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm disabled:opacity-60">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Publishing...' : t.teacher.createLesson}</span>
          </button>
        </form>
      )}

      {tab === 'queue' && (
        <div className="glass-panel overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/80 text-xs font-medium text-slate-500 dark:border-white/10 dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3.5">ID</th>
                <th className="px-4 py-3.5">Subject</th>
                <th className="px-4 py-3.5">Prompt</th>
                <th className="px-4 py-3.5">Status</th>
                {(profile.role === 'admin' || profile.role === 'reviewer') && <th className="px-4 py-3.5 text-right">Review</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.07]">
              {questions.slice(0, 30).map((q) => (
                <tr key={q.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-[#22D3EE]">{q.sharedContentId}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-600 dark:text-[#94A3B8]">{q.subjectId}</td>
                  <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-700 dark:text-[#F8FAFC]">{q.promptEn}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-500 dark:text-[#94A3B8]">
                    {q.verificationStatus} · {q.publicationStatus}
                  </td>
                  {(profile.role === 'admin' || profile.role === 'reviewer') && (
                    <td className="px-4 py-3 text-right">
                      {q.authorId !== 'system-seed' && q.verificationStatus === 'pending' && (
                        <div className="flex justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => void handleReview(q.id, 'verified')}
                            className="text-xs font-semibold text-emerald-700 hover:underline dark:text-[#34D399]"
                          >
                            Verify &amp; publish
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReview(q.id, 'rejected')}
                            className="text-xs font-semibold text-rose-700 hover:underline dark:text-rose-300"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
