# Production setup (prepared; only the empty Supabase project exists)

The owner has created the empty Supabase project `aitherly-production` (step 1); it has not been
migrated yet. Nothing else in this guide has been created or deployed. Production is a separate stack from
staging: its own Supabase project, Render environment, Vercel production environment,
credentials, OAuth apps and encryption key. Staging values are never reused.

Order: 1 Supabase → 2 secrets → 3 Render → 4 Vercel → 5 OAuth → 6 checks → 7 domain.
Steps 1 (bootstrap), 3, 4 and 7 write to production, may create paid resources or change
customer-facing traffic: each needs the owner's go-ahead at the time.

## 1. Supabase project `aitherly-production`

Created by the owner: ref `cgavsbzsvwvbpsjdmjef`, region **eu-west-1** (same as staging, so the
documents' data-location statements stay true), **Free plan**. Free has **no automatic backups and
no point-in-time recovery**: backups are manual, encrypted and kept off-site (runbook section 4).

The full procedure is in `deploy/production/PRODUCTION_DATABASE_RUNBOOK.md`. In short:

1. Before migrating: Settings → **disable the Data API** (no exposed schemas) and **enforce SSL**;
   disable the legacy anon and service_role keys. The app never uses them.
2. Owner-run, in your own terminal: `node scripts/supabase-production-bootstrap.mjs`. It verifies the
   project id, name, region, status, Data API and SSL enforcement through the Management API, connects
   to the session pooler with verified TLS, refuses a non-empty database, applies all 21 migrations
   with the existing runner, sets the `app_login` and `site_login` passwords at hidden prompts, and
   verifies roles, memberships, grants, ownership, forced RLS, migration history and both logins.
   It does not use the Supabase CLI link (which stays on staging). Never `supabase db push`, never
   `db:reset`, never `db/seed.ts`: production has no demo users or data.
3. Keep the `postgres` password, both login passwords and the backup passphrase in the password
   manager only, each as its own entry, none shared with staging.
4. Backups need PostgreSQL 17 client tools (`pg_dump`, `pg_restore`) and `gpg` on the machine that
   runs them (runbook section 4.2). Take and verify the first encrypted backup
   (`node scripts/supabase-production-backup.mjs backup`), and test a restore into a throwaway project
   or the local rehearsal, before any customer traffic.
5. Re-check the database configuration at any time, read-only:
   `node scripts/supabase-production-bootstrap.mjs --verify-only`.
6. The Free plan limits the number of active projects per organisation; a restore project may require
   pausing staging first. There is no provider-side recovery: if the project is lost, everything since
   the last manual backup is lost.

## 2. Secrets (generate once for production)

| Secret | How | Where |
|---|---|---|
| `AITHERLY_LOCAL_KEK` | `openssl rand -base64 32` in your own terminal | Render worker + Vercel production (identical) |
| `AUTH_SECRET` | `openssl rand -base64 48` | Vercel production |
| `OPENROUTER_API_KEY` | OpenRouter → Keys: a **new production key** (never the benchmark key) with a **USD 20 monthly** credit limit; account privacy: no training/logging, ZDR | Render worker + Vercel production |
| `TAVILY_API_KEY` | Optional Tavily API key. Obtain and sign the Tavily GDPR DPA first. Never set the key before the DPA is signed. | Render worker only |
| `TAVILY_SEARCH_ENABLED` / `TAVILY_DPA_CONFIRMED` / `TAVILY_NOTICE_PERIOD_COMPLETE` | Keep all `false` until the DPA is signed, at least 30 days of prior subprocessor notice have elapsed, and the key is configured; set all `true` on Render worker and Vercel production only when enabling research. | Render worker + Vercel production |
| `RESEND_API_KEY` | Resend, a key restricted to sending from `mail.theaitherly.com` | Render worker |
| `PAYSTACK_TEST_SECRET_KEY` / `PAYSTACK_TEST_PUBLIC_KEY` | Paystack dashboard, **test** mode (`sk_test_` / `pk_test_`). The live `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` are **not** set in any service while `PAYSTACK_MODE=test` (startup refuses it) | Render worker + Vercel production |
| `DATABASE_URL`, `SITE_DATABASE_URL` | Production pooler URLs with users `app_login.cgavsbzsvwvbpsjdmjef` (transaction pooler 6543) and `site_login.cgavsbzsvwvbpsjdmjef`; host from `deploy/production/bootstrap-result.json` | `DATABASE_URL`: Vercel production + Render worker; `SITE_DATABASE_URL`: Render site host |
| `postgres` password | Supabase dashboard (database settings) | Password manager only; used by the bootstrap and backup scripts at hidden prompts, never in Vercel or Render |
| `app_login` / `site_login` passwords | Generated in the password manager, set by the bootstrap at hidden prompts | Password manager, then inside the two URLs above |
| Backup passphrase | Generated in the password manager (long, random) | Password manager only, never next to the backup files, never in any service |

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
`PAYSTACK_MODE=test`, `PAYSTACK_CURRENCY=NGN`, `PAYMENTS_LIVE_APPROVED=false`,
`AI_PROVIDER=openrouter`, `AI_MODEL_FAST=anthropic/claude-haiku-5.5`,
`AI_MODEL_STANDARD=google/gemini-3.1-flash-lite`, `AI_MODEL_DEEP=anthropic/claude-haiku-5.5`,
`AI_PLATFORM_MONTHLY_USD=20`, `AI_WORKSPACE_DAILY_USD=5`, `AI_PLATFORM_DAILY_USD=5`,
`SITE_HOST_DOMAIN=sites.theaitherly.com`, `DATABASE_URL` (transaction pooler 6543, `DATABASE_POOL_MAX=3`),
`DATABASE_SSL_CA`, `AITHERLY_LOCAL_KEK`, `AUTH_SECRET`, `AUTH_URL=https://app.theaitherly.com`,
`WEB_URL=https://app.theaitherly.com`, `SITE_HOST_URL` (the production site host URL),
`OPENROUTER_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM=Aitherly <no-reply@mail.theaitherly.com>`,
`TAVILY_SEARCH_ENABLED=false`, `TAVILY_DPA_CONFIRMED=false`, `TAVILY_NOTICE_PERIOD_COMPLETE=false` (no Tavily API key on Vercel),
`PAYSTACK_TEST_SECRET_KEY`, `PAYSTACK_TEST_PUBLIC_KEY`, `GOOGLE_CLIENT_ID/SECRET`, `GITHUB_CLIENT_ID/SECRET`,
`SUPPORT_EMAIL`, `PRIVACY_EMAIL`, `BILLING_EMAIL`, `CONTACT_INBOX` (Zoho aliases, once created),
`ADMIN_EMAILS=mrsochimazuru@gmail.com` (verified sign-in only).

The full per-service map is in `FINAL_LAUNCH_HANDOFF.md`.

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
3. Run one AI task per module; confirm `infra.usage_event` rows have `mock=false`, `cost_source='provider'`
   and `served_provider` set, and that `/admin` shows this month's ceiling use against USD 20.
4. Admin `/admin` loads for an allow-listed account and returns 404 for others.
5. Paystack test checkout end to end (test card): the dialog shows the USD price, the rate and the Naira
   amount, the charged NGN equals the shown amount, webhook verified, credits granted once.
6. The legal pages (`/legal/*`) name the operator, CLASSY-TEK LTD (RC 1002758), Nigeria, in their
   content. The public footer shows only `© 2026 Aitherly`: no company registration, address or
   personal details anywhere in the footer.
7. `node scripts/supabase-production-bootstrap.mjs --verify-only` passes, and the first encrypted
   backup has been taken, verified, copied off-site and test-restored (runbook section 4).

## 7. Domain (owner action, no DNS change until approved)

Add `app.theaitherly.com` to the Vercel project and `*.sites.theaitherly.com` (plus
`sites.theaitherly.com`) to the Render site host; each dashboard shows the record to add at Wix
(change sheet in `FINAL_LAUNCH_HANDOFF.md`). Do not touch MX, SPF, DKIM or the Resend records. Live payments need the separate owner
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
| Database configuration drift | `node scripts/supabase-production-bootstrap.mjs --verify-only` (read-only) after every change and monthly | Any failed check: stop and investigate before the next deploy |
| Backups | **Free plan: none automatic, no PITR.** Manual encrypted backups (`scripts/supabase-production-backup.mjs`) before every migration and weekly, two off-site copies, 90-day maximum retention, quarterly restore test | Restore into a new project, never over production (runbook section 4.6) |
