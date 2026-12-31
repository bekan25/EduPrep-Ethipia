# EduPrep Ethiopia — Product Specification

## Product vision

EduPrep is a multilingual, mobile-first digital learning and examination platform for Ethiopian students in Grades 9–12. It combines curriculum-aligned learning materials, a trusted question bank, examination simulation, adaptive learning, teacher-reviewed content, and reliable offline access.

**Supported languages:** English, Afaan Oromoo, and Amharic.  
**Target grades:** 9, 10, 11, and 12.  
**Learning streams:** Natural Science and Social Science, with common subjects where applicable.

The platform must work well on low-end Android devices and unreliable or expensive mobile internet connections.

## Product principles

1. **Trust:** Every learning item has provenance, source type, and an explicit review/verification state. AI-generated material must never be represented as an official past examination.
2. **Learning outcomes:** Recommendations are based on a student's demonstrated topic-level performance, not vanity metrics.
3. **Accessibility:** Core learning and practice should remain useful on slow networks and when temporarily offline.
4. **Privacy and safety:** Students only access their own private records; staff permissions are enforced by trusted server-side rules.
5. **Preserve data:** Changes to the existing Firebase/Firestore architecture must be additive, repeatable, and non-destructive.

## User roles

- **Student:** Learns, practices, takes exams, reviews mistakes, and tracks progress.
- **Teacher:** Creates lessons, learning resources, questions, assignments, and class activities.
- **Content reviewer:** Reviews accuracy, curriculum alignment, translations, source claims, and publication readiness.
- **Admin:** Manages curriculum, users, content, exams, moderation, and reporting.
- **Super admin:** Manages privileged staff access and platform-wide configuration.
- **Parent (future):** Views linked student progress with appropriate consent.
- **School administrator (future):** Manages school, classes, teachers, and school-level reports.

## Student learning features

### Dashboard and profile
- Grade, stream, and subject selection.
- Daily and weekly learning goals.
- Continue-learning shortcuts.
- Completed lessons and pending tasks.
- Recent exam results and topic mastery.
- Study streaks, reminders, and learning history.
- Bookmarks and saved resources.

### Curriculum and lessons
Curriculum hierarchy: Grade → Stream → Subject → Unit → Chapter → Topic → Lesson.

- Grade 9–12 curriculum and subject catalog.
- Natural and Social Science pathways.
- Text lessons, summaries, worked examples, formula sheets, and chapter notes.
- Teacher-authored lessons and downloadable PDFs.
- Video and audio learning resources.
- Flashcards, interactive exercises, and revision activities.
- Curriculum version and effective-year metadata.

### Question bank
Each question should support:
- Grade, stream, subject, unit, chapter, and topic.
- Difficulty and question type.
- English, Afaan Oromoo, and Amharic prompt/options/explanation where available.
- Correct answer and reviewed explanation.
- Source type, source label, source year/reference where applicable.
- AI-generated flag and author.
- Review status, verification status, and publication status.
- Curriculum version and blueprint mapping.

Source types must distinguish verified official past examinations, textbook-based questions, teacher-created questions, model questions, and AI-generated practice. An official-source claim requires evidence and human review.

### Examination center
- Chapter, topic, unit, subject, and full mock exams.
- Grade- and stream-appropriate exam configurations.
- Timers, question navigation, flag-for-review, autosave, and submission.
- Configurable marking schemes where pedagogically justified.
- Secure server-side grading and persisted results.
- Review of correct answers, explanations, and topic-level performance.
- Exam history and repeat practice.
- Interrupted-session recovery and idempotent submission.

### Learning tools
- Digital library and download center.
- Study planner and calendar.
- Smart revision and spaced repetition.
- Mistake notebook.
- Formula library and flashcards.
- Study timer, daily goals, and reminders.
- Text-to-speech and accessible reading settings (future enhancement).

## Adaptive learning system

Adaptive learning should use a deterministic, explainable scoring service as the core. Generative AI may explain or assist, but must not be the only source of mastery scores or question-selection decisions.

