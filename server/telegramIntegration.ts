import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { Router, type Request, type Response } from 'express';
import { getApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { GoogleGenAI } from '@google/genai';

const tutor = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

type Button = { text: string; url: string } | { text: string; web_app: { url: string } };
type Update = { message?: { text?: string; chat: { id: number }; from?: { id?: number; first_name?: string } }; callback_query?: { id: string; data?: string; from: { id: number; first_name?: string }; message?: { chat: { id: number } } }; poll_answer?: { poll_id: string; user: { id: number; first_name?: string }; option_ids: number[] } };
type QuestionDoc = {
  promptEn?: string; promptOm?: string; optionsEn?: string[]; optionsOm?: string[];
  correctAnswer?: string; explanationEn?: string; explanationOm?: string;
  subjectId?: string; gradeLevel?: number; verificationStatus?: string;
  publicationStatus?: string; sourceLabel?: string;
};
const router = Router();

function httpsUrl(value?: string): string | null {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === 'https:' ? url.toString() : null; }
  catch { return null; }
}
function equalSecret(a: string, b: string): boolean {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}
async function api<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('Telegram bot is not configured.');
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
  });
  const result = await response.json() as { ok: boolean; result?: T; description?: string };
  if (!response.ok || !result.ok) throw new Error(result.description || 'Telegram API request failed.');
  return result.result as T;
}
function verifyInitData(initData: string, token: string): Record<string, unknown> | null {
  if (!initData || initData.length > 8192) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;
  params.delete('hash');
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k,v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const expected = crypto.createHmac('sha256', secret).update(check).digest('hex');
  if (!equalSecret(expected, hash.toLowerCase())) return null;
  const authDate = Number(params.get('auth_date'));
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 30 || now - authDate > 86_400) return null;
  try {
    const user = JSON.parse(params.get('user') || 'null') as Record<string, unknown> | null;
    return user && typeof user.id === 'number'
      ? { id: user.id, first_name: user.first_name, username: user.username, auth_date: authDate }
      : null;
  } catch { return null; }
}

