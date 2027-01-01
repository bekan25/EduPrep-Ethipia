import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { Router, type Request, type Response } from 'express';
import { getApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

type Button = { text: string; url: string } | { text: string; web_app: { url: string } };
type Language = 'om' | 'am' | 'en';
type Update = { message?: { text?: string; chat: { id: number }; from?: { id?: number; first_name?: string } } };
type QuestionDoc = {
  promptEn?: string; promptOm?: string; promptAm?: string; optionsEn?: string[]; optionsOm?: string[]; optionsAm?: string[];
  correctAnswer?: string; explanationEn?: string; explanationOm?: string; explanationAm?: string;
  subjectId?: string; gradeLevel?: number; verificationStatus?: string;
  publicationStatus?: string; sourceLabel?: string;
};
const router = Router();

const BOT_TEXT: Record<Language, Record<string, string>> = {
  om: {
    welcome: 'Baga nagaan dhuftan', help: 'Command hin beekamne. /help ilaali.',
    quiz: '📝 Daily Quiz — gaaffii guyyaa har’aa. Deebii kee filadhu; ibsi sirrii poll keessatti ni mul’ata.',
    noQuestions: 'Gaaffiin mirkanaa’ee maxxanfame ammaaf hin jiru. Admin qabiyyee haaraa yeroo maxxansu deebi’i.',
    challenge: '🏆 Weekly Challenge', noChallenge: 'Weekly Challenge qopheessuuf gaaffiin mirkanaa’e hin jiru.',
    notes: '📚 Study Notes', noNotes: '📚 Study Notes: barreeffamni mirkanaa’e ammaaf hin jiru. Admin resources maxxansuu qaba.',
    tips: '💡 Exam Tips', leaderboard: '🥇 Top 10 Leaderboard', noLeaderboard: '🥇 Leaderboard: qabxiin barattootaa ammaaf hin galmoofne.',
    answerUsage: 'Fakkeenya: /answer question_id. ID gaaffii maxxanfame fayyadami.',
    answerMissing: 'Gaaffiin kun hin argamne ykn hin mirkanoofne.',
    answerTitle: '📖 Answer & Explanation', correct: 'Deebii', explanation: 'Ibsa', source: 'Madda',
    languagePrompt: 'Afaan filadhu: /language om, /language am, ykn /language en.',
    languageSaved: 'Afaan kee Afaan Oromoo ta’eera.', languageSavedAm: 'ቋንቋዎ ወደ አማርኛ ተቀይሯል።',
    languageSavedEn: 'Your language is now English.', languageInvalid: 'Afaan sirrii filadhu: om, am, ykn en.',
    appLink: 'Open EthioEduPrep', channel: 'Official Channel', group: 'Student Group',
    linkUse: 'Linkii armaan gadii fayyadami.', linkMissing: 'Linkiin kun environment keessatti hin qindaa’in.',
    error: 'Rakkoon yeroo gabaabaa uumame. Maaloo irra deebi’i.',
  },
  am: {
    welcome: 'ወደ EthioEduPrep እንኳን በደህና መጡ', help: 'ያልታወቀ ትዕዛዝ ነው። /help ይመልከቱ።',
    quiz: '📝 የዛሬ ጥያቄ — መልስዎን ይምረጡ፤ ትክክለኛው መልስ በpoll ውስጥ ይታያል።',
    noQuestions: 'በአሁኑ ጊዜ የተረጋገጡ እና የታተሙ ጥያቄዎች የሉም።',
    challenge: '🏆 ሳምንታዊ ፈተና', noChallenge: 'ለሳምንታዊ ፈተና የተረጋገጡ ጥያቄዎች የሉም።',
    notes: '📚 የጥናት ማስታወሻዎች', noNotes: '📚 የተረጋገጡ የጥናት ማስታወሻዎች እስካሁን የሉም።',
    tips: '💡 የፈተና ምክሮች', leaderboard: '🥇 ከፍተኛ 10 ደረጃዎች',
    noLeaderboard: '🥇 የተማሪዎች ነጥብ ገና አልተመዘገበም።',
    answerUsage: 'ምሳሌ፦ /answer question_id ይጠቀሙ።',
    answerMissing: 'ይህ ጥያቄ አልተገኘም ወይም አልተረጋገጠም።',
    answerTitle: '📖 መልስ እና ማብራሪያ', correct: 'መልስ', explanation: 'ማብራሪያ', source: 'ምንጭ',
    languagePrompt: 'ቋንቋ ይምረጡ፦ /language om፣ /language am ወይም /language en።',
    languageSaved: 'ቋንቋዎ ወደ አፋን ኦሮሞ ተቀይሯል።', languageSavedAm: 'ቋንቋዎ ወደ አማርኛ ተቀይሯል።',
    languageSavedEn: 'Your language is now English.', languageInvalid: 'እባክዎ om፣ am ወይም en ይምረጡ።',
    appLink: 'EthioEduPrep ክፈት', channel: 'ይፋዊ ቻናል', group: 'የተማሪዎች ቡድን',
    linkUse: 'ከታች ያለውን ሊንክ ይጠቀሙ።', linkMissing: 'ይህ ሊንክ አልተዋቀረም።',
    error: 'ጊዜያዊ ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።',
  },
  en: {
    welcome: 'Welcome to EthioEduPrep', help: 'Unknown command. See /help.',
    quiz: '📝 Daily Quiz — answer today’s question and review the explanation in the poll.',
    noQuestions: 'No verified and published questions are available yet.',
    challenge: '🏆 Weekly Challenge', noChallenge: 'No verified questions are available for the weekly challenge.',
    notes: '📚 Study Notes', noNotes: 'No verified study notes are available yet.',
    tips: '💡 Exam Tips', leaderboard: '🥇 Top 10 Leaderboard',
    noLeaderboard: 'No student points have been recorded yet.',
    answerUsage: 'Example: /answer question_id. Use an ID of a published question.',
    answerMissing: 'This question was not found or is not verified.',
    answerTitle: '📖 Answer & Explanation', correct: 'Answer', explanation: 'Explanation', source: 'Source',
    languagePrompt: 'Choose a language: /language om, /language am, or /language en.',
    languageSaved: 'Your language is now Afaan Oromoo.', languageSavedAm: 'Your language is now Amharic.',
    languageSavedEn: 'Your language is now English.', languageInvalid: 'Choose om, am, or en.',
    appLink: 'Open EthioEduPrep', channel: 'Official Channel', group: 'Student Group',
    linkUse: 'Use the link below.', linkMissing: 'This link is not configured.',
    error: 'A temporary error occurred. Please try again.',
  },
};

async function getLanguage(senderId?: number): Promise<Language> {
  if (!senderId || !Number.isSafeInteger(senderId)) return 'om';
  try {
    const snap = await database().collection('telegramPreferences').doc(String(senderId)).get();
    const value = snap.data()?.language;
    return value === 'am' || value === 'en' || value === 'om' ? value : 'om';
  } catch { return 'om'; }
}
async function saveLanguage(senderId: number | undefined, language: Language): Promise<void> {
  if (!senderId || !Number.isSafeInteger(senderId)) throw new Error('Telegram sender ID is unavailable.');
  await database().collection('telegramPreferences').doc(String(senderId)).set({
    language, updatedAt: new Date().toISOString(),
  }, { merge: true });
}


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
async function sendQuiz(chatId: number, item: { id: string; data: QuestionDoc }, language: Language) {
  const q = item.data;
  const options = language === 'am' && q.optionsAm?.length ? q.optionsAm : language === 'om' && q.optionsOm?.length ? q.optionsOm : q.optionsEn || [];
  const correct = optionIndex(q);
  if (correct < 0) {
    await sendText(chatId, 'Gaaffiin kun deebii isaa sirnaan hin qindeessine; admin akka sirreessuuf dhiifama.');
    return;
  }
  const prompt = language === 'am' && q.promptAm?.trim() ? q.promptAm : language === 'om' && q.promptOm?.trim() ? q.promptOm : q.promptEn!;
  await api('sendPoll', {
    chat_id: chatId,
    question: prompt.slice(0, 290),
    options: options.map((value) => value.slice(0, 100)),
    type: 'quiz',
    correct_option_id: correct,
    explanation: (language === 'am' && q.explanationAm?.trim() ? q.explanationAm : language === 'om' && q.explanationOm?.trim() ? q.explanationOm : q.explanationEn!).slice(0, 190),
    is_anonymous: false,
  });
}
async function sendDailyQuiz(chatId: number, language: Language) {
  const items = await publishedQuestions(50);
  if (!items.length) {
    await sendText(chatId, BOT_TEXT[language].noQuestions);
    return;
  }
  const day = Math.floor(Date.now() / 86_400_000);
  const item = items[day % items.length];
  await sendText(chatId, BOT_TEXT[language].quiz);
  await sendQuiz(chatId, item, language);
}
async function sendWeeklyChallenge(chatId: number, language: Language) {
  const items = await publishedQuestions(100);
  if (!items.length) {
    await sendText(chatId, BOT_TEXT[language].noChallenge);
    return;
  }
  const week = Math.floor(Date.now() / (7 * 86_400_000));
  const start = week % items.length;
  const selected = Array.from({ length: Math.min(5, items.length) }, (_, i) => items[(start + i) % items.length]);
  await sendText(chatId, `${BOT_TEXT[language].challenge}\nQuestions: ${selected.length}. Track your score this week!`);
  for (const item of selected) await sendQuiz(chatId, item, language);
}
async function sendNotes(chatId: number, language: Language) {
  const snapshot = await database().collection('resources')
    .where('verified', '==', true).limit(40).get();
  const rows = snapshot.docs.map((doc) => doc.data())
    .filter((data) => data.downloadAllowed === true && typeof data.resourceUrl === 'string' && /^https:\/\//i.test(data.resourceUrl)).slice(0, 8);
  if (!rows.length) {
    await sendText(chatId, BOT_TEXT[language].noNotes);
    return;
  }
  const lines = rows.map((data, index) => {
    const title = String((language === 'am' ? data.titleAm : language === 'en' ? data.titleEn : data.titleOm) || data.titleEn || data.titleOm || 'Study material').slice(0, 100);
    const subject = String(data.subjectId || 'General').slice(0, 40);
    return `${index + 1}. ${title} (${subject})\n${data.resourceUrl}`;
  });
  await sendText(chatId, `${BOT_TEXT[language].notes}\n\n${lines.join('\n\n')}`);
}
async function sendLeaderboard(chatId: number, language: Language) {
  const snapshot = await database().collection('leaderboards')
    .orderBy('points', 'desc').limit(10).get();
  if (snapshot.empty) {
    await sendText(chatId, BOT_TEXT[language].noLeaderboard);
    return;
  }
  const lines = snapshot.docs.map((doc, index) => {
    const data = doc.data();
    const name = typeof data.displayName === 'string' ? data.displayName.slice(0, 45) : 'Student';
    const points = typeof data.points === 'number' ? Math.max(0, data.points) : 0;
    return `${index + 1}. ${name} — ${points} XP`;
  });
  await sendText(chatId, `${BOT_TEXT[language].leaderboard}\n\n${lines.join('\n')}\n\nPoints are from platform records.`);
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


// Account linking: Firebase UID remains the canonical student identity.
// Both Firebase ID token and fresh, server-verified Telegram initData are required.
async function authenticatedFirebaseUid(req: Request): Promise<string | null> {
  const header = req.header('authorization') || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token || token.length > 8192) return null;
  try {
    const decoded = await getAuth(getApp()).verifyIdToken(token);
    return decoded.uid || null;
  } catch {
    return null;
  }
}

function freshTelegramIdentity(initData: unknown): { id: string; firstName: string; username?: string } | null {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken || typeof initData !== 'string') return null;
  const verified = verifyInitData(initData, botToken);
  if (!verified || typeof verified.id !== 'number' || !Number.isSafeInteger(verified.id)) return null;
  const age = Math.floor(Date.now() / 1000) - Number(verified.auth_date);
  if (!Number.isFinite(age) || age < -30 || age > 300) return null;
  return {
    id: String(verified.id),
    firstName: typeof verified.first_name === 'string' ? verified.first_name.slice(0, 80) : 'Student',
    ...(typeof verified.username === 'string' ? { username: verified.username.slice(0, 64) } : {}),
  };
}

router.get('/account/link-status', async (req: Request, res: Response) => {
  const uid = await authenticatedFirebaseUid(req);
  if (!uid) { res.status(401).json({ error: 'Valid Firebase sign-in is required.' }); return; }
  try {
    const link = await database().collection('firebaseTelegramLinks').doc(uid).get();
    res.setHeader('Cache-Control', 'no-store');
    if (!link.exists) { res.json({ linked: false }); return; }
    const data = link.data() || {};
    res.json({
      linked: true,
      telegram: {
        id: data.telegramId,
        firstName: data.firstName || 'Telegram student',
        ...(typeof data.username === 'string' && data.username ? { username: data.username } : {}),
      },
      linkedAt: data.linkedAt?.toDate?.()?.toISOString?.() || null,
    });
  } catch (error) {
    console.error('Telegram link status lookup failed:', error);
    res.status(503).json({ error: 'Account link status is temporarily unavailable.' });
  }
});

router.post('/account/link', async (req: Request, res: Response) => {
  const uid = await authenticatedFirebaseUid(req);
  if (!uid) { res.status(401).json({ error: 'Valid Firebase sign-in is required.' }); return; }
  const telegram = freshTelegramIdentity(req.body?.initData);
  if (!telegram) { res.status(401).json({ error: 'Open the Mini App again and retry; Telegram verification must be recent.' }); return; }
  try {
    const store = database();
    const telegramRef = store.collection('telegramAccountLinks').doc(telegram.id);
    const firebaseRef = store.collection('firebaseTelegramLinks').doc(uid);
    const outcome = await store.runTransaction(async (transaction) => {
      const [telegramLink, firebaseLink] = await Promise.all([
        transaction.get(telegramRef),
        transaction.get(firebaseRef),
      ]);
      if (telegramLink.exists && telegramLink.data()?.firebaseUid !== uid) return 'telegram_in_use';
      if (firebaseLink.exists && firebaseLink.data()?.telegramId !== telegram.id) return 'firebase_already_linked';
      transaction.set(telegramRef, {
        firebaseUid: uid,
        telegramId: telegram.id,
        firstName: telegram.firstName,
        ...(telegram.username ? { username: telegram.username } : {}),
        linkedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(firebaseRef, {
        telegramId: telegram.id,
        firstName: telegram.firstName,
        ...(telegram.username ? { username: telegram.username } : {}),
        linkedAt: firebaseLink.exists ? (firebaseLink.data()?.linkedAt || FieldValue.serverTimestamp()) : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return 'linked';
    });
    if (outcome === 'telegram_in_use') { res.status(409).json({ error: 'This Telegram account is already linked to another student account.' }); return; }
    if (outcome === 'firebase_already_linked') { res.status(409).json({ error: 'This student account is already linked to a different Telegram account. Unlink it first.' }); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ linked: true, telegram: { id: telegram.id, firstName: telegram.firstName, ...(telegram.username ? { username: telegram.username } : {}) } });
  } catch (error) {
    console.error('Telegram account linking failed:', error);
    res.status(503).json({ error: 'Account linking is temporarily unavailable. Please retry.' });
  }
});

router.post('/account/unlink', async (req: Request, res: Response) => {
  const uid = await authenticatedFirebaseUid(req);
  if (!uid) { res.status(401).json({ error: 'Valid Firebase sign-in is required.' }); return; }
  const telegram = freshTelegramIdentity(req.body?.initData);
  if (!telegram) { res.status(401).json({ error: 'Fresh Telegram verification is required to unlink this account.' }); return; }
  try {
    const store = database();
    const telegramRef = store.collection('telegramAccountLinks').doc(telegram.id);
    const firebaseRef = store.collection('firebaseTelegramLinks').doc(uid);
    const outcome = await store.runTransaction(async (transaction) => {
      const [telegramLink, firebaseLink] = await Promise.all([
        transaction.get(telegramRef),
        transaction.get(firebaseRef),
      ]);
      if (!firebaseLink.exists || firebaseLink.data()?.telegramId !== telegram.id) return 'not_linked';
      if (!telegramLink.exists || telegramLink.data()?.firebaseUid !== uid) return 'mismatch';
      transaction.delete(telegramRef);
      transaction.delete(firebaseRef);
      return 'unlinked';
    });
    if (outcome !== 'unlinked') { res.status(409).json({ error: 'The verified Telegram account does not match this student account link.' }); return; }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ linked: false });
  } catch (error) {
    console.error('Telegram account unlinking failed:', error);
    res.status(503).json({ error: 'Account unlinking is temporarily unavailable. Please retry.' });
  }
});

router.post('/webhook', async (req: Request, res: Response) => {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET || '';
  const supplied = req.header('x-telegram-bot-api-secret-token') || '';
  if (!equalSecret(expected, supplied)) { res.status(401).json({ error: 'Unauthorized webhook request.' }); return; }
  const update = req.body as Update;
  const message = update.message;
  const rawText = message?.text?.trim() || '';
  const chatId = message?.chat?.id;
  if (!chatId || !rawText.startsWith('/')) { res.sendStatus(200); return; }

  const cmd = rawText.split(/\s+/, 1)[0].split('@')[0].toLowerCase();
  const firstName = (message?.from?.first_name || 'student').slice(0, 60);
  const language = await getLanguage(message?.from?.id);
  const t = BOT_TEXT[language];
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
    if (cmd === '/language' || cmd === '/lang') {
      const requested = rawText.split(/\s+/)[1]?.toLowerCase();
      if (requested !== 'om' && requested !== 'am' && requested !== 'en') {
        await sendText(chatId, t.languagePrompt);
      } else {
        await saveLanguage(message?.from?.id, requested);
        await sendText(chatId, BOT_TEXT[requested].languageSaved);
      }
    } else if (cmd === '/start' || cmd === '/help') {
      await sendText(chatId,
        `${t.welcome}, ${firstName}!\n\n📝 /quiz — Daily Quiz\n📖 /answer ID — Answer & explanation\n📚 /notes — Study Notes\n💡 /tips — Exam Tips\n🏆 /challenge — Weekly Challenge\n🥇 /leaderboard — Top 10\n🌐 /language om|am|en — Change language\n\nOnly admin-verified questions are used.`,
        { inline_keyboard: buttons });
    } else if (cmd === '/quiz') {
      await sendDailyQuiz(chatId, language);
    } else if (cmd === '/challenge') {
      await sendWeeklyChallenge(chatId, language);
    } else if (cmd === '/notes') {
      await sendNotes(chatId, language);
    } else if (cmd === '/tips') {
      await sendText(chatId, `${t.tips}\n\n1. Read each question carefully.\n2. Manage your exam time.\n3. Compare all options before answering.\n4. Review questions you missed.\n5. Get enough rest before the exam.`);
    } else if (cmd === '/leaderboard') {
      await sendLeaderboard(chatId, language);
    } else if (cmd === '/answer') {
      const id = rawText.split(/\s+/)[1]?.trim();
      if (!id || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
        await sendText(chatId, t.answerUsage);
      } else {
        const snap = await database().collection('questions').doc(id).get();
        const q = snap.exists ? snap.data() as QuestionDoc : undefined;
        if (!q || !validQuestion(q)) await sendText(chatId, t.answerMissing);
        else await sendText(chatId, `${t.answerTitle}\n\n${language === 'en' ? q.promptEn : q.promptOm || q.promptEn}\n\n${t.correct}: ${q.correctAnswer}\n\n${t.explanation}: ${language === 'en' ? q.explanationEn : q.explanationOm || q.explanationEn}\n\n${t.source}: ${q.sourceLabel || 'Reviewed learning material'}`);
      }
    } else if (cmd === '/app' || cmd === '/channel' || cmd === '/group') {
      const target = cmd === '/app' ? miniApp : cmd === '/channel' ? channel : group;
      await sendText(chatId, target ? t.linkUse : t.linkMissing, {
        inline_keyboard: target ? [[{ text: cmd === '/app' ? 'Open EthioEduPrep' : cmd === '/channel' ? 'Official Channel' : 'Student Group', url: target }]] : [],
      });
    } else {
      await sendText(chatId, t.help);
    }
  } catch (error) {
    console.error('Telegram learning command failed:', error);
    await sendText(chatId, t.error);
  }
  res.sendStatus(200);
});

router.post('/webhook/register', async (req: Request, res: Response) => {
  const setup = process.env.TELEGRAM_WEBHOOK_SETUP_KEY || '';
  if (!equalSecret(setup, req.header('x-telegram-setup-key') || '')) { res.status(401).json({ error: 'Unauthorized setup request.' }); return; }
  const appUrl = httpsUrl(process.env.APP_URL);
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!appUrl || !secret || !process.env.TELEGRAM_BOT_TOKEN) { res.status(503).json({ error: 'Set APP_URL, TELEGRAM_BOT_TOKEN, and TELEGRAM_WEBHOOK_SECRET first.' }); return; }
  try {
    const webhookUrl = new URL('/api/telegram/webhook', appUrl).toString();
    await api<boolean>('setWebhook', { url: webhookUrl, secret_token: secret, allowed_updates: ['message'], drop_pending_updates: false });
    res.json({ registered: true, webhookUrl });
  } catch (error) { res.status(502).json({ error: error instanceof Error ? error.message : 'Webhook registration failed.' }); }
});

export default router;
