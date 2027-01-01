import { Router, type Response } from 'express';
import crypto from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyFirebaseToken, type AuthenticatedRequest } from './authMiddleware.ts';
import { getFirebaseAdminFirestore, getFirebaseAdminStorageBucket } from './firebaseAdmin.ts';

const router = Router();
const db = getFirebaseAdminFirestore();
const ADMIN_EMAIL = 'derejesolomon363@gmail.com';

async function requireAdmin(req: AuthenticatedRequest, res: Response): Promise<boolean> {
  const uid = req.auth?.uid;
  if (!uid) { res.status(401).json({ error: 'Authentication required.' }); return false; }
  if (!req.auth?.emailVerified) { res.status(403).json({ error: 'Verified administrator account required.' }); return false; }
  if (req.auth?.email?.toLowerCase() === ADMIN_EMAIL) return true;
  const admin = await db.collection('admins').doc(uid).get();
  if (admin.exists) return true;
  res.status(403).json({ error: 'Administrator access required.' });
  return false;
}

const DEFAULT_SETTINGS = {
  enabled: true,
  currency: 'ETB',
  plans: [
    { id: 'monthly', name: 'Monthly Premium', amount: 100, durationDays: 30 },
    { id: 'quarterly', name: '3 Months Premium', amount: 250, durationDays: 90 },
    { id: 'yearly', name: 'Yearly Premium', amount: 800, durationDays: 365 },
  ],
  paymentMethods: [],
  updatedAt: null,
};

router.get('/config', verifyFirebaseToken, async (_req, res) => {
  try {
    const snap = await db.collection('paymentSettings').doc('default').get();
    res.json({ settings: snap.exists ? snap.data() : DEFAULT_SETTINGS });
  } catch {
    res.status(503).json({ error: 'Payment settings are temporarily unavailable.' });
  }
});

router.get('/mine', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  try {
    const snap = await db.collection('paymentSubmissions').where('userId', '==', req.auth!.uid).limit(20).get();
    res.json({ payments: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch {
    res.status(503).json({ error: 'Could not load your payment history.' });
  }
});

router.post('/submit', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  const uid = req.auth!.uid;
  if (!req.auth!.emailVerified) { res.status(403).json({ error: 'Verify your email before submitting payment.' }); return; }
  if (!checkRateLimit(uid)) { res.status(429).json({ error: 'Too many submissions. Try again later.' }); return; }
  const { planId, methodId, transactionId, receiptPath } = req.body ?? {};
  if (typeof planId !== 'string' || typeof methodId !== 'string' ||
      typeof transactionId !== 'string' || transactionId.trim().length < 4 ||
      transactionId.trim().length > 100 || typeof receiptPath !== 'string' ||
      !/^payment-receipts\/[A-Za-z0-9_-]{1,128}\/[A-Za-z0-9_-]{1,120}\.(jpg|jpeg|png|webp|pdf)$/i.test(receiptPath) ||
      !receiptPath.startsWith(`payment-receipts/${uid}/`)) {
    res.status(400).json({ error: 'Please provide a valid plan, payment method, transaction ID and receipt.' }); return;
  }
  try {
    const settingsSnap = await db.collection('paymentSettings').doc('default').get();
    const settings = settingsSnap.exists ? settingsSnap.data()! : DEFAULT_SETTINGS;
    if (settings.enabled === false) { res.status(503).json({ error: 'Payments are temporarily paused.' }); return; }
    const plan = (settings.plans ?? []).find((p: any) => p.id === planId);
    const method = (settings.paymentMethods ?? []).find((m: any) => m.id === methodId && m.enabled !== false);
    if (!plan || !method || !Number.isFinite(plan.amount) || plan.amount <= 0 ||
        !Number.isInteger(plan.durationDays) || plan.durationDays < 1 || plan.durationDays > 730) {
      res.status(400).json({ error: 'Selected plan or payment method is unavailable.' }); return;
    }
    const normalized = transactionId.trim().toUpperCase().replace(/\s+/g, '');
    const receiptFile = getFirebaseAdminStorageBucket().file(receiptPath);
    const [receiptExists] = await receiptFile.exists();
    if (!receiptExists) { res.status(400).json({ error: 'Receipt upload was not found. Please upload it again.' }); return; }
    const [metadata] = await receiptFile.getMetadata();
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(String(metadata.contentType || '').toLowerCase()) ||
        !Number.isFinite(Number(metadata.size)) || Number(metadata.size) <= 0 || Number(metadata.size) > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Receipt must be a valid JPG, PNG, WEBP or PDF file no larger than 5 MB.' }); return;
    }
    const transactionKey = crypto.createHash('sha256').update(normalized).digest('hex');
    const transactionRef = db.collection('paymentTransactions').doc(transactionKey);
    const paymentRef = db.collection('paymentSubmissions').doc();
    await db.runTransaction(async (tx) => {
      const existing = await tx.get(transactionRef);
      if (existing.exists) throw new Error('DUPLICATE_TRANSACTION');
      tx.create(transactionRef, { paymentId: paymentRef.id, userId: uid, normalizedTransactionId: normalized, createdAt: FieldValue.serverTimestamp() });
      tx.create(paymentRef, {
        provider: 'manual', userId: uid, email: req.auth!.email ?? '', planId: plan.id, planName: String(plan.name).slice(0, 80),
        amount: Number(plan.amount), currency: 'ETB', durationDays: Number(plan.durationDays),
        methodId: method.id, methodName: String(method.name).slice(0, 80),
        transactionId: transactionId.trim(), receiptPath, status: 'pending',
        createdAt: FieldValue.serverTimestamp(), reviewedAt: null, reviewedBy: null, reviewNote: '',
      });
    });
    res.status(201).json({ paymentId: paymentRef.id, status: 'pending' });
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_TRANSACTION') {
      res.status(409).json({ error: 'This transaction ID has already been submitted.' }); return;
    }
    console.error('Payment submission failed:', error);
    res.status(503).json({ error: 'Could not submit payment. Please retry.' });
  }
});



