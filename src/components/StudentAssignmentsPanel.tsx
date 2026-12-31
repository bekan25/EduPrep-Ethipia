import { useEffect, useState } from 'react';
import type { AssignmentSubmission, ClassAssignment, ClassEnrollment, UserProfile } from '../shared/types.ts';
import { fetchEnrolledClassAssignments, fetchStudentEnrollments, fetchStudentSubmissions, joinClassWithCode, submitClassAssignment } from '../lib/firestoreService.ts';

export function StudentAssignmentsPanel({ profile }: { profile: UserProfile }) {
  const [code, setCode] = useState('');
  const [enrollments, setEnrollments] = useState<ClassEnrollment[]>([]);
  const [assignments, setAssignments] = useState<ClassAssignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const refresh = async () => {
    const enrolled = await fetchStudentEnrollments(profile.uid);
    setEnrollments(enrolled);
    const [tasks, sent] = await Promise.all([fetchEnrolledClassAssignments(enrolled.map((e) => e.classId)), fetchStudentSubmissions(profile.uid)]);
    setAssignments(tasks); setSubmissions(sent);
  };
  useEffect(() => { let active = true; refresh().catch(() => { if (active) setError('Could not load class work. Check your connection.'); }); return () => { active = false; }; }, [profile.uid]);
  const join = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try { await joinClassWithCode(profile, code); setCode(''); await refresh(); setNotice('You joined the class successfully.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not join class.'); } finally { setBusy(false); }
  };
  const submit = async (assignment: ClassAssignment) => {
    setBusy(true); setError(''); setNotice('');
    try { const saved = await submitClassAssignment(profile, assignment, answers[assignment.id] ?? ''); setSubmissions((old) => [...old.filter((x) => x.id !== saved.id), saved]); setNotice('Your work was submitted.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not submit your work.'); } finally { setBusy(false); }
  };
  return <section className="glass-panel space-y-4 rounded-2xl p-5">
    <div><h2 className="text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">My classroom</h2><p className="text-sm text-slate-500">Join your teacher’s class and submit assignments here.</p></div>
    {notice && <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">{notice}</p>}
    {error && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    <form onSubmit={join} className="flex flex-wrap gap-2"><input aria-label="8-digit class code" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} required value={code} onChange={(e) => setCode(e.target.value.replace(/\\D/g, ''))} placeholder="Enter 8-digit class code" className="neu-input min-h-11 min-w-0 flex-1 rounded-xl px-3 text-sm" /><button disabled={busy || code.length !== 8} className="btn-neu-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-50">Join class</button></form>
    <p className="text-xs text-slate-500">{enrollments.length} class(es) joined · {assignments.length} published assignment(s)</p>
    <div className="space-y-3">{assignments.map((item) => { const sent = submissions.find((s) => s.assignmentId === item.id); return <article key={item.id} className="rounded-xl border border-slate-200/70 p-4 dark:border-white/10"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{item.title}</h3><span className="text-xs text-slate-500">{sent?.status === 'graded' ? 'Graded' : sent ? 'Submitted' : 'Not submitted'}</span></div><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{item.instructions}</p><p className="mt-1 text-xs text-slate-500">Due: {item.dueAtMs ? new Date(item.dueAtMs).toLocaleDateString() : 'No due date'}</p>{sent?.status === 'graded' ? <p className="mt-2 text-sm">Score: {sent.grade ?? '—'} · {sent.feedback ?? 'No feedback yet'}</p> : <><textarea rows={4} maxLength={5000} value={answers[item.id] ?? sent?.responseText ?? ''} onChange={(e) => setAnswers((old) => ({ ...old, [item.id]: e.target.value }))} placeholder="Write your answer…" className="neu-input mt-3 w-full rounded-xl p-3 text-sm" /><button disabled={busy || (answers[item.id] ?? sent?.responseText ?? '').trim().length < 2} onClick={() => submit(item)} className="btn-neu-primary mt-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50">{sent ? 'Update submission' : 'Submit assignment'}</button></>}</article>; })}</div>
    {!assignments.length && <p className="rounded-xl bg-slate-500/5 p-4 text-sm text-slate-500">No published assignments yet. Ask your teacher for the class join code.</p>}
  </section>;
}
