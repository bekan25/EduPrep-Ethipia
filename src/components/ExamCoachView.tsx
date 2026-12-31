import { useMemo, useState } from 'react';
import { apiFetch } from '../lib/apiClient.ts';
import { AlertCircle, ArrowRight, BrainCircuit, CheckCircle2, Target, TrendingUp } from 'lucide-react';
import type { ExamAttemptRecord, GradeLevel, Language, QuestionItem, Subject, UserProfile } from '../shared/types.ts';
import { Button, Card, ProgressBar } from './ui/index.ts';

interface Props {
  profile: UserProfile;
  attempts: ExamAttemptRecord[];
  subjects: Subject[];
  questions: QuestionItem[];
  lang: Language;
  onStartMicroQuiz: (target: { subjectId?: string; topic?: string }) => void;
  onDiagnosticStarted: () => void;
}
interface TopicRow { subjectId: string; topic: string; correct: number; total: number; percent: number }

const words = {
  en: { eyebrow:'PERSONAL EXAM COACH', title:'Prepare smarter for the Grade 12 entrance exam', intro:'The entrance exam covers learning from Grades 9–12. Your coach uses completed practice results to find gaps and guide your next revision.', candidate:'Candidate', scope:'Curriculum scope', grades:'Grades 9–12', stream:'Stream', natural:'Natural Science', social:'Social Science', evidence:'Your learning evidence', exams:'Completed exams', average:'Average score', coverage:'Diagnostic question coverage', coverageHint:'Only verified, published questions with an explicit grade tag are counted. Untagged questions are not guessed.', grade:'Grade', verifiedItems:'verified questions', noCoverage:'No verified grade-tagged questions yet', topics:'Topics to revise first', hint:'Based on your completed exam results. Start with the lowest score.', noAttempts:'No completed exam results yet', noAttemptsHint:'Complete a mock exam first. Your coach will then use your actual results to identify revision priorities.', startExam:'Start a quick practice quiz', noTopics:'Topic analysis appears after you complete an exam with topic-level results.', practice:'Practice this topic', focus:'Needs attention', strong:'Relatively strong', next:'Recommended next step', nextHint:'Revise the weakest topic, then take a short quiz to check your progress.', recent:'Recent result', notPrediction:'Revision guidance only — not an official entrance-exam prediction.', questions:'questions' },
  om: { eyebrow:'LEELLISTUU QORMAATA DHUNFAA', title:'Qormaata seensaa Kutaa 12ffaa sirriitti qophaa’i', intro:'Qormaanni seensaa qabiyyee barnootaa Kutaa 9–12 hammata. Leellistuun kun bu’aa shaakala ati xumurte irraa bakka dadhabde adda baasa.', candidate:'Barataa', scope:'Daangaa barnootaa', grades:'Kutaa 9–12', stream:'Damee', natural:'Saayinsii Uumamaa', social:'Saayinsii Hawaasaa', evidence:'Ragaa barnoota kee', exams:'Qormaata xumurame', average:'Giddugaleessa qabxii', coverage:'Gaaffilee qormaata qorannoo', coverageHint:'Gaaffilee mirkanaa’anii maxxanfaman kan sadarkaan kutaa isaanii ifatti galmaa’e qofa lakkaa’a. Gaaffii sadarkaan isaa hin beekamne hin tilmaamu.', grade:'Kutaa', verifiedItems:'gaaffii mirkanaa’e', noCoverage:'Gaaffiin sadarkaa kutaa isaa mirkanaa’e ammatti hin jiru', topics:'Mata-dureewwan dursee irra deebi’uu qabdu', hint:'Bu’aa qormaata xumurte irratti hundaa’a; qabxii gadi aanaa irraa jalqabi.', noAttempts:'Bu’aan qormaataa ammatti hin jiru', noAttemptsHint:'Jalqaba mock exam xumuri. Sana booda leellistuun kun bu’aa kee dhugaa irraa waan irra deebi’uu qabdu adda baasa.', startExam:'Shaakala gabaabaa jalqabi', noTopics:'Xiinxalli mata-duree erga qormaata bu’aa mata-duree qabu xumurtetti mul’ata.', practice:'Mata-duree kana shaakali', focus:'Xiyyeeffannoo barbaada', strong:'Gaarii', next:'Tarkaanfii itti aanu', nextHint:'Mata-duree dadhabaa irra deebi’i; itti aansuun quiz gabaabaa fudhadhu.', recent:'Bu’aa dhihoo', notPrediction:'Qajeelfama irra-deebii qofa; tilmaama qormaata seensaa mootummaa miti.', questions:'gaaffii' },
  am: { eyebrow:'የግል የፈተና አሰልጣኝ', title:'ለ12ኛ ክፍል መግቢያ ፈተና በብልሃት ይዘጋጁ', intro:'የመግቢያ ፈተናው ከ9–12ኛ ክፍል የተማሩትን ይዘቶች ያካትታል። አሰልጣኙ የልምምድ ውጤቶችዎን ተጠቅሞ የሚያስቸግሩዎትን ርዕሶች ይለያል።', candidate:'ተማሪ', scope:'የትምህርት ወሰን', grades:'9–12ኛ ክፍል', stream:'ዘርፍ', natural:'የተፈጥሮ ሳይንስ', social:'ማህበራዊ ሳይንስ', evidence:'የትምህርት ማስረጃዎ', exams:'የተጠናቀቁ ፈተናዎች', average:'አማካይ ውጤት', coverage:'የዲያግኖስቲክ ጥያቄ ሽፋን', coverageHint:'የተረጋገጡ፣ የታተሙ እና የክፍል መለያ ያላቸው ጥያቄዎች ብቻ ይቆጠራሉ።', grade:'ክፍል', verifiedItems:'የተረጋገጡ ጥያቄዎች', noCoverage:'ገና የተረጋገጡ የክፍል መለያ ያላቸው ጥያቄዎች የሉም', topics:'መጀመሪያ መድገም ያለብዎት ርዕሶች', hint:'በተጠናቀቁ ውጤቶች የተደረደሩ።', noAttempts:'ገና የተጠናቀቀ ውጤት የለም', noAttemptsHint:'መጀመሪያ የልምምድ ፈተና ይውሰዱ። ከዚያ አሰልጣኙ በእውነተኛ ውጤቶችዎ ላይ ተመስርቶ የሚደገሙ ርዕሶችን ይለያል።', startExam:'ፈጣን የልምምድ ፈተና ይጀምሩ', noTopics:'የርዕስ ትንተና የሚታየው የርዕስ ውጤት ያለውን ፈተና ከጨረሱ በኋላ ነው።', practice:'ይህን ርዕስ ይለማመዱ', focus:'ተጨማሪ ትኩረት ይፈልጋል', strong:'ጥሩ', next:'ቀጣይ እርምጃ', nextHint:'ደካማውን ርዕስ ይድገሙ፣ ከዚያ አጭር ፈተና ይውሰዱ።', recent:'የቅርብ ጊዜ ውጤት', notPrediction:'የመድገሚያ መመሪያ ብቻ ነው፤ ይፋዊ ትንበያ አይደለም።', questions:'ጥያቄዎች' }
} as const;

