# EthioEduPrep Telegram integration

The preview includes a Telegram bot webhook, Community links, and Telegram Mini App launch-data verification.

## Render preview environment

Set these variables on the preview service only:
- `APP_URL=https://eduprep-ethipia-preview.onrender.com`
- `TELEGRAM_BOT_TOKEN` (BotFather secret)
- `TELEGRAM_BOT_USERNAME=EthioEduPrepBot`
- `TELEGRAM_WEBHOOK_SECRET` (random 32+ chars; letters, digits, underscore, hyphen)
- `TELEGRAM_WEBHOOK_SETUP_KEY` (separate random secret)
- `TELEGRAM_CHANNEL_URL=https://t.me/EthioEduPrepOfficial`
- `TELEGRAM_GROUP_URL=https://t.me/EthPrepStudets`
- `TELEGRAM_MINI_APP_URL=https://eduprep-ethipia-preview.onrender.com`

Do not commit or share secret values. Telegram tokens remain server-side.

## Register webhook

After the preview deploy is live and the environment variables are saved, POST to `/api/telegram/webhook/register` with header `x-telegram-setup-key`. The server registers `/api/telegram/webhook` with Telegram and configures the secret-token header.

## Test

Send `/start`, `/help`, `/app`, `/channel`, and `/group` to `@EthioEduPrepBot`. Check the Community page links. Telegram launch verification does not replace Firebase sign-in.

## Scope

This integration does not yet provide automatic Telegram/Firebase account linking, admin broadcasts, moderation, or group membership synchronization.
