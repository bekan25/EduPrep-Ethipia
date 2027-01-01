import { useEffect, useState } from 'react';
import { getStorage, ref, uploadBytes } from 'firebase/storage';
import { auth } from '../lib/firebase.ts';
import type { UserProfile } from '../shared/types.ts';

type Plan = { id: string; name: string; amount: number; durationDays: number };
type Method = { id: string; name: string; accountName: string; accountNumber: string; instructions: string; enabled: boolean };
type Settings = { enabled: boolean; currency: string; plans: Plan[]; paymentMethods: Method[] };
type Payment = {
  id: string; userId: string; email: string; provider?: string; planName: string; amount: number;
  currency: string; methodName: string; transactionId: string; receiptPath: string;
  status: 'initiating' | 'pending' | 'approved' | 'rejected' | 'initiation_failed'; santimpayStatus?: string; reviewNote?: string;
};

const EMPTY_SETTINGS: Settings = { enabled: true, currency: 'ETB', plans: [], paymentMethods: [] };

async function api(path: string, init: RequestInit = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in again.');
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(path, { ...init, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Request failed. Please retry.');
  return data;
}

export function PaymentCenterView({ profile }: { profile: UserProfile }) {
  const [settings, setSettings] = useState<Settings>(EMPTY_SETTINGS);
  const [santimpaySandboxEnabled, setSantimpaySandboxEnabled] = useState(false);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [planId, setPlanId] = useState('');
  const [methodId, setMethodId] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [monthly, setMonthly] = useState('');
  const [quarterly, setQuarterly] = useState('');
  const [yearly, setYearly] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [methodName, setMethodName] = useState('Bank Transfer');
  const [instructions, setInstructions] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [reviewNote, setReviewNote] = useState('');

  const isAdmin = profile.role === 'admin';
  const load = async () => {
    const config = await api('/api/payments/config');
    const next = (config.settings || EMPTY_SETTINGS) as Settings;
    setSantimpaySandboxEnabled(config.santimpaySandboxEnabled === true);
    setSettings(next);
    setEnabled(next.enabled !== false);
    setMonthly(String(next.plans.find(p => p.id === 'monthly')?.amount ?? ''));
    setQuarterly(String(next.plans.find(p => p.id === 'quarterly')?.amount ?? ''));
    setYearly(String(next.plans.find(p => p.id === 'yearly')?.amount ?? ''));
    const method = next.paymentMethods[0];
    if (method) {
      setAccountName(method.accountName); setAccountNumber(method.accountNumber);
      setMethodName(method.name); setInstructions(method.instructions);
    }
    if (isAdmin) {
      const result = await api('/api/payments/admin/submissions?status=pending');
      setPayments(result.payments || []);
    } else {
      const result = await api('/api/payments/mine');
      setPayments(result.payments || []);
    }
  };

  useEffect(() => { void load().catch(e => setError(e.message)); }, [profile.uid, isAdmin]);

  const submitPayment = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      if (!receipt || !planId || !methodId || transactionId.trim().length < 4) {
        throw new Error('Plan, payment method, transaction ID and receipt are required.');
      }
      if (receipt.size > 5 * 1024 * 1024) throw new Error('Receipt must be 5 MB or smaller.');
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      if (!allowed.includes(receipt.type)) throw new Error('Upload JPG, PNG, WEBP or PDF only.');
      const extension = receipt.type === 'application/pdf' ? 'pdf' : receipt.type.split('/')[1];
      const path = `payment-receipts/${profile.uid}/${crypto.randomUUID()}.${extension}`;
      const storageRef = ref(getStorage(), path);
      await uploadBytes(storageRef, receipt, { contentType: receipt.type });
      await api('/api/payments/submit', {
        method: 'POST',
        body: JSON.stringify({ planId, methodId, transactionId: transactionId.trim(), receiptPath: path }),
      });
      setNotice('Payment submitted. Premium will activate only after admin verification.');
      setTransactionId(''); setReceipt(null); setPlanId('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Payment submission failed.'); }
    finally { setBusy(false); }
  };

  const startSantimPayCheckout = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      if (!planId) throw new Error('Choose a Premium plan first.');
      const result = await api('/api/payments/santimpay/checkout', {
        method: 'POST', body: JSON.stringify({ planId }),
      });
      if (typeof result.url !== 'string' || !result.url.startsWith('https://')) {
        throw new Error('SantimPay did not return a valid secure checkout link.');
      }
      window.location.assign(result.url);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start SantimPay sandbox checkout.'); setBusy(false); }
  };

  const saveSettings = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const plans: Plan[] = [
        { id: 'monthly', name: 'Monthly Premium', amount: Number(monthly), durationDays: 30 },
        { id: 'quarterly', name: '3 Months Premium', amount: Number(quarterly), durationDays: 90 },
        { id: 'yearly', name: 'Yearly Premium', amount: Number(yearly), durationDays: 365 },
      ].filter(p => Number.isFinite(p.amount) && p.amount > 0);
      if (!plans.length) throw new Error('Enter at least one valid plan price.');
      const paymentMethods: Method[] = accountName.trim() && accountNumber.trim() ? [{
        id: 'bank-transfer', name: methodName.trim() || 'Bank Transfer',
        accountName: accountName.trim(), accountNumber: accountNumber.trim(),
        instructions: instructions.trim(), enabled: true,
      }] : [];
      if (!paymentMethods.length) throw new Error('Enter the receiving account name and number.');
      await api('/api/payments/admin/config', {
        method: 'PUT', body: JSON.stringify({ enabled, plans, paymentMethods }),
      });
      setNotice('Payment instructions and plan prices saved.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save settings.'); }
    finally { setBusy(false); }
  };

  const review = async (payment: Payment, action: 'approve' | 'reject') => {
    setBusy(true); setError(''); setNotice('');
    try {
      await api(`/api/payments/admin/submissions/${payment.id}/review`, {
        method: 'POST', body: JSON.stringify({ action, note: reviewNote }),
      });
      setNotice(action === 'approve' ? 'Payment approved; Premium activated.' : 'Payment rejected.');
      setReviewNote('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Review failed.'); }
    finally { setBusy(false); }
  };

  const refreshSantimPayStatus = async (payment: Payment) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await api(`/api/payments/santimpay/status/${payment.id}`, { method: 'POST', body: JSON.stringify({}) });
      setNotice(`SantimPay status: ${result.providerStatus || result.status || 'pending'}`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not refresh payment status.'); }
    finally { setBusy(false); }
  };

  const openReceipt = async (payment: Payment) => {
    try {
      const result = await api(`/api/payments/admin/submissions/${payment.id}/receipt`);
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open receipt.'); }
  };

  return (
    <section className="mt-8 space-y-5" aria-labelledby="payment-center-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">EduPrep Premium</p>
          <h2 id="payment-center-title" className="text-xl font-bold text-[var(--text-primary)]">
            {isAdmin ? 'Payment management' : 'Premium subscription'}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {isAdmin ? 'Set your payment instructions and verify student receipts.' : 'Pay using the account shown below, then submit your receipt for review.'}
          </p>
        </div>
        <span className="rounded-full bg-[var(--bg-surface-muted)] px-3 py-1 text-xs font-semibold">
          {isAdmin ? 'Admin' : profile.subscription?.status === 'active' ? 'Premium active' : 'Manual verification'}
        </span>
      </div>

      {notice && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700">{notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700">{error}</p>}

      {isAdmin ? (
        <div className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
            Accept new payment submissions
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm">Monthly price (ETB)<input type="number" min="1" value={monthly} onChange={e => setMonthly(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2" /></label>
            <label className="text-sm">3-month price (ETB)<input type="number" min="1" value={quarterly} onChange={e => setQuarterly(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2" /></label>
            <label className="text-sm">Yearly price (ETB)<input type="number" min="1" value={yearly} onChange={e => setYearly(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2" /></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Payment method name<input value={methodName} onChange={e => setMethodName(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2" /></label>
            <label className="text-sm">Account holder name<input value={accountName} onChange={e => setAccountName(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2" /></label>
            <label className="text-sm sm:col-span-2">Account / phone number<input value={accountNumber} onChange={e => setAccountNumber(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2" /></label>
            <label className="text-sm sm:col-span-2">Payment instructions<textarea value={instructions} onChange={e => setInstructions(e.target.value)} rows={3} className="neu-input mt-1 w-full rounded-lg p-2" placeholder="Explain how students should pay." /></label>
          </div>
          <button type="button" disabled={busy} onClick={() => void saveSettings()} className="btn-neu-primary min-h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Save payment settings'}</button>
          <div className="border-t border-[var(--border-subtle)] pt-4">
            <h3 className="font-semibold">Pending receipt reviews ({payments.length})</h3>
            {payments.length === 0 ? <p className="mt-2 text-sm text-[var(--text-muted)]">No pending payments.</p> : payments.map(p => (
              <article key={p.id} className="mt-3 space-y-2 rounded-xl border border-[var(--border-subtle)] p-4">
                <div className="flex flex-wrap justify-between gap-2"><strong>{p.planName} · {p.amount} {p.currency}</strong><span className="text-xs">{p.email}</span></div>
                <p className="text-sm">Method: {p.methodName} · Transaction ID: <strong>{p.transactionId}</strong></p>
                <button type="button" onClick={() => void openReceipt(p)} className="text-sm font-semibold text-emerald-700 underline">Open private receipt</button>
                <textarea value={reviewNote} onChange={e => setReviewNote(e.target.value)} rows={2} placeholder="Optional approval note; required for rejection." className="neu-input w-full rounded-lg p-2 text-sm" />
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => void review(p, 'approve')} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve</button>
                  <button type="button" disabled={busy || reviewNote.trim().length < 5} onClick={() => void review(p, 'reject')} className="rounded-lg border border-rose-500/40 px-4 py-2 text-sm font-semibold text-rose-700 disabled:opacity-50">Reject</button>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {profile.subscription?.status === 'active' && <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700">Your Premium subscription is active. Expiry: {profile.subscription.expiresAt?.toDate?.().toLocaleDateString?.() ?? 'See account details'}.</p>}
          {!settings.enabled && <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700">Payment submissions are temporarily paused.</p>}
          {settings.paymentMethods.map(method => (
            <div key={method.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h3 className="font-semibold">{method.name}</h3>
              <p className="mt-2 text-sm">Account name: <strong>{method.accountName}</strong></p>
              <p className="text-sm">Account number: <strong>{method.accountNumber}</strong></p>
              {method.instructions && <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{method.instructions}</p>}
            </div>
          ))}
          {settings.paymentMethods.length === 0 && <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700">Admin has not configured a payment account yet. Please check again later.</p>}
          {settings.plans.length > 0 && (settings.paymentMethods.length > 0 || santimpaySandboxEnabled) && settings.enabled && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <label className="block text-sm font-medium">Choose a plan<select value={planId} onChange={e => setPlanId(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2"><option value="">Select plan</option>{settings.plans.map(p => <option key={p.id} value={p.id}>{p.name} — {p.amount} ETB</option>)}</select></label>
              {settings.paymentMethods.filter(m => m.enabled).length > 0 && <>
                <label className="block text-sm font-medium">Manual payment method<select value={methodId} onChange={e => setMethodId(e.target.value)} className="neu-input mt-1 w-full rounded-lg p-2"><option value="">Select method</option>{settings.paymentMethods.filter(m => m.enabled).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
                <label className="block text-sm font-medium">Transaction ID<input value={transactionId} onChange={e => setTransactionId(e.target.value)} maxLength={100} className="neu-input mt-1 w-full rounded-lg p-2" placeholder="Enter the transaction reference" /></label>
                <label className="block text-sm font-medium">Upload receipt (JPG, PNG, WEBP or PDF; max 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setReceipt(e.target.files?.[0] ?? null)} className="mt-2 block w-full text-sm" /></label>
                <button type="button" disabled={busy} onClick={() => void submitPayment()} className="btn-neu-primary min-h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-50">{busy ? 'Submitting…' : 'Submit manual payment receipt'}</button>
                <p className="text-xs text-[var(--text-muted)]">Manual receipt does not activate Premium automatically. Admin checks the transaction first.</p>
              </>}
              {santimpaySandboxEnabled && <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4">
                <div className="font-semibold text-sm">SantimPay TEST checkout</div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">Sandbox only. No real money will be charged.</p>
                <button type="button" disabled={busy || !planId} onClick={() => void startSantimPayCheckout()} className="mt-3 min-h-11 rounded-xl bg-sky-600 px-5 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Connecting…' : 'Continue to SantimPay TEST'}</button>
              </div>}
            </div>
          )}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h3 className="font-semibold">Your payment history</h3>
            {payments.length === 0 ? <p className="mt-2 text-sm text-[var(--text-muted)]">No payments submitted yet.</p> : payments.map(p => <div key={p.id} className="mt-3 flex flex-wrap justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-sm"><span>{p.planName} · {p.amount} ETB · {p.provider === 'santimpay' ? 'SantimPay TEST' : p.methodName}</span><strong className={p.status === 'approved' ? 'text-emerald-600' : p.status === 'rejected' ? 'text-rose-600' : 'text-amber-600'}>{p.status === 'pending' && p.santimpayStatus ? p.santimpayStatus : p.status}</strong>{p.provider === 'santimpay' && ['pending','initiating'].includes(p.status) && <button type="button" disabled={busy} onClick={() => void refreshSantimPayStatus(p)} className="text-xs font-semibold text-sky-700 underline disabled:opacity-50">Refresh SantimPay status</button>}{p.reviewNote && <p className="w-full text-xs text-[var(--text-muted)]">{p.reviewNote}</p>}</div>)}
          </div>
        </div>
      )}
    </section>
  );
}