export function ExamCoachView({ profile, attempts, subjects, questions, lang, onStartMicroQuiz, onDiagnosticStarted }: Props) {
  const [diagnosticLoading, setDiagnosticLoading] = useState(false);
  const [diagnosticError, setDiagnosticError] = useState('');
  const t=words[lang];
  const completed=useMemo(()=>attempts.filter(a=>a.status==='submitted'),[attempts]);
  const topics=useMemo(()=>{
    const map=new Map<string,{subjectId:string;topic:string;correct:number;total:number}>();
    completed.forEach(a=>(a.topicSummary??[]).forEach(row=>{
      if(!row.topic.trim()||row.total<=0)return;
      const key=row.subjectId+'::'+row.topic.toLowerCase();
      const old=map.get(key)??{subjectId:row.subjectId,topic:row.topic,correct:0,total:0};
      old.correct+=Math.max(0,row.correct); old.total+=Math.max(0,row.total); map.set(key,old);
    }));
    return [...map.values()].map(x=>({...x,percent:Math.round(x.correct/Math.max(1,x.total)*100)} as TopicRow)).sort((a,b)=>a.percent-b.percent||b.total-a.total).slice(0,8);
  },[completed]);
  const avg=completed.length?Math.round(completed.reduce((s,a)=>s+a.scorePercent,0)/completed.length):null;
  const gradeCoverage = ([9, 10, 11, 12] as GradeLevel[]).map((grade) => {
    const eligibleSubjects = new Set(subjects.filter((subject) => {
      const grades = subject.grades?.length ? subject.grades : [12];
      const streamAllowed = grade < 11 || subject.stream === 'common' || subject.stream === 'general' || subject.stream === profile.stream;
      return subject.active && grades.includes(grade) && streamAllowed;
    }).map((subject) => subject.id));
    const count = questions.filter((question) =>
      question.gradeLevel === grade &&
      eligibleSubjects.has(question.subjectId) &&
      question.verificationStatus === 'verified' &&
      question.publicationStatus === 'published' &&
      question.reviewStatus !== 'rejected'
    ).length;
    return { grade, count };
  });
  const taggedQuestionCount = gradeCoverage.reduce((sum, item) => sum + item.count, 0);
  const startDiagnostic = async () => {
    setDiagnosticLoading(true);
    setDiagnosticError('');
    try {
      const response = await apiFetch('/api/exams/diagnostic/start', {
        method: 'POST',
        body: JSON.stringify({
          gradeLevel: profile.gradeLevel ?? 12,
          stream: profile.stream,
          language: lang,
          questionCount: 30,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setDiagnosticError(payload.message || payload.error || 'Could not start the diagnostic exam.');
        return;
      }
      onDiagnosticStarted();
    } catch {
      setDiagnosticError('Network error. Check your connection and try again.');
    } finally {
      setDiagnosticLoading(false);
    }
  };
  const subjectName=(id:string)=>{const s=subjects.find(x=>x.id===id);return !s?'Subject':lang==='om'?(s.titleOm||s.titleEn):lang==='am'?(s.titleAm||s.titleEn):s.titleEn;};
  return <div className="space-y-5">
    <section className="relative isolate overflow-hidden rounded-[1.75rem] border border-slate-700/70 bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.22),transparent_42%),linear-gradient(125deg,#071827_0%,#102a43_52%,#172554_100%)] p-5 text-white shadow-[0_20px_55px_-25px_rgba(8,47,73,0.55)] sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-cyan-300/15 blur-3xl"/><div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-indigo-400/10 blur-3xl"/>
      <div className="relative flex items-start gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-200/25 bg-cyan-300/10 shadow-inner shadow-cyan-100/5"><BrainCircuit className="h-6 w-6 text-cyan-200"/></div><div className="min-w-0"><p className="text-[10px] font-extrabold tracking-[0.2em] text-cyan-200">{t.eyebrow}</p><h1 className="mt-2 max-w-3xl !text-2xl !font-extrabold !leading-tight !tracking-tight !text-white sm:!text-3xl">{t.title}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">{t.intro}</p></div></div>
      <div className="relative mt-7 grid grid-cols-1 gap-2 sm:max-w-2xl sm:grid-cols-3"><div className="rounded-xl border border-white/10 bg-white/5 p-3"><p className="text-[11px] text-slate-400">{t.candidate}</p><p className="mt-1 font-semibold">Grade {profile.gradeLevel??12}</p></div><div className="rounded-xl border border-white/10 bg-white/5 p-3"><p className="text-[11px] text-slate-400">{t.scope}</p><p className="mt-1 font-semibold">{t.grades}</p></div><div className="rounded-xl border border-white/10 bg-white/[0.07] p-3"><p className="text-[11px] text-slate-400">{t.stream}</p><p className="mt-1 font-semibold">{profile.stream==='natural'?t.natural:t.social}</p></div></div>
    </section>
    <section className="grid gap-3 sm:grid-cols-2"><Card padding="lg"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2 text-[var(--text-secondary)]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><Target className="h-4 w-4"/></span><span className="text-xs font-semibold">{t.exams}</span></div><span className="rounded-full bg-[var(--bg-surface-muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-muted)]">ACTIVITY</span></div><p className="mt-4 text-3xl font-extrabold tabular-nums tracking-tight text-[var(--text-primary)]">{completed.length}</p><p className="mt-1 text-xs text-[var(--text-muted)]">{t.evidence}</p></Card><Card padding="lg"><div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2 text-[var(--text-secondary)]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-700"><TrendingUp className="h-4 w-4"/></span><span className="text-xs font-semibold">{t.average}</span></div><span className="rounded-full bg-[var(--bg-surface-muted)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-muted)]">YOUR SCORE</span></div><p className="mt-4 text-3xl font-extrabold tabular-nums tracking-tight text-[var(--text-primary)]">{avg===null?'—':avg+'%'}</p><p className="mt-1 text-xs text-[var(--text-muted)]">{t.notPrediction}</p></Card></section>
    <section>
      <div className="mb-4">
        <h2 className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">{t.coverage}</h2>
        <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">{t.coverageHint}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {gradeCoverage.map((item) => (
          <Card key={item.grade} padding="md">
            <p className="text-xs font-semibold text-[var(--text-muted)]">{t.grade} {item.grade}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--text-primary)]">{item.count}</p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">{t.verifiedItems}</p>
          </Card>
        ))}
      </div>
      <div className="mt-4">
        <Button className="min-h-11 rounded-xl shadow-sm" onClick={() => void startDiagnostic()} disabled={diagnosticLoading}>
          {diagnosticLoading ? 'Preparing diagnostic…' : 'Start verified diagnostic exam'}
          <ArrowRight className="ml-2 h-4 w-4"/>
        </Button>
        {diagnosticError && <p role="alert" className="mt-2 text-xs leading-5 text-amber-600">{diagnosticError}</p>}
      </div>
      {taggedQuestionCount === 0 && (
        <p className="mt-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-xs leading-5 text-[var(--text-secondary)]">{t.noCoverage}</p>
      )}
    </section>
    {completed.length===0?<Card padding="lg"><div className="flex items-start gap-3"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500"/><div><h2 className="font-semibold text-[var(--text-primary)]">{t.noAttempts}</h2><p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">{t.noAttemptsHint}</p><Button className="mt-4" onClick={()=>onStartMicroQuiz({})}>{t.startExam}<ArrowRight className="ml-2 h-4 w-4"/></Button></div></div></Card>:<>
      <section><div className="mb-3"><h2 className="text-lg font-bold text-[var(--text-primary)]">{t.topics}</h2><p className="mt-1 text-xs text-[var(--text-muted)]">{t.hint}</p></div>{topics.length===0?<Card padding="lg"><p className="text-sm text-[var(--text-secondary)]">{t.noTopics}</p></Card>:<div className="grid gap-3 md:grid-cols-2">{topics.map(item=><Card key={item.subjectId+'-'+item.topic} padding="md"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-[var(--text-primary)]">{item.topic}</p><p className="mt-1 text-xs text-[var(--text-muted)]">{subjectName(item.subjectId)} · {item.correct}/{item.total} {t.questions}</p></div><span className={`shrink-0 text-sm font-bold tabular-nums ${item.percent<60?'text-amber-500':'text-emerald-500'}`}>{item.percent}%</span></div><ProgressBar value={item.percent} size="sm" tone={item.percent<60?'amber':'primary'}/><p className="mt-2 text-[11px] font-medium text-[var(--text-muted)]">{item.percent<60?t.focus:t.strong}</p><Button className="mt-3" variant="secondary" size="sm" fullWidth onClick={()=>onStartMicroQuiz({subjectId:item.subjectId,topic:item.topic})}>{t.practice}<ArrowRight className="ml-2 h-3.5 w-3.5"/></Button></Card>)}</div>}</section>
      <Card padding="lg"><div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500"/><div><h2 className="font-semibold text-[var(--text-primary)]">{t.next}</h2><p className="mt-1 text-sm leading-6 text-[var(--text-secondary)]">{t.nextHint}</p>{completed[0]&&<p className="mt-2 text-xs text-[var(--text-muted)]">{t.recent}: {completed[0].examTitle} · {completed[0].scorePercent}%</p>}</div></div></Card>
    </>}
  </div>;
}
