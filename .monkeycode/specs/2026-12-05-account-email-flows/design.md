# Account Email Flows

Feature Name: account-email-flows  
Updated: 2026-12-05

## Description

Extend Tide's existing settings, SMTP delivery, and authentication APIs with optional verification for new registrations and password reset by email. Tokens are random, stored by SHA-256 digest, scoped to a purpose, expiring, and single-use. Existing users are migrated as verified. Direct-message email reminders remain reserved for the chat implementation batch.

## Architecture

- `settings.manage` controls two booleans in `settings`: `mail.require_verification` and `mail.password_reset`.
- Public authentication endpoints accept email requests without disclosing account existence.
- A shared `EmailToken` table stores only token digests, purpose, account, expiry, and consumption time.
- SMTP sends run asynchronously through the existing mailer and template hook.
- React routes provide request, verify, and reset screens. Verification and reset mutate state only through POST requests.

## Components and Interfaces

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/email/verification/request` | Resend verification email with a generic response |
| POST | `/api/auth/email/verification/confirm` | Consume a verification link token |
| POST | `/api/auth/password/reset/request` | Request a reset email with a generic response |
| POST | `/api/auth/password/reset/confirm` | Set a new password and revoke sessions |

Public site metadata reports whether registration verification and password recovery are enabled. Admin settings return and persist those values with the existing settings payload. Password reset tokens expire after one hour; verification tokens expire after 24 hours. New registrations under verification are pending; pre-existing records migrate to verified.

## Data Models

`User.EmailVerified` is a non-sensitive persisted boolean with a true database default, omitted from JSON. `EmailToken` contains `ID`, `UserID`, `Purpose`, unique `TokenHash`, `ExpiresAt`, optional `UsedAt`, and `CreatedAt`. A new token supersedes previous unused tokens for the same account and purpose.

## Correctness Properties

- Only the matching purpose, digest, unexpired, unused token can change account state.
- Token consumption and account mutation occur in one database transaction.
- Reset completion updates the password and revokes all sessions atomically.
- Verification enforcement applies only while the policy is enabled; legacy users retain access.
- Email-request responses do not reveal whether the address exists.

## Error Handling

- Invalid, expired, consumed, or unknown tokens return one generic invalid-link response.
- Invalid email format and invalid new passwords return field-appropriate client errors.
- SMTP failure does not roll back a registration or reveal delivery state to anonymous callers; resend remains available.
- Enabling an account mail policy without enabled SMTP configuration returns an administrator-facing validation error.

## Test Strategy

- Test token digest storage, expiry, purpose isolation, replay rejection, and atomic state updates.
- Test registration behavior with verification disabled/enabled and legacy-account login compatibility.
- Test uniform recovery responses, policy-off behavior, password validation, and session revocation.
- Test admin policy persistence and SMTP prerequisite validation.
- Run the frontend TypeScript/production build and the repository Go test, vet, official-tag, and binary build gates.