### Diagnostic assessment
- Offer an initial assessment appropriate to grade, stream, and selected subjects.
- Record question-level responses and topic mapping.
- Produce an initial topic mastery profile with confidence indicators.

### Topic mastery
- Track attempts, correctness, recency, difficulty, and evidence volume per topic.
- Avoid overconfident scores from very small samples.
- Distinguish not-yet-assessed from low mastery.
- Recalculate mastery when new evidence arrives.

### Adaptive practice
- Select questions using mastery, recency, difficulty, prior mistakes, and curriculum coverage.
- Progress from foundational to more challenging questions when evidence supports it.
- Avoid repeatedly showing the same item.
- Provide explanations and targeted follow-up practice.

### Personalized roadmap
- Generate daily/weekly learning tasks from weak topics, goals, available time, and exam dates.
- Reschedule incomplete tasks without losing completed progress.
- Allow students to edit or dismiss recommendations.
- Explain why each recommendation was made.

### Readiness score
- Present as an estimate of preparation, not a guaranteed exam mark.
- Show evidence coverage, uncertainty, and topic breakdown.
- Never imply official prediction or guaranteed admission.

## AI learning features

- Multilingual AI tutor and concept explanations.
- Context-aware help using the current subject, topic, and lesson.
- AI summaries and study guides.
- AI-generated practice questions clearly labelled as generated.
- Ask-your-textbook / ask-your-PDF with document-grounded citations.
- Snap-and-solve for photographed questions, with step-by-step learning support.
- Voice tutor and speech interaction (future enhancement).
- AI usage limits, safety checks, feedback, and cost monitoring.

AI output must be reviewed before it becomes trusted curriculum content. API secrets remain server-side.

## Offline and low-data experience

- Installable PWA and responsive mobile-first UI.
- Downloadable notes, approved questions, and selected subject packs.
- Offline practice and local attempt queue.
- Background synchronization when connectivity returns.
- Conflict-safe, idempotent synchronization and clear sync status.
- Resume interrupted downloads and manage device storage.
- Data saver and configurable media quality.
- Cache only content suitable for offline use; do not cache privileged admin data or expose answer keys for active secure exams.
- Graceful handling of storage quota and stale content.

## Teacher and reviewer ecosystem

### Teacher
- Teacher profile and role-based access.
- Create/edit lessons and resources.
- Create questions with explanations and source metadata.
- Create assignments and practice exams.
- View permitted class/student learning reports.
- Submit content for review.

### Reviewer
- Review question accuracy, answer keys, translations, and curriculum alignment.
- Check provenance and official-paper claims.
- Detect duplicates and flag questionable content.
- Approve, reject, or request corrections with an audit trail.

### Publication workflow
Draft → Submitted → In review → Approved → Published

Only authorized reviewers/admins can approve content. The creator cannot self-approve their own submission unless a documented admin policy explicitly permits it and the action is audited.

## School and parent ecosystem (future)
- School registration and administrator accounts.
- Classes, enrollment, teacher assignments, and school exam configuration.
- School-level learning reports.
- Secure parent-student linking and consent.
- Parent progress summaries and notification preferences.
- Attendance and assignment tracking only when schools adopt the feature and policies are defined.

## Community and gamification (future)
- Study groups and topic discussions.
- Peer learning and question discussion.
- Live quiz challenges.
- Daily/weekly/monthly challenges.
- Optional points, badges, streaks, and achievements.
- School, regional, and national leaderboards with privacy controls and anti-abuse safeguards.
- Moderation, reporting, and anti-harassment controls.

## Additional future features
- Career and university pathway guidance.
- Digital completion certificates with clear issuer/criteria.
- Text-to-speech and voice learning.
- Advanced concept maps / knowledge maps.
- Parent and school analytics.
- Teacher professional resource hub.
- Accessibility options for visual, hearing, and motor needs.

## Admin and platform operations
- User and staff role management.
- Grade, stream, curriculum, subject, unit, and chapter management.
- Question and resource moderation.
- Exam configuration and content publishing.
- AI configuration and usage reporting.
- Audit logs for privileged actions.
- Abuse reports and moderation.
- Data export and retention controls.
- Operational health and error monitoring.
- No fabricated dashboard statistics; all metrics must come from real records and state their definitions.

