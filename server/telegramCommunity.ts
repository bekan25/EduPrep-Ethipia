import crypto from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { firestoreDatabaseId, projectId } from './authMiddleware.ts';
import { loadVerifiedDiagnosticQuestions } from './diagnosticQuestions.ts';
import type { GradeLevel, QuestionItem } from '../src/shared/types.ts';

function getTelegramFirestore() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('Telegram community requires FIREBASE_SERVICE_ACCOUNT_JSON.');
  const credentials = JSON.parse(raw) as { project_id?: string; client_email?: string; private_key?: string };
  if (!credentials.client_email || !credentials.private_key) throw new Error('Firebase service account is incomplete.');
  const name = 'eduprep-telegram-community';
  const existing = getApps().find((app) => app.name === name);
  const app = existing ?? initializeApp({
    credential: cert({
      projectId: credentials.project_id || projectId,
      clientEmail: credentials.client_email,
      privateKey: credentials.private_key.replace(/\\n/g, '\n'),
    }),
    projectId: credentials.project_id || projectId,
  }, name);
  return getFirestore(app, firestoreDatabaseId);
}
let db: ReturnType<typeof getFirestore> | undefined;
function telegramDb() {
  if (!db) db = getTelegramFirestore();
  return db;
}

async function loadPublishedQuestionBank(grade: GradeLevel): Promise<QuestionItem[]> {
  const [natural, social] = await Promise.all([
    loadVerifiedDiagnosticQuestions(grade, 'natural'),
    loadVerifiedDiagnosticQuestions(grade, 'social'),
  ]);
  const verified = [...new Map([...natural, ...social].map((question) => [question.id, question])).values()];
  if (verified.length > 0) return verified;

  // The diagnostic loader also applies the active curriculum catalogue. Telegram
  // may still serve an approved question whose subject is not yet in that
  // catalogue, so retry the same grade directly while preserving publication,
  // verification, review, answer, and content requirements.
  const snapshot = await telegramDb()
    .collection('questions')
    .where('gradeLevel', '==', grade)
    .limit(5000)
    .get();
  return snapshot.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as QuestionItem)
    .filter((question) =>
      question.gradeLevel === grade &&
      typeof question.subjectId === 'string' &&
      question.subjectId.trim().length > 0 &&
      question.verificationStatus === 'verified' &&
      question.publicationStatus === 'published' &&
      question.reviewStatus !== 'rejected' &&
      typeof question.correctAnswer === 'string' &&
      question.correctAnswer.trim().length > 0 &&
      typeof question.promptEn === 'string' &&
      question.promptEn.trim().length > 0 &&
      ['mcq', 'true_false', 'numerical'].includes(question.questionType),
    );
}
const API_BASE = 'https://api.telegram.org';
const messageWindows = new Map<string, { startedAt: number; count: number; warnedAt: number; lastTextHash: string; lastTextAt: number }>();

type TelegramUser = { id: number; is_bot?: boolean; first_name?: string; username?: string };
type TelegramMessage = {
  message_id: number;
  date: number;
  text?: string;
  caption?: string;
  chat: { id: number; type: string; title?: string };
  from?: TelegramUser;
};
type TelegramUpdate = {
  update_id: number;
  message?: TelegramMessage;
  poll_answer?: {
    poll_id: string;
    user: TelegramUser;
    option_ids: number[];
  };
};

function botToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error('Telegram bot is not configured.');
  return token;
}

async function telegramApi<T>(method: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${API_BASE}/bot${botToken()}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json() as { ok?: boolean; result?: T; description?: string };
  if (!response.ok || !body.ok || body.result === undefined) {
    throw new Error(`Telegram API ${method} failed: ${body.description || response.status}`);
  }
  return body.result;
}

async function sendMessage(chatId: number, text: string, replyToMessageId?: number): Promise<void> {
  await telegramApi('sendMessage', {
    chat_id: chatId,
    text: text.slice(0, 4000),
    ...(replyToMessageId ? { reply_to_message_id: replyToMessageId, allow_sending_without_reply: true } : {}),
    disable_web_page_preview: true,
  });
}

function isConfiguredGroup(chatId: number): boolean {
  const configured = process.env.TELEGRAM_GROUP_ID?.trim();
  return Boolean(configured) && configured === String(chatId);
}

function telegramAdmins(): Set<string> {
  return new Set((process.env.TELEGRAM_ADMIN_IDS || '').split(',').map((id) => id.trim()).filter(Boolean));
}

