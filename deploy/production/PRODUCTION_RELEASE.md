# Production release: one command

```bash
cd /mnt/c/Users/XPS/Desktop/Aitherly
git checkout release/production-launch
pnpm release:check        # optional: read-only preflight; changes nothing
pnpm release:production   # the release
```

`scripts/release-production.mjs` runs in three phases.

1. **Preflight.** Read-only, and stops on any failure before anything changes:
   - the release commit from `deploy/production/release-manifest.json`, the branch, and a clean worktree;
   - `origin/staging` and `origin/main` are both contained, so `main` fast-forwards;
   - the agent ecosystem, workflows, Design Studio pipeline, web research and payment readiness are present in the commit;
   - migration files match the pinned checksums;
   - production and staging migration history, via the Supabase Management API;
   - production project identity is `aitherly-production` (`cgavsbzsvwvbpsjdmjef`), status `ACTIVE_HEALTHY`;
   - the payment marker and the existing test payments, plus an approved USD price for every published plan and top-up, plus FX rate age;
   - the live Paystack key prefixes from the local `.env`, plus a read-only Paystack balance call (values are never printed);
   - staging still has test or mock payments on the staging database, and the production worker is on the production database;
   - `app.theaitherly.com` is a verified production domain;
   - **Vercel capacity**: deployments in the last 24 hours are counted against the Hobby limit of 100. No deployment is ever created to test this.
   - Render production services are on `main` and not suspended;
   - typecheck and unit tests.
2. **Owner gate.** The script prints the plan. Nothing irreversible happens until you type `RELEASE`.
3. **Release.** It stops at the first failure and never retries a deployment or force-pushes:
   1. `supabase-production-backup.mjs backup`: an encrypted, verified backup. You type the database password and a backup passphrase.
   2. `supabase-production-migrate.mjs --backup <file> --payment-mode live`. This is the existing protected workflow: backup gate, pinned checksums and typed confirmations. It applies `0024_payment_mode_transition.sql`, then calls `billing.transition_payment_mode('live')` (type `LIVE`).
   3. Vercel **Production** and the Render production worker are set to:
      - `PAYMENTS_PROVIDER=paystack`
      - `PAYSTACK_MODE=live`
      - `PAYMENTS_LIVE_APPROVED=true`
      - `PAYSTACK_CURRENCY=NGN`
      - `WEB_URL=AUTH_URL=https://app.theaitherly.com`
      - `AITHERLY_ENV=production`
      - `PAYSTACK_SECRET_KEY` and `PAYSTACK_PUBLIC_KEY`, sent from `.env` straight to the providers' secret stores.

      `PAYSTACK_TEST_*` is removed from production; staging keeps its test configuration.
   4. `git push origin <commit>:main`, a fast-forward, which creates **one** Vercel production deployment.
   5. It waits for that deployment to be READY, then deploys the Render worker and the site host at the same commit.
   6. It verifies:
      - `app.theaitherly.com` serves the commit;
      - `/api/health` is ok;
      - `/api/health/payments` reports `production · live · ok`;
      - the webhook rejects an invalid signature (401).
   7. It writes `deploy/production/release-<timestamp>-report.json`, which contains no secrets.

## Owner actions (cannot be automated)

- Type the production `postgres` password and a backup passphrase at hidden prompts, then type `RELEASE` and `LIVE`.
- **Paystack Dashboard → Settings → API Keys & Webhooks (Live):** set the webhook URL to `https://app.theaitherly.com/api/v1/billing/webhooks/paystack`. Paystack has no API for reading or setting it.

## What the payment cutover does to existing data

The production database currently has:
- marker `test`;
- 1 successful Paystack **test** payment (Builder);
- 1 active Paystack **test** subscription (Builder, period ends 2026-12-15);
- 600 credits granted from that test payment.

The transition:
- **deletes nothing and rewrites no payment history.** Every row keeps `mode = test`, so it stays identifiable.
- sets the test subscription to `non_renewing`. It keeps Builder until 2026-12-15, then the worker sweep moves it to Starter. It can never renew under live keys.
- leaves the 600 credits in place. They are ordinary ledger history.
- records counts and the affected subscription in `billing.payment_mode_transition`.
- refuses to run if live rows already exist under a non-live marker.

## Permanent safeguards

- `/api/health/payments` and the admin **Integrations** page show payment readiness. The public endpoint returns check ids and pass/fail only.
- Before every quote and checkout, `assertPaymentsReady()` checks:
  - the environment against the database project;
  - the mode for this environment (production must be live, staging must be test);
  - key prefixes, with no test keys in live and no live keys in test;
  - live approval;
  - the origin;
  - the database marker;
  - an approved price matching every published item.

  If any check fails, the customer sees "Payments are temporarily unavailable. Nothing has been charged." and a `billing.readiness_failed` audit event plus an error log line are recorded.
- `assertPaymentMode()`, provider re-verification, raw-body signature checks, event de-duplication and idempotent grants are unchanged.
- Tests: `tests/integration/payment-readiness.test.ts` and `tests/integration/payments.test.ts` (signatures, duplicates and replays).

## If something fails

| Stopped at | State | Next |
|---|---|---|
| Preflight or gate | nothing changed | fix the reported item, rerun |
| Backup | nothing changed | fix the tooling, rerun |
| Migration | see `migrate-*-result.json`; earlier files stay applied | do not rerun a failed file; follow `PRODUCTION_DATABASE_RUNBOOK.md` |
| Configuration or push | the database marker is live; old code is serving, and its checkout fails closed on the marker | rerun `pnpm release:production`: it takes a fresh backup, and the migration step reports no pending files and "already live" |
| Vercel deployment ERROR | the previous deployment keeps serving | `vercel inspect <url> --logs`; do not redeploy blindly |
| Render deploy failed | the previous worker keeps running | `render logs -r <service>` |

Roll back the web app with the Vercel dashboard (**Instant Rollback**) or `vercel rollback`. Payment rows are never rolled back.
