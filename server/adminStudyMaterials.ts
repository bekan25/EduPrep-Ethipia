import crypto from 'node:crypto';
import express, { type Express, type Response } from 'express';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { createPrivateDownloadUrl, isR2Configured, putPrivateObject } from './r2Storage.ts';
import { verifyFirebaseToken, type AuthenticatedRequest } from './authMiddleware.ts';
import { firestoreDatabaseId, projectId } from './authMiddleware.ts';

const BOOTSTRAP_ADMIN_EMAIL = 'derejesolomon363@gmail.com';
const MAX_PDF_BYTES = 20 * 1024 * 1024;

function getAdminServices() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error('MATERIALS_FIREBASE_NOT_CONFIGURED');
  let account: { project_id?: string; client_email?: string; private_key?: string };
  try {
    account = JSON.parse(raw);
  } catch {
    throw new Error('MATERIALS_FIREBASE_CREDENTIAL_INVALID');
  }
  if (!account.client_email || !account.private_key) {
    throw new Error('MATERIALS_FIREBASE_CREDENTIAL_INVALID');
  }
  const name = 'eduprep-admin-materials';
  const existing = getApps().find((item) => item.name === name);
  const app = existing ?? initializeApp({
    credential: cert({
      projectId: account.project_id || projectId,
      clientEmail: account.client_email,
      privateKey: account.private_key.replace(/\\n/g, '\n'),
    }),
    projectId: account.project_id || projectId,
  }, name);
  return {
    db: getFirestore(app, firestoreDatabaseId),
  };
}

async function requireAdmin(req: AuthenticatedRequest, res: Response) {
  if (!req.auth?.uid || !req.auth.emailVerified) {
    res.status(403).json({ error: 'A verified administrator account is required.' });
    return false;
  }
  if (req.auth.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) return true;
  try {
    const { db } = getAdminServices();
    const admin = await db.collection('admins').doc(req.auth.uid).get();
    if (admin.exists) return true;
  } catch (error) {
    console.error('Admin authorization lookup failed:', error);
    res.status(503).json({ error: 'Admin authorization is temporarily unavailable.' });
    return false;
  }
  res.status(403).json({ error: 'Only EduPrep administrators can manage study materials.' });
  return false;
}

function safeText(value: string | undefined, max: number) {
  return (value || '').trim().slice(0, max);
}

