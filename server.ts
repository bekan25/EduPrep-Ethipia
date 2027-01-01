import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import telegramRouter from './server/telegramIntegration.ts';
import paymentRouter from './server/paymentRoutes.ts';
import {
  verifyFirebaseToken,
  type AuthenticatedRequest,
} from './server/authMiddleware.ts';
import {
  getActiveExamSessionForUser,
  getExamSession,
  loadExamSessions,
  persistExamSession,
  type ServerExamSession,
} from './server/examStore.ts';
import { EXAM_CATALOG } from './src/shared/curriculum.ts';
import { getFirebaseAdminFirestore } from './server/firebaseAdmin.ts';
import type {
  ExamResultPayload,
  GradedQuestionReview,
  Language,
  PublicExamQuestion,
  QuestionItem,
  TopicMetric,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client (never exposed to browser)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.json({ limit: '512kb' }));

// Simple sliding-window in-memory rate limiter per key
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

// Load persisted CBT exam sessions from disk on startup
loadExamSessions();

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function toPublicQuestion(q: QuestionItem): PublicExamQuestion {
  return {
    id: q.id,
    sharedContentId: q.sharedContentId,
    subjectId: q.subjectId,
    chapter: q.chapter,
    topic: q.topic,
    difficulty: q.difficulty,
    questionType: q.questionType,
    promptEn: q.promptEn,
    promptOm: q.promptOm,
    promptAm: q.promptAm,
    optionsEn: q.optionsEn,
    optionsOm: q.optionsOm,
    optionsAm: q.optionsAm,
    approvedLanguages: q.approvedLanguages,
    sourceLabel: q.sourceLabel,
  };
}

const NATURAL_SUBJECT_IDS = new Set(['math', 'physics', 'chemistry', 'biology', 'english', 'aptitude']);
const SOCIAL_SUBJECT_IDS = new Set(['history', 'geography', 'economics', 'english', 'aptitude']);

async function loadVerifiedEntranceQuestions(uid: string, language: Language): Promise<{ questions: QuestionItem[]; stream: 'natural' | 'social' }> {
  const db = getFirebaseAdminFirestore();
  const [profileSnap, questionsSnap] = await Promise.all([
    db.collection('users').doc(uid).get(),
    db.collection('questions')
      .where('gradeLevel', '==', 12)
      .where('verificationStatus', '==', 'verified')
      .where('publicationStatus', '==', 'published')
      .limit(1000)
      .get(),
  ]);
  if (!profileSnap.exists) {
    throw new Error('STUDENT_PROFILE_NOT_FOUND');
  }
  const profile = profileSnap.data() as { gradeLevel?: number; stream?: string } | undefined;
  if (!profile || profile.gradeLevel !== 12 || (profile.stream !== 'natural' && profile.stream !== 'social')) {
    throw new Error('GRADE_12_PROFILE_REQUIRED');
  }
  const stream = profile.stream;
  const allowedSubjects = stream === 'natural' ? NATURAL_SUBJECT_IDS : SOCIAL_SUBJECT_IDS;
  const questions = questionsSnap.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as QuestionItem)
    .filter((q) =>
      q.gradeLevel === 12 &&
      allowedSubjects.has(q.subjectId) &&
      q.verificationStatus === 'verified' &&
      q.publicationStatus === 'published' &&
      typeof q.chapter === 'string' && q.chapter.trim().length > 0 &&
      typeof q.topic === 'string' && q.topic.trim().length > 0 &&
      typeof q.promptEn === 'string' &&
      q.promptEn.trim().length > 0 &&
      typeof q.correctAnswer === 'string' &&
      q.correctAnswer.trim().length > 0 &&
      typeof q.explanationEn === 'string' &&
      q.explanationEn.trim().length > 0 &&
      (q.questionType !== 'mcq' || (Array.isArray(q.optionsEn) && q.optionsEn.length >= 2)) &&
      Array.isArray(q.approvedLanguages) &&
      q.approvedLanguages.includes('en') &&
      (language === 'en' || (
        q.approvedLanguages.includes(language) &&
        (language === 'om'
          ? typeof q.promptOm === 'string' && q.promptOm.trim().length > 0 &&
            typeof q.explanationOm === 'string' && q.explanationOm.trim().length > 0 &&
            (q.questionType !== 'mcq' || (Array.isArray(q.optionsOm) && q.optionsOm.length >= 2))
          : typeof q.promptAm === 'string' && q.promptAm.trim().length > 0 &&
            typeof q.explanationAm === 'string' && q.explanationAm.trim().length > 0 &&
            (q.questionType !== 'mcq' || (Array.isArray(q.optionsAm) && q.optionsAm.length >= 2)))
      )),
    );
  return { questions, stream };
}

