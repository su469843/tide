# Requirements Document

## Introduction

Add opt-in email verification for new registrations and an email-based password recovery flow using the existing SMTP service. Existing accounts remain usable when verification is enabled. Private-message email reminders remain unavailable until the chat feature provides a message model and delivery hook.

## Glossary

- **Verification token**: A random, single-use credential tied to one account and an expiry time.
- **Reset token**: A random, single-use credential authorizing one password update.
- **Mail policy**: An administrator-controlled switch for an account email flow.

## Requirements

### Requirement 1: Mail policy settings

**User Story:** AS a site administrator, I want to control account-related mail flows, so that registrations and password recovery follow the site's policy.

#### Acceptance Criteria

1. THE system SHALL expose separate administrator settings for registration email verification and password recovery.
2. WHEN either setting is enabled, THE system SHALL require active SMTP configuration before saving the settings.
3. THE system SHALL report private-message email reminders as unavailable until private messaging is implemented.
4. THE system SHALL default registration email verification to disabled to preserve existing registration behavior.

### Requirement 2: Registration verification

**User Story:** AS a site administrator, I want new registrants to verify their email, so that accounts use a reachable email address.

#### Acceptance Criteria

1. WHEN registration verification is enabled, THE system SHALL create new accounts as unverified and SHALL withhold a login session.
2. WHEN registration verification is enabled, THE system SHALL issue a verification token with a 24-hour expiry and send a verification link.
3. WHEN a valid verification token is submitted, THE system SHALL mark its account verified and consume the token exactly once.
4. WHILE registration verification is enabled, THE system SHALL reject login for unverified accounts.
5. WHEN registration verification is disabled, THE system SHALL preserve current registration and login behavior.
6. THE system SHALL preserve access for accounts that existed before verification was enabled.
7. WHEN a registrant requests another verification email, THE system SHALL return the same public response regardless of account existence or verification state.

### Requirement 3: Password recovery

**User Story:** AS an account holder, I want to reset my password through email, so that I can regain account access.

#### Acceptance Criteria

1. WHEN password recovery is enabled, THE system SHALL send a reset link for an eligible account using a one-hour single-use token.
2. THE system SHALL return the same public response for registered and unregistered email addresses.
3. WHEN a valid reset token and password of at least eight characters are submitted, THE system SHALL update the password and consume the token.
4. WHEN a password reset succeeds, THE system SHALL revoke every existing session for that account.
5. WHEN password recovery is disabled, THE system SHALL not issue reset tokens or send reset mail.

### Requirement 4: Abuse resistance and privacy

**User Story:** AS a site operator, I want account email flows to protect credentials and account privacy, so that recovery links cannot be reused or enumerated.

#### Acceptance Criteria

1. THE system SHALL store only a cryptographic digest of each verification and reset token.
2. WHEN a token expires or is consumed, THE system SHALL reject further use.
3. THE system SHALL rate-limit verification resend and password recovery requests by client IP and apply a per-account delivery cooldown.
4. THE system SHALL omit tokens, passwords, and private account data from logs and public responses.
5. WHEN SMTP delivery fails, THE system SHALL keep the account and token state consistent and SHALL allow a later resend request.
