# Sign-in provider setup (Google, GitHub, email)

**Implemented in code:** email/password (Argon2id), Google (OpenID Connect) and GitHub (OAuth 2.0), all through `openid-client` with PKCE, state and (Google) nonce. Linking never merges accounts by matching email.

**What is missing:** the provider credentials. Without them the deployed app shows the Google and GitHub buttons as unavailable. The local test identity provider and `/dev/mail` exist only where demo auth is allowed, which is never in the cloud.

## Callback URLs (from the code: `/api/v1/auth/oauth/{provider}/callback`)

| Environment | Base (`AUTH_URL`) | Google redirect URI | GitHub callback URL |
|---|---|---|---|
| Staging (Vercel preview branch URL) | `https://<branch-url>.vercel.app` | `https://<branch-url>.vercel.app/api/v1/auth/oauth/google/callback` | `https://<branch-url>.vercel.app/api/v1/auth/oauth/github/callback` |
| Production (later) | `https://app.theaitherly.com` | `https://app.theaitherly.com/api/v1/auth/oauth/google/callback` | `https://app.theaitherly.com/api/v1/auth/oauth/github/callback` |
| Local | `http://localhost:3000` | `http://localhost:3000/api/v1/auth/oauth/google/callback` | `http://localhost:3000/api/v1/auth/oauth/github/callback` |

Copy the staging branch URL from the Vercel project once it exists. Vercel may shorten long branch URLs, so do not type it from memory.

## Google (Google Cloud Console)

1. Go to <https://console.cloud.google.com/> and create a project, for example `Aitherly`.
2. **Google Auth Platform → Branding:**
   - app name **Aitherly**;
   - support email (a monitored company address);
   - authorised domain `theaitherly.com`;
   - links to the privacy policy and terms once published.
3. **Audience:** **External**. Keep it in **Testing** for staging and add your own Google accounts as test users. Publishing for everyone needs the privacy policy URL and may need verification.
4. **Data Access → scopes:** `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile` only.
5. **Clients → Create client → Web application:**
   - **Authorised redirect URIs:** the staging URI from the table, and the local one if you want real Google locally. Add the production URI later.
   - **Authorised JavaScript origins:** not needed. The flow is server-side.
6. Copy the **Client ID** and **Client secret**. Put them only in Vercel (Preview scope) as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then redeploy.
7. Test in staging:
   - first sign-in creates an account and workspace;
   - a second sign-in reaches the same account;
   - cancelling returns to `/login` with a message.

## GitHub (Developer settings)

A GitHub **OAuth App** has exactly one callback URL, so create **one app per environment**.

1. Go to <https://github.com/settings/developers> → **OAuth Apps → New OAuth App**. Under an organisation, use the organisation's settings instead.
2. **Application name:** `Aitherly (staging)`. **Homepage URL:** the staging base URL. **Authorization callback URL:** the staging GitHub callback from the table.
3. Leave **Enable Device Flow** off.
4. **Register application**, then **Generate a new client secret**.
5. Put the **Client ID** and **Client secret** only in Vercel (Preview scope) as `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`, then redeploy.
6. Aitherly requests only `read:user` and `user:email`, never repository access. A GitHub user without a public, verified email is asked to confirm one by email before the account exists. That needs the email provider below.
7. Later, a second app `Aitherly` for production, with the production callback.

## Email (verification, password recovery, security notices)

**Templates (in code):**
- confirm email;
- reset password;
- set a password (accounts that use only Google or GitHub);
- confirm new email;
- confirm email for a GitHub sign-up;
- "you already have an account";
- security notices (password, email, provider and deletion changes).

**Not configured yet:** a sending provider. Zoho is the business mailbox, and transactional sending is a separate service. The code ships a **Resend** adapter (`EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`). Steps:
1. Create a Resend account and add the domain `theaitherly.com`, or a subdomain such as `mail.theaitherly.com` so it stays clear of the Zoho and SendGrid records.
2. Resend shows the exact SPF (TXT), DKIM (TXT/CNAME) and optional DMARC and return-path records. Add them in Wix DNS **alongside** the existing MX, SPF, DKIM and SendGrid records.
   - If an SPF TXT record already exists, **merge** the includes into the one record. Never create a second SPF record.
   - This DNS change needs your approval.
3. After Resend shows the domain as verified, set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM` (for example `Aitherly <no-reply@theaitherly.com>`) in Vercel (Preview) **and** on the Render worker. The worker delivers the outbox.
4. Test in staging:
   - registration, then the confirmation link, then onboarding;
   - forgot password, then the reset link (single use, 30 minutes);
   - email change confirmation.

## Session and cookie settings

These are already enforced in code:

| Item | Setting |
|---|---|
| Session cookie | `aitherly_session`: HttpOnly, SameSite=Lax, **Secure on https**, 14 days. Only a SHA-256 hash is stored server-side. |
| Session rotation | Every sign-in creates a new session. A password change or reset revokes the other sessions. |
| OAuth transaction cookie | Encrypted with AES-256-GCM (key from `AUTH_SECRET`). 10 minutes, path `/api/v1/auth/oauth`. |
| Sensitive actions | Require a sign-in or password confirmation within the last 15 minutes. |
| Rate limits | Database-backed, so they hold across serverless instances. |
