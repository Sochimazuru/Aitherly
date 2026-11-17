# Aitherly: final launch handoff

Branch `feat/aitherly-production-transition`, PR #1 (open, not merged). Nothing in this document has
been deployed, and no DNS, Vercel, Render, Supabase-production, OpenRouter, Paystack, Resend or OAuth
setting was changed by Claude. No secret value appears in this file or in Git.

Operator shown in the legal pages: **CLASSY-TEK LTD (RC 1002758), Nigeria**. Public footer: exactly
`© 2026 Aitherly`.

---

## A. Implemented (in this branch, tested locally)

### AI through OpenRouter
- `AI_PROVIDER=openrouter` is the only gateway (direct Anthropic adapter removed, no fallback).
  Model ids `provider/model`, chosen by the blinded benchmark (`scripts/llm-benchmark`, synthetic data):
  - `AI_MODEL_FAST=anthropic/claude-haiku-5.5` (100% schema-valid, 83% task checks, served by Google Vertex under ZDR)
  - `AI_MODEL_STANDARD=google/gemini-3.1-flash-lite` (100% schema, 94% task checks); `AI_MODEL_DEEP=anthropic/claude-haiku-5.5` to keep Deep-tier requests on the available strict-ZDR route.
  - Sonnet 5.5 could not be measured (the benchmark key has almost no credit); re-run once the production key has credit.
- Every request: strict JSON schema (`response_format: json_schema, strict`), and privacy routing
  `provider: { zdr: true, data_collection: "deny" }`. No logging or training;
  fails closed when no compliant endpoint exists (404 data-policy → clear error, no retry elsewhere).
- All 18 task schemas, prompt-injection framing, validation, refusals, retries (408/429/5xx twice),
  streaming progress, concurrency limit and usage tracking are kept. Usage rows record `served_provider`,
  `reasoning_tokens` and `cost_source` (`provider` = OpenRouter's billed `usage.cost`; `price_table` fallback).
- **Monthly platform ceiling, USD 20** (`AI_PLATFORM_MONTHLY_USD`): database-backed (migration 0021),
  safe across instances. Each call reserves its worst-case cost atomically before it is sent and is
  settled to the real cost afterwards (unknown outcome keeps the full reservation; unbilled refusals
  release it). Stale reservations expire (worker sweep). Alerts at 50 / 80 / 100% (`[ai-budget]` log line).
  Daily caps kept (workspace USD 5, platform USD 5). BYOK calls never count against the ceiling.
  Tested: 20 concurrent reservations against a ceiling that fits 10 → exactly 10 granted.
- Founder market/competitor research uses an optional Tavily search adapter, scoped to generalized customer and market phrases only. It is disabled by default; the Tavily key stays on the worker, and both non-secret flags stay false until the GDPR DPA is signed.
- Legal and help pages updated: Privacy Policy, AI notice, Subprocessors (OpenRouter; Google Vertex AI as host; Tavily only when enabled),
  FAQ. No EU-only processing claim is made.

### Payments (Paystack)
- Strict key separation. `PAYSTACK_MODE=test` reads only `PAYSTACK_TEST_SECRET_KEY` (`sk_test_`) and
  `PAYSTACK_TEST_PUBLIC_KEY` (`pk_test_`); `live` reads only `PAYSTACK_SECRET_KEY` (`sk_live_`) and
  `PAYSTACK_PUBLIC_KEY` (`pk_live_`). Wrong prefixes, a missing key or live keys present in production
  test mode refuse to start. No fallback between modes. `PAYMENTS_LIVE_APPROVED=false`.
- Lifecycle: unique references, server-side verify, exact amount and currency check, HMAC-SHA512 webhook,
  idempotent events, failed / abandoned / expired handling, refunds (full and partial), cancellation at
  period end, renewals, and a payment history on the billing page.
- Live keys were never used by any test. The only live-key call ever made was the read-only `/balance`
  check, which showed an **NGN-only** account (no USD settlement).

### USD prices, collected in NGN
- Prices are shown in USD everywhere (plan USD 24 / 79; credit packs USD 12 / 39).
- At checkout the server fetches the USD→NGN rate from **ExchangeRate-API (open.er-api.com)**, caches it
  in `billing.fx_rate` (refresh every 60 min, usable up to 36 h, a move above 25% is rejected), and
  converts with integer arithmetic, rounding up to a whole Naira.
- The checkout dialog shows: plan price (USD), exchange rate, amount payable (NGN), and
  "Your subscription is priced in USD. Your payment will be processed in Nigerian Naira using the current
  exchange rate." The quote carries the rate id; checkout recomputes from that exact rate (locked for the
  session), so the charged amount equals the shown amount. If no fresh rate is available, checkout is
  refused with a retry message; no hardcoded rate exists.
