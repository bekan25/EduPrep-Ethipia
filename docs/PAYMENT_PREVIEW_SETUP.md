# EduPrep payment setup (Preview only)

## Payment modes

EduPrep supports two separate paths:

1. **SantimPay sandbox checkout** — hosted TEST checkout; no real money moves. The server always calls `https://sandbox.santimpay.com/api/v1/gateway`; there is no live API URL in this implementation.
2. **Manual transfer + receipt** — students upload a private receipt and transaction reference. Premium activates only after an authorized admin checks the transfer and approves it.

Plan prices and the manual receiving account are intentionally blank until an administrator configures them in **Settings → Payment management**. No account number or plan price is assumed.

## Render Preview environment variables

Set these only on the EduPrep **Preview** service in Render:

- `APP_URL=https://eduprep-ethipia-preview.onrender.com`
- `SANTIMPAY_MERCHANT_ID` — merchant ID from SantimPay Developers → Overview.
- `SANTIMPAY_PRIVATE_KEY_PEM` — the private PEM downloaded from SantimPay Developers → Test → Add test key.
- `SANTIMPAY_CALLBACK_PUBLIC_KEY_PEM` — the public callback-signing key from SantimPay Developers → Test → Test callbacks.

Keep both PEM values in Render secret environment variables. If Render requires multiline values in one line, replace each newline with the two characters `\\n`; the server converts them back. Never commit or paste either private key into source control or chat.

The checkout UI appears only when all three SantimPay values and `APP_URL` are present. The callback requires the sandbox callback public key. Do not use live credentials here.

## SantimPay dashboard

1. Open https://merchant.santimpay.com/ and select Developers → Test.
2. Create a test key and keep the private PEM.
3. In Test callbacks, create or copy the sandbox callback public key.
4. Add `eduprep-ethipia-preview.onrender.com` to Test → Checkout return hosts.
5. Use only the Preview callback URL: `https://eduprep-ethipia-preview.onrender.com/api/payments/santimpay/callback`.

The test key and callback key are different. The callback checks the ES256 signature, sandbox issuer and merchant ID before it can update a subscription.

## Firebase rules

Before enabling receipt uploads, publish the repository's `storage.rules` in Firebase Storage → Rules. It permits a verified student to create a receipt only inside their own `payment-receipts/{uid}/` folder, with a 5 MB limit and supported image/PDF types. It does not permit public listing or overwrite.

Publish the updated `firestore.rules` in Firestore → Rules as well. Payment submissions and transaction-deduplication records are server-managed; students can only read their own payment history. The server uses the existing Firebase Admin service account to create and review payment records.

## Test flow

1. Admin opens Settings → Payment management and enters actual plan prices and the real manual receiving account.
2. Student opens Settings → Premium subscription.
3. Test the SantimPay checkout using the sandbox's documented test phone numbers. Sandbox checkout redirects are not proof of payment.
4. Confirm that the signed callback is accepted and the payment record changes to approved only on `COMPLETED`.
5. Test a failed/cancelled sandbox payment and confirm no Premium entitlement is granted.
6. Test manual receipt upload, duplicate transaction ID rejection, admin approval and rejection.
7. Check Render Preview logs and SantimPay Developers → Test → Event log.

A Premium entitlement is stored on the user's Firestore profile after a verified approval. Existing feature-level Premium gating is a separate product decision and must be connected to this entitlement before advertising any feature as Premium-only.

**Production is deliberately not configured or enabled by this branch.**
