import type { NextFunction, Request, Response } from 'express';
import { cert, getApp, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
}

function loadProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is missing or still a placeholder in firebase-applet-config.json.');
  }
  return parsed.projectId;
}

// Initialize Firebase Admin SDK with projectId only (no IAM required for verifyIdToken without checkRevoked)
const projectId = loadProjectId();
function loadServiceAccount(): ServiceAccount | undefined {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as ServiceAccount & {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    const normalized: ServiceAccount = {
      projectId: parsed.projectId ?? parsed.project_id,
      clientEmail: parsed.clientEmail ?? parsed.client_email,
      privateKey: parsed.privateKey ?? parsed.private_key,
    };
    if (!normalized.projectId || normalized.projectId !== projectId || !normalized.clientEmail || !normalized.privateKey) {
      throw new Error('Service account project ID, client email, or private key is missing or mismatched.');
    }
    return normalized;
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must contain valid service-account JSON for the configured Firebase project.');
  }
}

const serviceAccount = loadServiceAccount();
export const adminApp = getApps().length > 0
  ? getApp()
  : initializeApp({
      projectId,
      ...(serviceAccount ? { credential: cert(serviceAccount) } : {}),
    });
const adminAuth = getAuth(adminApp);

export interface AuthenticatedCaller {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthenticatedCaller;
}

export async function verifyFirebaseToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in and retry.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length < 20) {
    res.status(401).json({ error: 'Invalid authentication token format.' });
    return;
  }

  try {
    // checkRevoked stays false so this works on Google-hosted Starter Tier projects without IAM roles
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.uid) {
      res.status(401).json({ error: 'Token does not contain a valid user identity.' });
      return;
    }

    // Reject requests that explicitly claim a different userId in body/params/query
    const candidateUids = [req.body?.userId, req.query?.userId, req.params?.userId];
    for (const candidate of candidateUids) {
      if (typeof candidate === 'string' && candidate.trim() !== '' && candidate.trim() !== decoded.uid) {
        res.status(403).json({ error: 'Authenticated user does not match requested account.' });
        return;
      }
    }

    req.auth = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: decoded.email_verified === true,
    };
    next();
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/id-token-expired') {
      res.status(401).json({ error: 'Your session token has expired. Please refresh and try again.' });
      return;
    }
    res.status(401).json({ error: 'Invalid or unverifiable authentication token.' });
  }
}

export { projectId };