- Each payment stores the USD price, rate, provider, fetch time and source update time.
- Switching to USD collection later: set `PAYSTACK_CURRENCY=USD` once Paystack enables USD; no code change.

### Customer sites on `<slug>.sites.theaitherly.com`
- Host-based routing in the site host (`SITE_HOST_DOMAIN`): normalised hostnames, one label only,
  reserved names (`www`, `api`, `admin`, …), punycode refused, unknown hosts 404, the base domain lists
  nothing, old `/p/<slug>` links 308-redirect to the page's own subdomain. A tenant's host serves only its
  own page whatever the path or `X-Forwarded-Host` says. Sign-ups land on that tenant's list only.

### Product
- Run progress for customers: Preparing → Working → Done, real step start / finish events, a label layer
  that never shows internal file names, paths or tool ids, animated active step, error state;
  reduced-motion respected.
- Production refuses demo sign-in, mock AI, mock payments, capture email and seeded demo users.
- `/admin` limited to `ADMIN_EMAILS=mrsochimazuru@gmail.com`, verified sign-in only, 404 for others.

### Production database operations
- `scripts/supabase-production-bootstrap.mjs` pinned to 21 migrations (db commit `1e7ebe7`, per-file
  SHA-256). New verification: the AI-ceiling tables have forced RLS and no direct privileges.
- Local rehearsal (`scripts/supabase-production-rehearsal.mjs`, PostgreSQL 17): 69/69 passed.

### Deployment configuration
- `deploy/production/render.yaml`: worker + site host, production environment, manual deploys from `main`,
  OpenRouter, Paystack test keys only, `SITE_HOST_DOMAIN=sites.theaitherly.com`. Not applied.
- Vercel production variables: `deploy/production/PRODUCTION_SETUP.md` section 4.

---

## B. Owner actions, by provider

Do these in order. Secrets go straight from the provider into the service dashboard or the password
manager, never into chat or Git.

### 1. Supabase (`aitherly-production`, ref `cgavsbzsvwvbpsjdmjef`, eu-west-1, Free)
Verified by Claude (read-only Management API): healthy, Data API disabled, SSL enforced, database empty.
1. Settings → API keys: **disable the legacy `anon` and `service_role` keys** (the app never uses them).
2. In your own terminal: `node scripts/supabase-production-bootstrap.mjs` (hidden prompts for the
   `postgres` password, the access token and the two new login passwords). Keep the result file.
3. `node scripts/supabase-production-bootstrap.mjs --verify-only` must pass.
4. First encrypted backup and test restore (runbook section 4). Free plan: no automatic backups.

### 2. Secrets (your terminal, values to the password manager)
- `openssl rand -base64 32` → `AITHERLY_LOCAL_KEK` (Render worker and Vercel production, identical).
- `openssl rand -base64 48` → `AUTH_SECRET` (Vercel production).
Claude did not generate these: a value generated here would pass through this session.

### 3. OpenRouter
1. Create a **new production key** (not the benchmark key) with a **USD 20 monthly** limit.
   The current key is a free-tier key with a USD 100 lifetime limit: not for production.
2. Add credits (enough for one month at the ceiling). Do not buy a plan.
3. Settings → Privacy: disable training and prompt logging; enable "Zero Data Retention endpoints only".
4. Then ask Claude to re-run the Sonnet benchmark (about USD 0.05) before changing any tier.

### 4. Paystack
1. Test mode → API keys: copy `sk_test_…` and `pk_test_…` into Render worker and Vercel production as
   `PAYSTACK_TEST_SECRET_KEY` / `PAYSTACK_TEST_PUBLIC_KEY`. Do **not** add the live keys anywhere yet.