function buildResult(session: ServerExamSession, language: Language): ExamResultPayload {
  const now = Date.now();
  const timeSpentSeconds = Math.min(
    session.durationSeconds,
    Math.max(1, Math.round((now - session.startedAtMs) / 1000)),
  );
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  const topicMap = new Map<string, { subjectId: string; correct: number; total: number }>();
  const subjectMap = new Map<string, { correct: number; total: number }>();
  const reviews: GradedQuestionReview[] = [];

  for (const q of session.questions) {
    const rawAns = session.answers[q.id];
    const selectedAnswer = typeof rawAns === 'string' && rawAns.trim() !== '' ? rawAns.trim() : null;
    const isUnanswered = selectedAnswer === null;
    const isCorrect =
      !isUnanswered && selectedAnswer.toLowerCase() === q.correctAnswer.trim().toLowerCase();

    if (isUnanswered) unansweredCount += 1;
    else if (isCorrect) correctCount += 1;
    else incorrectCount += 1;

    const topicKey = `${q.subjectId}::${q.topic}`;
    const prevTopic = topicMap.get(topicKey) ?? { subjectId: q.subjectId, correct: 0, total: 0 };
    prevTopic.total += 1;
    if (isCorrect) prevTopic.correct += 1;
    topicMap.set(topicKey, prevTopic);

    const prevSubj = subjectMap.get(q.subjectId) ?? { correct: 0, total: 0 };
    prevSubj.total += 1;
    if (isCorrect) prevSubj.correct += 1;
    subjectMap.set(q.subjectId, prevSubj);

    reviews.push({
      id: q.id,
      subjectId: q.subjectId,
      topic: q.topic,
      chapter: q.chapter,
      promptEn: q.promptEn,
      promptOm: q.promptOm,
      promptAm: q.promptAm,
      optionsEn: q.optionsEn,
      optionsOm: q.optionsOm,
      optionsAm: q.optionsAm,
      approvedLanguages: q.approvedLanguages,
      selectedAnswer,
      correctAnswer: q.correctAnswer,
      isCorrect,
      isUnanswered,
      explanationEn: q.explanationEn,
      explanationOm: q.explanationOm,
      explanationAm: q.explanationAm,
    });
  }

  const penalty = session.markingScheme === 'negative_marking' ? incorrectCount * 0.25 : 0;
  const rawScore = Number((correctCount - penalty).toFixed(2));
  const totalQuestions = Math.max(1, session.questions.length);
  const scorePercent = Math.max(0, Math.min(100, Math.round((rawScore / totalQuestions) * 100)));

  const topicSummary: TopicMetric[] = Array.from(topicMap.entries()).map(([key, v]) => ({
    topic: key.split('::')[1] || key,
    subjectId: v.subjectId,
    correct: v.correct,
    total: v.total,
    percent: Math.round((v.correct / Math.max(1, v.total)) * 100),
  }));

  const subjectSummary: TopicMetric[] = Array.from(subjectMap.entries()).map(([subjectId, v]) => ({
    topic: subjectId,
    subjectId,
    correct: v.correct,
    total: v.total,
    percent: Math.round((v.correct / Math.max(1, v.total)) * 100),
  }));

  return {
    sessionId: session.sessionId,
    examId: session.examId,
    examTitle: session.examTitle,
    subjectId: session.subjectId,
    mode: session.mode,
    markingScheme: session.markingScheme,
    language,
    questionCount: session.questions.length,
    answeredCount: correctCount + incorrectCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    rawScore,
    scorePercent,
    durationSeconds: session.durationSeconds,
    timeSpentSeconds,
    topicSummary,
    subjectSummary,
    reviews,
    submittedAtIso: new Date(now).toISOString(),
  };
}

