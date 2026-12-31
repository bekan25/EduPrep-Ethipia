import { useEffect, useState, type FormEvent } from 'react';
import { FileText, RefreshCw, Upload } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import type { GradeLevel, StudyStream, UserProfile } from '../shared/types.ts';

interface MaterialRecord {
  id: string;
  titleEn: string;
  subjectId: string;
  gradeLevel: GradeLevel;
  stream: StudyStream | 'common';
  chapter: string;
  category: string;
  publicationStatus: 'draft' | 'published';
  sizeBytes: number;
  createdAt?: string;
}

interface Props {
  profile: UserProfile;
  onDataRefreshed: () => Promise<void>;
}

const SUBJECTS = [
  { id: 'math', label: 'Mathematics', stream: 'common' },
  { id: 'english', label: 'English', stream: 'common' },
  { id: 'aptitude', label: 'SAT', stream: 'common' },
  { id: 'biology', label: 'Biology', stream: 'natural' },
  { id: 'chemistry', label: 'Chemistry', stream: 'natural' },
  { id: 'physics', label: 'Physics', stream: 'natural' },
  { id: 'geography', label: 'Geography', stream: 'social' },
  { id: 'history', label: 'History', stream: 'social' },
  { id: 'economics', label: 'Economics', stream: 'social' },
] as const;

async function adminRequest(path: string, init: RequestInit = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in again before uploading.');
  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
  });
  const payload = await response.json().catch(() => ({})) as { error?: string; materials?: MaterialRecord[] };
  if (!response.ok) throw new Error(payload.error || 'The request failed. Please try again.');
  return payload;
}

export function AdminStudyMaterialsPanel({ profile, onDataRefreshed }: Props) {
  const [grade, setGrade] = useState<GradeLevel>(12);
  const [stream, setStream] = useState<StudyStream | 'common'>('natural');
  const [subjectId, setSubjectId] = useState('math');
  const [title, setTitle] = useState('');
  const [chapter, setChapter] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('notes');
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [file, setFile] = useState<File | null>(null);
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadMaterials = async () => {
    try {
      const result = await adminRequest('/api/admin/study-materials');
      setMaterials(result.materials || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load study materials.');
    }
  };

  useEffect(() => { void loadMaterials(); }, []);

  const availableSubjects = SUBJECTS.filter((subject) =>
    stream === 'common' ? subject.stream === 'common' : subject.stream === 'common' || subject.stream === stream,
  );

  const handleUpload = async (event: FormEvent) => {
    event.preventDefault();
    if (!file || !title.trim() || !chapter.trim()) {
      setError('Please select a PDF and complete its title and chapter.');
      return;
    }
    if (file.type !== 'application/pdf' || file.size > 20 * 1024 * 1024) {
      setError('Select a PDF file up to 20 MB.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await adminRequest('/api/admin/study-materials', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/pdf',
          'X-Material-Grade': String(grade),
          'X-Material-Stream': stream,
          'X-Material-Subject': subjectId,
          'X-Material-Title': title.trim(),
          'X-Material-Chapter': chapter.trim(),
          'X-Material-Description': description.trim(),
          'X-Material-Category': category,
          'X-Material-Status': status,
          'X-Material-License': 'EduPrep study material',
        },
        body: file,
      });
      setNotice(status === 'published'
        ? 'PDF uploaded and published. Eligible students can now access it.'
        : 'PDF uploaded as a draft. Students cannot see it until you publish it.');
      setFile(null);
      setTitle('');
      setChapter('');
      setDescription('');
      const input = document.getElementById('admin-study-pdf') as HTMLInputElement | null;
      if (input) input.value = '';
      await Promise.all([loadMaterials(), onDataRefreshed()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-5">
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
            <FileText className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-950 dark:text-[#F8FAFC]">Study Materials Library</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#94A3B8]">Admin-only PDF upload for Grades 9–12. Students only see published materials assigned to their grade and stream.</p>
          </div>
        </div>

        {error && <p role="alert" className="mb-3 rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-200">{error}</p>}
        {notice && <p role="status" className="mb-3 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-200">{notice}</p>}

        <form onSubmit={(event) => void handleUpload(event)} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">Grade
            <select value={grade} onChange={(e) => setGrade(Number(e.target.value) as GradeLevel)} className="neu-input w-full rounded-xl p-3">
              {[9, 10, 11, 12].map((value) => <option key={value} value={value}>Grade {value}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">Stream
            <select value={stream} onChange={(e) => { const next = e.target.value as StudyStream | 'common'; setStream(next); const first = SUBJECTS.find((s) => s.stream === next); if (first) setSubjectId(first.id); }} className="neu-input w-full rounded-xl p-3">
              <option value="natural">Natural Science</option>
              <option value="social">Social Science</option>
              <option value="common">Both streams (common subjects)</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">Subject
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="neu-input w-full rounded-xl p-3">
              {availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.label}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">Material type
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="neu-input w-full rounded-xl p-3">
              <option value="notes">Study notes</option>
              <option value="formula_sheet">Formula sheet</option>
              <option value="revision_guide">Revision guide</option>
              <option value="practice_pack">Practice worksheet</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium sm:col-span-2">Material title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required placeholder="e.g. Grade 12 Mathematics — Integration Notes" className="neu-input w-full rounded-xl p-3" />
          </label>
          <label className="space-y-1 text-sm font-medium sm:col-span-2">Chapter / unit
            <input value={chapter} onChange={(e) => setChapter(e.target.value)} maxLength={120} required placeholder="e.g. Chapter 4: Integration" className="neu-input w-full rounded-xl p-3" />
          </label>
          <label className="space-y-1 text-sm font-medium sm:col-span-2">Description
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} placeholder="Short explanation of what students will learn..." className="neu-input w-full rounded-xl p-3" />
          </label>
          <label className="space-y-1 text-sm font-medium sm:col-span-2">PDF file (max 20 MB)
            <input id="admin-study-pdf" type="file" accept="application/pdf,.pdf" required onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full rounded-xl border border-dashed border-slate-300 p-3 text-sm dark:border-white/15" />
            {file && <span className="block text-xs text-slate-500">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</span>}
          </label>
          <label className="space-y-1 text-sm font-medium">Publish status
            <select value={status} onChange={(e) => setStatus(e.target.value as 'draft' | 'published')} className="neu-input w-full rounded-xl p-3">
              <option value="draft">Save as draft</option>
              <option value="published">Publish to students</option>
            </select>
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={busy || !file} className="btn-neu-primary inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50">
              <Upload className="h-4 w-4" />
              {busy ? 'Uploading PDF...' : status === 'published' ? 'Upload & Publish' : 'Upload as Draft'}
            </button>
          </div>
        </form>
      </div>

      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h3 className="font-bold text-slate-950 dark:text-[#F8FAFC]">Uploaded materials</h3><p className="text-xs text-slate-500">Latest 100 records</p></div>
          <button type="button" onClick={() => void loadMaterials()} className="btn-neu-secondary inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs"><RefreshCw className="h-3.5 w-3.5"/>Refresh</button>
        </div>
        {materials.length === 0 ? <p className="text-sm text-slate-500">No uploaded study materials yet.</p> : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {materials.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.titleEn}</p><p className="mt-1 text-xs text-slate-500">Grade {item.gradeLevel} · {item.stream} · {item.subjectId} · {item.chapter} · {(item.sizeBytes / 1024 / 1024).toFixed(1)} MB</p></div>
              <span className={item.publicationStatus === 'published' ? 'rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300' : 'rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300'}>{item.publicationStatus}</span>
            </div>)}
          </div>
        )}
      </div>
    </section>
  );
}
