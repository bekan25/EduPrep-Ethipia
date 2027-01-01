import { getFirestore } from 'firebase-admin/firestore';
import { adminApp } from './authMiddleware.ts';
import type { ExamMode, ExamResultPayload, MarkingScheme, QuestionItem } from '../src/shared/types.ts';

export interface ServerExamSession {
  sessionId: string;
  ownerId: string;
  examId: string;
  examTitle: string;
  subjectId: string;
  mode: ExamMode;
  markingScheme: MarkingScheme;
  durationSeconds: number;
  startedAtMs: number;
  expiresAtMs: number;
  updatedAtMs: number;
  questions: QuestionItem[];
  answers: Record<string, string>;
  flaggedIds: Set<string>;
  submitted: boolean;
  result?: ExamResultPayload;
}

type StoredSession = Omit<ServerExamSession, 'flaggedIds'> & { flaggedIds: string[] };
const db = getFirestore(adminApp);
const sessions = db.collection('examSessions');

function fromStored(data: StoredSession): ServerExamSession {
  return { ...data, flaggedIds: new Set(Array.isArray(data.flaggedIds) ? data.flaggedIds : []) };
}

function toStored(session: ServerExamSession): StoredSession {
  return { ...session, flaggedIds: [...session.flaggedIds] };
}

/** Firestore-backed session store shared by every API instance. */
export async function getExamSession(sessionId: string): Promise<ServerExamSession | undefined> {
  const snap = await sessions.doc(sessionId).get();
  if (!snap.exists) return undefined;
  return fromStored(snap.data() as StoredSession);
}

export async function getActiveExamSessionForUser(ownerId: string): Promise<ServerExamSession | undefined> {
  const snap = await sessions
    .where('ownerId', '==', ownerId)
    .where('submitted', '==', false)
    .where('expiresAtMs', '>', Date.now())
    .orderBy('expiresAtMs', 'asc')
    .limit(20)
    .get();
  const active = snap.docs
    .map((doc) => fromStored(doc.data() as StoredSession))
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)[0];
  return active;
}


/**
 * Atomically create one active session per student. The query and write share
 * a Firestore transaction so two concurrent start requests cannot both win.
 */
export async function createExamSessionIfNoActiveSession(
  session: ServerExamSession,
): Promise<boolean> {
  const now = Date.now();
  const activeQuery = sessions
    .where('ownerId', '==', session.ownerId)
    .where('submitted', '==', false)
    .where('expiresAtMs', '>', now)
    .orderBy('expiresAtMs', 'asc')
    .limit(1);

  return db.runTransaction(async (transaction) => {
    const active = await transaction.get(activeQuery);
    if (!active.empty) return false;
    session.updatedAtMs = now;
    transaction.create(sessions.doc(session.sessionId), toStored(session));
    return true;
  });
}

export async function persistExamSession(session: ServerExamSession): Promise<void> {
  session.updatedAtMs = Date.now();
  await sessions.doc(session.sessionId).set(toStored(session), { merge: false });
}

export async function getStoreMetrics(): Promise<{ totalSessions: number; activeSessions: number }> {
  const now = Date.now();
  const [total, active] = await Promise.all([
    sessions.count().get(),
    sessions.where('submitted', '==', false).where('expiresAtMs', '>', now).count().get(),
  ]);
  return { totalSessions: total.data().count, activeSessions: active.data().count };
}
