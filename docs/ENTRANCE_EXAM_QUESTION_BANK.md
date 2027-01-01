# Ethiopian University Entrance Exam Practice

## Question source and trust rules

The Grade 12 entrance-exam CBT and micro-quiz endpoints load questions from the authenticated Firebase student's configured Firestore database. They do not use the local `SAMPLE_QUESTIONS` array.

A question is eligible only when all of these conditions are true:

- It is in the `questions` collection.
- `gradeLevel` is exactly `12`.
- `verificationStatus` is `verified`.
- `publicationStatus` is `published`.
- It belongs to a subject allowed for the student's saved stream.
- It has an English prompt, correct answer, explanation, and approved English language.
- It has non-empty chapter and topic fields; multiple-choice questions have at least two English options, plus at least two options in the selected approved translation.
- If a student selects Afaan Oromoo or Amharic, the question must also have an approved translation and non-empty prompt and explanation in that selected language; untranslated questions are excluded rather than shown as blank content.
- A trilingual drill additionally requires approved English, Afaan Oromoo, and Amharic.

The backend reads the student's `users/{uid}` profile and requires Grade 12 plus a valid `natural` or `social` stream. It never trusts a stream or grade supplied by the browser.

## Subject mapping used for stream filtering

- Natural Science: `math`, `physics`, `chemistry`, `biology`, `english`, `aptitude`.
- Social Science: `history`, `geography`, `economics`, `english`, `aptitude`.

The mapping is an application filter, not a claim that this list or its proportions are an official national blueprint. Confirm subject scope and question distribution against the current Ministry / national exam guidance before describing a mock as blueprint-matched.

## Question document fields

Question documents should follow the `QuestionItem` schema in `src/shared/types.ts`. For entrance-exam eligibility, make sure these fields are present and correct:

```ts
{
  gradeLevel: 12,
  subjectId: "math", // must match the student's stream
  verificationStatus: "verified",
  publicationStatus: "published",
  approvedLanguages: ["en"], // add "om" and "am" only after translation review
  promptEn: "...",
  correctAnswer: "...",
  explanationEn: "...",
  sourceLabel: "EduPrep reviewed practice question",
  aiGenerated: false // set true for AI-generated content
}
```

Never label an AI-generated or unverified question as an official past exam. Use an accurate source label and keep verification and publication as separate admin review steps.

## Insufficient question bank behavior

A mock exam does not start when the verified bank has fewer questions than the configured practice count. The API returns HTTP 409 with available and required counts. A micro-quiz returns a clear no-verified-questions response if its subject/topic has no eligible content. There is no sample-question fallback.

## Current practice configurations

The existing exam catalog counts and durations are practice settings, not an official national exam blueprint. Do not claim official alignment until the current authoritative blueprint is sourced, reviewed, and encoded with documented subject weights, question counts, and timing.
