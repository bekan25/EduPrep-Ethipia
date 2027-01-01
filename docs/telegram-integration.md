# EthioEduPrep Telegram Integration Setup

The application now includes a Telegram Bot webhook, a Community page hub for the bot/channel/group/Mini App links, and server-side Telegram Mini App launch-data verification.

## 1. Create the bot

1. Open Telegram and chat with [@BotFather](https://t.me/BotFather).
2. Run `/newbot` and follow the prompts.
3. The configured bot username is `@EthioEduPrepBot`. Save its BotFather token privately; never share it.
4. Do not put the token in React, Vite variables, GitHub source, or a public message.

## 2. Create the channel and group

1. Create an official EthioEduPrep announcement channel.
2. Create a student discussion group.
3. Configured channel: `https://t.me/EthioEduPrepOfficial`.
4. Configured student group: `https://t.me/EthPrepStudets`.
5. Keep these links public only if the channel/group are intended to be publicly joinable.
6. If the bot should publish announcements later, add it as a channel administrator with only the posting permission it needs. The current release provides join links and bot navigation; it does not yet broadcast announcements from the admin dashboard.

## 3. Configure the Mini App

1. Set the Render service's public HTTPS URL as `APP_URL`.
2. Set `TELEGRAM_MINI_APP_URL` to the same HTTPS application URL (or the intended Mini App route).
3. In BotFather, configure the bot's Web App / Mini App entry point and use the same HTTPS URL.
4. The bot's `/start` response includes a Web App button when this URL is configured.
5. The web client calls Telegram's `ready()` and `expand()` methods and sends `initData` to the backend for HMAC verification.

Telegram launch verification does not silently sign a student into Firebase. Existing Firebase sign-in remains required until a separate, consent-based account-linking flow is implemented.

## 4. Add Render environment variables

Set these on the **preview service first**:

- `APP_URL`: public HTTPS URL of the Render service.
- `TELEGRAM_BOT_TOKEN`: BotFather token (secret).
- `TELEGRAM_BOT_USERNAME`: bot username, with or without `@`.
- `TELEGRAM_WEBHOOK_SECRET`: random 32-character or longer secret using only letters, numbers, underscore, and hyphen.
- `TELEGRAM_WEBHOOK_SETUP_KEY`: a separate random setup secret.
- `TELEGRAM_CHANNEL_URL`: channel URL/invite.
- `TELEGRAM_GROUP_URL`: group URL/invite.
- `TELEGRAM_MINI_APP_URL`: HTTPS Mini App URL.
- `TELEGRAM_JOB_SECRET`: separate random secret used only by the scheduled preview workflow and the `/api/telegram/jobs/*` endpoints.

Never commit real tokens or secrets to GitHub. The frontend reads only sanitized public URLs from `GET /api/telegram/config`.

## 5. Register the webhook

After the preview service has deployed and all server environment variables are saved, send this request once:

```bash
curl -X POST "https://YOUR-RENDER-HOST/api/telegram/webhook/register" \
  -H "x-telegram-setup-key: YOUR_TELEGRAM_WEBHOOK_SETUP_KEY"
```

The endpoint calls Telegram's `setWebhook` API and configures the secret-token header. Telegram updates are accepted only when `X-Telegram-Bot-Api-Secret-Token` matches the configured secret.

## 6. Test

- Open the bot and send `/start`.
- Test `/app`, `/channel`, `/group`, and `/help`.
- Set Grade, Stream and Subject, then test `/quiz`; correct quiz answers award 10 XP and update streak and leaderboard data. `/plan` returns a 60-minute study routine adapted to the student's grade, stream, subject, and recorded practice accuracy.
- Test `/ask Explain photosynthesis` after configuring `GEMINI_API_KEY`.
- Test `/readiness`, `/plan`, `/dashboard`, `/notify`, and `/mute`.
- Run the preview-only scheduled workflow manually and confirm it calls the daily quiz/reminder job endpoints.
- Open the Community page in EthioEduPrep and confirm the configured links appear.
- Open the Mini App from the bot and confirm the launch verification status appears.
- Confirm Firebase sign-in still works in the Mini App.

## 7. Preview scheduler (Addis Ababa time)

The GitHub Actions workflow `telegram-preview-scheduler.yml` is preview-only. It dispatches the daily quiz at 06:00, a study reminder at 17:00, and the weekly leaderboard on Sunday at 18:00 (Africa/Addis_Ababa). The reminder includes direct buttons for the daily study plan and quiz. Add `TELEGRAM_JOB_SECRET` to the repository's Actions secrets before enabling scheduled runs. The workflow does not deploy or change production.

## Current scope and next step

Included: bot commands and replies, student profile settings, verified published-question quizzes, poll-answer XP/streak tracking, leaderboard updates, AI Tutor via the server-side Gemini key, practice-based readiness estimates, opt-in Telegram reminders, authenticated scheduled job endpoints, webhook registration, secret-header validation, public Telegram links, and Mini App launch-data verification.

Not included yet: automatic Telegram-to-Firebase account linking, admin broadcast composer, scheduled channel posts, moderation tools, or automatic group membership sync. These require explicit account-linking consent and additional admin workflows.