// Routes
app.use('/api/telegram', telegramRouter);
app.use('/api/payments', paymentRouter);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'eduprep-ethiopia' });
});

app.get('/api/exams/catalog', (_req: Request, res: Response) => {
  res.json({ exams: EXAM_CATALOG });
});

function serializePublicSession(session: ServerExamSession) {
  const now = Date.now();
  return {
    sessionId: session.sessionId,
    examId: session.examId,
    examTitle: session.examTitle,
    subjectId: session.subjectId,
    mode: session.mode,
    markingScheme: session.markingScheme,
    durationSeconds: session.durationSeconds,
    startedAtMs: session.startedAtMs,
    expiresAtMs: session.expiresAtMs,
    remainingSeconds: Math.max(0, Math.floor((session.expiresAtMs - now) / 1000)),
    questions: session.questions.map(toPublicQuestion),
    answers: session.answers,
    flaggedIds: Array.from(session.flaggedIds),
  };
}

// Restore authenticated user's active unsubmitted exam session after refresh or server restart
app.get('/api/exams/active', verifyFirebaseToken, (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  const active = getActiveExamSessionForUser(uid);
  if (!active) {
    res.json({ session: null });
    return;
  }
  res.json({ session: serializePublicSession(active) });
});

app.get('/api/exams/session/:sessionId', verifyFirebaseToken, (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  const sessionId = String(req.params.sessionId || '');
  const session = getExamSession(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Exam session not found.' });
    return;
  }
  if (session.ownerId !== uid) {
    res.status(403).json({ error: 'Forbidden session access.' });
    return;
  }
  if (session.submitted && session.result) {
    res.json({ submitted: true, result: session.result });
    return;
  }
  res.json({ submitted: false, session: serializePublicSession(session) });
});

const startExamSchema = z.object({
  examId: z.string().min(1).max(120),
  markingScheme: z.enum(['standard', 'negative_marking']).default('standard'),
  randomize: z.boolean().default(true),
  language: z.enum(['om', 'am', 'en']).default('en'),
});