## Technical architecture constraints

Preserve the current architecture unless a separately approved migration is required:
- React 19, TypeScript, Vite, and the existing component/UI system.
- Node.js and Express API.
- Firebase Authentication.
- Cloud Firestore as the existing primary data store.
- Existing Gemini integration, with secrets on the server.
- Existing PWA/service-worker/offline foundation.
- Existing deployment configuration.

Implementation must be modular and additive. Do not introduce a second primary database or replace authentication as part of feature work. Firestore rules must be default-deny and validated against the data model. Client-side role checks are UI only; authorization must be enforced by trusted rules or server code.

## Proposed Firestore domain collections

Existing collections should be reused where possible. Proposed additions, subject to schema review:
- curricula, units, topics
- topicMastery, diagnosticAttempts
- studyPlanRecommendations
- contentReviews
- schools, classes, enrollments (future)
- parentLinks (future)
- communityPosts, studyGroups, reports (future)

Every user-owned record must include an owner identifier and rules that prevent cross-user access. Sensitive fields must not be placed in public leaderboard documents.

## Implementation roadmap

### Phase 0 — Stabilization and security
- Verify repository, scripts, build, and existing data model.
- Audit authentication, staff authorization, Firestore rules, and admin role changes.
- Fix exam session durability and clarify supported hosting persistence.
- Establish automated typecheck/build/test baseline.
- Record known limitations before feature changes.

### Phase 1 — Curriculum and content foundations
- Normalize grade/stream/subject/unit/chapter/topic metadata.
- Add provenance, curriculum version, and review metadata.
- Build safe content review and publishing workflow.
- Preserve existing records through additive, repeatable changes.

### Phase 2 — Question bank and examination engine
- Connect exam selection to approved Firestore question content.
- Enforce grade, stream, language, and publication filters.
- Persist exam attempts safely and make submission idempotent.
- Add review, explanations, and history.

### Phase 3 — Adaptive learning
- Diagnostic assessment.
- Topic mastery and confidence calculation.
- Mistake notebook and adaptive question selection.
- Personalized study roadmap and revision scheduler.
- Readiness estimate with uncertainty and clear disclaimer.

### Phase 4 — Multilingual and AI learning
- Complete English, Afaan Oromoo, and Amharic UI coverage.
- Improve AI tutor context and grounded explanations.
- Add document-grounded assistance and AI usage controls.
- Keep generated content separate from verified content.

### Phase 5 — Offline and low-data
- Durable offline packs and practice.
- Local attempt queue and safe sync.
- Storage management, data saver, and reconnect recovery.
- Test interrupted and conflicting sync scenarios.

### Phase 6 — Teacher, reviewer, and admin
- Teacher content studio and assignments.
- Reviewer queue and audit trail.
- Real admin analytics and permission controls.
- Content quality tools.

### Phase 7 — School and parent portal
- School, class, and enrollment management.
- Secure parent linking and reports.
- School-level reporting and notifications.

### Phase 8 — Community and gamification
- Study groups and moderated discussions.
- Quiz challenges and optional leaderboards.
- Anti-abuse and privacy safeguards.

### Phase 9 — Advanced AI and accessibility
- Snap-and-solve.
- Voice tutor and text-to-speech.
- Knowledge maps and career guidance.
- Certificates with transparent criteria.

### Phase 10 — Release readiness
- Security, accessibility, mobile, performance, and end-to-end testing.
- Preview deployment only after validation.
- Production deployment only with explicit owner approval.

## Definition of done for every phase

- Changes are isolated on a feature branch.
- No secrets or private data are committed.
- Existing user data and accounts remain intact.
- Firestore rules and validation are updated together.
- Typecheck, build, and relevant tests are run and results reported honestly.
- UI states include loading, empty, error, and success handling.
- Mobile and low-bandwidth behavior is checked.
- A pull request describes scope, risks, tests, and rollout.
- No merge or production deployment without explicit approval.
