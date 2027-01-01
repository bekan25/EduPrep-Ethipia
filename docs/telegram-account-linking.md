# Telegram account linking

Phase 3 links one verified Telegram identity to one existing Firebase student account. The Firebase UID remains the canonical identity for profile, learning progress, and exam records.

## API

All endpoints are served by the existing Render Express API.

- `GET /api/telegram/account/link-status`: requires `Authorization: Bearer <Firebase ID token>`.
- `POST /api/telegram/account/link`: requires the Firebase ID token and JSON `{ "initData": "<Telegram.WebApp.initData>" }`.
- `POST /api/telegram/account/unlink`: requires the same two proofs.

Telegram `initData` is verified server-side with `TELEGRAM_BOT_TOKEN`. Link and unlink require an auth date no older than five minutes. Raw initData and Firebase ID tokens are never stored.

## Firestore mapping

The server writes two Admin-SDK-only mapping documents in the configured Firestore database:

- `telegramAccountLinks/{telegramUserId}` → `firebaseUid`
- `firebaseTelegramLinks/{firebaseUid}` → `telegramId`

Both are written or deleted in a Firestore transaction. A Telegram identity cannot be linked to a second Firebase UID, and a Firebase UID cannot be linked to a second Telegram identity. The existing default-deny Firestore rules remain in force for clients; no client-side write permission is added.

## User flow

1. Sign in to the existing student account inside the Telegram Mini App.
2. Open Settings → Telegram Account → Link Telegram Account.
3. The API verifies both identities and creates the mapping transactionally.
4. To unlink, the user must again be signed in and open the Mini App with fresh Telegram data.

## Operational notes

- No environment variables beyond the existing `TELEGRAM_BOT_TOKEN` and Firebase Admin project configuration are required.
- No account records are merged or deleted; this phase only creates an identity mapping.
- This phase does not yet migrate legacy `tg_<telegramId>` accounts or synchronize learning progress. Do not treat a legacy Telegram-only Firebase UID as the same identity as a Google/Firebase UID until an explicit account-recovery and merge flow is implemented.
- Render deployment is intentionally not performed by this change.