router.get('/admin/submissions', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : 'pending';
    const snap = await db.collection('paymentSubmissions').where('status', '==', status).limit(100).get();
    res.json({ payments: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
  } catch {
    res.status(503).json({ error: 'Could not load payment submissions.' });
  }
});

router.put('/admin/config', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const body = req.body ?? {};
  if (typeof body.enabled !== 'boolean' || !Array.isArray(body.plans) || body.plans.length > 5 ||
      !Array.isArray(body.paymentMethods) || body.paymentMethods.length > 5) {
    res.status(400).json({ error: 'Invalid payment settings.' }); return;
  }
  const plans = body.plans.filter((p: any) => p && typeof p.id === 'string' && /^[a-z0-9_-]{2,32}$/.test(p.id) &&
    typeof p.name === 'string' && p.name.trim().length >= 2 && p.name.length <= 80 && Number.isFinite(p.amount) &&
    p.amount > 0 && p.amount <= 100000 && Number.isInteger(p.durationDays) &&
    p.durationDays >= 1 && p.durationDays <= 730);
  const paymentMethods = body.paymentMethods.filter((m: any) => m && /^[a-z0-9_-]{2,32}$/.test(m.id) &&
    typeof m.name === 'string' && m.name.trim().length >= 2 && m.name.length <= 80 && typeof m.accountName === 'string' &&
    m.accountName.trim().length >= 2 && m.accountName.length <= 100 && typeof m.accountNumber === 'string' &&
    m.accountNumber.trim().length >= 5 && m.accountNumber.length <= 80 && typeof m.instructions === 'string' &&
    m.instructions.length <= 500 && typeof m.enabled === 'boolean');
  const requiredPlanIds = ['monthly', 'quarterly', 'yearly'];
  if (plans.length !== body.plans.length || paymentMethods.length !== body.paymentMethods.length ||
      new Set(plans.map((p: any) => p.id)).size !== plans.length ||
      new Set(paymentMethods.map((m: any) => m.id)).size !== paymentMethods.length ||
      plans.length !== 3 || requiredPlanIds.some((id) => !plans.some((p: any) => p.id === id)) ||
      paymentMethods.length < 1 || paymentMethods.some((m: any) => !['telebirr', 'cbe'].includes(m.id))) {
    res.status(400).json({ error: 'One or more plan/payment method fields are invalid.' }); return;
  }
  try {
    await db.runTransaction(async (tx) => {
      const settingsRef = db.collection('paymentSettings').doc('default');
      const auditRef = db.collection('auditLogs').doc();
      tx.set(settingsRef, {
        enabled: body.enabled, currency: 'ETB', plans, paymentMethods,
        updatedAt: FieldValue.serverTimestamp(), updatedBy: req.auth!.uid,
      });
      tx.create(auditRef, {
        actorUid: req.auth!.uid, actorRole: 'admin', action: 'PAYMENT_SETTINGS_UPDATED',
        targetType: 'paymentSettings', targetId: 'default',
        summary: `Updated Premium plans and ${paymentMethods.length} payment method(s).`,
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    res.json({ saved: true });
  } catch {
    res.status(503).json({ error: 'Could not save payment settings.' });
  }
});

router.post('/admin/submissions/:paymentId/review', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  const paymentId = String(req.params.paymentId);
  const action = req.body?.action;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(paymentId) || !['approve', 'reject'].includes(action) ||
      (action === 'reject' && note.length < 5)) {
    res.status(400).json({ error: 'Choose approve or provide a rejection note of at least 5 characters.' }); return;
  }
  try {
    await db.runTransaction(async (tx) => {
      const paymentRef = db.collection('paymentSubmissions').doc(paymentId);
      const paymentSnap = await tx.get(paymentRef);
      if (!paymentSnap.exists) throw new Error('NOT_FOUND');
      const payment = paymentSnap.data()!;
      if (payment.status !== 'pending') throw new Error('ALREADY_REVIEWED');
      const userRef = action === 'approve' ? db.collection('users').doc(payment.userId) : null;
      const userSnap = userRef ? await tx.get(userRef) : null;
      if (action === 'approve') {
        if (!userSnap?.exists || !userRef) throw new Error('USER_NOT_FOUND');
        const previous = userSnap.data()?.subscription;
        const now = Date.now();
        const previousExpiry = previous?.status === 'active' && previous?.expiresAt?.toMillis?.() > now
          ? previous.expiresAt.toMillis() : now;
        const expiresAt = new Date(previousExpiry + payment.durationDays * 86400000);
        tx.update(userRef, {
          subscription: {
            status: 'active', planId: payment.planId, planName: payment.planName,
            startedAt: FieldValue.serverTimestamp(), expiresAt,
            paymentId, updatedAt: FieldValue.serverTimestamp(),
          },
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      tx.update(paymentRef, {
        status: action === 'approve' ? 'approved' : 'rejected',
        reviewedAt: FieldValue.serverTimestamp(), reviewedBy: req.auth!.uid, reviewNote: note,
      });
      const auditRef = db.collection('auditLogs').doc();
      tx.create(auditRef, {
        actorUid: req.auth!.uid, actorRole: 'admin',
        action: action === 'approve' ? 'PAYMENT_APPROVED' : 'PAYMENT_REJECTED',
        targetType: 'payment', targetId: paymentId,
        summary: `${action === 'approve' ? 'Approved' : 'Rejected'} ${payment.planName} payment for user ${payment.userId}. ${note}`.slice(0, 500),
        createdAt: FieldValue.serverTimestamp(),
      });
    });
    res.json({ reviewed: true, status: action === 'approve' ? 'approved' : 'rejected' });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'NOT_FOUND') { res.status(404).json({ error: 'Payment not found.' }); return; }
    if (message === 'ALREADY_REVIEWED') { res.status(409).json({ error: 'This payment has already been reviewed.' }); return; }
    if (message === 'USER_NOT_FOUND') { res.status(404).json({ error: 'Student account not found; payment was not approved.' }); return; }
    console.error('Payment review failed:', error);
    res.status(503).json({ error: 'Could not review payment.' });
  }
});

router.get('/admin/submissions/:paymentId/receipt', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  try {
    const snap = await db.collection('paymentSubmissions').doc(String(req.params.paymentId)).get();
    if (!snap.exists) { res.status(404).json({ error: 'Payment not found.' }); return; }
    const receiptPath = snap.data()!.receiptPath;
    if (typeof receiptPath !== 'string' || !receiptPath.startsWith('payment-receipts/')) {
      res.status(404).json({ error: 'Receipt not found.' }); return;
    }
    const [url] = await getFirebaseAdminStorageBucket().file(receiptPath).getSignedUrl({
      action: 'read', expires: Date.now() + 10 * 60 * 1000,
    });
    res.json({ url });
  } catch (error) {
    console.error('Receipt URL generation failed:', error);
    res.status(503).json({ error: 'Could not open receipt. Check Firebase Storage bucket configuration.' });
  }
});

const rateLimits = new Map<string, number>();
function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const until = rateLimits.get(uid) ?? 0;
  if (until > now) return false;
  rateLimits.set(uid, now + 30_000);
  return true;
}

export default router;
