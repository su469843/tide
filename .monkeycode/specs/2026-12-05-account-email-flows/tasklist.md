# Account Email Flows Implementation Tasks

Updated: 2026-12-05

## Implementation

- [x] Add email verification status and purpose-scoped hashed token persistence with migration defaults for existing accounts.
- [x] Add admin switches and SMTP prerequisite validation; expose public flow availability.
- [x] Implement verification request/confirmation and conditional login enforcement.
- [x] Implement password recovery request/confirmation and session revocation.
- [x] Add React screens for verification and password recovery, including registration feedback and resend.
- [x] Extend official mail templates for password-reset links.
- [x] Add API and token lifecycle regression tests.
- [x] Update release notes.
- [ ] Update project wiki.

## Verification and Delivery

- [x] Run frontend TypeScript and production build before Go checks.
- [x] Run gofmt, `go test -count=1 ./...`, `go vet ./...`, official-tag tests/build, and production binary build.
- [x] Commit, push, back up production binary/database, deploy, and smoke-test the flows.
- [x] Mark only verified acceptance tasks complete and record deployment results.

## Delivery Result

- Commit `814634a` pushed to `main`.
- Production backup `/opt/tide/backups/20261205-155643` (binary + database).
- Deployed `0.9.11`; `/api/site` reports `version=0.9.11`, `emailAuth` switches off.
- Smoke: verification/reset request return 200 acceptance, invalid confirm returns 400 error, homepage 200.
