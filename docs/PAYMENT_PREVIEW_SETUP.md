# EduPrep manual payment setup (Preview)

EduPrep uses manual bank/Telebirr transfer with receipt upload and administrator review. No automatic payment gateway is configured.

## Render Preview

No SantimPay credentials or callback settings are required. Remove any obsolete environment variables if they were previously added:
- `SANTIMPAY_MERCHANT_ID`
- `SANTIMPAY_PRIVATE_KEY_PEM`
- `SANTIMPAY_CALLBACK_PUBLIC_KEY_PEM`

Keep the normal application and Firebase environment variables unchanged.

## Firebase rules

Publish the repository's `firestore.rules` and `storage.rules` to the Firebase project used by Preview. Student receipt uploads are private and limited by the Storage rules.

## Configure manual payments

1. Sign in using the verified administrator account.
2. Open Settings → Payment management.
3. Confirm the default prices: Monthly 100 ETB (30 days), 3 Months 250 ETB (90 days), and Yearly 800 ETB (365 days). The admin form is prefilled with these values; save to persist them in `paymentSettings/default`.
4. Enter the receiving account details (account holder name and at least one Telebirr or CBE account number). Account numbers are deliberately not hard-coded in source code.
5. Add clear payment instructions and save.
6. Students choose a plan, transfer money, enter their transaction ID and upload a JPG, PNG, WEBP or PDF receipt (maximum 5 MB).
7. The administrator opens the private receipt and verifies the transfer before approving or rejecting it. Premium is activated only after approval.

## Safety

- Never approve a payment based only on a screenshot; verify the transaction in the receiving account.
- Transaction IDs are checked for duplicates.
- The API verifies the uploaded receipt's Storage metadata, allowed MIME type and 5 MB size limit before accepting a submission.
- Plan IDs and payment methods are validated server-side; settings updates and their audit entry are written atomically.
- Receipt files are not publicly listed.
- No production deployment or live payment integration is part of this setup.
