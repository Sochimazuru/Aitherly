# Production setup (prepared, not created)

Nothing in this guide has been created or deployed. Production is a separate stack from
staging: its own Supabase project, Render environment, Vercel production environment,
credentials, OAuth apps and encryption key. Staging values are never reused.

Order: 1 Supabase → 2 secrets → 3 Render → 4 Vercel → 5 OAuth → 6 checks → 7 domain.
Steps 1, 3, 4 and 7 create paid resources or change customer-facing traffic: each needs the
owner's go-ahead at the time.

## 1. Supabase project `aitherly-production`

1. Create a new project in the same organisation, region **eu-west-1** (same as staging, so the
   documents' data-location statements stay true). Use the Pro plan for daily backups and
   point-in-time recovery (Free has neither).
2. Before migrating: Settings → API → **disable the Data API** (`db_schema` empty) and enable
   **SSL enforcement**; disable the legacy anon and service_role keys. The app never uses them.
3. Run the migrations with the existing runner, the same way as staging A3
   (`deploy/staging/A3_RUNBOOK.md` and `scripts/supabase-staging-a3.mjs`, pointed at the
   production project ref): session pooler port 5432, verified TLS, all migrations in order,
   then set the `app_login` and `site_login` passwords interactively. Never `supabase db push`,
   never `db:reset`. Do **not** run `db/seed.ts`: production has no demo users or data.
4. Keep the `postgres` password and both login passwords in the password manager only.

## 2. Secrets (generate once for production)

| Secret | How | Where |
|---|---|---|
| `AITHERLY_LOCAL_KEK` | `openssl rand -base64 32` in your own terminal | Render worker + Vercel production (identical) |
| `AUTH_SECRET` | `openssl rand -base64 48` | Vercel production |
| `ANTHROPIC_API_KEY` | Anthropic Console, a production workspace key with a monthly spend limit | Render worker + Vercel production |
| `RESEND_API_KEY` | Resend, a key restricted to sending from `mail.theaitherly.com` | Render worker |
| `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` | Paystack **test** keys until live is approved | Render worker + Vercel production |
| `DATABASE_URL`, `SITE_DATABASE_URL` | Production pooler URLs (`app_login.<ref>`, `site_login.<ref>`) | as in staging, production values |

Key rotation: to replace the KEK, set the new key as `AITHERLY_LOCAL_KEK` and the old one in
`AITHERLY_LOCAL_KEK_PREVIOUS` on both Render and Vercel; new secrets use the new key, old ones
still decrypt. Remove the old key after users have re-saved their provider keys. A cloud KMS
adapter can replace the local one later through the `KmsAdapter` port (`packages/infra/src/vault`).

## 3. Render (Blueprint `deploy/production/render.yaml`)

New → Blueprint → repository `Sochimazuru/Aitherly`, branch `main`, path
`deploy/production/render.yaml`. Check the plan: two services in project Aitherly, environment
**production**, nothing else. Fill the prompted secrets from step 2. Auto-deploy stays off.

## 4. Vercel production environment (project `aitherly-web`)

Production deploys from `main`. Set these for the **Production** environment only:

`NODE_ENV=production`, `AITHERLY_ENV=production`, `AITHERLY_PROCESS=web`,
`AITHERLY_PROVIDER_MODE=live`, `EMAIL_PROVIDER=resend`, `PAYMENTS_PROVIDER=paystack`,
`PAYSTACK_MODE=test`, `DATABASE_URL` (transaction pooler 6543, `DATABASE_POOL_MAX=3`),
`DATABASE_SSL_CA`, `AITHERLY_LOCAL_KEK`, `AUTH_SECRET`, `AUTH_URL=https://app.theaitherly.com`,
`WEB_URL=https://app.theaitherly.com`, `SITE_HOST_URL` (the production site host URL),
`ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `PAYSTACK_SECRET_KEY`,
`PAYSTACK_PUBLIC_KEY`, `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET`,
`SUPPORT_EMAIL`, `PRIVACY_EMAIL`, `BILLING_EMAIL`, `CONTACT_INBOX` (Zoho aliases, once created),
`ADMIN_EMAILS` (the operators' own verified sign-in addresses).

The config refuses to start production with mock AI, capture email, demo sign-in, a remote
database without `DATABASE_SSL_CA`, or a deployed web app without `AUTH_SECRET`.

## 5. Production OAuth apps

Create **separate** apps from staging:
- Google Cloud Console → OAuth consent screen (production, app name Aitherly, support email =
  the Zoho support alias, privacy and terms URLs `https://app.theaitherly.com/legal/privacy` and
  `/legal/terms`) → Credentials → Web client. Redirect URI:
  `https://app.theaitherly.com/api/v1/auth/oauth/google/callback`.
- GitHub → Developer settings → OAuth Apps → New. Homepage `https://app.theaitherly.com`,
  callback `https://app.theaitherly.com/api/v1/auth/oauth/github/callback`.

## 6. Checks before customer traffic

1. Render site host `/health` returns `{"ok":true,"database":"ok"}`; worker log shows
   `ready (… payments: paystack (test))`.
2. Sign up with email, verify, sign in with Google and GitHub, reset a password.
3. Run one AI task per module; confirm `infra.usage_event` rows have `mock=false` and a cost.
4. Admin `/admin` loads for an allow-listed account and returns 404 for others.
5. Paystack test checkout end to end (test card), webhook verified, credits granted once.
6. `/legal/*`, `/faq` and the footer show CLASSY-TEK LTD (RC 1002758), Nigeria.

## 7. Domain (owner action, no DNS change until approved)

Add `app.theaitherly.com` to the Vercel project; Vercel shows the one CNAME record to add at
Wix. Do not touch MX, SPF, DKIM or the Resend records. Live payments need the separate owner
approval (`PAYMENTS_LIVE_APPROVED=true` and live Paystack keys) and are out of scope here.

## Monitoring and runbooks

| Signal | Where | Action |
|---|---|---|
| Site host health | Render health check `/health` (503 when the database is unreachable) | Render restarts; check Supabase status and `SITE_DATABASE_URL` |
| Worker errors, provider errors | Render logs (`[worker]` lines; no prompts or keys are logged) | Failed runs are refunded automatically; investigate repeated `provider_error` |
| AI spend and margin | `/admin` overview: AI cost, contribution margin by feature (flag under 70%) | Adjust tier/effort per `UNIT_ECONOMICS.md`; daily caps stop runaway spend |
| Email delivery | `core.email_outbox` status `failed` / `queued` with error | 4xx: fix sender or domain in Resend; 429/5xx retry automatically |
| Payments | Paystack dashboard and `billing.provider_event` outcomes | Webhooks are idempotent; replays are safe |
| Contact and privacy requests | `/admin/messages` (new) | Answer from the Zoho inbox; privacy requests within 30 days |
| Account deletions | Worker log `account deletion(s) completed` | Automatic after 30 days |
| Data breach | — | `LEGAL_LAUNCH_CHECKLIST.md`: NDPC within 72 hours where required, customers within 48 hours (DPA) |
| Backups | Supabase Pro daily backups + PITR | Restore into a new project, never over production |
