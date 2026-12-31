import { cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { firestoreDatabaseId, projectId } from './authMiddleware.ts';
import { CURRICULUM_SUBJECT_CATALOG } from '../src/shared/curriculum.ts';
import type { GradeLevel, QuestionItem, StudyStream } from '../src/shared/types.ts';

const SUBJECT_IDS = new Set(CURRICULUM_SUBJECT_CATALOG.map((subject) => subject.id));

function getDiagnosticFirestore() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('DIAGNOSTIC_FIREBASE_NOT_CONFIGURED');

  let serviceAccount: { project_id?: string; client_email?: string; private_key?: string };
  try {
    serviceAccount = JSON.parse(raw);
  } catch {
    throw new Error('DIAGNOSTIC_FIREBASE_CREDENTIAL_INVALID');
  }

  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('DIAGNOSTIC_FIREBASE_CREDENTIAL_INVALID');
  }

  const appName = 'eduprep-diagnostic-firestore';
  const existing = getApps().find((app) => app.name === appName);
  const app = existing ?? initializeApp({
    credential: cert({
      projectId: serviceAccount.project_id || projectId,
      clientEmail: serviceAccount.client_email,
      privateKey: serviceAccount.private_key.replace(/\\n/g, '\n'),
    }),
    projectId: serviceAccount.project_id || projectId,
  }, appName);

  // This Firebase project uses a named Firestore database. Using the default
  // database here causes gRPC NOT_FOUND even when the configured database exists.
  return getFirestore(app, firestoreDatabaseId);
}

export async function loadVerifiedDiagnosticQuestions(
  gradeLevel: GradeLevel,
  stream: StudyStream,
): Promise<QuestionItem[]> {
  // Filter by grade in Firestore first so unrelated questions cannot consume the
  // result window. The remaining publication/stream checks stay server-side.
  const snapshot = await getDiagnosticFirestore()
    .collection('questions')
    .where('gradeLevel', '==', gradeLevel)
    .limit(5000)
    .get();
  const eligibleSubjects = new Set(
    CURRICULUM_SUBJECT_CATALOG
      .filter((subject) => {
        const grades = subject.grades?.length ? subject.grades : [12];
        if (!subject.active || !grades.includes(gradeLevel)) return false;
        if (gradeLevel <= 10) return subject.stream !== 'general';
        return subject.stream === 'common' || subject.stream === 'general' || subject.stream === stream;
      })
      .map((subject) => subject.id),
  );

  return snapshot.docs
    .map((doc) => ({ ...doc.data(), id: doc.id }) as QuestionItem)
    .filter((question) =>
      question.gradeLevel === gradeLevel &&
      eligibleSubjects.has(question.subjectId) &&
      SUBJECT_IDS.has(question.subjectId) &&
      question.verificationStatus === 'verified' &&
      question.publicationStatus === 'published' &&
      question.reviewStatus !== 'rejected' &&
      typeof question.correctAnswer === 'string' &&
      question.correctAnswer.trim().length > 0 &&
      typeof question.promptEn === 'string' &&
      question.promptEn.trim().length > 0,
    );
}
