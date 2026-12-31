import { useEffect, useState } from 'react';
import type { UserProfile, Subject, TeacherClass, ClassAssignment, AssignmentSubmission, ClassEnrollment, GradeLevel, StudyStream } from '../shared/types.ts';
import { createTeacherClass, fetchTeacherClasses, createClassAssignment, fetchTeacherAssignments, fetchTeacherSubmissions, fetchTeacherEnrollments, gradeAssignmentSubmission } from '../lib/firestoreService.ts';

interface Props { profile: UserProfile; subjects: Subject[]; }

export function TeacherClassroomPanel({ profile, subjects }: Props) {
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [assignments, setAssignments] = useState<ClassAssignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [enrollments, setEnrollments] = useState<ClassEnrollment[]>([]);
  const [grades, setGrades] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [title, setTitle] = useState('');
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(12);
  const [stream, setStream] = useState<StudyStream>('natural');
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? 'math');
  const [classId, setClassId] = useState('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetchTeacherClasses(profile.uid), fetchTeacherAssignments(profile.uid), fetchTeacherSubmissions(profile.uid), fetchTeacherEnrollments(profile.uid)])
      .then(([nextClasses, nextAssignments, nextSubmissions, nextEnrollments]) => {
        if (!active) return;
        setClasses(nextClasses); setAssignments(nextAssignments); setSubmissions(nextSubmissions); setEnrollments(nextEnrollments);
        setClassId(nextClasses[0]?.id ?? '');
      })
      .catch(() => { if (active) setError('Could not load your classes. Check your connection and permissions.'); });
    return () => { active = false; };
  }, [profile.uid]);

  const submitClass = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const created = await createTeacherClass(profile, { title: title.trim(), gradeLevel, stream, subjectId });
      setClasses((current) => [created, ...current]); setClassId(created.id); setTitle('');
      setMessage('Class created and saved.');
    } catch { setError('Could not create class. Check your connection and permissions.'); }
    finally { setBusy(false); }
  };

  const submitAssignment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!classId) { setError('Create or select a class first.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const created = await createClassAssignment(profile, {
        classId, title: assignmentTitle.trim(), instructions: instructions.trim(),
        dueAtMs: dueDate ? new Date(`${dueDate}T23:59:00`).getTime() : 0, published: true,
      });
      setAssignments((current) => [created, ...current]);
      setAssignmentTitle(''); setInstructions(''); setDueDate(''); setMessage('Assignment created and saved.');
    } catch { setError('Could not create assignment. Check your connection and permissions.'); }
    finally { setBusy(false); }
  };

  const gradeSubmission = async (submission: AssignmentSubmission) => {
    const rawGrade = grades[submission.id];
    if (rawGrade === undefined || rawGrade.trim() === '') { setError('Enter a score before saving feedback.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const grade = Number(rawGrade);
      await gradeAssignmentSubmission(profile, submission.id, grade, feedback[submission.id] ?? '');
      setSubmissions((items) => items.map((item) => item.id === submission.id ? { ...item, status: 'graded', grade, feedback: feedback[submission.id] ?? '', gradedAtMs: Date.now() } : item));
      setMessage('Grade and feedback saved.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save feedback.'); }
    finally { setBusy(false); }
  };

  return <section className="space-y-5">
    {message && <p role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200">{message}</p>}
    {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-800 dark:text-rose-200">{error}</p>}
    <div className="grid gap-5 lg:grid-cols-2">
      <form onSubmit={submitClass} className="glass-panel space-y-3 rounded-2xl p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">Create a class</h2>
        <input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Class name (e.g. Grade 12 Biology A)" className="neu-input w-full rounded-xl px-3 py-2 text-sm" />
        <div className="grid grid-cols-2 gap-3">
          <select value={gradeLevel} onChange={(e) => setGradeLevel(Number(e.target.value) as GradeLevel)} className="neu-input rounded-xl px-3 py-2 text-sm">
            {[9, 10, 11, 12].map((grade) => <option key={grade} value={grade}>Grade {grade}</option>)}
          </select>
          <select value={stream} onChange={(e) => setStream(e.target.value as StudyStream)} className="neu-input rounded-xl px-3 py-2 text-sm">
            <option value="natural">Natural Science</option><option value="social">Social Science</option>
          </select>
        </div>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="neu-input w-full rounded-xl px-3 py-2 text-sm">
          {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.titleEn}</option>)}
        </select>
        <button disabled={busy || !title.trim()} className="btn-neu-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Create class'}</button>
      </form>
      <form onSubmit={submitAssignment} className="glass-panel space-y-3 rounded-2xl p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-[#F8FAFC]">Create an assignment</h2>
        <select required value={classId} onChange={(e) => setClassId(e.target.value)} className="neu-input w-full rounded-xl px-3 py-2 text-sm">
          <option value="">Select class</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
        <input required maxLength={160} value={assignmentTitle} onChange={(e) => setAssignmentTitle(e.target.value)} placeholder="Assignment title" className="neu-input w-full rounded-xl px-3 py-2 text-sm" />
        <textarea required maxLength={2000} rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Instructions and learning task" className="neu-input w-full rounded-xl px-3 py-2 text-sm" />
        <label className="block text-xs text-slate-600 dark:text-[#94A3B8]">Due date (optional)</label>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="neu-input w-full rounded-xl px-3 py-2 text-sm" />
        <button disabled={busy || !classes.length || !assignmentTitle.trim() || !instructions.trim()} className="btn-neu-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Publish assignment'}</button>
      </form>
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="glass-panel rounded-2xl p-5"><h2 className="mb-3 text-base font-bold">Your classes ({classes.length})</h2>
        {classes.length ? classes.map((item) => <div key={item.id} className="border-b border-slate-200/70 py-3 text-sm last:border-0 dark:border-white/10"><p className="font-semibold">{item.title}</p><p className="text-xs text-slate-500">Grade {item.gradeLevel} · {item.stream} · {item.subjectId}</p>{item.joinCode && <p className="mt-1 inline-flex rounded-lg bg-emerald-500/10 px-2 py-1 text-xs font-bold tracking-widest text-emerald-700 dark:text-emerald-300">Student join code: {item.joinCode}</p>}</div>) : <p className="text-sm text-slate-500">No classes created yet.</p>}
      </div>
      <div className="glass-panel rounded-2xl p-5"><h2 className="mb-3 text-base font-bold">Assignments ({assignments.length})</h2>
        {assignments.length ? assignments.map((item) => <div key={item.id} className="border-b border-slate-200/70 py-3 text-sm last:border-0 dark:border-white/10"><p className="font-semibold">{item.title}</p><p className="line-clamp-2 text-xs text-slate-500">{item.instructions}</p><p className="mt-1 text-xs text-slate-500">{classes.find((c) => c.id === item.classId)?.title ?? 'Class'} · {item.dueAtMs ? new Date(item.dueAtMs).toLocaleDateString() : 'No due date'}</p></div>) : <p className="text-sm text-slate-500">No assignments created yet.</p>}
      </div>
    </div>
    <div className="glass-panel rounded-2xl p-5">
      <h2 className="mb-3 text-base font-bold">Class roster ({enrollments.length} students enrolled)</h2>
      {classes.length ? classes.map((item) => {
        const members = enrollments.filter((enrollment) => enrollment.classId === item.id);
        return <div key={item.id} className="border-b border-slate-200/70 py-3 last:border-0 dark:border-white/10">
          <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold">{item.title}</p><span className="text-xs text-slate-500">{members.length} student(s)</span></div>
          {members.length ? <ul className="mt-2 space-y-1">{members.map((member) => <li key={member.id} className="break-all text-xs text-slate-500">Student ID: {member.studentId}</li>)}</ul> : <p className="mt-1 text-xs text-slate-500">No students have joined this class yet.</p>}
        </div>;
      }) : <p className="text-sm text-slate-500">Create a class to start a roster.</p>}
    </div>
    <div className="glass-panel rounded-2xl p-5">
      <h2 className="mb-3 text-base font-bold">Student submissions ({submissions.length})</h2>
      {submissions.length ? submissions.map((item) => (
        <article key={item.id} className="border-b border-slate-200/70 py-3 last:border-0 dark:border-white/10">
          <p className="text-sm font-semibold">{assignments.find((a) => a.id === item.assignmentId)?.title ?? 'Assignment submission'}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{item.responseText}</p>
          <p className="mt-1 break-all text-xs text-slate-500">Student account: {item.studentId} · {item.status}</p>
          {item.status === 'graded' ? <p className="mt-2 text-sm font-semibold">Score: {item.grade ?? '—'}/100 <span className="font-normal">{item.feedback}</span></p> : (
            <div className="mt-3 grid gap-2 sm:grid-cols-[110px_1fr_auto]">
              <input aria-label="Grade out of 100" type="number" min="0" max="100" step="0.5" value={grades[item.id] ?? ''} onChange={(e) => setGrades((old) => ({ ...old, [item.id]: e.target.value }))} placeholder="Score /100" className="neu-input rounded-lg px-3 py-2 text-sm" />
              <input aria-label="Feedback" maxLength={2000} value={feedback[item.id] ?? ''} onChange={(e) => setFeedback((old) => ({ ...old, [item.id]: e.target.value }))} placeholder="Feedback for student" className="neu-input rounded-lg px-3 py-2 text-sm" />
              <button type="button" disabled={busy || grades[item.id] === undefined || grades[item.id].trim() === '' || Number(grades[item.id]) < 0 || Number(grades[item.id]) > 100} onClick={() => gradeSubmission(item)} className="btn-neu-primary rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50">Save grade</button>
            </div>
          )}
        </article>
      )) : <p className="text-sm text-slate-500">No student submissions yet.</p>}
    </div>
  </section>;
}