2. Test mode webhook URL: `https://app.theaitherly.com/api/v1/billing/webhooks/paystack`.
3. Later, for USD collection: request USD (domiciliary) settlement from Paystack. Until then NGN collection
   stays on.
4. Live payments need your explicit approval: then live keys + live webhook + `PAYSTACK_MODE=live` +
   `PAYMENTS_LIVE_APPROVED=true`, and one small real purchase you make yourself.

### 5. Resend
Domain `mail.theaitherly.com` is already verified (staging). Create a **production** sending key restricted
to that domain → `RESEND_API_KEY` (Render worker). `EMAIL_FROM=Aitherly <no-reply@mail.theaitherly.com>`.

### 6. OAuth (separate production apps)
- Google: Web client, redirect `https://app.theaitherly.com/api/v1/auth/oauth/google/callback`;
  consent screen with the privacy and terms URLs → `GOOGLE_CLIENT_ID/SECRET` (Vercel production).
- GitHub: OAuth app, callback `https://app.theaitherly.com/api/v1/auth/oauth/github/callback`
  → `GITHUB_CLIENT_ID/SECRET` (Vercel production).

### 7. Zoho
Create the aliases used as `SUPPORT_EMAIL`, `PRIVACY_EMAIL`, `BILLING_EMAIL`, `CONTACT_INBOX`.

### 8. Render
The Render CLI token on this machine has expired, so Claude could not check the workspace.
New → Blueprint → `Sochimazuru/Aitherly`, branch `main`, path `deploy/production/render.yaml`, after the
PR is merged. Confirm the plan shows only the two `*-prod` services in project Aitherly / environment
production (PHLife untouched). Fill the prompted secrets. Starter plan costs money: your approval.

### 9. Vercel (`aitherly-web`)
The Vercel CLI is not installed here. Set the Production variables listed in `PRODUCTION_SETUP.md`
section 4, then deploy `main`.

### 10. DNS change sheet (Wix; do not change nameservers)
Values come from the dashboards: Claude has not invented any.

| Record | Type | Value | Source |
|---|---|---|---|
| `app.theaitherly.com` | CNAME (or A) | shown by Vercel → Domains after adding the domain | Vercel |
| `sites.theaitherly.com` | CNAME | the site host's `*.onrender.com` name | Render → Custom domains |
| `*.sites.theaitherly.com` | CNAME | the same `*.onrender.com` name | Render → Custom domains |
| `_acme-challenge.sites.theaitherly.com` (if Render asks) | CNAME | shown by Render for the wildcard certificate | Render |

Keep unchanged: Zoho MX, the single SPF TXT record (do not add a second one), Zoho and Resend DKIM,
the SendGrid records, and the Resend records on `mail.theaitherly.com`.

---

## C. Release gates

All must be true before customer traffic. Status is as of this commit.

| Gate | Status |
|---|---|
| Unit + integration tests, typecheck, lint, production build, e2e, secret scan | see PR #1 description (results of this run) |
| Production bootstrap rehearsal (local, PostgreSQL 17) | **passed 69/69** (21 migrations, 21 of 21 verification checks) |
| Production database bootstrapped and `--verify-only` passes | owner (B1) |
| First encrypted backup taken, copied off-site, test-restored | owner (B1) |
| Production OpenRouter key with USD 20 monthly limit, ZDR-only account setting | owner (B3) |
| Paystack test keys in services; live keys absent; one test checkout end to end with the USD/NGN dialog | owner (B4), then check |
| OAuth production apps; Google and GitHub sign-in work on `app.theaitherly.com` | owner (B6), then check |
| Render and Vercel deployed from merged `main`; site host `/health` ok; worker `ready` log | owner (B8, B9) |
| DNS records added; HTTPS valid on `app.` and a test `<slug>.sites.` page | owner (B10), then check |
| `/admin` works for the allow-listed account only | check |
| Footer exactly `© 2026 Aitherly`; operator only in the legal pages | done (tested) |
| Live payments | **off** until your explicit approval |
