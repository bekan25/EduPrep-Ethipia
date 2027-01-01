import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import fs from 'node:fs';
import path from 'node:path';

interface ServiceAccount {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

interface FirebaseProjectConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

function readFirebaseConfig(): FirebaseProjectConfig {
  try {
    const file = path.resolve(process.cwd(), 'firebase-applet-config.json');
    return JSON.parse(fs.readFileSync(file, 'utf8')) as FirebaseProjectConfig;
  } catch {
    return {};
  }
}

/**
 * Render does not provide Google Application Default Credentials automatically.
 * Prefer the existing FIREBASE_SERVICE_ACCOUNT_JSON secret and fall back to ADC
 * only for environments (such as GCP) where ADC is configured by the platform.
 */
export function getFirebaseAdminApp(): App {
  const existing = getApps().find((app) => app.name === '[DEFAULT]');
  if (existing) return existing;

  const projectId = readFirebaseConfig().projectId;
  const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();

  if (rawCredentials) {
    let serviceAccount: ServiceAccount;
    try {
      serviceAccount = JSON.parse(rawCredentials) as ServiceAccount;
    } catch {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must contain valid service-account JSON.');
    }

    if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.');
    }

    return initializeApp({
      credential: cert({
        projectId: serviceAccount.project_id,
        clientEmail: serviceAccount.client_email,
        privateKey: serviceAccount.private_key.replace(/\\n/g, '\n'),
      }),
      projectId: serviceAccount.project_id,
    });
  }

  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is missing and FIREBASE_SERVICE_ACCOUNT_JSON is not configured.');
  }

  return initializeApp({ projectId });
}

/** Use the same named Firestore database as the browser application. */
export function getFirebaseAdminFirestore(): Firestore {
  const databaseId = readFirebaseConfig().firestoreDatabaseId || '(default)';
  return getFirestore(getFirebaseAdminApp(), databaseId);
}

/** Returns the configured Firebase Storage bucket for private uploads. */
export function getFirebaseAdminStorageBucket() {
  const bucketName = readFirebaseConfig().storageBucket;
  if (!bucketName) throw new Error('Firebase storageBucket is not configured.');
  return getStorage(getFirebaseAdminApp()).bucket(bucketName);
}
