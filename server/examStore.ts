import fs from 'node:fs';
import path from 'node:path';
import type {
  ExamMode,
  ExamResultPayload,
  MarkingScheme,
  QuestionItem,
} from '../src/shared/types.ts';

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

interface PersistedExamSession extends Omit<ServerExamSession, 'flaggedIds'> {
  flaggedIds: string[];
}

interface SessionStoreFile {
  version: 1;
  sessions: Record<string, PersistedExamSession>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'exam-sessions.json');
const MAX_ACTIVE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SUBMITTED_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// Confine persistence strictly inside DATA_DIR
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Exam session store path escapes allowed data directory.');
}

const sessions = new Map<string, ServerExamSession>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function pruneExpiredSessions(now = Date.now()): boolean {
  let changed = false;
  for (const [id, session] of sessions.entries()) {
    const age = now - (session.updatedAtMs || session.startedAtMs);
    if (session.submitted && age > MAX_SUBMITTED_AGE_MS) {
      sessions.delete(id);
      changed = true;
    } else if (!session.submitted && now > session.expiresAtMs + MAX_ACTIVE_AGE_MS) {
      sessions.delete(id);
      changed = true;
    }
  }
  return changed;
}

function flushToDisk(): void {
  ensureDataDir();
  const serialized: Record<string, PersistedExamSession> = {};
  for (const [id, session] of sessions.entries()) {
    serialized[id] = {
      ...session,
      flaggedIds: Array.from(session.flaggedIds),
    };
  }
  const payload: SessionStoreFile = { version: 1, sessions: serialized };
  const tmpPath = `${STORE_PATH}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

export function loadExamSessions(): void {
  sessions.clear();
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SessionStoreFile>;
    if (parsed.version !== 1 || !parsed.sessions || typeof parsed.sessions !== 'object') {
      return;
    }
    for (const [id, item] of Object.entries(parsed.sessions)) {
      if (!item || typeof item !== 'object' || item.sessionId !== id || typeof item.ownerId !== 'string') {
        continue;
      }
      sessions.set(id, {
        ...item,
        updatedAtMs: typeof item.updatedAtMs === 'number' ? item.updatedAtMs : item.startedAtMs,
        answers: item.answers && typeof item.answers === 'object' ? item.answers : {},
        flaggedIds: new Set(Array.isArray(item.flaggedIds) ? item.flaggedIds : []),
      });
    }
    if (pruneExpiredSessions()) {
      flushToDisk();
    }
  } catch (error) {
    console.error('Failed to load persisted exam sessions:', error);
  }
}

export function getExamSession(sessionId: string): ServerExamSession | undefined {
  return sessions.get(sessionId);
}

export function getActiveExamSessionForUser(ownerId: string): ServerExamSession | undefined {
  const now = Date.now();
  let newest: ServerExamSession | undefined;
  for (const session of sessions.values()) {
    if (session.ownerId !== ownerId || session.submitted) continue;
    if (session.expiresAtMs <= now) continue;
    if (!newest || session.updatedAtMs > newest.updatedAtMs) {
      newest = session;
    }
  }
  return newest;
}

export function persistExamSession(session: ServerExamSession): void {
  session.updatedAtMs = Date.now();
  sessions.set(session.sessionId, session);
  pruneExpiredSessions(session.updatedAtMs);
  flushToDisk();
}

export function getStoreMetrics(): { totalSessions: number; activeSessions: number } {
  const now = Date.now();
  let activeSessions = 0;
  for (const s of sessions.values()) {
    if (!s.submitted && s.expiresAtMs > now) activeSessions += 1;
  }
  return { totalSessions: sessions.size, activeSessions };
}
