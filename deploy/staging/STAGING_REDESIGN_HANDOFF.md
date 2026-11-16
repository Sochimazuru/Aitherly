# Staging: redesign review and Paystack live configuration

Branch: **`staging`** (created from `main` at c5cfde2). Nothing here is merged into `main`, and production is untouched.

## How the staging site is built

- **Web app: Vercel project `aitherly-web`.** Its Git integration builds a **Preview** deployment for every push to a branch other than the production branch (`main`).
  - The `staging` branch preview URL follows Vercel's branch pattern: `https://aitherly-web-git-staging-aitherly.vercel.app`. Confirm the exact URL in the Vercel dashboard.
  - Previews are behind **Vercel Authentication** (`VERCEL_DEPLOYMENT.md`), so sign in to Vercel to open them.
- **Worker and site host: Render staging services** (`render.yaml`, project "Aitherly", environment `staging`).
  - They deploy manually (auto-deploy is off) from `feat/aitherly-production-transition`.
  - This redesign changes no worker or site-host behaviour, so they do not need a redeploy to review the redesign.
  - If you want them to track `staging`, change each service's branch in the Render dashboard to `staging`, then **Manual Deploy**.
- **Database: Supabase `aitherly-staging`.** The Preview environment variables point the Vercel previews at it, so the staging site never touches production data.

## Environment variables to set in Vercel (Settings → Environment Variables)

Use **Preview** scope, and limit them to the **`staging`** branch ("Preview → Select a custom branch → `staging`"). Branch-scoped values override the shared Preview values for this branch only.

| Variable | Where | Value | Why |
|---|---|---|---|
| `WEB_URL` | Vercel, Preview (`staging`) | the staging branch URL, e.g. `https://aitherly-web-git-staging-aitherly.vercel.app` | Links in emails, OAuth callbacks and the Paystack return URL are built from it. The shared Preview value points at the old feature-branch URL. |
| `AUTH_URL` | Vercel, Preview (`staging`) | same as `WEB_URL` | Sign-in callbacks. Also add `<WEB_URL>/api/v1/auth/oauth/<provider>/callback` to the Google and GitHub OAuth apps if you use them on staging. |
| `PAYMENTS_PROVIDER` | Vercel, Preview (`staging`) | `paystack` | Selects the Paystack gateway. |
| `PAYSTACK_MODE` | Vercel, Preview (`staging`) | `live` | Live mode uses only `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY`, never the test pair. |
| `PAYSTACK_SECRET_KEY` | **Vercel only**, Preview (`staging`), marked **Sensitive** | your `sk_live_…` key (you enter it) | Server-side transaction initialisation, verification and webhook signature checks. Used only by the web app's API routes, never sent to the browser. |
| `PAYSTACK_PUBLIC_KEY` | Vercel, Preview (`staging`) | your `pk_live_…` key (you enter it) | Optional. Checkout uses Paystack's hosted page, so no browser code reads it, but if present it is format-checked. |
| `PAYMENTS_LIVE_APPROVED` | Vercel, Preview (`staging`) | `true` | The owner approval gate for live mode (required by configuration validation). |
| `PAYMENTS_LIVE_REVIEWERS` | Vercel, Preview (`staging`) | your account email(s), comma-separated | **New.** On staging, only these signed-in accounts can start a live checkout. Unset means nobody, so the review site never exposes a public live checkout. |
| `PAYSTACK_CURRENCY` | Vercel, Preview (`staging`) | `NGN` | Your Paystack account collects NGN. USD prices are converted server-side at a locked rate. |
| `PAYSTACK_WEBHOOK_SECRET` | not needed | leave unset | Paystack signs webhooks with the secret key (HMAC-SHA512 of the raw body), which the app already verifies. |

**Not needed on Render:** the Paystack keys are not used by the worker or the site host. The worker's subscription sweep only updates the database. Do not add the live keys to Render.

## Before a live checkout can work on staging (owner-approved database step)

Read-only check of `aitherly-staging`, done on 2026-11-16:
- migrations **0001–0020** are applied, and **0021** (`openrouter_budget_and_fx`, which the USD/NGN conversion needs) is **not**;
- `billing.plan_price` has **0 rows**.

Until prices exist, any checkout on staging returns "This option is not available for purchase yet". In **live** mode, each price must also have `status = 'approved'`. To enable it:
1. Apply migration 0021 to staging with the owner A3 runner (`deploy/staging/A3_RUNBOOK.md`).
2. Load the catalogue prices into `billing.plan_price` / `billing.topup_price` and mark the ones you approve as `approved`, the same way as for production (`deploy/production/PRODUCTION_SETUP.md`).
3. Redeploy the staging preview, sign in as a reviewer and start a checkout.

The return page verifies the transaction with Paystack server-side before granting anything. Browser success alone never grants access.

## Paystack webhook

Paystack has **one live webhook URL per account**. Live-mode return verification works without it. If you also want webhooks on staging:
- set the live webhook URL to `<WEB_URL>/api/v1/billing/webhooks/paystack?x-vercel-protection-bypass=<Vercel "Protection Bypass for Automation" secret>`;
- switch it to the production URL before launch.

While it points at staging, production would not receive live webhooks.

## Verified in this change (no money moved)

- **Hosted checkout is server-initiated:**
  - the amount comes from the trusted catalogue (plus the locked FX rate);
  - every attempt gets a unique reference (`ait-l-<uuid>` in live mode);
  - the user and workspace are bound to the payment;
  - nothing is granted until server-side verification or a signed webhook.
- **Webhook signature check:** HMAC-SHA512 over the raw body, compared in constant time.
- **Idempotency:** duplicate returns and webhooks are handled idempotently, and the database refuses to mix test and live payment data.
- **Tests:** the existing payments and auth integration suites (52 tests) pass against a local fake Paystack. New unit tests cover the staging reviewer restriction.
- **No live charge** was initiated, and the live keys were not read, printed or used.
