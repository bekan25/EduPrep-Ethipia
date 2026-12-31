# EduPrep Ethiopia — Student Impact Product Vision

## Product promise
Help Ethiopian students in Grades 9–12 understand their curriculum, practise consistently, identify learning gaps, and improve measurable outcomes—even with limited data, entry-level Android devices, and intermittent connectivity.

EduPrep should feel like a personal learning companion, not just a question bank.

## Principles
1. **Curriculum trust:** map lessons and practice to verified Ethiopian curriculum sources. Clearly label teacher-created, AI-generated, reviewed, and officially sourced content. Never call generated content an official past exam.
2. **Learning before gamification:** reward mastery, consistency, and improvement—not time spent or random clicks.
3. **Offline-first:** let students download small subject/topic packs, study without a connection, and sync safely later.
4. **Trilingual access:** English, Afaan Oromoo, and Amharic. Keep technical vocabulary consistent and allow students to switch language without losing progress.
5. **Low-cost access:** compressed text-first lessons, optional audio, resumable downloads, and no autoplay video.
6. **Privacy and safety:** student data is private by default; parent/teacher visibility is limited to the student's learning and school relationship.

## Differentiating experiences

### 1. My Learning Mission
A daily plan with three achievable tasks: learn one concept, answer a short practice set, and review one mistake. Adapt task size to the student's available study time and weak topics. Show a weekly improvement trend based on actual completed work.

### 2. Explain It Three Ways
For every key concept:
- short plain-language explanation;
- local Ethiopian example (school, farming, transport, market, electricity, health, or environment);
- worked example followed by a check-for-understanding question.

Offer English, Afaan Oromoo, and Amharic versions with consistent technical terms. AI explanations must be grounded in approved lesson material and show when an answer is uncertain.

### 3. Mistake-to-Mastery loop
After each quiz, classify mistakes (concept gap, calculation, reading, careless error), give a short correction, and schedule a spaced retry. Students should see which misconception they fixed, not only a score.

### 4. Smart Exam Readiness
A readiness estimate based on verified curriculum coverage, topic-level performance, recency, and sufficient question attempts. Display confidence and sample size; never promise a specific exam result. Recommend the next three topics with reasons.

### 5. Teacher Classroom
Teachers create classes, invite students using secure join codes, publish assignments, review submissions, and give rubric-based feedback. Students get a clear assignment inbox, due dates, submission receipts, and feedback history.

### 6. Study circles
Small moderated groups for peer explanation and weekly challenges. Use reporting, teacher moderation, anti-spam limits, and age-appropriate safety defaults. Avoid public exposure of student contact details.

### 7. Ask Your Textbook
Students upload or select a permitted PDF and ask questions grounded in retrieved passages. Answers cite page numbers and quote only short excerpts. Support low-bandwidth text extraction and clear file-size limits.

### 8. Voice and accessibility
Optional speech input/output for students who benefit from it, with text alternatives, adjustable playback speed, captions/transcripts, and no requirement to use voice.

## Impact measures
Measure outcomes that matter:
- weekly active learners and 4-week retention;
- lesson completion and topic mastery change;
- improvement on comparable diagnostic assessments;
- assignment submission and feedback turnaround;
- offline study sessions successfully synced;
- content quality: review rejection rate, reported errors, and source coverage;
- accessibility: performance on low-memory Android devices and low-bandwidth networks.

Do not fabricate impact statistics. Show sample sizes, date ranges, and calculation definitions.

## Recommended delivery order

### Phase A — Trust and foundations
- Complete class enrollment, assignment inbox, submissions, grading, and audit trail.
- Add role-safe Firestore rules and tests for student/teacher isolation.
- Establish content provenance and reviewer workflow.

### Phase B — Measurable learning
- Build mistake review and spaced retry.
- Add topic mastery and explainable study recommendations.
- Add diagnostic assessments and transparent readiness estimates.

### Phase C — Access for every learner
- Add downloadable offline learning packs with resumable sync.
- Improve trilingual content coverage and accessibility.
- Optimize bundle size, image compression, and weak-network performance.

### Phase D — Community and advanced AI
- Moderated study circles and teacher-led competitions.
- Textbook-grounded Q&A with page citations.
- Optional voice tutor with safety and cost controls.

## Release gates
A feature is not complete until:
- authorization tests cover student, teacher, reviewer, and admin roles;
- empty, offline, slow-network, and error states work;
- no secrets or private student data are exposed;
- automated checks pass and results are recorded;
- the feature is tested on a narrow mobile viewport;
- curriculum claims and AI-generated content are labelled accurately.

This document is a product direction, not a claim that the listed features are already implemented.
