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
  return [...new Map([...natural, ...social].map((question) => [question.id, question])).values()];
}
const API_BASE = 'https://api.telegram.org';
const messageWindows = new Map<string, { startedAt: number; count: number; warnedAt: number }>();

type TelegramUser = { id: number; is_bot?: boolean; first_name?: string; username?: string };
type TelegramMessage = {
  message_id: number;
  date: number;
  text?: string;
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
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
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

async function publishQuiz(chatId: number): Promise<boolean> {
  const grades: GradeLevel[] = [9, 10, 11, 12];
  const banks = await Promise.all(grades.map((grade) => loadPublishedQuestionBank(grade)));
  const pool = banks.flat().filter((item) => getQuizContent(item) !== null);
  if (pool.length === 0) {
    await sendMessage(chatId, 'Gaaffii mirkanaaʼe fi maxxanfame yeroo ammaa hin argamne. Booda irra deebiʼaa.');
    return false;
  }

  const question = pool[crypto.randomInt(0, pool.length)];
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
    question: `🎓 Daily Quiz | Grade ${question.gradeLevel || 12}\n${prompt}`.slice(0, 300),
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

async function moderateMessage(message: TelegramMessage): Promise<boolean> {
  if (!message.from || !isConfiguredGroup(message.chat.id) || telegramAdmins().has(String(message.from.id))) return false;
  const text = message.text || '';
  const hasLink = /(?:https?:\/\/|www\.|t\.me\/|telegram\.me\/)/i.test(text);
  const key = `${message.chat.id}:${message.from.id}`;
  const now = Date.now();
  const current = messageWindows.get(key);
  const window = !current || now - current.startedAt > 10_000
    ? { startedAt: now, count: 1, warnedAt: 0 }
    : { ...current, count: current.count + 1 };
  messageWindows.set(key, window);
  const spam = hasLink || window.count > 6;
  if (!spam || (window.warnedAt && now - window.warnedAt < 60_000)) return false;
  window.warnedAt = now;
  await telegramDb().collection('telegramModerationEvents').add({
    chatId: message.chat.id,
    messageId: message.message_id,
    userId: String(message.from.id),
    reason: hasLink ? 'unapproved_link' : 'message_rate',
    action: process.env.TELEGRAM_AUTO_DELETE_SPAM === 'true' ? 'delete_attempted' : 'warned',
    createdAt: FieldValue.serverTimestamp(),
  });
  if (process.env.TELEGRAM_AUTO_DELETE_SPAM === 'true') {
    try {
      await telegramApi('deleteMessage', { chat_id: message.chat.id, message_id: message.message_id });
      await sendMessage(message.chat.id, `⚠️ ${displayName(message.from)}: Link ykn spam hayyama malee hin maxxansinaa.`, message.message_id);
    } catch {
      await sendMessage(message.chat.id, '⚠️ Spam/link shakkisiisaa argame. Admin akka ilaaluuf galmaaʼeera.', message.message_id);
    }
  } else {
    await sendMessage(message.chat.id, '⚠️ Yaadachiisa: link hayyama malee maxxansuu fi ergaa irra deddeebiʼuu hin hayyamamu. Seera group kabajaa.', message.message_id);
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
    await sendMessage(message.chat.id,
      '🎓 EthioEduPrep Bot\n/start — Jalqabi\n/quiz — Daily quiz shaakali\n/leaderboard — Sadarkaa torbanii ilaali\n/rules — Seera group ilaali');
  } else if (command === '/rules') {
    await sendMessage(message.chat.id,
      '📚 Seera group: wal kabajaa; spam/link hayyama malee hin maxxansinaa; arrabsoo fi doorsisa irraa fagaadhaa; odeeffannoo qormaataa hin mirkanoofne hin tamsaasinaa; gaaffii barnootaa irratti xiyyeeffadhaa.');
  } else if (command === '/myid' && message.from) {
    await sendMessage(message.chat.id, `Telegram ID kee: ${message.from.id}`, message.message_id);
  } else if (command === '/quiz') {
    if (message.chat.type === 'private' || isConfiguredGroup(message.chat.id)) await publishQuiz(message.chat.id);
  } else if (command === '/leaderboard' || command === '/weekly') {
    if (isConfiguredGroup(message.chat.id)) await sendLeaderboard(message.chat.id);
  } else if (command === '/dailyquiz') {
    if (isConfiguredGroup(message.chat.id) && message.from && telegramAdmins().has(String(message.from.id))) {
      await publishQuiz(message.chat.id);
    } else {
      await sendMessage(message.chat.id, 'Admin qofa command kana fayyadamuu dandaʼa.');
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

export async function publishDailyTelegramQuiz(): Promise<boolean> {
  const groupId = Number(process.env.TELEGRAM_GROUP_ID);
  if (!Number.isSafeInteger(groupId) || groupId === 0) throw new Error('TELEGRAM_GROUP_ID is not configured.');
  return publishQuiz(groupId);
}
