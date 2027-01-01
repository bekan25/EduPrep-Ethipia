import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { Router, type Request, type Response } from 'express';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { projectId as clientFirebaseProjectId } from './authMiddleware.ts';

type Button = { text: string; url: string } | { text: string; web_app: { url: string } };
type Update = { message?: { text?: string; chat: { id: number }; from?: { first_name?: string } } };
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

router.post('/mini-app/auth', async (req: Request, res: Response) => {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    res.status(503).json({ error: 'Telegram sign-in is not configured.' });
    return;
  }

  const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
  const user = verifyInitData(initData, botToken);
  if (!user) {
    res.status(401).json({ error: 'Telegram launch data is invalid or expired. Reopen the Mini App from the official bot.' });
    return;
  }

  const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawCredentials) {
    res.status(503).json({ error: 'Firebase server credentials are not configured.' });
    return;
  }

  try {
    const credentials = JSON.parse(rawCredentials) as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    if (!credentials.project_id || !credentials.client_email || !credentials.private_key) {
      res.status(503).json({ error: 'Firebase server credentials are incomplete.' });
      return;
    }
    if (credentials.project_id !== clientFirebaseProjectId) {
      res.status(503).json({ error: 'Firebase server credentials do not match the configured Firebase project.' });
      return;
    }

    const appName = 'eduprep-telegram-auth';
    const existingApp = getApps().find((app) => app.name === appName);
    const adminApp = existingApp ?? initializeApp({
      credential: cert({
        projectId: credentials.project_id,
        clientEmail: credentials.client_email,
        privateKey: credentials.private_key.replace(/\\n/g, '\n'),
      }),
      projectId: credentials.project_id,
    }, appName);

    const telegramId = String(user.id);
    const uid = `tg_${telegramId}`;
    const firstName = typeof user.first_name === 'string' ? user.first_name.slice(0, 80) : 'Student';
    const username = typeof user.username === 'string' ? user.username.slice(0, 64) : '';
    const customToken = await getAuth(adminApp).createCustomToken(uid, {
      telegram: true,
      telegramId,
      telegramFirstName: firstName,
      ...(username ? { telegramUsername: username } : {}),
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({ token: customToken });
  } catch (error) {
    console.error('Telegram Firebase token creation failed:', error);
    res.status(503).json({ error: 'Could not create a secure sign-in session. Please try again later.' });
  }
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
  const message = update.message;
  const text = message?.text?.trim() || '';
  const chatId = message?.chat?.id;
  if (!chatId || !text.startsWith('/')) { res.sendStatus(200); return; }

  const cmd = text.split(/\s+/, 1)[0].split('@')[0].toLowerCase();
  const firstName = (message?.from?.first_name || 'student').slice(0, 60);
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

  const replies: Record<string, string> = {
    '/start': `Akkam ${firstName}! Welcome to EthioEduPrep.\n\nUse the buttons below to open the learning platform, join official announcements, or meet other students.\n\nCommands: /app /channel /group /help`,
    '/help': 'Welcome to EthioEduPrep. Try /app, /channel, or /group.',
    '/app': miniApp ? 'Open the learning platform using the Mini App button below.' : 'The Mini App URL is not configured yet.',
    '/channel': channel ? 'Join the official announcement channel using the button below.' : 'The official channel link is not configured yet.',
    '/group': group ? 'Join the student community using the button below.' : 'The student group link is not configured yet.',
  };
  try { await api('sendMessage', { chat_id: chatId, text: replies[cmd] || 'Try /app, /channel, /group, or /help.', reply_markup: { inline_keyboard: buttons }, disable_web_page_preview: true }); }
  catch (error) { console.error('Telegram bot reply failed:', error); }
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
