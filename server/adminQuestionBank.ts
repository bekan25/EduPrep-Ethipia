import crypto from 'node:crypto';
import type { Express, Response } from 'express';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { verifyFirebaseToken, type AuthenticatedRequest } from './authMiddleware.ts';
import { firestoreDatabaseId, projectId } from './authMiddleware.ts';
import { CURRICULUM_SUBJECT_CATALOG } from '../src/shared/curriculum.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'derejesolomon363@gmail.com';
const questionSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  subjectId: z.string().min(2).max(64),
  sharedContentId: z.string().min(1).max(80).optional(),
  chapter: z.string().min(1).max(120),
  topic: z.string().min(1).max(120),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  questionType: z.enum(['mcq', 'true_false', 'numerical']),
  gradeLevel: z.union([z.literal(9), z.literal(10), z.literal(11), z.literal(12)]).optional(),
  promptEn: z.string().min(8).max(1500),
  promptOm: z.string().max(1500).optional(),
  promptAm: z.string().max(1500).optional(),
  optionsEn: z.array(z.string().min(1).max(300)).max(6).optional(),
  optionsOm: z.array(z.string().min(1).max(300)).max(6).optional(),
  optionsAm: z.array(z.string().min(1).max(300)).max(6).optional(),
  correctAnswer: z.string().min(1).max(120),
  explanationEn: z.string().min(8).max(1500),
  explanationOm: z.string().max(1500).optional(),
  explanationAm: z.string().max(1500).optional(),
  approvedLanguages: z.array(z.enum(['en', 'om', 'am'])).max(3).optional(),
  sourceLabel: z.string().min(1).max(120).optional(),
  verificationStatus: z.enum(['pending', 'verified', 'rejected']).optional(),
  publicationStatus: z.enum(['draft', 'published']).optional(),
}).superRefine((q, ctx) => {
  if (q.questionType === 'mcq' && (!q.optionsEn || q.optionsEn.length !== 4)) {
    ctx.addIssue({ code: 'custom', path: ['optionsEn'], message: 'MCQ requires four English options.' });
  }
  if (q.questionType === 'true_false' && !['True', 'False'].includes(q.correctAnswer)) {
    ctx.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'True/False answer must be True or False.' });
  }
});

const importSchema = z.object({
  batchId: z.string().min(4).max(80),
  questions: z.array(questionSchema).min(1).max(50),
});

function getQuestionDb() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('QUESTION_FIREBASE_NOT_CONFIGURED');
  const account = JSON.parse(raw) as { project_id?: string; client_email?: string; private_key?: string };
  if (!account.client_email || !account.private_key) throw new Error('QUESTION_FIREBASE_CREDENTIAL_INVALID');
  const appName = 'eduprep-admin-question-bank';
  const existing = getApps().find((app) => app.name === appName);
  const app = existing ?? initializeApp({
    credential: cert({
      projectId: account.project_id || projectId,
      clientEmail: account.client_email,
      privateKey: account.private_key.replace(/\\n/g, '\n'),
    }),
    projectId: account.project_id || projectId,
  }, appName);
  return getFirestore(app, firestoreDatabaseId);
}

async function requireQuestionAdmin(req: AuthenticatedRequest, res: Response) {
  if (!req.auth?.uid || !req.auth.emailVerified) {
    res.status(403).json({ error: 'A verified administrator account is required.' });
    return false;
  }
  if (req.auth.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) return true;
  try {
    const admin = await getQuestionDb().collection('admins').doc(req.auth.uid).get();
    if (admin.exists) return true;
  } catch (error) {
    console.error('Question admin authorization lookup failed:', error);
    res.status(503).json({ error: 'Admin authorization is temporarily unavailable.' });
    return false;
  }
  res.status(403).json({ error: 'Only EduPrep administrators can import questions.' });
  return false;
}

