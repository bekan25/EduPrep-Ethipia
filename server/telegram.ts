import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';

type TelegramButton =
  | { text: string; url: string }
  | { text: string; web_app: { url: string } };

interface TelegramUpdate {
  message?: {
    text?: string;
    chat: { id: number };
    from?: { first_name?: string; username?: string };
  };
}

const router = Router();

function safeUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

async function telegramApi<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('Telegram bot is not configured.');
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const result = (await response.json()) as { ok: boolean; result?: T; description?: string };
  if (!response.ok || !result.ok) {
    throw new Error(result.description || `Telegram API request failed: ${response.status}`);
  }
  return result.result as T;
}

async function sendMessage(chatId: number, text: string, buttons: TelegramButton[][] = []) {
  const reply_markup = buttons.length ? { inline_keyboard: buttons } : undefined;
  await telegramApi('sendMessage', { chat_id: chatId, text, reply_markup, disable_web_page_preview: true });
}

function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function verifyMiniAppInitData(initData: string, botToken: string): Record<string, unknown> | null {
  if (!initData || initData.length > 8192) return null;
  const params = new URLSearchParams(initData);
  const receivedHash = params.get('hash');
  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) return null;
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  if (!constantTimeEqual(calculatedHash, receivedHash.toLowerCase())) return null;

  const authDate = Number(params.get('auth_date'));
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > nowSeconds + 30 || nowSeconds - authDate > 86_400) return null;

  try {
    const user = JSON.parse(params.get('user') || 'null') as Record<string, unknown> | null;
    if (!user || typeof user.id !== 'number') return null;
    return { id: user.id, first_name: user.first_name, username: user.username, auth_date: authDate };
  } catch {
    return null;
  }
}

router.get('/config', (_req: Request, res: Response) => {
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').replace(/[^a-zA-Z0-9_]/g, '');
  const botUrl = botUsername ? `https://t.me/${botUsername}` : null;
  const miniAppUrl = safeUrl(process.env.TELEGRAM_MINI_APP_URL);
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json({
    botUrl,
    channelUrl: safeUrl(process.env.TELEGRAM_CHANNEL_URL),
    groupUrl: safeUrl(process.env.TELEGRAM_GROUP_URL),
    miniAppUrl: miniAppUrl || (botUrl ? `${botUrl}?startapp` : null),
    configured: Boolean(process.env.TELEGRAM_BOT_TOKEN && botUsername),
  });
});

router.post('/mini-app/verify', (req: Request, res: Response) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    res.status(503).json({ error: 'Telegram Mini App verification is not configured.' });
    return;
  }
  const initData = typeof req.body?.initData === 'string' ? req.body.initData : '';
  const user = verifyMiniAppInitData(initData, token);
  if (!user) {
    res.status(401).json({ error: 'Telegram Mini App data is invalid or expired.' });
    return;
  }
  // This proves Telegram launched the Mini App; it does not replace Firebase account sign-in.
  res.json({ verified: true, user });
});

router.post('/webhook', async (req: Request, res: Response) => {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const suppliedSecret = req.header('x-telegram-bot-api-secret-token') || '';
  if (!expectedSecret || !suppliedSecret || !constantTimeEqual(expectedSecret, suppliedSecret)) {
    res.status(401).json({ error: 'Unauthorized webhook request.' });
    return;
  }

  const update = req.body as TelegramUpdate;
  const message = update.message;
  const text = message?.text?.trim() || '';
  const chatId = message?.chat?.id;
  if (!chatId || !text.startsWith('/')) {
    res.sendStatus(200);
    return;
  }

  const command = text.split(/\s+/, 1)[0].split('@')[0].toLowerCase();
  const botUsername = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
  const botUrl = botUsername ? `https://t.me/${botUsername}` : null;
  const channelUrl = safeUrl(process.env.TELEGRAM_CHANNEL_URL);
  const groupUrl = safeUrl(process.env.TELEGRAM_GROUP_URL);
  const miniAppUrl = safeUrl(process.env.TELEGRAM_MINI_APP_URL);
  const buttons: TelegramButton[][] = [];

  if (miniAppUrl) buttons.push([{ text: '📚 Open EthioEduPrep', web_app: { url: miniAppUrl } }]);
  else if (botUrl) buttons.push([{ text: '📚 Open EthioEduPrep', url: `${botUrl}?startapp` }]);
  if (channelUrl) buttons.push([{ text: '📢 Official Channel', url: channelUrl }]);
  if (groupUrl) buttons.push([{ text: '👥 Student Group', url: groupUrl }]);

  const firstName = (message?.from?.first_name || 'student').slice(0, 60);
  let reply = '';
  if (command === '/start' || command === '/help') {
    reply = `Akkam ${firstName}! Welcome to EthioEduPrep.\n\nUse the buttons below to open the learning app, join official announcements, or meet other students.\n\nCommands: /app /channel /group /help`;
  } else if (command === '/app') {
    reply = miniAppUrl || botUrl
      ? 'Open EthioEduPrep using the button below.'
      : 'The Mini App link is not configured yet. Please visit the EthioEduPrep website.';
  } else if (command === '/channel') {
    reply = channelUrl ? 'Join the official EthioEduPrep announcement channel:' : 'The official channel link is not configured yet.';
  } else if (command === '/group') {
    reply = groupUrl ? 'Join the EthioEduPrep student community:' : 'The student group link is not configured yet.';
  } else {
    reply = 'I can help you open EthioEduPrep and find the student community. Try /app, /channel, /group, or /help.';
  }

  try {
    await sendMessage(chatId, reply, buttons);
  } catch (error) {
    console.error('Telegram webhook reply failed:', error);
    // Return 200 to prevent Telegram retry storms for a transient outbound API error.
  }
  res.sendStatus(200);
});

router.post('/webhook/register', async (req: Request, res: Response) => {
  const setupKey = process.env.TELEGRAM_WEBHOOK_SETUP_KEY;
  const suppliedKey = req.header('x-telegram-setup-key') || '';
  if (!setupKey || !suppliedKey || !constantTimeEqual(setupKey, suppliedKey)) {
    res.status(401).json({ error: 'Unauthorized setup request.' });
    return;
  }
  const appUrl = safeUrl(process.env.APP_URL);
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!appUrl || !secret || !process.env.TELEGRAM_BOT_TOKEN) {
    res.status(503).json({ error: 'Set APP_URL, TELEGRAM_BOT_TOKEN, and TELEGRAM_WEBHOOK_SECRET first.' });
    return;
  }
  try {
    const webhookUrl = new URL('/api/telegram/webhook', appUrl).toString();
    const result = await telegramApi<{ url: string; pending_update_count: number }>('setWebhook', {
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ['message'],
      drop_pending_updates: false,
    });
    res.json({ registered: true, webhookUrl: result.url, pendingUpdates: result.pending_update_count });
  } catch (error) {
    res.status(502).json({ error: error instanceof Error ? error.message : 'Could not register Telegram webhook.' });
  }
});

export default router;