function database() {
  const app = getApps().length ? getApp() : getApp();
  return getFirestore(app);
}
async function sendText(chatId: number, text: string, replyMarkup?: Record<string, unknown>) {
  await api('sendMessage', {
    chat_id: chatId, text: text.slice(0, 3900), disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

type StudentProfile = { grade?: number; subject?: string; stream?: 'natural' | 'social' | 'both'; location?: 'ethiopia' | 'abroad'; chatId?: number; notificationsEnabled?: boolean; xp?: number; streak?: number; bestStreak?: number; lastActiveDate?: string; quizAttempts?: number; quizCorrect?: number };
const SUBJECTS = [
  { id: 'english', label: 'English', stream: 'both' },
  { id: 'math', label: 'Mathematics', stream: 'both' },
  { id: 'sat', label: 'SAT', stream: 'both' },
  { id: 'biology', label: 'Biology', stream: 'natural' },
  { id: 'chemistry', label: 'Chemistry', stream: 'natural' },
  { id: 'physics', label: 'Physics', stream: 'natural' },
  { id: 'geography', label: 'Geography', stream: 'social' },
  { id: 'history', label: 'History', stream: 'social' },
  { id: 'economics', label: 'Economics', stream: 'social' },
] as const;
async function getStudentProfile(id: number): Promise<StudentProfile> {
  const snap = await database().collection('telegramStudents').doc(String(id)).get();
  return snap.exists ? snap.data() as StudentProfile : {};
}
async function saveStudentProfile(id: number, patch: Partial<StudentProfile>, name?: string) {
  await database().collection('telegramStudents').doc(String(id)).set({
    ...patch, telegramId: id, ...(name ? { firstName: name.slice(0, 60) } : {}), updatedAt: new Date().toISOString(),
  }, { merge: true });
}
function menuKeyboard() {
  return { inline_keyboard: [
    [{ text: '🚀 Start Daily Quiz', callback_data: 'action:quiz' }],
    [{ text: '🎓 Choose Grade', callback_data: 'menu:grade' }, { text: '🧪 Choose Stream', callback_data: 'menu:stream' }],
    [{ text: '📚 Choose Subject', callback_data: 'menu:subject' }, { text: '🌍 Location', callback_data: 'menu:location' }],
    [{ text: '🤖 AI Tutor', callback_data: 'action:tutor' }, { text: '📖 Study Materials', callback_data: 'action:notes' }],
    [{ text: '📈 My Dashboard', callback_data: 'action:dashboard' }, { text: '🏆 Leaderboard', callback_data: 'action:leaderboard' }],
    [{ text: '📅 Daily Study Plan', callback_data: 'action:plan' }],
    [{ text: '📊 Exam Readiness', callback_data: 'action:readiness' }],
    [{ text: '🎯 Weekly Challenge', callback_data: 'action:challenge' }, { text: '💡 Exam Tips', callback_data: 'action:tips' }],
    [{ text: '🔔 Notification Settings', callback_data: 'action:notifications' }],
  ] };
}
async function showProfileMenu(chatId: number, id: number, section: string) {
  const p = await getStudentProfile(id);
  const back = [{ text: '⬅️ Back to Student Hub', callback_data: 'menu:home' }];
  if (section === 'grade') {
    const rows = [
      [9, 10].map((g) => ({ text: p.grade === g ? `✅ Grade ${g}` : `Grade ${g}`, callback_data: `set:grade:${g}` })),
      [11, 12].map((g) => ({ text: p.grade === g ? `✅ Grade ${g}` : `Grade ${g}`, callback_data: `set:grade:${g}` })),
      back,
    ];
    await sendText(chatId, [
      '🎓  YOUR GRADE',
      '━━━━━━━━━━━━━━━━',
      'Sadarkaa barnootaa kee filadhu.',
      'Grade 9 hanga Grade 12 keessaa tokko filadhu.',
      '',
      `Current selection: ${p.grade ? `Grade ${p.grade}` : 'Not selected'}`,
      '',
      'Filannoo kee tuqi 👇',
    ].join('\\n'), { inline_keyboard: rows });
  } else if (section === 'stream') {
    await sendText(chatId, [
      '🧪  CHOOSE YOUR STREAM',
      '━━━━━━━━━━━━━━━━',
      'Kutaa barnootaa kee filadhu.',
      '',
      `Current selection: ${p.stream === 'natural' ? 'Natural Science' : p.stream === 'social' ? 'Social Science' : p.stream === 'both' ? 'Both streams' : 'Not selected'}`,
      '',
      '🌿 Natural Science',
      'Biology • Chemistry • Physics',
      '',
      '🌍 Social Science',
      'History • Geography • Economics',
      '',
      'Yoo lamaan shaakaluu barbaadde Both filadhu.',
    ].join('\\n'), { inline_keyboard: [
      [{ text: p.stream === 'natural' ? '✅ 🌿 Natural Science' : '🌿 Natural Science', callback_data: 'set:stream:natural' }],
      [{ text: p.stream === 'social' ? '✅ 🌍 Social Science' : '🌍 Social Science', callback_data: 'set:stream:social' }],
      [{ text: p.stream === 'both' ? '✅ 📚 Both Streams' : '📚 Both Streams', callback_data: 'set:stream:both' }],
      back,
    ] });
  } else if (section === 'location') {
    await sendText(chatId, '🌍 Eessa jiraatta?\\n\\nFilannoo kee filadhu:', { inline_keyboard: [
      [{ text: p.location === 'ethiopia' ? '✅ 🇪🇹 Ethiopia' : '🇪🇹 Ethiopia', callback_data: 'set:location:ethiopia' }],
      [{ text: p.location === 'abroad' ? '✅ 🌍 Abroad' : '🌍 Abroad', callback_data: 'set:location:abroad' }],
      back,
    ] });
  } else {
    const subjects = SUBJECTS.filter((s) => !p.stream || p.stream === 'both' || s.stream === 'both' || s.stream === p.stream);
    const rows: Array<Array<{ text: string; callback_data: string }>> = [];
    for (let i = 0; i < subjects.length; i += 2) rows.push(subjects.slice(i, i + 2).map((s) => ({ text: p.subject === s.id ? `✅ ${s.label}` : s.label, callback_data: `set:subject:${s.id}` })));
    rows.push(back);
    await sendText(chatId, '📚  CHOOSE YOUR SUBJECT\\n━━━━━━━━━━━━━━━━\\nSubject kee filadhu:', { inline_keyboard: rows });
  }
}
async function showMainMenu(chatId: number, id: number, name: string) {
  const p = await getStudentProfile(id);
  const studentName = name.replace(/[\r\n]/g, ' ').trim().slice(0, 45) || 'Student';
  const xp = Math.max(0, Number(p.xp || 0));
  const streak = Math.max(0, Number(p.streak || 0));
  const level = Math.floor(xp / 250) + 1;
  const levelProgress = xp % 250;
  const filled = Math.min(10, Math.floor(levelProgress / 25));
  const progressBar = '▰'.repeat(filled) + '▱'.repeat(10 - filled);
  const streamLabel = p.stream === 'natural' ? 'Natural Science' : p.stream === 'social' ? 'Social Science' : p.stream === 'both' ? 'Both' : 'Not selected';
  const subjectLabel = SUBJECTS.find((subject) => subject.id === p.subject)?.label || 'Not selected';
  const setupNeeded = !p.grade || !p.stream || !p.subject;
  const profileLines = [
    `🎓 Grade       ${p.grade ? `Grade ${p.grade}` : 'Not selected'}`,
    `🧪 Stream      ${streamLabel}`,
    `📚 Subject     ${subjectLabel}`,
    `🌍 Location    ${p.location === 'ethiopia' ? 'Ethiopia 🇪🇹' : p.location === 'abroad' ? 'Abroad 🌍' : 'Not selected'}`,
  ];
  const message = [
    '🎓 ETHIOPREP  •  STUDENT HUB',
    '━━━━━━━━━━━━━━━━━━━━',
    `👋 Akkam, ${studentName}!`,
    'Baga gara EthioEduPrep dhuftan.',
    '',
    `⭐ ${xp} XP     🏅 Level ${level}     🔥 ${streak}-day streak`,
    `${progressBar}  ${levelProgress}/250 XP to next level`,
    '',
    '👤 YOUR LEARNING PROFILE',
    ...profileLines,
    `🔔 Notifications  ${p.notificationsEnabled ? 'ON' : 'OFF'}`,
    '',
    setupNeeded
      ? '✨ Jalqaba profile kee guuti: Grade, Stream fi Subject filadhu.'
      : '🚀 Qophiidha! Daily Quiz jalqabi; guyyaa guyyaan shaakali.',
    '',
    '━━━━━━━━━━━━━━━━━━━━',
    'Choose an option below • Filannoo kee gadii keessaa filadhu.',
    'Help: /help  |  Profile: /profile',
  ].join('\n');
  await sendText(chatId, message, menuKeyboard());
}
async function sendExamTips(chatId: number) {
  await sendText(chatId, '💡 Exam Tips\n\n1. Gaaffii hunda of eeggannoodhaan dubbisi.\n2. Yeroo qormaataa qoodadhu.\n3. Filannoowwan hunda madaali.\n4. Gaaffilee dogoggorte irra deebi’ii baradhu.\n5. Hirriba gahaa argadhu.');
}
async function handleCallback(q: NonNullable<Update['callback_query']>) {
  const chatId = q.message?.chat.id;
  if (!chatId) { await api('answerCallbackQuery', { callback_query_id: q.id }); return; }
  const id = q.from.id; const data = q.data || '';
  await api('answerCallbackQuery', { callback_query_id: q.id });
  if (data === 'menu:home') { await showMainMenu(chatId, id, q.from.first_name || 'Student'); return; }\n  if (data.startsWith('menu:')) { await showProfileMenu(chatId, id, data.slice(5)); return; }
  if (data.startsWith('set:')) {
    const [, field, value] = data.split(':');
    if (field === 'grade' && ['9','10','11','12'].includes(value)) await saveStudentProfile(id, { grade: Number(value) }, q.from.first_name);
    else if (field === 'stream' && ['natural','social','both'].includes(value)) await saveStudentProfile(id, { stream: value as StudentProfile['stream'], subject: '' }, q.from.first_name);
    else if (field === 'location' && ['ethiopia','abroad'].includes(value)) await saveStudentProfile(id, { location: value as StudentProfile['location'] }, q.from.first_name);
    else if (field === 'subject') {
      const profile = await getStudentProfile(id);
      const subject = SUBJECTS.find((s) => s.id === value);
      const allowed = subject && (!profile.stream || profile.stream === 'both' || subject.stream === 'both' || subject.stream === profile.stream);
      if (!allowed) { await sendText(chatId, 'Subject kun Stream kee waliin hin walsimu. /subject irra deebi’i.'); return; }
      await saveStudentProfile(id, { subject: value }, q.from.first_name);
    }
    else { await sendText(chatId, 'Filannoon sirrii miti. /profile fayyadami.'); return; }
    await sendText(chatId, '✅ Filannoon kee Firestore keessatti olkaa’ame.');
    await showMainMenu(chatId, id, q.from.first_name || 'Student');
    return;
  }
  if (data === 'action:quiz') await sendDailyQuiz(chatId, id);
  else if (data === 'action:notes') await sendNotes(chatId);
  else if (data === 'action:challenge') await sendWeeklyChallenge(chatId);
  else if (data === 'action:leaderboard') await sendLeaderboard(chatId);
  else if (data === 'action:tips') await sendExamTips(chatId);
  else if (data === 'action:readiness') await sendReadiness(chatId, id);
  else if (data === 'action:plan') await sendDailyStudyPlan(chatId, id);\n  else if (data === 'action:dashboard') await sendStudentDashboard(chatId, id);
  else if (data === 'action:tutor') await sendText(chatId, '🤖 AI Tutor\n\nGaaffii barnootaa kee barreessi:\n/ask Explain Newton’s second law\n/teach Photosynthesis\n/lesson Quadratic equations\n\nAfaan Oromoo fi English ni deeggara.');
  else if (data === 'action:notifications') await sendText(chatId, '🔔 Beeksisa guyyaa guyyaa: /notify jechuun banuu, /mute jechuun cufuu.');
}

function validQuestion(data: QuestionDoc): boolean {
  const options = Array.isArray(data.optionsEn) ? data.optionsEn : [];
  return data.verificationStatus === 'verified' && data.publicationStatus === 'published'
    && Boolean(data.promptEn?.trim()) && options.length >= 2 && options.length <= 6
    && Boolean(data.correctAnswer?.trim()) && Boolean(data.explanationEn?.trim())
    && options.every((option) => typeof option === 'string' && option.trim().length > 0);
}
async function publishedQuestions(max = 30) {
  const snapshot = await database().collection('questions')
    .where('verificationStatus', '==', 'verified')
    .limit(Math.max(max * 3, 60)).get();
  return snapshot.docs
    .map((doc) => ({ id: doc.id, data: doc.data() as QuestionDoc }))
    .filter((item) => validQuestion(item.data)).slice(0, max);
}
function optionIndex(question: QuestionDoc): number {
  const options = question.optionsEn || [];
  const answer = (question.correctAnswer || '').trim().toLowerCase();
  const direct = options.findIndex((option) => option.trim().toLowerCase() === answer);
  if (direct >= 0) return direct;
  const letter = answer.match(/^([a-f])(?:[.)]|$)/)?.[1];
  if (letter) {
    const index = letter.charCodeAt(0) - 97;
    if (index >= 0 && index < options.length) return index;
  }
  return -1;
}
async function sendQuiz(chatId: number, item: { id: string; data: QuestionDoc }) {
  const q = item.data;
  const options = q.optionsEn || [];
  const correct = optionIndex(q);
  if (correct < 0) {
    await sendText(chatId, 'Gaaffiin kun deebii isaa sirnaan hin qindeessine; admin akka sirreessuuf dhiifama.');
    return;
  }
  const prompt = q.promptOm?.trim() ? `${q.promptOm}\n\n${q.promptEn}` : q.promptEn!;
  const sent = await api<{ id: string }>('sendPoll', {
    chat_id: chatId,
    question: prompt.slice(0, 290),
    options: options.map((value) => value.slice(0, 100)),
    type: 'quiz',
    correct_option_id: correct,
    explanation: (q.explanationOm?.trim() ? `${q.explanationOm}\n\n${q.explanationEn}` : q.explanationEn!).slice(0, 190),
    is_anonymous: false,
  });
  const pollId = sent?.id;
  if (pollId) await database().collection('telegramQuizPolls').doc(pollId).set({ questionId: item.id, correctOptionId: correct, createdAt: new Date().toISOString() });
}
async function sendDailyQuiz(chatId: number, telegramId?: number) {
  let items = await publishedQuestions(50);
  if (telegramId) {
    const p = await getStudentProfile(telegramId);
    if (!p.grade || !p.subject || !p.stream) {
      await sendText(chatId, 'Quiz jalqabuuf Grade, Subject fi Stream filadhu.', menuKeyboard());
      return;
    }
    items = items.filter(({ data }) => {
      const q = data as QuestionDoc & { grade?: number };
      const grade = q.gradeLevel == null && q.grade == null ? undefined : Number(q.gradeLevel ?? q.grade);
      const subject = String(q.subjectId || '').toLowerCase();
      const common = ['english', 'math', 'sat'];
      const natural = ['biology', 'chemistry', 'physics'];
      const social = ['geography', 'history', 'economics'];
      const streamOk = p.stream === 'both'
        || (p.stream === 'natural' && (natural.includes(subject) || common.includes(subject)))
        || (p.stream === 'social' && (social.includes(subject) || common.includes(subject)));
      return (grade == null || grade === p.grade) && subject === p.subject && streamOk;
    });
  }
  if (!items.length) {
    await sendText(chatId, 'Gaaffiin mirkanaa’ee maxxanfame ammaaf hin jiru. Admin qabiyyee haaraa yeroo maxxansu deebi’i.');
    return;
  }
  const day = Math.floor(Date.now() / 86_400_000);
  const item = items[day % items.length];
  await sendText(chatId, '📝 Daily Quiz — gaaffii guyyaa har’aa. Deebii kee filadhu; ibsi sirrii poll keessatti ni mul’ata.');
  await sendQuiz(chatId, item);
}
async function sendWeeklyChallenge(chatId: number) {
  const items = await publishedQuestions(100);
  if (!items.length) {
    await sendText(chatId, 'Weekly Challenge qopheessuuf gaaffiin mirkanaa’e hin jiru.');
    return;
  }
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  const start = week % items.length;
  const selected = Array.from({ length: Math.min(5, items.length) }, (_, i) => items[(start + i) % items.length]);
  await sendText(chatId, `🏆 Weekly Challenge\nGaaffilee ${selected.length}. Qabxii kee lakkaa’i; torban kana of madaali!`);
  for (const item of selected) await sendQuiz(chatId, item);
}
async function sendNotes(chatId: number) {
  const snapshot = await database().collection('resources')
    .where('verified', '==', true).limit(40).get();
  const rows = snapshot.docs.map((doc) => doc.data())
    .filter((data) => data.downloadAllowed === true && typeof data.resourceUrl === 'string' && /^https:\/\//i.test(data.resourceUrl)).slice(0, 8);
  if (!rows.length) {
    await sendText(chatId, '📚 Study Notes: barreeffamni mirkanaa’e ammaaf hin jiru. Admin resources maxxansuu qaba.');
    return;
  }
  const lines = rows.map((data, index) => {
    const title = String(data.titleOm || data.titleEn || 'Study material').slice(0, 100);
    const subject = String(data.subjectId || 'General').slice(0, 40);
    return `${index + 1}. ${title} (${subject})\n${data.resourceUrl}`;
  });
  await sendText(chatId, `📚 Study Notes\n\n${lines.join('\n\n')}`);
}
async function sendDailyStudyPlan(chatId: number, telegramId: number) {
  const p = await getStudentProfile(telegramId);
  if (!p.grade || !p.stream || !p.subject) {
    await sendText(chatId, '📅 Study Plan qopheessuuf dura Grade, Stream fi Subject filadhu.', menuKeyboard());
    return;
  }
  const subject = SUBJECTS.find((item) => item.id === p.subject)?.label || p.subject;
  const stream = p.stream === 'natural' ? 'Natural Science' : p.stream === 'social' ? 'Social Science' : 'Both streams';
  const attempts = Math.max(0, Number(p.quizAttempts || 0));
  const correct = Math.max(0, Number(p.quizCorrect || 0));
  const accuracy = attempts ? Math.round((correct / attempts) * 100) : 0;
  const focus = attempts >= 5 && accuracy < 60
    ? 'Review incorrect answers and their explanations carefully.'
    : attempts >= 5 && accuracy >= 80
      ? 'Practise higher-level Apply and Analyze questions.'
      : 'Build strong foundations and solve worked examples.';
  const lines = [
    '📅 YOUR DAILY STUDY PLAN',
    '━━━━━━━━━━━━━━━━━━',
    `🎓 Grade ${p.grade} · ${stream}`,
    `📚 Subject: ${subject}`,
    '',
    '⏱️ 60-MINUTE STUDY SESSION',
    '1. 10 min — Review the previous lesson.',
    '2. 20 min — Learn one new concept.',
    '3. 20 min — Solve practice questions.',
    '4. 10 min — Check answers and record mistakes.',
    '',
    `🎯 Focus: ${focus}`,
    `📈 Practice accuracy: ${attempts ? accuracy + '%' : 'No data yet — start a quiz.'}`,
    '',
    'Choose a regular study time and keep your daily routine.',
    'This is a suggested practice plan, not an official exam timetable.'
  ];
  await sendText(chatId, lines.join('\\n'), { inline_keyboard: [
    [{ text: '🚀 Start Daily Quiz', callback_data: 'action:quiz' }],
    [{ text: '📊 My Dashboard', callback_data: 'action:dashboard' }],
    [{ text: '⬅️ Student Hub', callback_data: 'menu:home' }]
  ] });
}
async function sendReadiness(chatId: number, telegramId: number) {
  const p = await getStudentProfile(telegramId);
  const attempts = Math.max(0, Number(p.quizAttempts || 0));
  const correct = Math.max(0, Math.min(attempts, Number(p.quizCorrect || 0)));
  const score = attempts ? Math.round((correct / attempts) * 100) : 0;
  const label = attempts < 10 ? 'Data gahaan hin jiru — shaakala dabalataa godhi.' : score >= 80 ? 'Qophaa’ummaa gaarii.' : score >= 60 ? 'Giddu galeessa — mata-duree dadhabaa irra deebi’i.' : 'Shaakala dabalataa barbaachisa.';
  await sendText(chatId, `📊 Exam Readiness (practice estimate)\n\n🎓 Grade: ${p.grade || 'Not set'}\n📚 Subject: ${p.subject || 'Not set'}\n📝 Attempts: ${attempts}\n✅ Correct: ${correct}\n🎯 Practice accuracy: ${score}%\n\n${label}\n\nKun tilmaama shaakala bot qofa; qabxii qormaata mootummaa miti.`);
}
async function answerPoll(pollId: string, userId: number, optionIds: number[], firstName?: string) {
  const db = database();
  const pollRef = db.collection('telegramQuizPolls').doc(pollId);
  const studentRef = db.collection('telegramStudents').doc(String(userId));
  const boardRef = db.collection('leaderboards').doc(String(userId));
  await db.runTransaction(async (tx) => {
    const [pollSnap, studentSnap, boardSnap] = await Promise.all([tx.get(pollRef), tx.get(studentRef), tx.get(boardRef)]);
    if (!pollSnap.exists) return;
    const poll = pollSnap.data()!;
    const correctNow = optionIds.length === 1 && optionIds[0] === Number(poll.correctOptionId);
    const answers = (poll.answers || {}) as Record<string, boolean>;
    const key = String(userId);
    if (answers[key] === correctNow) return;
    const oldCorrect = answers[key] === true;
    const delta = (correctNow ? 10 : 0) - (oldCorrect ? 10 : 0);
    const current = studentSnap.exists ? studentSnap.data()! : {};
    const attempts = Math.max(0, Number(current.quizAttempts || 0)) + (answers[key] === undefined ? 1 : 0);
    const correct = Math.max(0, Number(current.quizCorrect || 0)) + (correctNow ? 1 : 0) - (oldCorrect ? 1 : 0);
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const last = String(current.lastActiveDate || '');
    const streak = correctNow && last !== today ? (last === yesterday ? Number(current.streak || 0) + 1 : 1) : Number(current.streak || 0);
    const xp = Math.max(0, Number(current.xp || 0) + delta);
    tx.set(studentRef, { telegramId: userId, ...(firstName ? { firstName: firstName.slice(0, 60) } : {}), xp, streak, bestStreak: Math.max(Number(current.bestStreak || 0), streak), quizAttempts: attempts, quizCorrect: correct, ...(correctNow ? { lastActiveDate: today } : {}), updatedAt: new Date().toISOString() }, { merge: true });
    tx.set(boardRef, { telegramId: userId, displayName: firstName || current.firstName || 'Student', points: xp, updatedAt: new Date().toISOString() }, { merge: true });
    tx.set(pollRef, { answers: { ...answers, [key]: correctNow } }, { merge: true });
  });
  const p = await getStudentProfile(userId);
  await sendText(Number(p.chatId || userId), `📈 Quiz result recorded.\nXP: ${p.xp || 0} · Streak: ${p.streak || 0} days`);
}
async function sendAiTutor(chatId: number, prompt: string, telegramId: number) {
  if (!process.env.GEMINI_API_KEY) { await sendText(chatId, '🤖 AI Tutor yeroo ammaa hin qindaa’in. Admin GEMINI_API_KEY qindeessuu qaba.'); return; }
  if (prompt.length < 3 || prompt.length > 1500) { await sendText(chatId, 'Gaaffii 3 hanga 1500 characters barreessi. Fakkeenya: /ask Explain photosynthesis.'); return; }
  const p = await getStudentProfile(telegramId);
  const subject = SUBJECTS.find((item) => item.id === p.subject)?.label || p.subject || 'General';
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  try {
    const result = await tutor.interactions.create({
      model,
      input: `Student grade: ${p.grade || 'not specified'}\nStream: ${p.stream || 'not specified'}\nSubject: ${subject}\nStudent question: ${prompt}`,
      system_instruction: [
        'You are EthioEduPrep, a patient and accurate tutor for Ethiopian secondary-school students.',
        'Teach rather than merely give the final answer. Start with a clear direct answer, then explain the idea in small numbered steps.',
        'Use Afaan Oromoo by default; if the student asks in English, answer in English. Keep important technical terms in English where useful.',
        'Use a simple relevant example and, when useful, finish with one short practice question and its answer hidden behind a clear prompt.',
        'Adapt depth to the student grade and subject. Correct misconceptions respectfully.',
        'Never fabricate official exam questions, curriculum rules, citations, or facts. If unsure, say so and explain what needs verification.',
        'Keep the response readable on Telegram and under about 3000 characters.'
      ].join(' '),
      generation_config: { thinking_level: 'low', max_output_tokens: 900 },
      store: false,
    });
    const answer = typeof result.output_text === 'string' ? result.output_text.trim() : '';
    await sendText(chatId, `🤖 ETHIOPREP AI TUTOR\n📚 ${subject} · Grade ${p.grade || '—'}\n\n${(answer || 'Amma deebii argachuu hin dandeenye. Gaaffii kee irra deebi’i.').slice(0, 3600)}\n\n💡 Gaaffii biraa: /ask [gaaffii kee]`);
  } catch (error) { console.error('Telegram AI tutor failed:', error); await sendText(chatId, 'AI Tutor waliin wal qunnamuun hin milkoofne. API key, model fi Gemini quota ilaali; booda irra deebi’i.'); }
}
async function sendLeaderboard(chatId: number) {
  const snapshot = await database().collection('leaderboards')
    .orderBy('points', 'desc').limit(10).get();
  if (snapshot.empty) {
    await sendText(chatId, '🥇 Leaderboard: qabxiin barattootaa ammaaf hin galmoofne.');
    return;
  }
  const lines = snapshot.docs.map((doc, index) => {
    const data = doc.data();
    const name = typeof data.displayName === 'string' ? data.displayName.slice(0, 45) : 'Student';
    const points = typeof data.points === 'number' ? Math.max(0, data.points) : 0;
    return `${index + 1}. ${name} — ${points} XP`;
  });
  await sendText(chatId, `🥇 Top 10 Leaderboard\n\n${lines.join('\n')}\n\nQabxiin kun galmee platform irraa fudhatame.`);
}
async function sendStudentDashboard(chatId: number, telegramId: number) {
  const p = await getStudentProfile(telegramId);
  const xp = Math.max(0, Number(p.xp || 0));
  const level = Math.floor(xp / 250) + 1;
  const inLevel = xp % 250;
  const attempts = Math.max(0, Number(p.quizAttempts || 0));
  const correct = Math.max(0, Math.min(attempts, Number(p.quizCorrect || 0)));
  const accuracy = attempts ? Math.round((correct / attempts) * 100) : 0;
  const filled = Math.min(10, Math.floor(inLevel / 25));
  const bar = '▰'.repeat(filled) + '▱'.repeat(10 - filled);
  const board = await database().collection('leaderboards').orderBy('points', 'desc').limit(100).get();
  const rankIndex = board.docs.findIndex((doc) => doc.id === String(telegramId));
  const rank = rankIndex >= 0 ? `#${rankIndex + 1} of ${board.size}` : 'Not ranked yet';
  const stream = p.stream === 'natural' ? 'Natural Science' : p.stream === 'social' ? 'Social Science' : p.stream === 'both' ? 'Both' : 'Not selected';
  const subject = SUBJECTS.find((item) => item.id === p.subject)?.label || p.subject || 'Not selected';
  const message = [
    '🎓 MY STUDENT DASHBOARD',
    '━━━━━━━━━━━━━━━━━━',
    `⭐ Total XP: ${xp}`,
    `🏅 Level: ${level}  ·  ${inLevel}/250 XP to next level`,
    `${bar}`,
    '',
    `🔥 Current streak: ${Math.max(0, Number(p.streak || 0))} days`,
    `🏆 Best streak: ${Math.max(0, Number(p.bestStreak || 0))} days`,
    `📝 Quiz attempts: ${attempts}`,
    `✅ Correct answers: ${correct}`,
    `🎯 Practice accuracy: ${accuracy}%`,
    `🥇 Leaderboard rank: ${rank}`,
    '',
    '📚 LEARNING PROFILE',
    `Grade: ${p.grade || 'Not selected'}`,
    `Stream: ${stream}`,
    `Subject: ${subject}`,
    '',
    attempts ? 'Keep practising: review incorrect answers and improve your accuracy.' : 'Start your first quiz to build your learning progress.',
    '',
    'This is practice progress from this Telegram bot, not an official exam score.'
  ].join('\n');
  await sendText(chatId, message, { inline_keyboard: [
    [{ text: '🚀 Start a Quiz', callback_data: 'action:quiz' }, { text: '📊 Exam Readiness', callback_data: 'action:readiness' }],
    [{ text: '🏆 Full Leaderboard', callback_data: 'action:leaderboard' }],
    [{ text: '⬅️ Student Hub', callback_data: 'menu:home' }]
  ] });
}

router.get('/config', (_req: Request, res: Response) => {
  const username = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({
    botUrl: username ? `https://t.me/${username}` : null,
    channelUrl: httpsUrl(process.env.TELEGRAM_CHANNEL_URL),
    groupUrl: httpsUrl(process.env.TELEGRAM_GROUP_URL),
    miniAppUrl: httpsUrl(process.env.TELEGRAM_MINI_APP_URL),
    configured: Boolean(process.env.TELEGRAM_BOT_TOKEN && username),
  });
});

router.post('/mini-app/verify', (req: Request, res: Response) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) { res.status(503).json({ error: 'Telegram Mini App verification is not configured.' }); return; }
  const user = verifyInitData(typeof req.body?.initData === 'string' ? req.body.initData : '', token);
  if (!user) { res.status(401).json({ error: 'Telegram Mini App data is invalid or expired.' }); return; }
  res.json({ verified: true, user });
});

router.post('/webhook', async (req: Request, res: Response) => {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET || '';
  const supplied = req.header('x-telegram-bot-api-secret-token') || '';
  if (!equalSecret(expected, supplied)) { res.status(401).json({ error: 'Unauthorized webhook request.' }); return; }
  const update = req.body as Update;
  if (update.poll_answer) {
    try { await answerPoll(update.poll_answer.poll_id, update.poll_answer.user.id, update.poll_answer.option_ids, update.poll_answer.user.first_name); }
    catch (error) { console.error('Telegram poll answer failed:', error); }
    res.sendStatus(200); return;
  }
  if (update.callback_query) {
    try { await handleCallback(update.callback_query); }
    catch (error) { console.error('Telegram callback failed:', error); }
    res.sendStatus(200);
    return;
  }
  const message = update.message;
  const rawText = message?.text?.trim() || '';
  const chatId = message?.chat?.id;
  if (!chatId || !rawText.startsWith('/')) { res.sendStatus(200); return; }

  const cmd = rawText.split(/\s+/, 1)[0].split('@')[0].toLowerCase();
  const firstName = (message?.from?.first_name || 'student').slice(0, 60);
  const telegramId = message?.from?.id || chatId;
  await saveStudentProfile(telegramId, { chatId }, firstName);
  const username = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
  const botUrl = username ? `https://t.me/${username}` : null;
  const channel = httpsUrl(process.env.TELEGRAM_CHANNEL_URL);
  const group = httpsUrl(process.env.TELEGRAM_GROUP_URL);
  const miniApp = httpsUrl(process.env.TELEGRAM_MINI_APP_URL);
  const buttons: Button[][] = [];
  if (miniApp) buttons.push([{ text: '📚 Open EthioEduPrep', web_app: { url: miniApp } }]);
  else if (botUrl) buttons.push([{ text: 'Open EthioEduPrep bot', url: botUrl }]);
  if (channel) buttons.push([{ text: '📢 Official Channel', url: channel }]);
  if (group) buttons.push([{ text: '👥 Student Group', url: group }]);

  try {
    if (cmd === '/start' || cmd === '/help' || cmd === '/menu' || cmd === '/profile') {
      await showMainMenu(chatId, message?.from?.id || chatId, firstName);
    } else if (cmd === '/grade' || cmd === '/subject' || cmd === '/stream' || cmd === '/location') {
      await showProfileMenu(chatId, message?.from?.id || chatId, cmd.slice(1));
    } else if (cmd === '/quiz') {
      await sendDailyQuiz(chatId, message?.from?.id || chatId);
    } else if (cmd === '/challenge') {
      await sendWeeklyChallenge(chatId);
    } else if (cmd === '/notes') {
      await sendNotes(chatId);
    } else if (cmd === '/tips') {
      await sendExamTips(chatId);
    } else if (cmd === '/leaderboard') {
      await sendLeaderboard(chatId);
    } else if (cmd === '/dashboard' || cmd === '/progress') {
      await sendStudentDashboard(chatId, telegramId);
    } else if (cmd === '/readiness') {
      await sendReadiness(chatId, telegramId);
    } else if (cmd === '/plan' || cmd === '/studyplan') {
      await sendDailyStudyPlan(chatId, telegramId);
    } else if (cmd === '/ask' || cmd === '/tutor' || cmd === '/teach' || cmd === '/lesson') {
      await sendAiTutor(chatId, rawText.replace(/^\/\w+\s*/, ''), telegramId);
    } else if (cmd === '/notify') {
      await saveStudentProfile(telegramId, { notificationsEnabled: true }, firstName);
      await sendText(chatId, '🔔 Beeksis guyyaa guyyaa banameera. /mute jechuun cufuu dandeessa.');
    } else if (cmd === '/mute') {
      await saveStudentProfile(telegramId, { notificationsEnabled: false }, firstName);
      await sendText(chatId, '🔕 Beeksisni cufameera. Yeroo barbaadde /notify fayyadami.');
    } else if (cmd === '/answer') {
      const id = rawText.split(/\s+/)[1]?.trim();
      if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
        await sendText(chatId, 'Fakkeenya: /answer question_id. ID gaaffii adminiin maxxanfame fayyadami.');
      } else {
        const snap = await database().collection('questions').doc(id).get();
        const q = snap.exists ? snap.data() as QuestionDoc : undefined;
        if (!q || !validQuestion(q)) await sendText(chatId, 'Gaaffiin kun hin argamne ykn hin mirkanoofne.');
        else await sendText(chatId, `📖 Answer & Explanation\n\n${q.promptOm || q.promptEn}\n\nDeebii: ${q.correctAnswer}\n\nIbsa: ${q.explanationOm || q.explanationEn}\n\nSource: ${q.sourceLabel || 'Reviewed learning material'}`);
      }
    } else if (cmd === '/app' || cmd === '/channel' || cmd === '/group') {
      const target = cmd === '/app' ? miniApp : cmd === '/channel' ? channel : group;
      await sendText(chatId, target ? 'Linkii armaan gadii fayyadami.' : 'Linkiin kun environment keessatti hin qindaa’in.', {
        inline_keyboard: target ? [[{ text: cmd === '/app' ? 'Open EthioEduPrep' : cmd === '/channel' ? 'Official Channel' : 'Student Group', url: target }]] : [],
      });
    } else {
      await sendText(chatId, 'Command hin beekamne. /help ilaali.');
    }
  } catch (error) {
    console.error('Telegram learning command failed:', error);
    await sendText(chatId, 'Rakkoon yeroo gabaabaa uumame. Maaloo irra deebi’i.');
  }
  res.sendStatus(200);
});