export function registerAdminQuestionBankRoutes(app: Express) {
  app.get('/api/admin/question-bank/grade10-drafts', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
    if (!(await requireQuestionAdmin(req, res))) return;
    try {
      const snapshot = await getQuestionDb().collection('questions').where('gradeLevel', '==', 10).get();
      const questions = snapshot.docs
        .map((doc) => ({ ...doc.data(), id: doc.id } as {
          id: string; gradeLevel?: number; aiGenerated?: boolean; publicationStatus?: string;
          subjectId?: string; [key: string]: unknown;
        }))
        .filter((q) => q.gradeLevel === 10 && q.aiGenerated === true && q.publicationStatus === 'draft')
        .sort((a, b) => String(a.subjectId).localeCompare(String(b.subjectId)));
      res.json({ questions, count: questions.length });
    } catch (error) {
      console.error('Grade 10 draft list failed:', error);
      res.status(503).json({ error: 'Draft questions could not be loaded.' });
    }
  });

  app.post('/api/admin/question-bank/grade10-drafts/:id/publish', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
    if (!(await requireQuestionAdmin(req, res))) return;
    const id = String(req.params.id || '');
    const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';
    if (!/^[a-zA-Z0-9_-]{3,120}$/.test(id) || reviewNote.length < 10 || reviewNote.length > 500) {
      res.status(400).json({ error: 'A valid question ID and a review note of 10–500 characters are required.' });
      return;
    }
    try {
      const db = getQuestionDb();
      const ref = db.collection('questions').doc(id);
      const snap = await ref.get();
      if (!snap.exists) {
        res.status(404).json({ error: 'Question not found.' });
        return;
      }
      const current = snap.data()!;
      if (current.gradeLevel !== 10 || current.aiGenerated !== true || current.publicationStatus !== 'draft' || current.verificationStatus !== 'pending') {
        res.status(409).json({ error: 'Only pending Grade 10 AI drafts can be reviewed and published.' });
        return;
      }
      await ref.update({
        reviewStatus: 'verified',
        verificationStatus: 'verified',
        publicationStatus: 'published',
        reviewNote,
        reviewedBy: req.auth!.uid,
        reviewedAt: new Date(),
        updatedAt: new Date(),
      });
      await db.collection('auditLogs').add({
        actorUid: req.auth!.uid,
        actorRole: 'admin',
        action: 'REVIEW_AND_PUBLISH_GRADE10_AI_QUESTION',
        targetType: 'question',
        targetId: id,
        summary: `Reviewed and published Grade 10 AI practice question. Note: ${reviewNote}`,
        createdAt: new Date(),
      });
      res.json({ published: true, id, verificationStatus: 'verified', publicationStatus: 'published' });
    } catch (error) {
      console.error('Grade 10 question review/publish failed:', error);
      res.status(503).json({ error: 'Question could not be published.' });
    }
  });

  app.post('/api/admin/question-bank/import-pack', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
    if (!(await requireQuestionAdmin(req, res))) return;
    const packSchema = z.object({ questions: z.array(questionSchema).min(1).max(350) });
    const parsed = packSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question pack.', details: parsed.error.issues.slice(0, 12) });
      return;
    }
    const allowedSubjects = new Set(CURRICULUM_SUBJECT_CATALOG.filter((s) =>
      s.active && s.grades && s.grades.length > 0 && s.stream !== 'general',
    ).map((s) => s.id));
    const invalid = parsed.data.questions.find((q) => !allowedSubjects.has(q.subjectId));
    if (invalid) {
      res.status(400).json({ error: 'Question contains a subject not enabled in the curriculum.', subjectId: invalid.subjectId });
      return;
    }
    try {
      const db = getQuestionDb();
      const questions = parsed.data.questions;
      const ids = questions.map((q, index) => q.id || `q-${q.subjectId}-${crypto.randomUUID().slice(0, 12)}-${index}`);
      const refs = ids.map((id) => db.collection('questions').doc(id));
      const existing = await Promise.all(refs.map((ref) => ref.get()));
      if (existing.some((doc) => doc.exists)) {
        res.status(409).json({ error: 'One or more question IDs already exist. Change the IDs or remove duplicates before uploading.' });
        return;
      }
      const batch = db.batch();
      questions.forEach((q, index) => {
        const id = ids[index];
        batch.create(refs[index], {
          id,
          sharedContentId: q.sharedContentId || q.id || q.subjectId + '-' + id,
          subjectId: q.subjectId,
          ...(q.gradeLevel ? { gradeLevel: q.gradeLevel } : {}),
          chapter: q.chapter,
          topic: q.topic,
          difficulty: q.difficulty,
          questionType: q.questionType,
          promptEn: q.promptEn,
          ...(q.promptOm ? { promptOm: q.promptOm } : {}),
          ...(q.promptAm ? { promptAm: q.promptAm } : {}),
          ...(q.optionsEn ? { optionsEn: q.optionsEn } : {}),
          ...(q.optionsOm ? { optionsOm: q.optionsOm } : {}),
          ...(q.optionsAm ? { optionsAm: q.optionsAm } : {}),
          correctAnswer: q.correctAnswer,
          explanationEn: q.explanationEn,
          ...(q.explanationOm ? { explanationOm: q.explanationOm } : {}),
          ...(q.explanationAm ? { explanationAm: q.explanationAm } : {}),
          approvedLanguages: q.approvedLanguages || ['en'],
          sourceLabel: q.sourceLabel || 'Admin JSON Pack',
          aiGenerated: false,
          reviewStatus: 'verified',
          verificationStatus: 'verified',
          publicationStatus: 'published',
          authorId: req.auth!.uid,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      });
      await batch.commit();
      await db.collection('auditLogs').add({
        actorUid: req.auth!.uid,
        actorRole: 'admin',
        action: 'ADMIN_IMPORT_QUESTION_PACK',
        targetType: 'question_batch',
        targetId: ids[0],
        summary: `Admin imported and published ${ids.length} question(s) through the secure question-pack API.`,
        createdAt: new Date(),
      });
      res.status(201).json({ imported: ids.length, published: true });
    } catch (error) {
      console.error('Admin question pack import failed:', error);
      res.status(503).json({ error: 'Question pack could not be saved to Firestore. Check the Preview Firebase service-account configuration.' });
    }
  });

  app.post('/api/admin/question-bank/import-drafts', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
    if (!(await requireQuestionAdmin(req, res))) return;
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question import payload.', details: parsed.error.issues.slice(0, 12) });
      return;
    }
    const { batchId, questions } = parsed.data;
    const allowedSubjects = new Set(CURRICULUM_SUBJECT_CATALOG.filter((s) =>
      s.active && s.grades?.includes(10) && s.stream !== 'general',
    ).map((s) => s.id));
    const invalidSubject = questions.find((q) => !allowedSubjects.has(q.subjectId));
    if (invalidSubject) {
      res.status(400).json({ error: 'Question contains a subject not enabled for Grade 10.', subjectId: invalidSubject.subjectId });
      return;
    }
    try {
      const db = getQuestionDb();
      const ids: string[] = questions.map((question, index) =>
        question.id || `g10-ai-${batchId}-${String(index + 1).padStart(3, '0')}`,
      );
      if (ids.some((id) => !/^[a-zA-Z0-9_-]{3,120}$/.test(id))) {
        res.status(400).json({ error: 'Question IDs may contain only letters, numbers, underscores, and hyphens.' });
        return;
      }
      const refs = ids.map((id) => db.collection('questions').doc(id));
      const existing = await Promise.all(refs.map((ref) => ref.get()));
      if (existing.some((doc) => doc.exists)) {
        res.status(409).json({ error: 'This Grade 10 draft batch already exists. Refresh the review list instead of importing it again.' });
        return;
      }
      const batch = db.batch();
      for (const [index, question] of questions.entries()) {
        const id = ids[index];
        const ref = refs[index];
        batch.create(ref, {
          ...question,
          id,
          sharedContentId: id,
          gradeLevel: 10,
          approvedLanguages: question.promptOm ? ['en', 'om'] : ['en'],
          sourceLabel: 'AI-generated practice question — requires teacher review; not an official past exam.',
          aiGenerated: true,
          reviewStatus: 'unreviewed',
          verificationStatus: 'pending',
          publicationStatus: 'draft',
          authorId: req.auth!.uid,
          importBatchId: batchId,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      }
      await batch.commit();
      await db.collection('auditLogs').add({
        actorUid: req.auth!.uid,
        actorRole: 'admin',
        action: 'IMPORT_AI_QUESTION_DRAFTS',
        targetType: 'question_batch',
        targetId: batchId,
        summary: `Imported ${questions.length} Grade 10 AI-generated questions as draft/pending.`,
        createdAt: new Date(),
      });
      res.status(201).json({ imported: ids.length, batchId, ids, verificationStatus: 'pending', publicationStatus: 'draft' });
    } catch (error) {
      console.error('Grade 10 draft question import failed:', error);
      const code = error instanceof Error ? error.message : '';
      if (code.startsWith('QUESTION_FIREBASE_')) {
        res.status(503).json({ error: 'Question import storage is not configured. Check the Preview Firebase service-account secret.' });
        return;
      }
      res.status(503).json({ error: 'Draft questions could not be saved to Firestore.' });
    }
  });
}