app.post('/api/exams/start', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  if (!checkRateLimit(`start:${uid}`, 30, 60_000)) {
    res.status(429).json({ error: 'Too many exam requests. Please wait a moment.' });
    return;
  }

  const parsed = startExamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid exam start parameters.' });
    return;
  }

  const { examId, markingScheme, randomize, language } = parsed.data;
  const catalogItem = EXAM_CATALOG.find((e) => e.id === examId);
  if (!catalogItem) {
    res.status(404).json({ error: 'Examination not found.' });
    return;
  }

  try {
    const { questions: bank, stream } = await loadVerifiedEntranceQuestions(uid, language);
    if (catalogItem.stream !== 'common' && catalogItem.stream !== stream) {
      res.status(403).json({ error: 'This mock exam is not available for your selected stream.' });
      return;
    }

    let pool = bank;
    if (catalogItem.subjectId !== 'all') {
      pool = pool.filter((q) => q.subjectId === catalogItem.subjectId);
    }
    if (examId === 'exam-quick-multilingual') {
      pool = pool.filter((q) =>
        q.approvedLanguages.includes('om') &&
        q.approvedLanguages.includes('am') &&
        q.approvedLanguages.includes('en'),
      );
    }

    if (pool.length < catalogItem.questionCount) {
      res.status(409).json({
        error: 'NOT_ENOUGH_VERIFIED_QUESTIONS',
        message: `Only ${pool.length} verified and published Grade 12 questions are available for this exam. The admin must review and publish more questions before this mock can start.`,
        availableCount: pool.length,
        requiredCount: catalogItem.questionCount,
      });
      return;
    }

    const ordered = randomize ? shuffleArray(pool) : pool;
    const selected = ordered.slice(0, catalogItem.questionCount);
    const now = Date.now();
    const sessionId = crypto.randomUUID();
    const localizedTitle =
      language === 'om'
        ? catalogItem.titleOm
        : language === 'am'
          ? catalogItem.titleAm
          : catalogItem.titleEn;

    const session: ServerExamSession = {
      sessionId,
      ownerId: uid,
      examId: catalogItem.id,
      examTitle: localizedTitle,
      subjectId: catalogItem.subjectId,
      mode: catalogItem.mode,
      markingScheme,
      durationSeconds: catalogItem.durationSeconds,
      startedAtMs: now,
      expiresAtMs: now + catalogItem.durationSeconds * 1000,
      updatedAtMs: now,
      questions: selected,
      answers: {},
      flaggedIds: new Set<string>(),
      submitted: false,
    };

    persistExamSession(session);
    res.json(serializePublicSession(session));
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'GRADE_12_PROFILE_REQUIRED') {
      res.status(403).json({ error: 'Grade 12 profile with a selected stream is required for the entrance exam.' });
      return;
    }
    if (code === 'STUDENT_PROFILE_NOT_FOUND') {
      res.status(404).json({ error: 'Student profile was not found.' });
      return;
    }
    console.error('Failed to load verified entrance exam questions:', error);
    res.status(503).json({ error: 'Verified entrance-exam question bank is temporarily unavailable. Please try again later.' });
  }
});

const microQuizSchema = z.object({
  subjectId: z.string().max(80).optional(),
  topic: z.string().max(160).optional(),
  language: z.enum(['om', 'am', 'en']).default('en'),
});

// 10-Minute Micro-Quiz uses only verified, published Grade 12 questions.
app.post('/api/exams/micro-quiz', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  if (!checkRateLimit(`micro:${uid}`, 30, 60_000)) {
    res.status(429).json({ error: 'Too many quiz requests. Please wait a moment.' });
    return;
  }
  const parsed = microQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid micro-quiz request.' });
    return;
  }

  const { subjectId, topic, language } = parsed.data;
  const topicTerm = (topic || '').trim().toLowerCase();

  try {
    const { questions: bank } = await loadVerifiedEntranceQuestions(uid, language);
    const subjectPool = subjectId && subjectId !== 'all'
      ? bank.filter((q) => q.subjectId === subjectId)
      : bank;
    const topicMatches = topicTerm
      ? subjectPool.filter((q) =>
          q.topic.toLowerCase().includes(topicTerm) ||
          q.chapter.toLowerCase().includes(topicTerm),
        )
      : [];
    const sourcePool = topicMatches.length > 0 ? topicMatches : subjectPool;
    const selected = shuffleArray(sourcePool).slice(0, 5);
    if (selected.length === 0) {
      res.status(409).json({
        error: 'NO_VERIFIED_QUESTIONS',
        message: 'No verified and published questions are available for this subject or topic yet.',
      });
      return;
    }

    const now = Date.now();
    const focusLabel = topic || (subjectId && subjectId !== 'all' ? subjectId.toUpperCase() : 'Mixed Topics');
    const titleMap: Record<Language, string> = {
      en: `10-Min Micro-Quiz: ${focusLabel}`,
      om: `Shaakala Daqiiqaa 10: ${focusLabel}`,
      am: `የ10 ደቂቃ ፈጣን ፈተና: ${focusLabel}`,
    };

    const session: ServerExamSession = {
      sessionId: crypto.randomUUID(),
      ownerId: uid,
      examId: 'micro-quiz-10m',
      examTitle: titleMap[language],
      subjectId: subjectId || 'all',
      mode: 'micro_quiz',
      markingScheme: 'standard',
      durationSeconds: 600,
      startedAtMs: now,
      expiresAtMs: now + 600 * 1000,
      updatedAtMs: now,
      questions: selected,
      answers: {},
      flaggedIds: new Set<string>(),
      submitted: false,
    };

    persistExamSession(session);
    res.json(serializePublicSession(session));
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'GRADE_12_PROFILE_REQUIRED') {
      res.status(403).json({ error: 'Grade 12 profile with a selected stream is required for entrance-exam practice.' });
      return;
    }
    if (code === 'STUDENT_PROFILE_NOT_FOUND') {
      res.status(404).json({ error: 'Student profile was not found.' });
      return;
    }
    console.error('Failed to load verified micro-quiz questions:', error);
    res.status(503).json({ error: 'Verified question bank is temporarily unavailable. Please try again later.' });
  }
});