router.post('/jobs/:job', async (req: Request, res: Response) => {
  const expected = process.env.TELEGRAM_JOB_SECRET || '';
  const supplied = req.header('x-telegram-job-secret') || '';
  if (!equalSecret(expected, supplied)) { res.status(401).json({ error: 'Unauthorized scheduled job.' }); return; }
  const job = String(req.params.job || '');
  if (!['daily-quiz', 'daily-reminder', 'weekly-leaderboard'].includes(job)) {
    res.status(404).json({ error: 'Unknown Telegram job.' }); return;
  }
  try {
    const students = await database().collection('telegramStudents')
      .where('notificationsEnabled', '==', true).limit(500).get();
    let sent = 0;
    for (const doc of students.docs) {
      const profile = doc.data();
      const chatId = Number(profile.chatId || doc.id);
      const telegramId = Number(profile.telegramId || doc.id);
      if (!Number.isFinite(chatId) || !Number.isFinite(telegramId)) continue;
      if (job === 'daily-quiz') await sendDailyQuiz(chatId, telegramId);
      else if (job === 'daily-reminder') {\n        await sendText(chatId, '⏰ Yeroo barnootaa kee! Karoora guyyaa kee ilaali; daqiiqaa 60 shaakali.', { inline_keyboard: [[{ text: '📅 Open Daily Study Plan', callback_data: 'action:plan' }], [{ text: '🚀 Start Daily Quiz', callback_data: 'action:quiz' }]] });\n      }
      else await sendLeaderboard(chatId);
      sent += 1;
    }
    res.json({ ok: true, job, recipients: sent });
  } catch (error) {
    console.error('Telegram scheduled job failed:', error);
    res.status(500).json({ error: 'Scheduled Telegram job failed.' });
  }
});

