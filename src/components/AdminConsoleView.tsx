import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { auth } from '../lib/firebase.ts';
import { AdminStudyMaterialsPanel } from './AdminStudyMaterialsPanel.tsx';
import { Grade10QuestionReviewPanel } from './Grade10QuestionReviewPanel.tsx';
import {
  bulkUploadQuestionsToFirestore,
  fetchAllUsersAdmin,
  fetchAuditLogs,
  seedInitialCurriculum,
  updateUserRoleAdmin,
} from '../lib/firestoreService.ts';
import type {
  AuditLogEntry,
  Difficulty,
  GradeLevel,
  Language,
  QuestionItem,
  QuestionType,
  UserProfile,
  UserRole,
} from '../shared/types.ts';

interface AdminConsoleViewProps {
  profile: UserProfile;
  t: TranslationStrings;
  subjectsCount: number;
  lessonsCount: number;
  questionsCount: number;
  onDataRefreshed: () => Promise<void>;
}

const VALID_SUBJECTS = new Set([
  'math',
  'physics',
  'chemistry',
  'biology',
  'english',
  'aptitude',
  'history',
  'geography',
  'economics',
]);

const VALID_DIFFICULTIES = new Set<Difficulty>(['easy', 'medium', 'hard']);
const VALID_TYPES = new Set<QuestionType>(['mcq', 'true_false', 'numerical']);

const EXAMPLE_PACK: Omit<QuestionItem, 'id' | 'authorId'>[] = [
  {
    sharedContentId: 'PHYS-NEW-101',
    subjectId: 'physics',
    chapter: 'Wave Optics',
    topic: 'Interference & Wavelength',
    difficulty: 'medium',
    questionType: 'mcq',
    promptEn: 'When light passes from air into glass, which property of the light wave stays constant?',
    promptOm: 'Ifni qilleensa irraa gara burcuqqoo (glass) yoo darbu, amalli dambalii ifaa hin jijjiiramne kam?',
    promptAm: 'ብርሃን ከአየር ወደ መስታወት ሲገባ የማይለወጠው የብርሃን ሞገድ ባህሪ የቱ ነው?',
    optionsEn: ['Speed', 'Wavelength', 'Frequency', 'Direction'],
    optionsOm: ['Saffisa', 'Dheerina dambalii', 'Firiikweensii', 'Kallattii'],
    optionsAm: ['ፍጥነት', 'የሞገድ ርዝመት', 'ፍሪኩዌንሲ', 'አቅጣጫ'],
    correctAnswer: 'Frequency',
    explanationEn: 'Frequency is fixed by the light source; speed and wavelength both change in a denser medium.',
    explanationOm: 'Firiikweensiin madda ifaa irratti waan hundaa’uuf hin jijjiiramu; saffisaa fi dheerinni dambalii garuu ni jijjiiramu.',
    explanationAm: 'ፍሪኩዌንሲ በብርሃን ምንጩ ስለሚወሰን አይለወጥም፤ ፍጥነት እና የሞገድ ርዝመት ግን ይቀየራሉ።',
    approvedLanguages: ['en', 'om', 'am'],
    sourceLabel: 'Admin JSON Pack (New Curriculum)',
    verificationStatus: 'verified',
    publicationStatus: 'published',
  },
  {
    sharedContentId: 'ECON-NEW-102',
    subjectId: 'economics',
    chapter: 'International Trade',
    topic: 'Exchange Rates',
    difficulty: 'easy',
    questionType: 'mcq',
    promptEn: 'If a country’s currency depreciates, its exports generally become:',
    promptOm: 'Gatiin maallaqa biyya tokkoo yoo gadi bu’u (depreciation), meeshaaleen alaa ergaman (exports):',
    promptAm: 'የአንድ ሀገር ገንዘብ ዋጋ ሲቀንስ (depreciation) የሀገሪቱ የወጪ ንግድ ምርቶች:',
    optionsEn: ['More expensive abroad', 'Cheaper for foreign buyers', 'Illegal to trade', 'Unchanged in price'],
    optionsOm: ['Biyya alaatti miyaa’aa ta’u', 'Bittoota alaatiif rakasa ta’u', 'Hin gurguraman', 'Hin jijjiiraman'],
    optionsAm: ['በውጭ ሀገር ይወደዳሉ', 'ለውጭ ገዢዎች ርካሽ ይሆናሉ', 'አይሸጡም', 'ዋጋቸው አይለወጥም'],
    correctAnswer: 'Cheaper for foreign buyers',
    explanationEn: 'A weaker local currency lets foreign buyers purchase the same goods with fewer units of their own currency.',
    explanationOm: 'Maallaqni biyya keessaa yoo laafu bittoonni alaa maallaqa xiqqaan bituu danda’u.',
    explanationAm: 'የሀገር ውስጥ ገንዘብ ሲዳከም የውጭ ገዢዎች በአነስተኛ የውጭ ምንዛሪ እቃዎቹን መግዛት ይችላሉ።',
    approvedLanguages: ['en', 'om', 'am'],
    sourceLabel: 'Admin JSON Pack (New Curriculum)',
    verificationStatus: 'verified',
    publicationStatus: 'published',
  },
];

