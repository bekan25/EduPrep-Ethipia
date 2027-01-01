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
3. Set the monthly, quarterly and yearly plan prices.
4. Enter the receiving bank/Telebirr account name and number.
5. Add clear payment instructions and save.
6. Students choose a plan, transfer money, enter their transaction ID and upload a JPG, PNG, WEBP or PDF receipt (maximum 5 MB).
7. The administrator opens the private receipt and verifies the transfer before approving or rejecting it. Premium is activated only after approval.

## Safety

- Never approve a payment based only on a screenshot; verify the transaction in the receiving account.
- Transaction IDs are checked for duplicates.
- Receipt files are not publicly listed.
- No production deployment or live payment integration is part of this setup.
