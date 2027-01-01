import { Router, type Response } from 'express';
import crypto, { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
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
  plans: [],
  paymentMethods: [],
  updatedAt: null,
};

router.get('/config', verifyFirebaseToken, async (_req, res) => {
  try {
    const snap = await db.collection('paymentSettings').doc('default').get();
    res.json({ settings: snap.exists ? snap.data() : DEFAULT_SETTINGS, santimpaySandboxEnabled: Boolean(process.env.SANTIMPAY_MERCHANT_ID && process.env.SANTIMPAY_PRIVATE_KEY_PEM && process.env.SANTIMPAY_CALLBACK_PUBLIC_KEY_PEM && process.env.APP_URL) });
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
      !receiptPath.startsWith(`payment-receipts/${uid}/`) || receiptPath.length > 500) {
    res.status(400).json({ error: 'Please provide a valid plan, payment method, transaction ID and receipt.' }); return;
  }
  try {
    const settingsSnap = await db.collection('paymentSettings').doc('default').get();
    const settings = settingsSnap.exists ? settingsSnap.data()! : DEFAULT_SETTINGS;
    if (settings.enabled === false) { res.status(503).json({ error: 'Payments are temporarily paused.' }); return; }
    const plan = (settings.plans ?? []).find((p: any) => p.id === planId);
    const method = (settings.paymentMethods ?? []).find((m: any) => m.id === methodId && m.enabled !== false);
    if (!plan || !method) { res.status(400).json({ error: 'Selected plan or payment method is unavailable.' }); return; }
    const normalized = transactionId.trim().toUpperCase().replace(/\s+/g, '');
    const [receiptExists] = await getFirebaseAdminStorageBucket().file(receiptPath).exists();
    if (!receiptExists) { res.status(400).json({ error: 'Receipt upload was not found. Please upload it again.' }); return; }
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


function signedToken(claims: Record<string, unknown>): string {
  const pem = process.env.SANTIMPAY_PRIVATE_KEY_PEM?.replace(/\\n/g, '\n');
  if (!pem) throw new Error('SANTIMPAY_PRIVATE_KEY_PEM is not configured.');
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${part({ alg: 'ES256', typ: 'JWT' })}.${part(claims)}`;
  const signature = sign('sha256', Buffer.from(unsigned), {
    key: createPrivateKey(pem), dsaEncoding: 'ieee-p1363',
  });
  return `${unsigned}.${signature.toString('base64url')}`;
}

function sandboxConfig() {
  const merchantId = process.env.SANTIMPAY_MERCHANT_ID?.trim();
  const appUrl = process.env.APP_URL?.trim().replace(/\/$/, '');
  const callbackPem = process.env.SANTIMPAY_CALLBACK_PUBLIC_KEY_PEM?.replace(/\\n/g, '\n');
  if (!merchantId || !appUrl || !callbackPem || !process.env.SANTIMPAY_PRIVATE_KEY_PEM) {
    throw new Error('SantimPay sandbox secrets or APP_URL are not configured.');
  }
  if (!appUrl.startsWith('https://')) throw new Error('APP_URL must use HTTPS for SantimPay callbacks.');
  return { merchantId, appUrl, callbackPem };
}

// Hybrid option A: SantimPay checkout in sandbox only. No live URL exists in this route.
router.post('/santimpay/checkout', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  const uid = req.auth!.uid;
  if (!req.auth!.emailVerified) { res.status(403).json({ error: 'Verify your email before paying.' }); return; }
  if (!checkRateLimit(`santimpay:${uid}`)) { res.status(429).json({ error: 'Please wait before starting another checkout.' }); return; }
  try {
    const { merchantId, appUrl } = sandboxConfig();
    const settingsSnap = await db.collection('paymentSettings').doc('default').get();
    const settings = settingsSnap.exists ? settingsSnap.data()! : DEFAULT_SETTINGS;
    const plan = (settings.plans ?? []).find((p: any) => p.id === req.body?.planId);
    if (settings.enabled === false || !plan || Number(plan.amount) < 5) {
      res.status(400).json({ error: 'Selected plan is unavailable for SantimPay checkout (minimum 5 ETB).' }); return;
    }
    const paymentRef = db.collection('paymentSubmissions').doc();
    const reason = `EduPrep ${String(plan.name).slice(0, 60)}`;
    const amount = Number(plan.amount).toFixed(2);
    const body: Record<string, unknown> = {
      id: paymentRef.id, amount, reason, merchantId,
      successRedirectUrl: `${appUrl}/?payment=santimpay-return`,
      failureRedirectUrl: `${appUrl}/?payment=santimpay-failed`,
      cancelRedirectUrl: `${appUrl}/?payment=santimpay-cancelled`,
      notifyUrl: `${appUrl}/api/payments/santimpay/callback`,
      currency: 'ETB',
    };
    body.signedToken = signedToken({
      amount, paymentReason: reason, merchantId,
      generated: Math.floor(Date.now() / 1000),
    });
    await paymentRef.create({
      provider: 'santimpay', userId: uid, email: req.auth!.email ?? '',
      planId: plan.id, planName: String(plan.name).slice(0, 80),
      amount: Number(plan.amount), currency: 'ETB', durationDays: Number(plan.durationDays),
      status: 'initiating', createdAt: FieldValue.serverTimestamp(),
      santimpayId: paymentRef.id, reviewedAt: null, reviewedBy: null,
    });
    const response = await fetch('https://sandbox.santimpay.com/api/v1/gateway/initiate-payment', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(30_000),
    });
    const answer = await response.json() as { url?: string; reason?: string; Reason?: string; message?: string };
    if (!response.ok || typeof answer.url !== 'string' || !answer.url.startsWith('https://')) {
      await paymentRef.update({ status: 'initiation_failed', failureReason: String(answer.reason ?? answer.Reason ?? answer.message ?? 'SantimPay request failed').slice(0, 200) });
      res.status(502).json({ error: answer.reason ?? answer.Reason ?? answer.message ?? 'SantimPay sandbox could not start checkout.' }); return;
    }
    await paymentRef.update({ status: 'pending', checkoutUrlCreatedAt: FieldValue.serverTimestamp() });
    res.status(201).json({ paymentId: paymentRef.id, url: answer.url, environment: 'sandbox' });
  } catch (error) {
    console.error('SantimPay sandbox checkout error:', error);
    res.status(503).json({ error: error instanceof Error ? error.message : 'SantimPay sandbox is unavailable.' });
  }
});

async function applySandboxTransaction(txn: Record<string, any>): Promise<void> {
  const paymentRef = db.collection('paymentSubmissions').doc(txn.thirdPartyId);
  const callbackKey = crypto.createHash('sha256').update(`${txn.txnId}:${txn.Status}`).digest('hex');
  const callbackRef = db.collection('santimpayCallbacks').doc(callbackKey);
  await db.runTransaction(async (tx) => {
    const [paymentSnap, callbackSnap] = await Promise.all([tx.get(paymentRef), tx.get(callbackRef)]);
    if (callbackSnap.exists) return;
    if (!paymentSnap.exists) throw new Error('PAYMENT_NOT_FOUND');
    const payment = paymentSnap.data()!;
    if (payment.provider !== 'santimpay' || payment.santimpayId !== txn.thirdPartyId ||
        payment.currency !== txn.currency || Math.abs(Number(payment.amount) - Number(txn.adjustedAmount ?? txn.totalAmount)) > 0.01) {
      throw new Error('PAYMENT_MISMATCH');
    }
    const finalStatuses = ['COMPLETED', 'FAILED', 'CANCELLED'];
    if (finalStatuses.includes(payment.santimpayStatus)) {
      tx.create(callbackRef, { paymentId: paymentRef.id, status: txn.Status, ignored: true, receivedAt: FieldValue.serverTimestamp() });
      return;
    }
    const userRef = txn.Status === 'COMPLETED' ? db.collection('users').doc(payment.userId) : null;
    const userSnap = userRef ? await tx.get(userRef) : null;
    tx.create(callbackRef, { paymentId: paymentRef.id, status: txn.Status, receivedAt: FieldValue.serverTimestamp() });
    const final = finalStatuses.includes(txn.Status);
    tx.update(paymentRef, {
      status: txn.Status === 'COMPLETED' ? 'approved' : txn.Status === 'FAILED' || txn.Status === 'CANCELLED' ? 'rejected' : 'pending',
      santimpayStatus: txn.Status, santimpayTxnId: txn.txnId,
      santimpayMessage: String(txn.message ?? '').slice(0, 200),
      reviewedAt: final ? FieldValue.serverTimestamp() : null,
    });
    if (txn.Status === 'COMPLETED') {
      if (!userRef || !userSnap?.exists) throw new Error('USER_NOT_FOUND');
      const previous = userSnap.data()?.subscription;
      const now = Date.now();
      const previousExpiry = previous?.status === 'active' && previous?.expiresAt?.toMillis?.() > now
        ? previous.expiresAt.toMillis() : now;
      tx.update(userRef, {
        subscription: {
          status: 'active', planId: payment.planId, planName: payment.planName,
          startedAt: FieldValue.serverTimestamp(),
          expiresAt: new Date(previousExpiry + Number(payment.durationDays) * 86400000),
          paymentId: paymentRef.id, provider: 'santimpay', updatedAt: FieldValue.serverTimestamp(),
        },
        updatedAt: FieldValue.serverTimestamp(),
      });
      const auditRef = db.collection('auditLogs').doc();
      tx.create(auditRef, {
        actorUid: 'santimpay-sandbox', actorRole: 'admin', action: 'SANTIMPAY_SANDBOX_PAYMENT_COMPLETED',
        targetType: 'payment', targetId: paymentRef.id,
        summary: `Sandbox payment completed for user ${payment.userId}.`,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
  });
}

// Public callback: a signed ES256 token is mandatory; browser redirects never grant Premium.
router.post('/santimpay/callback', async (req, res) => {
  let txn: Record<string, any>;
  try {
    const { merchantId, callbackPem } = sandboxConfig();
    const signed = String(req.get('Signed-Token') ?? '');
    const parts = signed.split('.');
    if (parts.length !== 3) throw new Error('Missing callback token.');
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (header.alg !== 'ES256') throw new Error('Invalid callback algorithm.');
    const valid = verify('sha256', Buffer.from(`${parts[0]}.${parts[1]}`), {
      key: createPublicKey(callbackPem), dsaEncoding: 'ieee-p1363',
    }, Buffer.from(parts[2], 'base64url'));
    if (!valid) throw new Error('Invalid callback signature.');
    txn = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (txn.iss !== 'sandbox.santimpay.com' || txn.merId !== merchantId ||
        txn.transactionType !== '' || typeof txn.thirdPartyId !== 'string' ||
        typeof txn.txnId !== 'string' || typeof txn.Status !== 'string') {
      throw new Error('Callback claims do not match this sandbox merchant.');
    }
  } catch {
    res.sendStatus(401); return;
  }

  try {
    await applySandboxTransaction(txn);
    res.sendStatus(200);
  } catch (error) {
    console.error('SantimPay callback processing failed:', error);
    res.sendStatus(400);
  }
});

// Owner-triggered status reconciliation covers callbacks that were lost while Preview was unavailable.
router.post('/santimpay/status/:paymentId', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { merchantId } = sandboxConfig();
    const paymentId = String(req.params.paymentId);
    const paymentSnap = await db.collection('paymentSubmissions').doc(paymentId).get();
    if (!paymentSnap.exists || paymentSnap.data()?.userId !== req.auth!.uid) {
      res.status(404).json({ error: 'Payment not found.' }); return;
    }
    const payment = paymentSnap.data()!;
    if (payment.provider !== 'santimpay') { res.status(400).json({ error: 'This is not a SantimPay payment.' }); return; }
    if (['approved', 'rejected'].includes(payment.status)) {
      res.json({ status: payment.status, providerStatus: payment.santimpayStatus ?? null }); return;
    }
    const now = Math.floor(Date.now() / 1000);
    const response = await fetch('https://sandbox.santimpay.com/api/v1/gateway/fetch-transaction-status', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: payment.santimpayId, merchantId, fullParams: true,
        signedToken: signedToken({ id: payment.santimpayId, merId: merchantId, exp: now + 300 }),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const answer = await response.json() as { data?: Record<string, any>; reason?: string; Reason?: string };
    if (!response.ok || !answer.data) {
      res.status(502).json({ error: answer.reason ?? answer.Reason ?? 'Could not verify payment status with SantimPay sandbox.' }); return;
    }
    const txn = answer.data;
    if (txn.thirdPartyId !== payment.santimpayId || txn.merId !== merchantId) {
      res.status(502).json({ error: 'SantimPay status did not match this payment.' }); return;
    }
    await applySandboxTransaction(txn);
    const refreshed = await paymentSnap.ref.get();
    res.json({ status: refreshed.data()?.status, providerStatus: refreshed.data()?.santimpayStatus ?? null });
  } catch (error) {
    console.error('SantimPay status reconciliation failed:', error);
    res.status(503).json({ error: 'Could not refresh payment status.' });
  }
});

router.get('/admin/submissions', verifyFirebaseToken, async (req: AuthenticatedRequest, res) => {
  if (!(await requireAdmin(req, res))) return;
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : 'pending';
    const snap = await db.collection('paymentSubmissions').where('status', '==', status).limit(100).get();
    res.json({ payments: snap.docs.filter(d => (d.data().provider ?? 'manual') === 'manual').map((d) => ({ id: d.id, ...d.data() })) });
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
  const plans = body.plans.filter((p: any) => p && /^[a-z0-9_-]{2,32}$/.test(p.id) &&
    typeof p.name === 'string' && p.name.length <= 80 && Number.isFinite(p.amount) &&
    p.amount > 0 && p.amount <= 100000 && Number.isInteger(p.durationDays) &&
    p.durationDays >= 1 && p.durationDays <= 730);
  const paymentMethods = body.paymentMethods.filter((m: any) => m && /^[a-z0-9_-]{2,32}$/.test(m.id) &&
    typeof m.name === 'string' && m.name.length <= 80 && typeof m.accountName === 'string' &&
    m.accountName.length <= 100 && typeof m.accountNumber === 'string' &&
    m.accountNumber.length <= 80 && typeof m.instructions === 'string' &&
    m.instructions.length <= 500 && typeof m.enabled === 'boolean');
  if (plans.length !== body.plans.length || paymentMethods.length !== body.paymentMethods.length) {
    res.status(400).json({ error: 'One or more plan/payment method fields are invalid.' }); return;
  }
  try {
    await db.collection('paymentSettings').doc('default').set({
      enabled: body.enabled, currency: 'ETB', plans, paymentMethods,
      updatedAt: FieldValue.serverTimestamp(), updatedBy: req.auth!.uid,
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
      if (payment.provider === 'santimpay') throw new Error('AUTOMATIC_PAYMENT');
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
    if (message === 'AUTOMATIC_PAYMENT') { res.status(409).json({ error: 'SantimPay transactions are verified automatically; manual override is disabled.' }); return; }
    if (message === 'ALREADY_REVIEWED') { res.status(409).json({ error: 'This payment has already been reviewed.' }); return; }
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