export function registerAdminMaterialRoutes(app: Express) {
  app.get('/api/admin/study-materials', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
    if (!(await requireAdmin(req, res))) return;
    try {
      const { db } = getAdminServices();
      const snap = await db.collection('resources').orderBy('createdAt', 'desc').limit(100).get();
      res.json({ materials: snap.docs.map((doc) => ({ id: doc.id, ...doc.data(), storagePath: undefined })) });
    } catch (error) {
      console.error('Admin materials list failed:', error);
      res.status(503).json({ error: 'Study materials could not be loaded.' });
    }
  });

  app.post(
    '/api/admin/study-materials',
    verifyFirebaseToken,
    (req, res, next) => {
      if (req.headers['content-type'] !== 'application/pdf') {
        res.status(415).json({ error: 'Only PDF documents are accepted in this upload form.' });
        return;
      }
      next();
    },
    (req, res, next) => {
      // Authentication is verified before accepting the potentially large request body.
      next();
    },
    async (req: AuthenticatedRequest, res: Response, next) => {
      if (!(await requireAdmin(req, res))) return;
      express.raw({ type: 'application/pdf', limit: '20mb' })(req, res, next);
    },
    async (req: AuthenticatedRequest, res: Response) => {
      const file = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (!file.length || file.length > MAX_PDF_BYTES || file.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Choose a valid PDF file up to 20 MB.' });
        return;
      }
      const gradeLevel = Number(req.header('x-material-grade'));
      const stream = req.header('x-material-stream');
      const subjectId = safeText(req.header('x-material-subject'), 40);
      const titleEn = safeText(req.header('x-material-title'), 160);
      const chapter = safeText(req.header('x-material-chapter'), 120);
      const descriptionEn = safeText(req.header('x-material-description'), 1000);
      const category = safeText(req.header('x-material-category'), 40);
      const publicationStatus = req.header('x-material-status') === 'published' ? 'published' : 'draft';
      const licenseLabel = safeText(req.header('x-material-license'), 120) || 'EduPrep study material';
      if (![9, 10, 11, 12].includes(gradeLevel) || !['natural', 'social', 'common'].includes(stream || '') ||
        !/^[a-z][a-z0-9_-]{1,39}$/.test(subjectId) || !titleEn || !chapter ||
        !['notes', 'formula_sheet', 'revision_guide', 'practice_pack', 'video'].includes(category)) {
        res.status(400).json({ error: 'Complete grade, stream, subject, title, chapter, and material type.' });
        return;
      }
      try {
        const { db } = getAdminServices();
        const id = crypto.randomUUID();
        const storagePath = `study-materials/grade-${gradeLevel}/${stream}/${subjectId}/${id}.pdf`;
        if (!isR2Configured()) throw new Error('R2_NOT_CONFIGURED');
        await putPrivateObject(storagePath, file, 'application/pdf');
        const published = publicationStatus === 'published';
        const record = {
          subjectId, gradeLevel, stream, chapter, category, titleEn,
          descriptionEn, licenseLabel, downloadAllowed: true, verified: published,
          publicationStatus, mimeType: 'application/pdf', sizeBytes: file.length,
          storagePath, authorId: req.auth!.uid,
          createdAt: new Date(), updatedAt: new Date(),
        };
        try {
          await db.collection('resources').doc(id).set(record);
        } catch (error) {
          console.error('Study material metadata save failed after R2 upload:', error);
          throw new Error('MATERIAL_METADATA_SAVE_FAILED');
        }
        await db.collection('auditLogs').add({
          actorUid: req.auth!.uid,
          actorRole: 'admin',
          action: 'UPLOAD_STUDY_MATERIAL',
          targetType: 'resource',
          targetId: id,
          summary: `${publicationStatus === 'published' ? 'Published' : 'Saved draft'} Grade ${gradeLevel} ${subjectId} PDF: ${titleEn}`,
          createdAt: new Date(),
        });
        res.status(201).json({ material: { id, ...record, storagePath: undefined } });
      } catch (error) {
        console.error('Admin study material upload failed:', error);
        const code = error instanceof Error ? error.message : '';
        if (code.startsWith('MATERIALS_FIREBASE_')) {
          res.status(503).json({ error: 'Study material storage is not configured. Check the R2 environment variables in the preview service.' });
          return;
        }
        res.status(503).json({ error: 'PDF upload failed. Check Cloudflare R2 credentials, bucket access, and try again.' });
      }
    },
  );

  app.get('/api/resources', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.auth?.uid || !req.auth.emailVerified) {
      res.status(401).json({ error: 'Please sign in with a verified account.' });
      return;
    }
    try {
      const { db } = getAdminServices();
      const profile = await db.collection('users').doc(req.auth.uid).get();
      if (!profile.exists) {
        res.status(403).json({ error: 'Complete your student profile to view study materials.' });
        return;
      }
      const student = profile.data()!;
      const grade = Number(student.gradeLevel || 12);
      const stream = student.stream === 'social' ? 'social' : 'natural';
      const snap = await db.collection('resources').where('verified', '==', true).limit(200).get();
      const materials = snap.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((item) => {
          const data = item as Record<string, unknown>;
          return data.publicationStatus === 'published' &&
            data.gradeLevel === grade &&
            (data.stream === stream || data.stream === 'common');
        })
        .map((item) => ({ ...(item as Record<string, unknown>), storagePath: undefined }));
      res.json({ materials });
    } catch (error) {
      console.error('Student materials list failed:', error);
      res.status(503).json({ error: 'Study materials could not be loaded right now.' });
    }
  });

  app.get('/api/resources/:resourceId/download', verifyFirebaseToken, async (req: AuthenticatedRequest, res: Response) => {
    if (!req.auth?.uid || !req.auth.emailVerified) {
      res.status(401).json({ error: 'Please sign in with a verified account.' });
      return;
    }
    try {
      const { db } = getAdminServices();
      const [materialSnap, profileSnap] = await Promise.all([
        db.collection('resources').doc(req.params.resourceId).get(),
        db.collection('users').doc(req.auth.uid).get(),
      ]);
      if (!materialSnap.exists || !profileSnap.exists) {
        res.status(404).json({ error: 'Study material not found.' });
        return;
      }
      const material = materialSnap.data()!;
      const student = profileSnap.data()!;
      if (material.verified !== true || material.publicationStatus !== 'published' ||
        typeof material.storagePath !== 'string') {
        res.status(404).json({ error: 'This study material is not published.' });
        return;
      }
      if (student.gradeLevel !== material.gradeLevel ||
        (material.stream !== 'common' && student.stream !== material.stream)) {
        res.status(403).json({ error: 'This material is not assigned to your grade or stream.' });
        return;
      }
      if (!isR2Configured()) throw new Error('R2_NOT_CONFIGURED');
      const filename = `${String(material.titleEn || 'study-material').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}.pdf`;
      const url = createPrivateDownloadUrl(material.storagePath, filename, 600);
      res.json({ url, expiresInSeconds: 600 });
    } catch (error) {
      console.error('Study material download link failed:', error);
      res.status(503).json({ error: 'The download is temporarily unavailable. Check the R2 configuration.' });
    }
  });
}