interface ParsedPackResult {
  valid: Omit<QuestionItem, 'id' | 'authorId'>[];
  errors: string[];
  parseError: string | null;
}

function parseQuestionPack(rawJson: string): ParsedPackResult {
  const trimmed = rawJson.trim();
  if (!trimmed) return { valid: [], errors: [], parseError: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      valid: [],
      errors: [],
      parseError: err instanceof Error ? err.message : 'Invalid JSON syntax.',
    };
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === 'object' &&
        'questions' in parsed &&
        Array.isArray((parsed as { questions: unknown }).questions)
      ? (parsed as { questions: unknown[] }).questions
      : null;

  if (!list) {
    return {
      valid: [],
      errors: [],
      parseError: 'Expected a JSON array [...] or an object with a "questions": [...] array.',
    };
  }

  const valid: Omit<QuestionItem, 'id' | 'authorId'>[] = [];
  const errors: string[] = [];

  list.forEach((entry, idx) => {
    const label = `Item #${idx + 1}`;
    if (!entry || typeof entry !== 'object') {
      errors.push(`${label}: Must be a JSON object.`);
      return;
    }
    const obj = entry as Record<string, unknown>;
    const subjectId = typeof obj.subjectId === 'string' ? obj.subjectId.trim().toLowerCase() : '';
    const chapter = typeof obj.chapter === 'string' ? obj.chapter.trim() : '';
    const topic = typeof obj.topic === 'string' ? obj.topic.trim() : '';
    const promptEn = typeof obj.promptEn === 'string' ? obj.promptEn.trim() : '';
    const correctAnswer = typeof obj.correctAnswer === 'string' ? obj.correctAnswer.trim() : '';
    const explanationEn = typeof obj.explanationEn === 'string' ? obj.explanationEn.trim() : '';
    const gradeLevelRaw = obj.gradeLevel;
    const gradeLevel: GradeLevel | undefined =
      gradeLevelRaw === 9 || gradeLevelRaw === 10 || gradeLevelRaw === 11 || gradeLevelRaw === 12
        ? gradeLevelRaw
        : undefined;
    if (gradeLevelRaw !== undefined && gradeLevel === undefined) {
      errors.push(`${label}: gradeLevel must be 9, 10, 11, or 12.`);
      return;
    }

    if (!VALID_SUBJECTS.has(subjectId)) {
      errors.push(
        `${label}: Invalid subjectId "${subjectId || '(empty)'}". Use math, physics, chemistry, biology, english, aptitude, history, geography, or economics.`,
      );
      return;
    }
    if (!chapter || !topic || !promptEn || !correctAnswer || !explanationEn) {
      errors.push(
        `${label}: Missing required field (chapter, topic, promptEn, correctAnswer, or explanationEn).`,
      );
      return;
    }

    const difficultyRaw = typeof obj.difficulty === 'string' ? obj.difficulty.toLowerCase() : 'medium';
    const difficulty: Difficulty = VALID_DIFFICULTIES.has(difficultyRaw as Difficulty)
      ? (difficultyRaw as Difficulty)
      : 'medium';

    const typeRaw = typeof obj.questionType === 'string' ? obj.questionType.toLowerCase() : 'mcq';
    const questionType: QuestionType = VALID_TYPES.has(typeRaw as QuestionType)
      ? (typeRaw as QuestionType)
      : 'mcq';

    const toStringArray = (val: unknown): string[] =>
      Array.isArray(val) ? val.filter((v): v is string => typeof v === 'string').slice(0, 6) : [];

    const optionsEn = toStringArray(obj.optionsEn);
    const optionsOm = toStringArray(obj.optionsOm);
    const optionsAm = toStringArray(obj.optionsAm);

    if (questionType === 'mcq' && optionsEn.length < 2) {
      errors.push(`${label}: MCQ questions must include at least 2 options in optionsEn.`);
      return;
    }

    const promptOm = typeof obj.promptOm === 'string' ? obj.promptOm.trim() : '';
    const promptAm = typeof obj.promptAm === 'string' ? obj.promptAm.trim() : '';
    const explanationOm = typeof obj.explanationOm === 'string' ? obj.explanationOm.trim() : '';
    const explanationAm = typeof obj.explanationAm === 'string' ? obj.explanationAm.trim() : '';

    const approvedLanguages: Language[] = ['en'];
    if (promptOm && explanationOm) approvedLanguages.push('om');
    if (promptAm && explanationAm) approvedLanguages.push('am');

    const sharedContentId =
      typeof obj.sharedContentId === 'string' && obj.sharedContentId.trim()
        ? obj.sharedContentId.trim().slice(0, 80)
        : `${subjectId.toUpperCase()}-PACK-${Date.now()}-${idx + 1}`.slice(0, 80);

    const sourceLabel =
      typeof obj.sourceLabel === 'string' && obj.sourceLabel.trim()
        ? obj.sourceLabel.trim().slice(0, 120)
        : 'Admin JSON Pack (New Curriculum)';

    valid.push({
      sharedContentId,
      subjectId,
      gradeLevel,
      chapter,
      topic,
      difficulty,
      questionType,
      promptEn,
      promptOm,
      promptAm,
      optionsEn,
      optionsOm,
      optionsAm,
      correctAnswer,
      explanationEn,
      explanationOm,
      explanationAm,
      approvedLanguages,
      sourceLabel,
      verificationStatus:
        obj.verificationStatus === 'pending' || obj.verificationStatus === 'rejected'
          ? obj.verificationStatus
          : 'verified',
      publicationStatus: obj.publicationStatus === 'draft' ? 'draft' : 'published',
    });
  });

  return { valid, errors, parseError: null };
}