function displayName(user: TelegramUser): string {
  const name = [user.first_name, user.username ? `@${user.username}` : ''].filter(Boolean).join(' ').trim();
  return (name || `Student ${user.id}`).slice(0, 80);
}

function isoWeekKey(date = new Date()): string {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((day.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return String(day.getUTCFullYear()) + '-W' + String(week).padStart(2, '0');
}
function addisDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Addis_Ababa', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || '';
  return part('year') + '-' + part('month') + '-' + part('day');
}
async function runScheduledJob(jobKey: string, action: () => Promise<void>): Promise<boolean> {
  const ref = telegramDb().collection('telegramScheduledJobs').doc(jobKey);
  const claimed = await telegramDb().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const data = snapshot.data();
    if (data?.status === 'completed') return false;
    if (data?.status === 'processing' && Date.now() - Number(data.startedAtMs || 0) < 5 * 60_000) return false;
    transaction.set(ref, { status: 'processing', startedAtMs: Date.now(), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  });
  if (!claimed) return false;
  try {
    await action();
    await ref.set({ status: 'completed', completedAt: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  } catch (error) {
    await ref.set({ status: 'failed', failedAt: FieldValue.serverTimestamp() }, { merge: true });
    throw error;
  }
}
function correctOptionIndex(question: QuestionItem, options: string[]): number {
  const answer = question.correctAnswer.trim();
  const letter = answer.match(/^([A-J])(?:[).:]|$)/i)?.[1]?.toUpperCase();
  if (letter) {
    const index = letter.charCodeAt(0) - 65;
    if (index >= 0 && index < options.length) return index;
  }
  const normalized = answer.toLocaleLowerCase().replace(/\s+/g, ' ');
  const exact = options.findIndex((option) => option.trim().toLocaleLowerCase().replace(/\s+/g, ' ') === normalized);
  if (exact >= 0) return exact;
  const suffix = answer.replace(/^[A-J][).:]\s*/i, '').trim().toLocaleLowerCase();
  return options.findIndex((option) => option.trim().toLocaleLowerCase() === suffix);
}

function getQuizContent(question: QuestionItem): { prompt: string; options: string[] } | null {
  const omOptions = question.optionsOm;
  if (question.promptOm && Array.isArray(omOptions) && omOptions.length >= 2 && omOptions.length <= 10) {
    return { prompt: question.promptOm, options: omOptions };
  }
  const enOptions = question.optionsEn;
  if (question.promptEn && Array.isArray(enOptions) && enOptions.length >= 2 && enOptions.length <= 10) {
    return { prompt: question.promptEn, options: enOptions };
  }
  return null;
}

type QuizMode = 'mcq' | 'true_false' | 'numerical';
type QuizDifficulty = 'easy' | 'medium' | 'hard';

function parseQuizRequest(text: string): { mode?: QuizMode; grade?: GradeLevel; difficulty?: QuizDifficulty; subject?: string } {
  const tokens = text.trim().toLowerCase().split(/\s+/).slice(1);
  const mode = tokens.find((value): value is QuizMode => ['mcq', 'true_false', 'numerical'].includes(value));
  const gradeToken = tokens.find((value) => /^(9|10|11|12)$/.test(value));
  const grade = gradeToken ? Number(gradeToken) as GradeLevel : undefined;
  const difficulty = tokens.find((value): value is QuizDifficulty => ['easy', 'medium', 'hard'].includes(value));
  const subject = tokens.find((value) => ![mode, gradeToken, difficulty].includes(value));
  return { mode, grade, difficulty, subject };
}

async function publishQuiz(chatId: number, request: ReturnType<typeof parseQuizRequest> = {}): Promise<boolean> {
  const grades: GradeLevel[] = request.grade ? [request.grade] : [9, 10, 11, 12];
  const banks = await Promise.all(grades.map((grade) => loadPublishedQuestionBank(grade)));
  const pool = banks.flat().filter((item) =>
    getQuizContent(item) !== null &&
    (!request.mode || item.questionType === request.mode) &&
    (!request.difficulty || item.difficulty === request.difficulty) &&
    (!request.subject || item.subjectId.toLowerCase().includes(request.subject)),
  );
  if (pool.length === 0) {
    await sendMessage(chatId, 'Gaaffii mirkanaaʼe fi maxxanfame yeroo ammaa hin argamne. Booda irra deebiʼaa.');
    return false;
  }

  const availableModes = [...new Set(pool.map((item) => item.questionType))];
  const selectedMode = request.mode || availableModes[crypto.randomInt(0, availableModes.length)];
  const modePool = pool.filter((item) => item.questionType === selectedMode);
  const question = modePool[crypto.randomInt(0, modePool.length)];
  const quizContent = getQuizContent(question);
  if (!quizContent) return false;
  const { prompt, options } = quizContent;
  const answerIndex = correctOptionIndex(question, options);
  if (answerIndex < 0) {
    await sendMessage(chatId, 'Gaaffii kanaaf deebiin sirrii sirnaan hin qindaaʼin; gaaffii biraa qopheessaa.');
    return false;
  }
  const poll = await telegramApi<{ id: string }>('sendPoll', {
    chat_id: chatId,
    question: `🎓 ${question.questionType.toUpperCase()} | Grade ${question.gradeLevel || 12} | ${question.difficulty}\n${prompt}`.slice(0, 300),
    options: options.map((option) => option.slice(0, 100)),
    type: 'quiz',
    correct_option_id: answerIndex,
    explanation: (question.explanationOm || question.explanationEn || 'Deebii sirrii ilaalaa; ibsa isaa irraa baradhaa.').slice(0, 190),
    is_anonymous: false,
    allows_multiple_answers: false,
  });

  const weekKey = isoWeekKey();
  await telegramDb().collection('telegramQuizPolls').doc(poll.id).set({
    pollId: poll.id,
    chatId,
    questionId: question.id,
    correctOptionIndex: answerIndex,
    weekKey,
    createdAt: FieldValue.serverTimestamp(),
  });
  return true;
}

async function recordPollAnswer(answer: NonNullable<TelegramUpdate['poll_answer']>): Promise<void> {
  if (answer.user.is_bot) return;
  const pollRef = telegramDb().collection('telegramQuizPolls').doc(answer.poll_id);
  const pollSnapshot = await pollRef.get();
  if (!pollSnapshot.exists) return;
  const poll = pollSnapshot.data() as { weekKey: string; correctOptionIndex: number; chatId: number };
  if (!isConfiguredGroup(poll.chatId)) return;

  const userId = String(answer.user.id);
  const responseRef = telegramDb().collection('telegramQuizResponses').doc(`${answer.poll_id}_${userId}`);
  const scoreRef = telegramDb().collection('telegramWeeklyScores').doc(`${poll.weekKey}_${userId}`);
  const isCorrect = answer.option_ids.length === 1 && answer.option_ids[0] === poll.correctOptionIndex;

  await telegramDb().runTransaction(async (transaction) => {
    const [responseSnapshot, scoreSnapshot] = await Promise.all([
      transaction.get(responseRef),
      transaction.get(scoreRef),
    ]);
    const previousCorrect = responseSnapshot.exists && responseSnapshot.data()?.isCorrect === true;
    if (responseSnapshot.exists && responseSnapshot.data()?.optionIds?.join(',') === answer.option_ids.join(',')) return;
    const old = scoreSnapshot.exists ? scoreSnapshot.data()! : {};
    const points = Math.max(0, Number(old.points || 0) + (isCorrect ? 1 : 0) - (previousCorrect ? 1 : 0));
    transaction.set(responseRef, {
      pollId: answer.poll_id,
      userId,
      optionIds: answer.option_ids,
      isCorrect,
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(scoreRef, {
      userId,
      displayName: displayName(answer.user),
      weekKey: poll.weekKey,
      points,
      answeredCount: Math.max(0, Number(old.answeredCount || 0) + (responseSnapshot.exists ? 0 : 1)),
      correctAnswers: Math.max(0, Number(old.correctAnswers || 0) + (isCorrect ? 1 : 0) - (previousCorrect ? 1 : 0)),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
}

async function sendLeaderboard(chatId: number): Promise<void> {
  const weekKey = isoWeekKey();
  const snapshot = await telegramDb().collection('telegramWeeklyScores').where('weekKey', '==', weekKey).limit(500).get();
  const rows = snapshot.docs
    .map((doc) => doc.data() as { displayName?: string; points?: number; answeredCount?: number })
    .sort((a, b) => Number(b.points || 0) - Number(a.points || 0) || Number(b.answeredCount || 0) - Number(a.answeredCount || 0))
    .slice(0, 10);
  if (rows.length === 0) {
    await sendMessage(chatId, `🏆 Weekly Leaderboard (${weekKey})\nAmmaaf dorgommiin hin jalqabne. /quiz fayyadamaa!`);
    return;
  }
  const medals = ['🥇', '🥈', '🥉'];
  const lines = rows.map((row, index) => `${medals[index] || `${index + 1}.`} ${row.displayName || 'Student'} — ${Number(row.points || 0)} pts`);
  await sendMessage(chatId, `🏆 WEEKLY LEADERBOARD — ${weekKey}\n\n${lines.join('\n')}\n\nGaaffii shaakalaa: /quiz`);
}

function containsUnapprovedLink(text: string): boolean {
  const urls = text.match(/(?:https?:\/\/|www\.)[^\s]+|(?:t\.me|telegram\.me)\/[^\s]+/gi) || [];
  const allowedHosts = new Set(['t.me', 'www.t.me', 'telegram.me', 'www.telegram.me', 'eduprep-ethipia-preview.onrender.com']);
  return urls.some((raw) => {
    try {
      const url = new URL(raw.startsWith('http') ? raw : 'https://' + raw);
      const host = url.hostname.toLowerCase();
      const allowedPath = ['t.me', 'www.t.me', 'telegram.me', 'www.telegram.me'].includes(host)
        && ['/EthioEduPrepOfficial', '/EthPrepStudets', '/EthioEduPrepBot'].includes(url.pathname.replace(/\/$/, ''));
      return !allowedHosts.has(host) || (!allowedPath && host !== 'eduprep-ethipia-preview.onrender.com');
    } catch { return true; }
  });
}
async function moderateMessage(message: TelegramMessage): Promise<boolean> {
  if (!message.from || !isConfiguredGroup(message.chat.id) || telegramAdmins().has(String(message.from.id))) return false;
  const text = (message.text || message.caption || '').trim();
  const key = String(message.chat.id) + ':' + String(message.from.id);
  const now = Date.now();
  const hash = crypto.createHash('sha256').update(text.toLowerCase()).digest('hex');
  const current = messageWindows.get(key);
  const fresh = !current || now - current.startedAt > 8_000;
  const window = fresh ? { startedAt: now, count: 1, warnedAt: 0, lastTextHash: '', lastTextAt: 0 } : { ...current, count: current.count + 1 };
  const linkSpam = containsUnapprovedLink(text);
  const duplicateSpam = Boolean(text) && window.lastTextHash === hash && now - window.lastTextAt < 30_000;
  const floodSpam = window.count > 5;
  window.lastTextHash = hash;
  window.lastTextAt = now;
  messageWindows.set(key, window);
  const reason = linkSpam ? 'unapproved_link' : duplicateSpam ? 'repeated_message' : floodSpam ? 'message_flood' : '';
  if (!reason || (window.warnedAt && now - window.warnedAt < 60_000)) return false;
  window.warnedAt = now;
  const deleteEnabled = process.env.TELEGRAM_AUTO_DELETE_SPAM === 'true';
  await telegramDb().collection('telegramModerationEvents').add({
    chatId: message.chat.id, messageId: message.message_id, userId: String(message.from.id),
    reason, action: deleteEnabled ? 'delete_attempted' : 'warned', createdAt: FieldValue.serverTimestamp(),
  });
  if (deleteEnabled) {
    try {
      await telegramApi('deleteMessage', { chat_id: message.chat.id, message_id: message.message_id });
      await sendMessage(message.chat.id, '⚠️ ' + displayName(message.from) + ': Spam ykn link hayyama hin qabne hin maxxansinaa.');
    } catch {
      await sendMessage(message.chat.id, '⚠️ Ergaa seera cabsu shakkisiisaa argame; admin akka ilaaluuf galmaaʼeera.');
    }
  } else {
    await sendMessage(message.chat.id, '⚠️ Yaadachiisa: link hayyama hin qabne, ergaa irra deddeebiʼuu fi spam hin hayyamamu. Seera group kabajaa.');
  }
  return true;
}
async function handleMessage(message: TelegramMessage): Promise<void> {
  const text = (message.text || '').trim();
  if (!text.startsWith('/')) {
    await moderateMessage(message);
    return;
  }
  const command = text.split(/\s+/)[0].split('@')[0].toLowerCase();
  if (command === '/start' || command === '/help') {
    await sendMessage(message.chat.id, '🎓 EthioEduPrep — barnoota, shaakala fi dorgommii!\n/quiz — Gaaffii gosa gara garaa (random)\n/quiz mcq — Multiple choice\n/quiz true_false — Dhugaa/Soba\n/quiz numerical — Herrega\n/quiz mcq 12 hard — Grade 12, ulfaataa\n/leaderboard — Sadarkaa torbanii\n/rules — Seera group\n/myid — ID kee ilaali\n\nChannel: https://t.me/EthioEduPrepOfficial\nGroup: https://t.me/EthPrepStudets');
  } else if (command === '/rules') {
    await sendMessage(message.chat.id, '📚 Seera group: wal kabajaa; link alaa hayyama malee hin maxxansinaa; spam fi ergaa irra deddeebiʼuu irraa fagaadhaa; arrabsoo, doorsisa fi odeeffannoo qormaataa hin mirkanoofne hin tamsaasinaa; gaaffii barnootaa irratti xiyyeeffadhaa.');
  } else if (command === '/myid' && message.from) {
    await sendMessage(message.chat.id, 'Telegram ID kee: ' + message.from.id, message.message_id);
  } else if (command === '/quiz' || command === '/challenge') {
    if (message.chat.type === 'private' || isConfiguredGroup(message.chat.id)) {
      await publishQuiz(message.chat.id, parseQuizRequest(text));
    }
  } else if (command === '/leaderboard' || command === '/weekly' || command === '/rank') {
    if (isConfiguredGroup(message.chat.id)) await sendLeaderboard(message.chat.id);
  } else if (command === '/dailyquiz') {
    if (isConfiguredGroup(message.chat.id) && message.from && telegramAdmins().has(String(message.from.id))) await publishQuiz(message.chat.id);
    else await sendMessage(message.chat.id, 'Admin qofa command kana fayyadamuu dandaʼa.');
  } else if (command === '/modstats') {
    if (!message.from || !telegramAdmins().has(String(message.from.id))) {
      await sendMessage(message.chat.id, 'Admin qofa command kana fayyadamuu dandaʼa.');
    } else {
      const since = new Date(Date.now() - 24 * 60 * 60_000);
      const events = await telegramDb().collection('telegramModerationEvents').where('createdAt', '>=', since).limit(500).get();
      await sendMessage(message.chat.id, '🛡 Moderation — 24h\nEvents: ' + events.size + '\nAuto-delete: ' + (process.env.TELEGRAM_AUTO_DELETE_SPAM === 'true' ? 'ON' : 'OFF'));
    }
  }
}

export async function handleTelegramUpdate(update: TelegramUpdate): Promise<void> {
  const updateRef = telegramDb().collection('telegramUpdates').doc(String(update.update_id));
  const shouldProcess = await telegramDb().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(updateRef);
    if (snapshot.exists && ['processing', 'processed'].includes(String(snapshot.data()?.status))) return false;
    transaction.set(updateRef, { status: 'processing', updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  });
  if (!shouldProcess) return;
  try {
    if (update.poll_answer) await recordPollAnswer(update.poll_answer);
    if (update.message) await handleMessage(update.message);
    await updateRef.set({ status: 'processed', processedAt: FieldValue.serverTimestamp() }, { merge: true });
  } catch (error) {
    await updateRef.set({ status: 'failed', failedAt: FieldValue.serverTimestamp() }, { merge: true });
    throw error;
  }
}

function configuredGroupId(): number {
  const groupId = Number(process.env.TELEGRAM_GROUP_ID);
  if (!Number.isSafeInteger(groupId) || groupId === 0) throw new Error('TELEGRAM_GROUP_ID is not configured.');
  return groupId;
}
export async function publishDailyTelegramQuiz(): Promise<boolean> {
  return runScheduledJob('daily-quiz-' + addisDateKey(), async () => {
    await sendMessage(configuredGroupId(), '🌅 Akkam jirtu barattoota! Daily Quiz haaraan as jira. Deebii keessan kennaa; qabxii keessan leaderboard irratti wal bira qabaa. 🏆');
    const published = await publishQuiz(configuredGroupId());
    if (!published) throw new Error('Daily quiz was not published.');
  });
}
export async function sendDailyTelegramReminder(): Promise<boolean> {
  return runScheduledJob('daily-reminder-' + addisDateKey(), async () => {
    await sendMessage(configuredGroupId(), '⏰ Yaadachiisa shaakalaa: harʼa gaaffii Daily Quiz hin deebifne? /quiz barreessaa; dorgommii torbanii keessatti hirmaadhaa! 📚');
  });
}
export async function publishWeeklyTelegramLeaderboard(): Promise<boolean> {
  return runScheduledJob('weekly-leaderboard-' + addisDateKey(), async () => {
    await sendMessage(configuredGroupId(), '🏁 Dorgommiin torbanii xumuramaa jira! Kunoo sadarkaa barattootaa:');
    await sendLeaderboard(configuredGroupId());
  });
}
