import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Database, RefreshCw, Upload } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import { GRADE10_DRAFT_QUESTIONS } from '../data/grade10QuestionDrafts.ts';

interface DraftQuestion {
  id: string; subjectId: string; chapter: string; topic: string; difficulty: string;
  promptEn: string; optionsEn?: string[]; correctAnswer: string; explanationEn: string;
}
interface Props { onPublished?: () => Promise<void> | void; }

async function adminRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to your administrator account again.');
  const token = await user.getIdToken();
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init?.headers || {}) },
    cache: 'no-store',
  });
  const body = await response.json().catch(() => ({})) as { error?: string } & T;
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body;
}

export function Grade10QuestionReviewPanel({ onPublished }: Props) {
  const [drafts, setDrafts] = useState<DraftQuestion[]>([]);
  const [reviewNote, setReviewNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await adminRequest<{ questions: DraftQuestion[] }>('/api/admin/question-bank/grade10-drafts');
      setDrafts(result.questions);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load draft questions.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const importDrafts = async () => {
    setImporting(true); setNotice(''); setError('');
    try {
      const result = await adminRequest<{ imported: number; batchId: string }>('/api/admin/question-bank/import-drafts', {
        method: 'POST',
        body: JSON.stringify({
          batchId: 'grade10-ai-practice-v1',
          questions: GRADE10_DRAFT_QUESTIONS,
        }),
      });
      setNotice(`Successfully saved ${result.imported} questions as draft/pending. They are not visible to students or the Telegram bot yet.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Question import failed.');
      await refresh();
    } finally { setImporting(false); }
  };

  const publish = async (question: DraftQuestion) => {
    if (reviewNote.trim().length < 10) {
      setError('Write a review note (at least 10 characters). The button remains available; missing notes will show a clear validation message.');
      return;
    }
    setPublishingId(question.id); setNotice(''); setError('');
    try {
      await adminRequest(`/api/admin/question-bank/grade10-drafts/${encodeURIComponent(question.id)}/publish`, {
        method: 'POST', body: JSON.stringify({ reviewNote }),
      });
      setNotice(`Published: ${question.subjectId} — ${question.topic}. The Telegram bot can now select it.`);
      await refresh();
      await onPublished?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not publish this question.');
    } finally { setPublishingId(null); }
  };

  return (
    <section className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-[#F8FAFC]">
              <ClipboardCheck className="h-5 w-5 text-emerald-500" /> Grade 10 Question Review
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              Import 50 AI-generated practice questions across common, Natural Science and Social Science subjects.
              Review the answer and explanation before publishing each item.
            </p>
          </div>
          <button type="button" onClick={() => void refresh()} disabled={loading}
            className="btn-neu-secondary inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="neu-well rounded-xl px-3 py-2 text-sm">
            <strong className="font-mono text-lg">{drafts.length}</strong>
            <span className="ml-2 text-slate-500">pending drafts</span>
          </div>
          <button type="button" onClick={() => void importDrafts()} disabled={importing || drafts.length > 0}
            className="btn-neu-primary inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50">
            {importing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {importing ? 'Saving drafts…' : 'Import 50 Grade 10 Drafts'}
          </button>
          {drafts.length > 0 && <span className="text-xs text-slate-500">Drafts already exist; import is disabled to prevent duplicate batches.</span>}
        </div>
        <label className="mt-4 block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Review note required for publishing
          <textarea value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} rows={2}
            className="neu-input mt-1 w-full rounded-xl p-3 text-sm" minLength={10} maxLength={500} placeholder="Explain what you checked for this batch (at least 10 characters)…" />
        </label>
        {notice && <p role="status" className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-700 dark:text-emerald-200">{notice}</p>}
        {error && <p role="alert" className="mt-3 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-700 dark:text-rose-200">{error}</p>}
      </div>

      {drafts.length === 0 ? (
        <div className="glass-panel rounded-2xl p-6 text-sm text-slate-500 dark:text-slate-400">
          {loading ? 'Loading Grade 10 drafts…' : 'No pending Grade 10 drafts found. Use the import button to create the 50-question draft batch.'}
        </div>
      ) : (
        <div className="space-y-3">
          {drafts.map((question, index) => (
            <article key={question.id} className="glass-panel rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
                  <span className="rounded-full bg-cyan-500/10 px-2.5 py-1 text-cyan-700 dark:text-cyan-300">{question.subjectId}</span>
                  <span className="text-slate-500">{question.chapter} · {question.topic}</span>
                  <span className="text-slate-400">{question.difficulty}</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400">#{index + 1}</span>
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{question.promptEn}</p>
              {question.optionsEn && <ol className="mt-2 grid gap-1 text-sm text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                {question.optionsEn.map((option, i) => <li key={i}>{String.fromCharCode(65+i)}. {option}</li>)}
              </ol>}
              <div className="mt-3 rounded-xl bg-slate-500/5 p-3 text-sm">
                <p><strong>Answer:</strong> {question.correctAnswer}</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300"><strong>Explanation:</strong> {question.explanationEn}</p>
              </div>
              <button type="button" onClick={() => void publish(question)} disabled={publishingId !== null}
                className="btn-neu-primary mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-50">
                {publishingId === question.id ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {publishingId === question.id ? 'Publishing…' : 'Approve & Publish'}
              </button>
            </article>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-500"><Database className="mr-1 inline h-3.5 w-3.5" />AI-generated practice content; not official past examination questions. Only individually reviewed and published items become eligible for the Telegram quiz.</p>
    </section>
  );
}
