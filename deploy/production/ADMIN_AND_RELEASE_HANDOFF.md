# Admin console and production release: owner steps

Status as of 2026-11-16. Everything below needs the owner, because it touches hosting dashboards,
database credentials or live money. No value here is a secret; secrets go straight from the provider
into the dashboard.

## What is live today (checked read-only)

| Item | Finding |
|---|---|
| `www.theaitherly.com`, `app.theaitherly.com` | DNS points to Vercel, HTTPS 200, serving `main` (c5cfde2, the previous site) |
| `app.theaitherly.com/api/health` | `{"providers":"mock"}`: production AI runs the **offline mock**, not OpenRouter |
| `app.theaitherly.com/admin` | 404: no admin account configured on production |
| Production database | bootstrapped 2026-11-15 with migrations 0001–0021; **0022 pending** |
| Staging database | 0001–0020; **0021 and 0022 pending**; no approved prices |

## 1. Review on staging first (agreed order)

1. Vercel → `aitherly-web` → Settings → Environment Variables → **Preview**, branch `staging`:
   `ADMIN_EMAILS` = the email of your own Aitherly account (comma-separated for more owners).
2. Apply the pending staging migrations in your terminal:
   `node scripts/supabase-production-migrate.mjs --target staging`
   (hidden prompts; it lists 0021 and 0022 and asks you to type `aitherly-staging`).
3. Redeploy the staging preview (Vercel → Deployments → latest `staging` → Redeploy), sign in at
   `https://aitherly-web-git-staging-aitherly.vercel.app/login` with that account, open `/admin`.

## 2. Production database (approved: after a backup check)

1. Backup: `node scripts/supabase-production-backup.mjs backup` (runbook section 4.3).
2. Migrate: `node scripts/supabase-production-migrate.mjs --backup <that file>.dump.gpg`
   - refuses unless the backup verifies against its manifest, is at most 24 hours old and records
     exactly the database's current migration history;
   - pending today: `0022_admin_console.sql` (additive only: two nullable columns on `core.user`,
     one settings table, read-only admin functions, audited admin action functions,
     `core.resolve_session` now also rejects suspended accounts).

## 3. Promote to `main` (after your staging review)

Merge `staging` into `main` through a pull request. Vercel builds production from `main`.
Render: deploy the worker from `main` (Blueprint `deploy/production/render.yaml`).

## 4. Production environment (Vercel Production and Render worker)

| Variable | Where | Purpose |
|---|---|---|
| `ADMIN_EMAILS` | Vercel Production | your account email: opens `/admin` |
| `AITHERLY_PROVIDER_MODE=live` | Vercel Production **and** Render worker | real AI instead of the mock |
| `OPENROUTER_API_KEY` | Render worker (runs agents) and Vercel Production (key checks, admin test) | platform AI key, USD 20/month limit |
| `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY` | Vercel Production (checkout and webhooks run in the web app) | live keys; the worker does not call Paystack |
| `PAYSTACK_MODE=live`, `PAYMENTS_LIVE_APPROVED=true` | Vercel Production | live mode switch (both required) |
| `WEB_URL=https://app.theaitherly.com`, `AUTH_URL` same | Vercel Production | return URLs and cookies |

Paystack dashboard (live): webhook URL `https://app.theaitherly.com/api/v1/billing/webhooks/paystack`.
Live checkout also needs approved prices (`billing.plan_price` rows with `status = 'approved'`).

There is no direct OpenAI key: Aitherly reaches OpenAI models through OpenRouter.

## 5. After production deploys

1. `/api/health` must report `"providers":"live"`.
2. `/admin` → Model providers → **Test connection**: OpenRouter accepts the key (no cost).
3. Run one small agent task yourself and check it on `/admin/ai/runs` (status, tokens, cost).
4. Make one small real purchase yourself, then check `/admin/payments`: verified, webhook processed,
   credits granted once. Nothing in the deployment initiates a charge.
