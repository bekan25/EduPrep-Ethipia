# EduPrep implementation status and deployment notes

This document records what the expansion branch actually implements. A roadmap item is not considered complete merely because it appears in the product specification.

## Implemented in this branch

- Product scope for Grades 9–12, English/Afaan Oromoo/Amharic, adaptive learning, offline learning, teacher/reviewer, school/parent, community, and advanced AI is documented in PRODUCT_SPECIFICATION.md.
- Existing Firebase Authentication, Firestore, React, Express, Gemini, and PWA architecture is retained.
- Admin role changes update the user role and admin membership marker in one Firestore batch.
- Admins can assign a dedicated reviewer role. Reviewers see a restricted review-queue-only studio and can approve/publish or reject/draft pending questions; Firestore rules restrict reviewer updates to review-status fields and permit reviewer audit entries.
- Teachers can create Grade 9–12 classes with secure 8-digit join codes and publish assignments linked to those classes.
- Students can join a class with its code, view published assignments, and submit or revise work until it is graded. Firestore rules validate the invite, student identity, enrollment, and assignment publication.
- Student submissions are private to the submitting student, the owning teacher, and admins.
- Teachers can review submissions for their own classes, assign a score from 0–100, and leave written feedback. Graded work is locked against student edits.
- Teachers can view class rosters and see how many students joined each class.
- The bootstrap administrator cannot be demoted through the current admin screen.
- Admin JSON question imports are forced to pending review and draft.
- Student Firestore question reads require both published and verified status.
- Express exam start now loads only verified, published question documents from Firestore; it no longer uses bundled sample questions for a live exam session.
- Exam start requests include the student's grade and stream.
- Server-side Firebase Admin initialization accepts FIREBASE_SERVICE_ACCOUNT_JSON, including the standard snake_case service-account JSON property names. Application Default Credentials are also supported.
- A deterministic adaptive mastery, readiness, and study-plan engine is available in shared code.
- An authenticated recommendations endpoint reads saved exam attempts and derives topic-level recommendations.
- An IndexedDB-backed queue stores failed exam-answer snapshots and retries them when connectivity returns.
- AI tutor and summary instructions now cover Grades 9–12.
- CI runs TypeScript validation, unit tests, and the Vite production build.
- Firebase CLI configuration now points to the Firestore rules and composite indexes in this repository.
- Exam sessions are now stored in the Firestore `examSessions` collection through Firebase Admin, so API instances share active answers, flags, and submitted results. The active-session lookup has a matching composite index.

## Telegram community integration setup

The Telegram webhook route is `POST /api/telegram`. Configure these server-side Render environment variables (never expose them with a `VITE_` prefix):

- `TELEGRAM_BOT_TOKEN`: token for `@EthioEduPrepBot`.
- `TELEGRAM_WEBHOOK_SECRET`: random secret matching Telegram's `secret_token` setting.
- `TELEGRAM_JOB_SECRET`: a separate random secret for the scheduled daily quiz endpoint.
- `TELEGRAM_GROUP_ID`: numeric supergroup chat ID for `@EthPrepStudets`.
- `TELEGRAM_ADMIN_IDS`: comma-separated numeric Telegram user IDs permitted to run `/dailyquiz`.
- `TELEGRAM_AUTO_DELETE_SPAM`: keep `false` initially. Set `true` only after the bot is a group admin with Delete Messages permission.

After the preview service has these secrets, register/verify the webhook with Telegram's `setWebhook` API using the preview URL `https://eduprep-ethipia-preview.onrender.com/api/telegram`, the same `secret_token`, and `allowed_updates=[\"message\",\"poll_answer\"]` so quiz answers reach the backend. Do not paste the bot token into chat, source control, issue comments, or screenshots.

A Render Cron Job can POST to `/api/telegram/jobs/daily-quiz` once per day with header `x-telegram-job-secret`. The weekly leaderboard is calculated from Telegram quiz poll answers and can be viewed with `/leaderboard` or `/weekly`. The group ID, bot permissions, webhook delivery, Firestore service-account access, and actual poll/leaderboard behavior must be verified in preview before this is called live.