const saveAnswerSchema = z.object({
  answers: z.record(z.string().max(128), z.string().max(200)).default({}),
  flaggedIds: z.array(z.string().max(128)).max(250).default([]),
});

app.post('/api/exams/session/:sessionId/save', verifyFirebaseToken, (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  const sessionId = String(req.params.sessionId || '');
  const session = getExamSession(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Exam session not found or expired.' });
    return;
  }

  if (session.ownerId !== uid) {
    res.status(403).json({ error: 'Forbidden session access.' });
    return;
  }

  const parsed = saveAnswerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid save payload.' });
    return;
  }

  if (session.submitted) {
    res.status(409).json({ error: 'Examination has already been submitted.' });
    return;
  }

  const remainingSeconds = Math.max(0, Math.floor((session.expiresAtMs - Date.now()) / 1000));
  if (remainingSeconds === 0) {
    res.status(409).json({ error: 'Examination time has expired.', expired: true, remainingSeconds: 0 });
    return;
  }

  const validQuestionIds = new Set(session.questions.map((q) => q.id));
  for (const [qId, val] of Object.entries(parsed.data.answers)) {
    if (validQuestionIds.has(qId)) {
      session.answers[qId] = val;
    }
  }
  session.flaggedIds = new Set(parsed.data.flaggedIds.filter((id) => validQuestionIds.has(id)));
  persistExamSession(session);

  res.json({
    saved: true,
    remainingSeconds,
    expired: false,
    answeredCount: Object.values(session.answers).filter((v) => v.trim() !== '').length,
  });
});

const submitExamSchema = z.object({
  language: z.enum(['om', 'am', 'en']).default('en'),
  answers: z.record(z.string().max(128), z.string().max(200)).optional(),
});

app.post('/api/exams/session/:sessionId/submit', verifyFirebaseToken, (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  const sessionId = String(req.params.sessionId || '');
  const session = getExamSession(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Exam session not found.' });
    return;
  }

  if (session.ownerId !== uid) {
    res.status(403).json({ error: 'Forbidden session access.' });
    return;
  }

  const parsed = submitExamSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid submit payload.' });
    return;
  }

  // Idempotent return prevents duplicate re-grading on retried submissions
  if (session.submitted && session.result) {
    res.json({ result: session.result, alreadySubmitted: true });
    return;
  }

  // Only accept late answer payload while timer is still active (within 30s network grace window)
  const withinGrace = Date.now() <= session.expiresAtMs + 30_000;
  if (parsed.data.answers && withinGrace) {
    const validQuestionIds = new Set(session.questions.map((q) => q.id));
    for (const [qId, val] of Object.entries(parsed.data.answers)) {
      if (validQuestionIds.has(qId)) {
        session.answers[qId] = val;
      }
    }
  }

  session.submitted = true;
  session.result = buildResult(session, parsed.data.language);
  persistExamSession(session);
  res.json({ result: session.result, alreadySubmitted: false });
});

// AI Educational Assistant (Gemini Interactions API — strictly server-side)
const tutorSchema = z.object({
  prompt: z.string().min(1).max(2000),
  language: z.enum(['om', 'am', 'en']).default('en'),
  subject: z.string().max(80).default('General'),
  questionContext: z.string().max(1000).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(2000),
      }),
    )
    .max(8)
    .optional(),
});