router.post('/webhook/register', async (req: Request, res: Response) => {
  const setup = process.env.TELEGRAM_WEBHOOK_SETUP_KEY || '';
  if (!equalSecret(setup, req.header('x-telegram-setup-key') || '')) { res.status(401).json({ error: 'Unauthorized setup request.' }); return; }
  const appUrl = httpsUrl(process.env.APP_URL);
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!appUrl || !secret || !process.env.TELEGRAM_BOT_TOKEN) { res.status(503).json({ error: 'Set APP_URL, TELEGRAM_BOT_TOKEN, and TELEGRAM_WEBHOOK_SECRET first.' }); return; }
  try {
    const webhookUrl = new URL('/api/telegram/webhook', appUrl).toString();
    await api<boolean>('setWebhook', { url: webhookUrl, secret_token: secret, allowed_updates: ['message', 'callback_query', 'poll_answer'], drop_pending_updates: false });
    await api<boolean>('setMyCommands', { commands: [
      { command: 'start', description: 'Jalqabi — menuu barataa' },
      { command: 'menu', description: 'Menuu ijoo bani' },
      { command: 'profile', description: 'Profile barataa qindeessi' },
      { command: 'grade', description: 'Grade 9–12 filadhu' },
      { command: 'subject', description: 'Subject filadhu' },
      { command: 'stream', description: 'Natural ykn Social filadhu' },
      { command: 'location', description: 'Ethiopia ykn Abroad filadhu' },
      { command: 'quiz', description: 'Daily Quiz jalqabi' },
      { command: 'notes', description: 'Study Notes ilaali' },
      { command: 'challenge', description: 'Weekly Challenge' },
      { command: 'leaderboard', description: 'Top 10 barattootaa' },
      { command: 'ask', description: 'AI Tutor gaaffii gaafadhu' },
      { command: 'readiness', description: 'Qophii qormaataa kee ilaali' },
      { command: 'plan', description: 'Daily study plan argadhu' },
      { command: 'notify', description: 'Daily reminder banuu' },
      { command: 'mute', description: 'Daily reminder cufuu' },
      { command: 'tips', description: 'Exam Tips argadhu' },
      { command: 'help', description: 'Gargaarsa fi commands' },
    ] });
    res.json({ registered: true, webhookUrl });
  } catch (error) { res.status(502).json({ error: error instanceof Error ? error.message : 'Webhook registration failed.' }); }
});

export default router;
