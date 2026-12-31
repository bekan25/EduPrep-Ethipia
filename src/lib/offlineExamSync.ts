export interface PendingExamSave {
  sessionId: string;
  answers: Record<string, string>;
  flaggedIds: string[];
  updatedAtMs: number;
}

const DB_NAME = 'eduprep-offline-sync-v1';
const STORE_NAME = 'exam-saves';
const FALLBACK_KEY = 'eduprep-pending-exam-saves-v1';

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'sessionId' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open offline queue'));
  });
}

function readFallback(): PendingExamSave[] {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    const parsed = raw ? JSON.parse(raw) as PendingExamSave[] : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export async function queueOfflineExamSave(record: PendingExamSave): Promise<void> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not queue exam save'));
      tx.onabort = () => reject(tx.error ?? new Error('Offline queue transaction aborted'));
    });
    db.close();
  } catch {
    const current = readFallback().filter((item) => item.sessionId !== record.sessionId);
    try { localStorage.setItem(FALLBACK_KEY, JSON.stringify([...current, record])); } catch { /* storage unavailable */ }
  }
}

async function readQueue(): Promise<PendingExamSave[]> {
  try {
    const db = await openQueueDb();
    const items = await new Promise<PendingExamSave[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as PendingExamSave[]);
      request.onerror = () => reject(request.error ?? new Error('Could not read offline queue'));
    });
    db.close();
    return items;
  } catch { return readFallback(); }
}

async function removeQueueItem(sessionId: string): Promise<void> {
  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(sessionId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not remove synced save'));
    });
    db.close();
  } catch {
    try { localStorage.setItem(FALLBACK_KEY, JSON.stringify(readFallback().filter((item) => item.sessionId !== sessionId))); } catch { /* ignore */ }
  }
}

/** Retries queued snapshots in order and keeps any record that still cannot be saved. */
export async function flushOfflineExamSaves(
  send: (record: PendingExamSave) => Promise<boolean>,
): Promise<{ synced: number; pending: number }> {
  const items = (await readQueue()).sort((a, b) => a.updatedAtMs - b.updatedAtMs);
  let synced = 0;
  for (const item of items) {
    let accepted = false;
    try { accepted = await send(item); } catch { accepted = false; }
    if (!accepted) break;
    await removeQueueItem(item.sessionId);
    synced += 1;
  }
  return { synced, pending: Math.max(0, items.length - synced) };
}
