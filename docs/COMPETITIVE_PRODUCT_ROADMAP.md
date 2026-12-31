# EduPrep Ethiopia — Competitive Product Upgrade

## Product objective
Build a trustworthy, curriculum-aligned Grade 9–12 learning and Grade 12 entrance-exam platform for Ethiopian students. Compete on learning outcomes and reliability, not feature count.

## Baseline audit (2027-01-01)
- The app already has lazy-loaded student routes for Dashboard, LMS, Question Bank, Exam Center, Analytics, Study Planner, AI Tutor, Resources, Community, Teacher Studio, Admin Console, and Settings.
- Authentication and student workspace data currently use Firebase Auth and Firestore.
- The shared curriculum catalog covers the six requested Grade 12 streams/subjects plus additional catalog entries, but its own comments state that Grade 9–11 textbook units, notes, and exam questions are not invented; Grade 9 Mathematics is marked as a pilot.
- The exam API currently selects from the in-repository SAMPLE_QUESTIONS pool. Exam sessions are persisted to a local `.data/exam-sessions.json` file, which must not be treated as durable storage on an ephemeral hosting filesystem.
- The current AI integration has been changed to OpenRouter's free router, but live reliability and quotas still require end-to-end verification.
- Do not claim generated questions are official past exams. Every question must have a truthful source/provenance label and review status.

## Competitive benchmark (public product claims, not independently verified)
- Tibeb advertises 15,000+ questions, 1,000+ video lessons, 232 chapters of notes, Grades 9–12, and both streams.
- Temari.et advertises chapter-wise practice, past exam papers with worked explanations, AI tutoring in the student's language, study plans, and school/parent/teacher workflows.
- Zegju advertises timed simulations, weakness analysis, personalized plans, past exams, and performance prediction.
- FidelPrep advertises short guided sessions, spaced review, study groups, and offline use.

## Differentiation strategy
1. Verified curriculum map: every published lesson/question is attached to grade, stream, subject, unit/chapter, language, provenance, reviewer, and publication status.
2. Learning loop: short lesson -> worked example -> practice -> explanation -> spaced review -> mastery evidence.
3. Trustworthy exam engine: server-authoritative timing and marking, durable attempt storage, randomized question selection, per-topic feedback, and clear separation of official papers from original practice questions.
4. AI Tutor that teaches: grade/stream/subject-aware context, structured answers, language selection (Afaan Oromoo, Amharic, English), safe fallback, rate-limit transparency, and no fabricated curriculum citations.
5. Offline-first delivery: cache approved content and question packs, save progress locally, queue writes, and sync safely when online.
6. Lightweight mobile UX: route-level code splitting, small payloads, accessible controls, and graceful low-bandwidth states.
7. Teacher/admin workflows: content review and publishing, question approval, student support, and honest aggregate analytics.

## Implementation phases
### Phase 0 — Safety and baseline
- Keep production/main untouched.
- Work only on `feat/competitive-product-upgrade`.
- Record current build/typecheck and smoke-test results before major changes.
- Inventory routes, Firestore collections/rules, service-worker behavior, AI endpoints, and all sample/demo data.

### Phase 1 — Make the student learning loop trustworthy
- Fix exam-session durability using an approved persistent store; do not rely on Render local disk.
- Ensure scores, progress, bookmarks, and attempts are user-scoped and server/rules enforced.
- Add clear empty states where curriculum content is not yet published; do not imply the curriculum is complete.
- Make question provenance and review status visible to staff and appropriately to students.

### Phase 2 — Content quality and curriculum coverage
- Build an admin content workflow for lessons/questions: draft -> review -> publish.
- Populate content only from verified public curriculum/textbook sources or original educator-authored material with provenance.
- Cover the requested streams exactly:
  - Natural: English, Mathematics, SAT, Biology, Chemistry, Physics.
  - Social: English, Mathematics, SAT, Geography, History, Economics.
- Measure coverage by grade, subject, chapter, and language.

### Phase 3 — Exam and mastery engine
- Durable question bank with filters, bookmarks, explanations, and weak-topic practice.
- Timed mock exams with server-side timing/marking and recoverable attempts.
- Chapter mastery and spaced review driven by actual student answers.

### Phase 4 — AI Tutor and offline
- Verify provider availability and error handling with real end-to-end tests.
- Use structured tutor responses and grounded lesson context.
- Cache approved lessons/question packs; queue progress safely for later sync.

### Phase 5 — School ecosystem and release readiness
- Harden teacher/admin authorization and audit logs.
- Parent/student reporting only where data sharing is explicitly configured.
- Performance, accessibility, mobile, security-rule, and full student-journey tests.
- Deploy preview only; no production merge/deploy without explicit approval.

## Acceptance principles
- No fake stats, fake question counts, or fake completion percentages.
- No generated question is labelled an official past exam.
- No secrets in client code.
- No destructive migrations or data resets.
- Typecheck, build, and relevant tests must be run and reported with actual results.
- Any external provider limitation must be explained honestly; a model fallback is not a guarantee of quota or availability.