export function AdminConsoleView({
  profile,
  t,
  subjectsCount,
  lessonsCount,
  questionsCount,
  onDataRefreshed,
}: AdminConsoleViewProps) {
  const [tab, setTab] = useState<'overview' | 'upload' | 'materials' | 'users' | 'audit' | 'grade10'>('grade10');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // JSON Question Pack Uploader state
  const [jsonText, setJsonText] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [u, l] = await Promise.all([fetchAllUsersAdmin(), fetchAuditLogs()]);
      setUsers(u);
      setLogs(l);
    } catch {
      setErrorNotice('Could not load admin records. Confirm your account has administrator privileges.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (profile.role === 'admin') {
      void loadAdminData();
    }
  }, [profile.role]);

  const parsedPack = useMemo(() => parseQuestionPack(jsonText), [jsonText]);

  const subjectBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of parsedPack.valid) {
      counts[q.subjectId] = (counts[q.subjectId] ?? 0) + 1;
    }
    return Object.entries(counts);
  }, [parsedPack.valid]);

  if (profile.role !== 'admin') {
    return (
      <div className="glass-panel rounded-2xl p-8 animate-fade-up">
        <h1 className="text-xl font-bold text-slate-950 dark:text-[#F8FAFC]">{t.admin.title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#94A3B8]">
          This hidden /admin route is restricted strictly to authorized EduPrep Ethiopia administrators.
        </p>
      </div>
    );
  }

  const handleSeed = async () => {
    setLoading(true);
    setNotice(null);
    setErrorNotice(null);
    try {
      await seedInitialCurriculum(profile.uid);
      await onDataRefreshed();
      await loadAdminData();
      setNotice('Grade 12 New Curriculum subjects, lessons, all 41+ trilingual sample questions, and resources synced to Firestore.');
    } catch {
      setErrorNotice('Seeding failed. Check Firestore permissions.');
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (targetUid: string, nextRole: UserRole) => {
    setNotice(null);
    setErrorNotice(null);
    try {
      await updateUserRoleAdmin(profile, targetUid, nextRole);
      await loadAdminData();
      setNotice('Updated user role and recorded audit log entry.');
    } catch {
      setErrorNotice('Failed to update role.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    setErrorNotice(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setJsonText(content);
    };
    reader.onerror = () => {
      setErrorNotice('Could not read the selected JSON file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([JSON.stringify(EXAMPLE_PACK, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eduprep-question-pack-template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUploadPack = async () => {
    if (parsedPack.valid.length === 0) return;
    setUploading(true);
    setNotice(null);
    setErrorNotice(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in again before uploading.');
      const idToken = await user.getIdToken();
      const response = await fetch('/api/admin/question-bank/import-pack', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ questions: parsedPack.valid }),
        cache: 'no-store',
      });
      const result = await response.json() as { imported?: number; error?: string };
      if (!response.ok) throw new Error(result.error || 'The server could not save this question pack.');
      await onDataRefreshed();
      await loadAdminData();
      setNotice(
        `Uploaded ${result.imported ?? parsedPack.valid.length} question(s) securely through the admin API to Firestore. Admin-approved items are published.`,
      );
      setJsonText('');
    } catch (err) {
      setErrorNotice(
        err instanceof Error
          ? `Upload failed: ${err.message}`
          : 'Upload failed. Check Firestore security rules and network connection.',
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-5 dark:border-white/10">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-[#34D399]">
            Hidden Route · /admin
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-[#F8FAFC]">
            {t.admin.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#94A3B8]">
            Manage curriculum packs, securely upload JSON question banks to Firestore, and review system logs.
          </p>
        </div>

        <div className="neu-well inline-flex flex-wrap items-center gap-1 rounded-xl p-1">
          {([
            ['grade10', 'Grade 10 Review'],
            ['upload', 'JSON Upload'],
            ['materials', 'Study Materials'],
            ['overview', t.admin.overview],
            ['users', t.admin.users],
            ['audit', t.admin.auditLogs],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                tab === key
                  ? 'pill-glow-active'
                  : 'text-slate-600 hover:text-slate-950 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="glass-panel flex items-start gap-2.5 rounded-xl border-emerald-400/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {errorNotice && (
        <div className="glass-panel flex items-start gap-2.5 rounded-xl border-rose-400/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
          <span>{errorNotice}</span>
        </div>
      )}

      {tab === 'grade10' && <Grade10QuestionReviewPanel onPublished={onDataRefreshed} />}

      {tab === 'materials' && (
        <AdminStudyMaterialsPanel profile={profile} onDataRefreshed={onDataRefreshed} />
      )}

      {tab === 'upload' && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-950 dark:text-[#F8FAFC]">
                  <FileJson className="h-5 w-5 text-[#10B981]" aria-hidden="true" />
                  <span>JSON Question Pack Uploader (Secure Firestore API)</span>
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-[#94A3B8]">
                  Paste a JSON array of questions (or upload a <code className="font-mono">.json</code> file) to validate and send validated trilingual OM / AM / EN question packs securely to Firestore <code className="font-mono">questions</code> collection.
                <p className="mt-2 text-xs leading-5 text-cyan-700 dark:text-cyan-300">
                  For the Grade 9–12 Exam Coach, include <code className="font-mono">"gradeLevel": 9</code>, <code className="font-mono">10</code>, <code className="font-mono">11</code>, or <code className="font-mono">12</code> on every question. Items without this tag remain usable in the Question Bank but are excluded from grade-specific diagnostic coverage.
                </p>
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setJsonText(JSON.stringify(EXAMPLE_PACK, null, 2))}
                  className="btn-neu-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <FileJson className="h-3.5 w-3.5 text-[#06B6D4]" aria-hidden="true" />
                  <span>Load Example</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="btn-neu-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                  <span>Template JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-neu-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Choose .json File</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>
            </div>

            <textarea
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              rows={12}
              spellCheck={false}
              placeholder='Paste JSON question array here, e.g. [{ "subjectId": "physics", "gradeLevel": 12, "chapter": "Optics", "topic": "Wave Optics", "difficulty": "medium", "questionType": "mcq", "promptEn": "...", "promptOm": "...", "promptAm": "...", "optionsEn": ["A","B","C","D"], "correctAnswer": "A", "explanationEn": "...", "explanationOm": "...", "explanationAm": "..." }]'
              className="neu-input w-full rounded-2xl p-4 font-mono text-xs leading-relaxed"
            />

            {/* Live validation status */}
            {jsonText.trim() && (
              <div className="neu-well rounded-2xl p-4 space-y-3">
                {parsedPack.parseError ? (
                  <p className="flex items-start gap-2 text-xs font-medium text-rose-600 dark:text-rose-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>JSON Syntax Error: {parsedPack.parseError}</span>
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                        <span className="text-emerald-700 dark:text-[#34D399]">
                          {parsedPack.valid.length} valid question(s) ready
                        </span>
                        {parsedPack.errors.length > 0 && (
                          <span className="text-amber-600 dark:text-amber-300">
                            {parsedPack.errors.length} skipped with issues
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                        Trilingual (OM+AM+EN):{' '}
                        {parsedPack.valid.filter((q) => q.approvedLanguages.length === 3).length}/
                        {parsedPack.valid.length}
                      </span>
                    </div>

                    {subjectBreakdown.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {subjectBreakdown.map(([subj, count]) => (
                          <span
                            key={subj}
                            className="rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#059669] dark:text-[#34D399]"
                          >
                            {subj}: {count}
                          </span>
                        ))}
                      </div>
                    )}

                    {parsedPack.errors.length > 0 && (
                      <ul className="space-y-1 text-xs text-amber-700 dark:text-amber-300">
                        {parsedPack.errors.slice(0, 6).map((err, i) => (
                          <li key={i}>• {err}</li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                Uploaded questions use <code className="font-mono">sharedContentId</code> as their document ID, so re-uploading updates safely without duplicates.
              </p>
              <button
                type="button"
                disabled={uploading || parsedPack.valid.length === 0}
                onClick={() => void handleUploadPack()}
                className="btn-neu-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>
                  {uploading
                    ? 'Uploading to Firebase...'
                    : `Upload ${parsedPack.valid.length || ''} Question${parsedPack.valid.length === 1 ? '' : 's'} to Firebase`}
                </span>
              </button>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-[#F8FAFC]">
              One-Click Sync Built-In New Curriculum Pack
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#94A3B8]">
              Also sync the expanded built-in dataset ({questionsCount} currently loaded across Natural &amp; Social Science subjects) into Firestore without overwriting existing timestamps.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSeed()}
              className="btn-neu-secondary mt-3 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              <Database className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              <span>{loading ? 'Syncing...' : t.admin.seedDatabase}</span>
            </button>
          </div>
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Registered Users</p>
              <p className="mt-2 font-mono text-3xl font-bold text-slate-950 dark:text-[#F8FAFC] tabular-nums">{users.length}</p>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Active Subjects</p>
              <p className="mt-2 font-mono text-3xl font-bold text-emerald-700 dark:text-[#34D399] tabular-nums">{subjectsCount}</p>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Lessons Available</p>
              <p className="mt-2 font-mono text-3xl font-bold text-cyan-700 dark:text-[#22D3EE] tabular-nums">{lessonsCount}</p>
            </div>
            <div className="glass-panel glass-panel-hover rounded-2xl p-5">
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Question Bank</p>
              <p className="mt-2 font-mono text-3xl font-bold text-slate-950 dark:text-[#F8FAFC] tabular-nums">{questionsCount}</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <h2 className="text-base font-semibold text-slate-950 dark:text-[#F8FAFC]">
              Curriculum Synchronization
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-[#94A3B8]">
              Populate Firestore with the expanded Grade 12 subjects, multilingual lessons, trilingual New Curriculum practice questions, and study resources.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleSeed()}
                className="btn-neu-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm disabled:opacity-60"
              >
                <Database className="h-4 w-4" aria-hidden="true" />
                <span>{loading ? 'Syncing...' : t.admin.seedDatabase}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadAdminData()}
                className="btn-neu-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="glass-panel overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/80 text-xs font-medium text-slate-500 dark:border-white/10 dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3.5">Name</th>
                <th className="px-4 py-3.5">Email</th>
                <th className="px-4 py-3.5">Stream</th>
                <th className="px-4 py-3.5">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.07]">
              {users.map((u) => (
                <tr key={u.uid} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                  <td className="px-4 py-3 font-medium text-slate-950 dark:text-[#F8FAFC]">{u.displayName}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-[#94A3B8]">{u.email}</td>
                  <td className="px-4 py-3 text-xs capitalize text-slate-500 dark:text-[#94A3B8]">{u.stream}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Role for ${u.displayName}`}
                      value={u.role}
                      onChange={(e) => void handleRoleChange(u.uid, e.target.value as UserRole)}
                      className="neu-input rounded-lg px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="student" className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">student</option>
                      <option value="teacher" className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">teacher</option>
                      <option value="admin" className="bg-white text-slate-900 dark:bg-[#0B1224] dark:text-[#F8FAFC]">admin</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="glass-panel overflow-x-auto rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/80 text-xs font-medium text-slate-500 dark:border-white/10 dark:text-[#94A3B8]">
              <tr>
                <th className="px-4 py-3.5">Action</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.07]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-[#94A3B8]">
                    No audit logs recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-mono text-xs text-emerald-700 dark:text-[#22D3EE]">{log.action}</td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-500 dark:text-[#94A3B8]">{log.actorRole}</td>
                    <td className="px-4 py-3 text-xs text-slate-700 dark:text-[#F8FAFC]">{log.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
