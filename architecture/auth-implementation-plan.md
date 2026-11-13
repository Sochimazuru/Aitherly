# Authentication implementation plan

**Status:** approved by the owner 2026-11-13 (parallel workstream). In-app authentication behind the existing `IdentityProvider` port; Supabase Auth is not used.

## Goals

- **Three ways to sign in, one account:** email and password, Google (OpenID Connect) and GitHub (OAuth). All three lead to the same `core."user"` row, workspace memberships and roles.
- **Unchanged authorization:** Aitherly's own sessions (hashed opaque tokens in `core.session`), server-set RLS context and the workspace role policy all stay as they are. There is no browser-side database access.
- **Demo sign-in stays development-only:** the existing guard is unchanged.

## Design decisions

| Topic | Decision |
|---|---|
| Libraries | `openid-client` 6.8.1 (panva, OpenID-certified) for Google OIDC and GitHub OAuth 2.0, with PKCE S256, state and nonce. `@node-rs/argon2` 2.0.2 for Argon2id. No hand-written OAuth cryptography. |
| Password hashing | Argon2id at the OWASP baseline: 19 MiB memory, 2 iterations, parallelism 1. Parameters are stored in the hash string, so they can be raised later. A dummy hash is verified when the user is not found, so response time doesn't reveal which emails have accounts. |
| Password policy | 10–128 characters. Must not contain the email's local part. Must not be on a short list of common passwords. |
| Database | Migration `0016_auth.sql`. New role `app_auth` (identity service only), with tables `core.identity`, `core.password_credential`, `core.auth_token`, `core.auth_attempt` and `core.email_outbox`. Session metadata columns: authentication method, authenticated-at, re-authenticated-at, user agent and IP hash. These are system tables, never tenant tables; no other module role can read them. |
| Tokens | 32-byte random tokens, stored as SHA-256 hashes. Single use, consumed with `FOR UPDATE`. Expiry: email verification 24 h, password reset 30 min, email change 1 h, OAuth sign-up email confirmation 1 h. |
| OAuth transaction state | State, PKCE verifier, nonce, mode and return path go in an AES-256-GCM encrypted, HttpOnly, SameSite=Lax, 10-minute cookie, keyed from `AUTH_SECRET` with HKDF. |
| Redirect URIs | Fixed: `<AUTH_URL>/api/v1/auth/oauth/{google,github}/callback`. Return paths after sign-in are relative and allow-listed (`/app…` only). |
| Account linking | Never automatic. Linking needs a signed-in user whose sign-in is less than 15 minutes old, or who has re-entered their password. It then runs a full provider round trip, which is the fresh proof of control. If a sign-in arrives with a provider email that already belongs to an account, Aitherly refuses to merge and tells the user to sign in with their existing method and connect the provider from Settings → Security. |
| GitHub without a verified email | Sign-up pauses: the user enters an email and confirms it from a link before the account exists. If that email already has an account, nothing is linked, and that address gets a notice instead. |
| Disconnecting | Refused if it would leave the user with no way to sign in (no password and no other provider). |
| Enumeration resistance | Registration, password reset and resend-verification always return the same response. Messages that depend on whether an account exists go only to that email address. |
| Rate limits | Database-backed (`core.auth_attempt`), so they hold across serverless instances. Login: 10 attempts per 15 minutes per email and 30 per IP. Registration and reset: 5 per hour per email and 20 per IP. |
| Sessions | A new session is created on every sign-in (rotation). Changing or resetting the password revokes the other sessions. Users can list their sessions and revoke one or all. 14-day expiry, as today. |
| Email delivery | An `AuthMailer` port writes to `core.email_outbox`. The local adapter only captures messages, viewable at the development-only `/dev/mail` page. A real provider adapter (Resend) sends from the same outbox once its key and a verified sending domain exist. |
| Missing provider credentials | When credentials are absent and demo auth is enabled (development and test only), a local **test identity provider** stands in for Google and GitHub. The real adapters run against local OIDC and OAuth contract servers in the automated tests. |
| Audit and notification | Every security-relevant change is recorded in the audit log and sends an email notice: password change or reset, email change, provider connected or disconnected, account deletion request. |

## Delivery order

1. Migration `0016_auth.sql` and the `app_auth` role, then the catalogue and tenancy gates.
2. Core services: password, tokens, throttle, mailer and outbox, OAuth adapters, auth service.
3. API routes: register, verify, login, logout, resend, forgot and reset password, change password, change email, sessions, OAuth start and callback, connections and disconnect, re-authentication, deletion request.
4. User interface:
   - redesigned `/login`: Google, GitHub, email and password, create account, forgot password;
   - `/verify`, `/reset-password` and `/auth/complete-email`;
   - `/app/settings/security` with connections, password, sessions and account deletion;
   - `/dev/mail` (development only).
5. Tests:
   - unit: password policy and token handling;
   - integration: every flow in the acceptance list, against local OIDC and OAuth contract servers;
   - browser: registration through verification and onboarding, sign-in, reset, linking.
6. Documentation: `AUTH_PROVIDER_SETUP.md`, the exact callback URLs, and environment variable names.