## Required deployment configuration

For server-side Firestore reads on Render or another host, configure one of:

1. FIREBASE_SERVICE_ACCOUNT_JSON: the complete service-account JSON as a secret environment variable. It must belong to the same Firebase project ID in firebase-applet-config.json. Never commit this value.
2. Application Default Credentials provided by the hosting environment.

Deploy the rules and indexes from the repository with the Firebase CLI after selecting the intended Firebase project (for example, `firebase deploy --only firestore:rules,firestore:indexes --project YOUR_FIREBASE_PROJECT_ID`). This repository now contains firebase.json for those paths. Review the target project carefully before running the command.

The service account should have only the Firebase/Firestore permissions required by the server. Do not use a personal account key or expose this credential to Vite/browser variables.

Without server-side credentials, authentication token verification can still work, but the new live exam question repository and personalized recommendation endpoint will return a service-unavailable response. This is intentional: the server must not silently substitute sample questions for a real examination.

## Firestore question publication contract

A question is eligible for a live examination and student read only when:
- publicationStatus is published;
- verificationStatus is verified;
- its gradeLevel matches the student's selected grade (legacy records without gradeLevel are treated as Grade 12);
- it matches the exam subject/stream and language requirements.

Imported JSON packs start as pending/draft. An authorized reviewer/admin must inspect content, answer, explanation, translations, source evidence, and curriculum mapping before publication. Never label AI-generated or unverified content as an official past examination.

## Not yet complete

The following remain roadmap work and must not be represented as shipped:
- Full official curriculum chapter/topic coverage for every Grade 9–12 subject.
- Advanced reviewer workflow (evidence attachments, review comments, multi-reviewer decisions, and reviewer analytics).
- School and parent portals, enrollment, consent, and reporting.
- Class roster management, assignment edit/archive workflows, and automated Firestore security tests.
- Telegram community integration now includes a secret-verified Bot API webhook, group commands (/start, /help, /rules, /quiz, /dailyquiz, /leaderboard, /weekly), published-question Telegram quiz polls, weekly points from poll answers, and basic link/rate warning logs. Telegram leaderboard entries use Telegram display names and are separate from Firebase student accounts until an explicit account-linking flow is built.
- Telegram moderation currently warns and logs suspicious links or rapid messages by default. Automatic deletion is opt-in and requires the bot to be a group admin with Delete Messages permission. Human review, configurable allowlists, appeals, and full moderation dashboard remain unfinished.
- Weekly leaderboard is based on quiz answers recorded during the current ISO week; it is not yet a national/regional leaderboard and does not imply verified school or regional identity.
- Voice tutor, Snap & Solve, document-grounded textbook assistant, career guidance, and certificates.
- Firestore exam-session index deployment and production verification, retention/TTL policy, and concurrency testing remain required before release.
- Complete offline content-pack lifecycle and conflict-resolution UX. The answer queue covers exam answer snapshots only.
- End-to-end browser tests, Firestore emulator security tests, and real-device low-end Android validation.

## Release gates

Do not merge or deploy this branch until:
- GitHub Actions passes;
- Firestore rules are tested in the Firebase Emulator against student, teacher, reviewer, and admin cases;
- the service-account secret is configured in the preview environment;
- representative reviewed questions exist for each enabled grade/stream/exam;
- Firestore exam-session indexes are deployed and concurrent save/submit behavior is tested;
- privacy, accessibility, and mobile/offline checks pass.

Production deployment and merge remain owner-controlled.

## Student impact direction

- Added `docs/PRODUCT_VISION_ETHIOPIA.md` to define the student outcome, low-bandwidth/trilingual design principles, differentiated learning experiences, impact measures, delivery order, and release gates.
- This is a product direction document; it does not mark the roadmap features as implemented.
- Next engineering milestone is automated Firestore Emulator coverage for student/teacher/admin access, then assignment edit/archive and low-bandwidth classroom improvements.