const LANG_DIRECTIVES: Record<Language, string> = {
  om: 'Respond clearly in natural, grammatically accurate Afaan Oromoo (Qubee). Keep standard mathematical/scientific symbols and formulas intact.',
  am: 'Respond clearly in natural, grammatically accurate Amharic (Ethiopic script). Keep standard mathematical/scientific symbols and formulas intact.',
  en: 'Respond clearly in concise, international academic English.',
};

app.post('/api/ai/tutor', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  if (!checkRateLimit(`tutor:${uid}`, 20, 60_000)) {
    res.status(429).json({ error: 'Rate limit reached. Please try again in a minute.' });
    return;
  }

  const parsed = tutorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid academic question (max 2,000 characters).' });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'The AI tutor service is not configured yet. Please check Settings > Secrets.',
    });
    return;
  }

  const { prompt, language, subject, questionContext, history } = parsed.data;
  const systemInstruction = [
    'You are the EduPrep Ethiopia Grade 12 Academic Tutor preparing students for university entrance examinations.',
    LANG_DIRECTIVES[language],
    'Provide structured, step-by-step explanations for Mathematics, Physics, Chemistry, Biology, English, Aptitude, History, Geography, and Economics.',
    'Honesty rule: Never fabricate official Ethiopian Ministry of Education exam questions, pass marks, exam dates, or citations. If uncertain about an official policy fact, say so clearly.',
    'Keep answers practical, concise, well-formatted with clear steps, and end with one brief practice check question or study tip.',
  ].join(' ');

  const conversationLines: string[] = [];
  if (history && history.length > 0) {
    for (const msg of history.slice(-6)) {
      conversationLines.push(`${msg.role === 'user' ? 'Student' : 'Tutor'}: ${msg.text}`);
    }
  }
  const fullInput = [
    `Subject: ${subject}`,
    questionContext ? `Practice Question Context: ${questionContext}` : '',
    conversationLines.length > 0 ? `Recent Conversation:\n${conversationLines.join('\n')}` : '',
    `Student Question: ${prompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: fullInput,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const text = interaction.output_text?.trim() || 'I could not generate an explanation right now. Please rephrase your question.';
    res.json({ reply: text, language });
  } catch (error) {
    console.error('Gemini tutor error:', error);
    res.status(502).json({
      error: 'Unable to reach the AI tutor right now. Please verify your API key in Settings > Secrets and try again.',
    });
  }
});

const summarySchema = z.object({
  subject: z.string().min(1).max(80),
  topic: z.string().min(1).max(160),
  language: z.enum(['om', 'am', 'en']).default('en'),
});

app.post('/api/ai/summary', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
  const uid = req.auth!.uid;
  if (!checkRateLimit(`summary:${uid}`, 15, 60_000)) {
    res.status(429).json({ error: 'Rate limit reached. Please try again shortly.' });
    return;
  }
  const parsed = summarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid summary request.' });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'The AI summary service is not configured yet. Please check Settings > Secrets.',
    });
    return;
  }

  const { subject, topic, language } = parsed.data;
  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Create a concise Grade 12 revision summary for Subject: ${subject}, Topic: ${topic}. Include: 1) Core concepts (3-5 bullets), 2) Key formulas or definitions, 3) Two common exam mistakes to avoid, and 4) One self-check question with solution.`,
      system_instruction: `You are an EduPrep Ethiopia academic educator. ${LANG_DIRECTIVES[language]} Do not fabricate official government exam claims.`,
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    res.json({ summary: interaction.output_text?.trim() || '' });
  } catch (error) {
    console.error('Gemini summary error:', error);
    res.status(502).json({ error: 'Failed to generate revision summary. Please try again.' });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduPrep Ethiopia server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EduPrep Ethiopia server:', err);
  process.exit(1);
});
