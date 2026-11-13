# Infrastructure audit: Vercel and Supabase readiness

**Date:** 2026-11-13
**Scope:** read-only audit of `/mnt/c/Users/XPS/Desktop/Aitherly`. No files were changed apart from this report. Nothing was installed or deployed, no cloud resources were created, and no credentials or databases were touched.

**Branch state at audit time:**
- Branch `feat/aitherly-production-transition`, created from `feat/aitherly-v1-demo` at commit `7ba31ea`.
- The branch has uncommitted work from the production-transition task. That work is listed in §0 and evaluated together with the committed code.
- Environment variables are reported by **name only**.

---

## 0. Uncommitted work included in this audit

All of this is on disk and uncommitted:

| Item | Status |
|---|---|
| `db/migrations/0015_payments.sql` | Payments, refunds, provider plan codes and per-currency prices. Also a guard that one database holds only test **or** only live payment data. |
| `packages/core/src/payments/*` | Paystack and Flutterwave adapters behind one `PaymentGateway` port, plus the payments service: checkout, server-side verification, webhooks, renewals, grace periods, cancellation and refunds. |
| `apps/web/app/api/v1/billing/webhooks/{paystack,flutterwave}` | Webhook endpoints that verify the raw request body before parsing it. |
| `tests/integration/payments.test.ts` | Tested against a local Paystack contract server. **19/19 passed** on 2026-11-13. Not yet run against the real Paystack API, because no rotated test key is configured. |
| `components/site/site-nav.tsx` | Fixes a 288 px horizontal overflow on public pages at phone width, found by the route crawl. |

---

## 1. Framework, package manager, build and start

| Item | Finding |
|---|---|
| Framework | Next.js 15.5 (App Router), React 19 and Tailwind 4, in `apps/web`. |
| Language | TypeScript. Workspace packages are consumed as TS source through `transpilePackages`. |
| Monorepo | pnpm 9.15.4 workspaces plus Turborepo 2.6. |
| Node | Requires 20.11 or later. |
| Processes | 3 apps:<br>• `apps/web` (Next.js)<br>• `apps/worker` (long-running Node loop)<br>• `apps/site-host` (plain Node HTTP server for published pages) |

**Web build and start commands:**
- `pnpm --filter @aitherly/web build` runs `AITHERLY_LOCAL_BUILD=true next build`.
- `start:local` runs `next start -p 3000 -H 127.0.0.1`.
- Problem: the only build script hard-codes `AITHERLY_LOCAL_BUILD=true`, so a production build needs its own script (see §13).

**Worker and site host:** both start with `tsx src/index.ts`, which runs TypeScript at runtime. There is no compile step.

**Root scripts:** `dev`, `db:start|stop|migrate|seed|reset`, `typecheck`, `lint`, `test`, `test:e2e`, `screenshots` and `crawl`.

## 2. Database

| Item | Finding |
|---|---|
| Technology | PostgreSQL 17. Locally it runs from embedded binaries on port 54329. `docker-compose.yml` offers `postgres:17.5` as an alternative, but it has not been exercised. |
| ORM | **None.** Raw SQL through `pg` (node-postgres) in `packages/db`. |
| Access model | The app logs in as `app_login` (NOINHERIT, no table privileges). Every query runs inside `withTx`, which:<br>• opens a transaction;<br>• sets `app.workspace_id` and `app.user_id` with transaction-local `set_config`;<br>• switches to one module role with `SET LOCAL ROLE` (one of 12 module roles).<br>RLS is forced on every tenant table and fails closed. |
| Schemas | `core`, `billing`, `audit`, `runtime`, `jobs`, `infra`, `agents`, `design`, `founder`, `growth`.<br>Nothing lives in `public` except `public.schema_migrations`. |
| Migrations | 15 ordered SQL files in `db/migrations`, applied by `db/migrate.ts` and recorded in `public.schema_migrations`.<br>Each file runs in its own transaction, as `DATABASE_OWNER_URL`.<br>Migration `0001` creates the roles and the `pgcrypto` extension. |
| Seed | `db/seed.ts` creates demo personas, workspaces and sample data. `ensurePlatform()` (`packages/platform`) registers the platform agents at process start. |
| Pools | One pool for the app (max 24 connections) and one for the site host (max 6). |
| Realtime | No `LISTEN/NOTIFY` in the code paths:<br>• The worker polls `jobs` using `SKIP LOCKED`.<br>• The run-events stream (SSE) polls the database every 350 ms and supports `Last-Event-ID` resume. |
| Backups | None automated. This is a local database only. |

## 3. Authentication

**Port:** `IdentityProvider` (`packages/core/src/identity.ts`). Its `verify(input)` method returns an `IdentityAssertion` (provider, subject, email, name).

**Only implementation:** `DemoIdentityProvider`. It is refused in these cases:
- `AITHERLY_DEMO_AUTH=false`;
- `NODE_ENV=production`, unless `AITHERLY_LOCAL_BUILD=true` **and** `WEB_URL` is a loopback address. A deployed URL can therefore never enable it.

**Sessions:**
- A random 32-byte token is sent in an `aitherly_session` cookie (HttpOnly, SameSite=Lax, Secure on https).
- Only its SHA-256 hash is stored, in `core.session`.
- The session lasts 14 days. Revocation is supported.
- Application roles cannot read the session table. Access goes through SECURITY DEFINER functions only.

**Users:** `core."user"` has a unique `(idp_provider, idp_subject)` and a unique lower-case email. There is only **one identity per user**, so the table supports no account linking yet.

**Authorization:** in the application layer, a role × action policy (owner, admin, member, viewer). In the database, RLS uses `app.user_id` and `app.workspace_id`, which the server sets.

**Not implemented:**
- passwords;
- Google and GitHub OAuth;
- email verification;
- password reset;
- account linking;
- auth rate limiting.

These are the "complete production authentication" requirement and are not started.

**Implication for Supabase:** RLS **does not depend on a Supabase JWT or `auth.uid()`**. The server sets the context, so authentication can be replaced without touching the RLS policies.

## 4. Supabase references

There is **no Supabase code, dependency or configuration**. Supabase appears only in architecture documents:

| Document | Reference |
|---|---|
| `architecture/architecture-decisions.md` (ADR-005) | Recommended **Supabase Auth for authentication only**, with workspaces, memberships and roles kept in Aitherly's own Core tables. |
| `architecture/architecture-decisions.md` | Lists Supabase as a candidate managed Postgres. |
| `architecture/implementation-specification.md` (R11) | Requires locking down Supabase's auto-generated Data API if Supabase is chosen. |
| `architecture/build-versus-reuse.md` | Retires the source product's browser-side Supabase reads (BR-G3) and provisionally reuses Supabase Auth (BR-G12). |

## 5. Background processes

| Process | What it does | Hosting need |
|---|---|---|
| `apps/worker` | • Claims run jobs every loop (configurable concurrency, default 6).<br>• Executes agent runs: multi-step, can take minutes, with memoised steps and crash recovery.<br>• Dispatches the outbox.<br>• Runs a recovery sweep every 10 s: stale leases, orphans, waking waiting runs.<br>• Expires credit grants.<br>• Ends lapsed subscriptions (uncommitted code). | **Always-on process.** Not a request handler. |
| `apps/site-host` | Serves published landing pages from Postgres on a **separate origin**, with a strict CSP and no scripts or cookies. It also accepts waitlist form posts. | A small HTTP service on its own registrable domain. |
| SSE `/runs/[id]/events` | Streams run progress to the browser by polling the database every 350 ms. | Long-lived HTTP response. The client resumes with `Last-Event-ID` after a disconnect. |
| Scheduled jobs | No cron. All periodic work runs inside the worker's 10-second loop. | Needs the worker, or an equivalent scheduler. |

## 6. File uploads, object storage and images

**Everything is stored in Postgres.** No object storage is integrated.

| Data | Where it is stored |
|---|---|
| Published pages | `infra.artifact` and its versions (sanitised HTML). A `StorageAdapter` port exists, but its only implementation is Postgres. |
| Design exports | HTML, layer-tree JSON and PNG. PNGs are rendered **in the browser** and posted as a base64 `data:` URL, up to 6,000,000 characters, then stored in the database. |
| Uploads | None. No user upload endpoints exist (no multipart routes). |

There is no server-side image processing (no `sharp`, no headless browser in production code). The marketing hero video is loaded from an external CloudFront URL. The Geist font is read from `node_modules/geist` at runtime and embedded into frames and exports.

## 7. Environment variable names

**Committed** (`.env.example` and `packages/config`):
- **Database:**
  - `AITHERLY_PG_MODE`
  - `AITHERLY_PG_PORT`
  - `PG_SUPERUSER_PASSWORD`
  - `APP_LOGIN_PASSWORD`
  - `SITE_LOGIN_PASSWORD`
  - `DATABASE_OWNER_URL`
  - `DATABASE_URL`
  - `SITE_DATABASE_URL`
- **Application:**
  - `AITHERLY_LOCAL_KEK`
  - `AITHERLY_DEMO_AUTH`
  - `AITHERLY_LOCAL_BUILD`
  - `AITHERLY_PROVIDER_MODE` (the schema accepts only `mock`)
  - `MOCK_STREAM_DELAY_MS`
  - `WEB_URL`
  - `SITE_HOST_URL`
  - `SITE_HOST_PORT`
  - `WORKER_CONCURRENCY`
  - `NODE_ENV`
  - `AITHERLY_DIST_DIR` (build only)

**Uncommitted** (payments):
- `PAYMENTS_PROVIDER`
- `PAYSTACK_MODE`
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_PUBLIC_KEY`
- `PAYSTACK_WEBHOOK_SECRET`
- `PAYSTACK_CURRENCY`
- `PAYMENTS_LIVE_APPROVED`
- `PAYSTACK_API_BASE` (loopback test only)
- `FLUTTERWAVE_MODE`
- `FLUTTERWAVE_SECRET_KEY`
- `FLUTTERWAVE_PUBLIC_KEY`
- `FLUTTERWAVE_WEBHOOK_HASH`
- `FLUTTERWAVE_API_BASE` (loopback test only)

The local `.env` holds 16 committed names. No provider credential of any kind is set: no Paystack, AI, research, email or OAuth key.

## 8. Email and password reset

- `EmailProvider` port with only a `mockEmail` adapter. It logs a masked recipient and the subject, and sends nothing.
- Invitations and notification emails go through the mock.
- **There is no password reset flow and no email verification**, because there are no passwords.
- No email provider SDK is installed. No SPF, DKIM or DMARC records are prepared.

## 9. Payments and webhooks

| Item | Status |
|---|---|
| Committed | Mock provider only: local checkout page, a signed mock webhook, idempotent grants and a credit ledger with reconciliation. |
| Uncommitted | Paystack adapter (checkout initialisation, verification, plans, subscription disable, manage link, refunds, HMAC-SHA512 webhook check) and Flutterwave adapter, with tests (§0). |
| Webhook URLs | `<WEB_URL>/api/v1/billing/webhooks/paystack`<br>`<WEB_URL>/api/v1/billing/webhooks/flutterwave` |
| Webhook needs | • Raw request body (Next route handler `req.text()` works on Vercel).<br>• A public HTTPS URL.<br>• No authentication cookie.<br>• Fast response; the provider API is re-verified in-request (a few hundred ms). |
| Mode safety | • Test keys work only in test mode, and live keys only in live mode.<br>• Live mode requires `PAYMENTS_LIVE_APPROVED=true` and an https `WEB_URL`.<br>• A database stays tied to the first mode it is used with. |
| Mock checkout | Refused unless `PAYMENTS_PROVIDER=mock`, and in production builds unless the build is local. |

## 10. Is Vercel suitable without architectural changes?

**For `apps/web`: yes, with small changes.**

| Topic | Assessment |
|---|---|
| Next.js App Router, route handlers, rewrites, headers | Native on Vercel. |
| Monorepo | Supported. Set the Root Directory to `apps/web`; pnpm workspaces are detected. |
| Build script | Needs a separate production build script that does not set `AITHERLY_LOCAL_BUILD` (§13). |
| Database connections | A per-instance pool of 24 is too large for serverless. Use Supabase's **transaction pooler** and lower `max` to about 3–5 per instance.<br>Transaction pooling is **compatible** with the access model: `SET LOCAL ROLE` and `set_config(..., true)` are both transaction-scoped, and `pg` uses unnamed prepared statements by default. |
| SSE run stream | Works, but each open stream is a long-running function that polls the database every 350 ms. When the function's maximum duration ends, the stream is cut and the client resumes with `Last-Event-ID`.<br>This costs function time and database queries per viewer. An optional later improvement is Supabase Realtime, or a longer poll interval. |
| Request body limit | Vercel limits function request bodies to **4.5 MB**. The design **PNG export accepts up to about 6 MB** of base64, so large exports would fail.<br>Fix: upload directly to object storage with a signed URL (§6), or lower the limit. |
| In-memory rate limiters | The contact-form burst limit is per process, so it is ineffective across serverless instances. The database-backed limit still applies.<br>Authentication rate limits, when built, must be database- or Redis-backed. |
| Runtime font read | `embeddedFontCss()` reads `geist` from `node_modules` at runtime. Confirm Vercel's output file tracing includes it. If not, add `outputFileTracingIncludes`. |

**For `apps/worker`: no.** It is a persistent polling process with multi-minute runs. Vercel Functions are request-scoped with a maximum duration, and Vercel Cron runs at most once per minute on paid plans. Moving the worker onto Vercel would require an architectural change: a durable queue product plus breaking runs into resumable steps. **Recommendation: do not move it. Host it as a container.**

**For `apps/site-host`: not as-is.** It is a plain Node `http` server. It could become a second, very small Vercel project (a catch-all route handler) on its own domain. Alternatively, run it next to the worker. It must stay on a **separate registrable domain**, because it serves user-generated HTML.

## 11. Modules that need a persistent worker or separate hosting

| Component | Needs |
|---|---|
| Agent runs (all modules: founder, design, agents, growth), outbox, recovery sweeps, grant expiry, subscription sweep | The **worker**, always on. One instance is enough at launch. It can scale horizontally safely, because `SKIP LOCKED` claims plus leases prevent double processing. |
| Published landing pages and waitlist form | The **site host**, on a separate origin. |
| Everything else (UI, API, webhooks, auth callbacks) | Vercel. |

## 12. Deployment, Docker and CI/CD

| Item | Status |
|---|---|
| Dockerfiles | **None.** |
| `docker-compose.yml` | Postgres only, for local use, and never exercised. |
| CI/CD | **None.** No `.github/workflows` or other CI configuration. |
| Vercel configuration | None (no `vercel.json`, no `.vercel/`). |
| Documents | `DEPLOYMENT_STATUS.md` says "Not deployed". It lists the provider decisions deferred by the owner (ADR-005 auth, ADR-013 domain, ADR-014 billing, ADR-016 hosting). |

## 13. Security and production-readiness blockers

**Blockers (must be fixed before public launch):**
1. **No production authentication.** Only demo sign-in exists, and it is correctly refused when deployed. The deployed app therefore cannot sign anyone in yet.
2. **AI providers are mocks only.** The `AITHERLY_PROVIDER_MODE` schema rejects any value but `mock`, so the deployed app would produce simulated output.
3. **Key management:**
   - `AITHERLY_LOCAL_KEK` comes from the environment, and no cloud KMS adapter exists.
   - The `KmsAdapter` port exists.
   - Production BYOK (bring-your-own-key) encryption needs a managed KMS, or at minimum a dedicated secret.
4. **Production build script:** `build` sets `AITHERLY_LOCAL_BUILD=true`. Demo auth still stays off for a non-loopback `WEB_URL`, but the flag must not be set on deployed builds. Add a `build:prod` script.
5. **Supabase role model must be verified in a staging project:**
   - Migration `0001` runs `CREATE ROLE aitherly_owner NOLOGIN BYPASSRLS`, then `SET ROLE aitherly_owner`, and creates the `LOGIN` roles `app_login` and `site_login` (local superuser).
   - On Supabase, `postgres` is **not** a superuser. Supabase's current docs show `postgres` creating a `bypassrls` role (`create role backup_reader login password '…' bypassrls;`), but older community reports say it fails. Test it.
   - In PostgreSQL 16 and later, the creator of a role may also need an explicit `GRANT aitherly_owner TO postgres` before `SET ROLE` works.
   - `GRANT CREATE ON DATABASE` and `CREATE EXTENSION pgcrypto` are expected to work. `pgcrypto` is pre-installed in the `extensions` schema.
   - The login roles need passwords, set outside Git.
6. **Supabase Data API exposure:**
   - Supabase grants `anon` and `authenticated` access to new tables in `public` by default, which would expose `public.schema_migrations` through PostgREST.
   - Either disable the Data API or remove `public` from its exposed schemas, revoke those grants, and keep all Aitherly schemas unexposed (R11).
7. **No backups or restore procedure.** Use Supabase daily backups, with PITR (point-in-time recovery, a paid add-on) for production, and run a tested restore before launch.
8. **No email provider.** Verification, password reset, receipts and invitations cannot be delivered.
9. **No CI.** Typecheck, lint, the boundary check and tests run only by hand.
10. **No error monitoring or uptime monitoring.**

**Important but not blocking:**

| Issue | Note |
|---|---|
| 4.5 MB Vercel body limit vs. 6 MB PNG export | See §10. |
| In-memory rate limiter | Ineffective on serverless. |
| Pool size | Too large for serverless. |
| Site host | Needs its own domain plus a CDN. |
| Worker and site host run TypeScript through `tsx` at runtime | Acceptable in a container. A compiled build is preferable. |
| Hero video loaded from a third-party CloudFront URL | Move to owned storage or a CDN. |
| Legal pages, cookie consent, help centre and `/app/settings/security` | Not built. The baseline crawl returns 404 for these planned routes. |
| Integration tests drop and recreate their own database | Run them only against local or CI Postgres, never against Supabase. |

**Strengths to keep:**
- Forced RLS with a fail-closed context and composite same-workspace foreign keys.
- Session tokens stored only as hashes.
- Same-origin check on every mutating API route.
- Signed, idempotent webhooks.
- Sanitised generated HTML, a strict CSP on published pages and a separate origin for the site host.
- An insert-only audit log.
- BYOK keys that never silently fall back to the platform key.

---

## Recommended Vercel deployment architecture

```
                 ┌──────────── Vercel (project "aitherly-web") ────────────┐
 app.<domain> ──►│ Next.js apps/web: pages, /api/v1/*, auth callbacks,      │
                 │ payment webhooks, SSE (resumable)                        │
                 └──────────────┬───────────────────────────────────────────┘
                                │ DATABASE_URL → Supabase transaction pooler (6543)
                 ┌──────────────▼───────────────────────────────────────────┐
                 │ Supabase project (Postgres 17 where offered)              │
                 │  • Aitherly schemas + RLS (Data API off / not exposed)    │
                 │  • Storage buckets: exports (private, signed URLs),       │
                 │    media (public via CDN)                                 │
                 │  • Daily backups, PITR on production                      │
                 └──────────────▲───────────────────────────────────────────┘
                                │ direct or session-pooler connection
                 ┌──────────────┴───────────────────────────────────────────┐
 pages.<other  ─►│ Container host (Railway, Render or Fly.io, same region): │
 domain>         │  • apps/worker (1+ instances, always on)                 │
                 │  • apps/site-host (public HTTP, own registrable domain)  │
                 └──────────────────────────────────────────────────────────┘
```

**Web on Vercel:**
- Root Directory `apps/web`.
- Install command: `pnpm install --frozen-lockfile`.
- Build command: a new `build:prod` script (plain `next build`, no local flags).
- Preview deployments use the **staging** Supabase project, never production.
- Set the function region next to the Supabase region.

**Worker and site host:** a container host in the same region as Supabase. Supabase Edge Functions (short-lived Deno functions) are not a fit for the worker.
- The worker connects through the **session pooler or a direct connection**. Supabase direct connections use IPv6 unless the IPv4 add-on is enabled, so the session pooler is the simplest choice.
- The site host can alternatively become a tiny second Vercel project on its own domain.

**Domains:**
- App: for example `app.aitherly.<tld>`.
- Published pages: a **separate registrable domain**, not a subdomain of the app domain.
- `botfrogbase.com` could carry either one temporarily, but only with the owner's approval and no DNS changes until then.

## Recommended Supabase integration and migration plan

1. **Use Supabase as managed Postgres first.** Keep the existing SQL migrations, roles, RLS and the `pg` access layer. Do **not** add the Supabase JS client to the browser, and do not adopt Supabase RLS conventions (`auth.uid()`). The existing server-set context is stronger for this design.
2. **Create two Supabase projects**, `aitherly-staging` and `aitherly-production`. Test and live payment data then live in separate databases, as the payments design requires.
3. **Staging dry run of the migrations.** Run `db/migrate.ts` with `DATABASE_OWNER_URL` set to the `postgres` connection string, and confirm that `0001` succeeds (§13 item 5). If `BYPASSRLS` or `SET ROLE` fails, write a small Supabase-specific preamble migration, for example `GRANT aitherly_owner TO postgres`. Do not weaken the RLS model.
4. **Set passwords** for `app_login` and `site_login` in the database (outside Git), and build `DATABASE_URL` and `SITE_DATABASE_URL` for the pooler with those users.
5. **Lock down the Data API:** disable it, or expose no schemas. Revoke `anon` and `authenticated` grants on `public.schema_migrations`. Confirm with an unauthenticated PostgREST request that nothing is readable.
6. **Do not run `db/seed.ts` in production.** Demo personas are local only. Run `ensurePlatform()` at worker start, as now.
7. **Storage:** add a Supabase Storage adapter behind the existing `StorageAdapter` port. Then:
   - move design exports to direct uploads with signed URLs, which also removes the 4.5 MB body-limit problem;
   - keep published-page HTML in Postgres, since it is small and versioned, or move it to Storage later.
8. **Authentication, still to decide.** RLS does not depend on the identity provider, so either option fits behind the existing `IdentityProvider` port while Aitherly keeps its own sessions, workspaces and roles:
   - **(a) Supabase Auth as the identity provider.** Matches the ADR-005 recommendation. Google, GitHub and email/password are hosted. Production email needs custom SMTP. Account linking follows Supabase's identity-linking rules.
   - **(b) An in-app library**, such as `openid-client` plus Argon2id. Full control over linking rules, more code to own.

   The owner's authentication brief asked for in-app account-linking rules. Either option can meet them. This is an owner decision, so it is not assumed here.
9. **Backups:** enable PITR on production and schedule a restore test into a scratch project before launch.
10. **Data migration from the existing local database: none recommended.** Local data is demo and test data. Production starts empty apart from reference data, which the migrations create.

## Environment variable names for staging and production

Values go in the Vercel and container-host secret managers. Names marked † are already defined in code; the rest are needed for features not yet built, and their final names depend on the provider chosen.

| Group | Vercel (web) | Worker | Site host |
|---|---|---|---|
| Runtime | `NODE_ENV`† `WEB_URL`† `SITE_HOST_URL`† | `NODE_ENV`† `WEB_URL`† `WORKER_CONCURRENCY`† | `NODE_ENV`† `SITE_HOST_PORT`† (or `PORT`) |
| Database | `DATABASE_URL`† (transaction pooler, `app_login`) | `DATABASE_URL`† (session pooler or direct) | `SITE_DATABASE_URL`† (`site_login`) |
| Migrations (CI or one-off job only) | `DATABASE_OWNER_URL`† | — | — |
| Keys | `AITHERLY_LOCAL_KEK`† until a KMS adapter exists, then `KMS_KEY_ID` plus provider credentials | same | — |
| Safety flags | `AITHERLY_DEMO_AUTH`†=false. `AITHERLY_LOCAL_BUILD`† unset. | same | — |
| AI | `AITHERLY_PROVIDER_MODE`† plus planned provider keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`) and research (`EXA_API_KEY` or `TAVILY_API_KEY`) | same (runs execute in the worker) | — |
| Payments | `PAYMENTS_PROVIDER`† `PAYSTACK_MODE`† `PAYSTACK_SECRET_KEY`† `PAYSTACK_PUBLIC_KEY`† `PAYSTACK_WEBHOOK_SECRET`† `PAYSTACK_CURRENCY`† `PAYMENTS_LIVE_APPROVED`†, and the `FLUTTERWAVE_*`† names if used | `PAYMENTS_PROVIDER`† and the `PAYSTACK_*`† names (subscription sweep) | — |
| Auth (planned) | `AUTH_SECRET` `GOOGLE_CLIENT_ID` `GOOGLE_CLIENT_SECRET` `GITHUB_CLIENT_ID` `GITHUB_CLIENT_SECRET`. With Supabase Auth instead: `SUPABASE_URL` `SUPABASE_ANON_KEY` (server only, as an identity provider) | — | — |
| Storage (planned) | `SUPABASE_URL` `SUPABASE_SERVICE_ROLE_KEY` (server only, never `NEXT_PUBLIC_`) `STORAGE_BUCKET_EXPORTS` `STORAGE_BUCKET_MEDIA` | same, if the worker writes exports | — |
| Email (planned) | `EMAIL_PROVIDER` `RESEND_API_KEY` (or Postmark or SES equivalent) `EMAIL_FROM` | same (notification email from runs) | — |
| Monitoring (planned) | `SENTRY_DSN` `NEXT_PUBLIC_POSTHOG_KEY` (loaded only after consent) | `SENTRY_DSN` | `SENTRY_DSN` |

**Staging and production differences:**
- Staging uses `PAYSTACK_MODE=test` with `sk_test_` and `pk_test_` keys, plus the staging Supabase project.
- Production uses `PAYSTACK_MODE=live`, `PAYMENTS_LIVE_APPROVED=true` (only after the owner approves) and the production Supabase project.
- No variable is shared between the two.

## Safe deployment sequence

1. **Commit and review** the in-progress production-transition work on its branch. Add a CI workflow (typecheck, lint, boundary check, unit and integration tests against a CI Postgres).
2. **Code prerequisites:**
   - a `build:prod` script;
   - pool size from configuration;
   - a Storage adapter plus signed-URL export upload;
   - a database-backed rate limiter;
   - a `Dockerfile` (or Nixpacks configuration) for the worker and site host.
3. **Create the staging Supabase project**, with owner approval for the account.
4. **Run the migration dry run** on staging (§ plan steps 3–5). Fix any role or privilege incompatibility with a Supabase preamble migration. Lock down the Data API.
5. **Deploy the worker and site host to staging** on the container host. Check the `/health` endpoints.
6. **Deploy the web app to a Vercel staging environment** (preview or a staging project) using the staging variables. Keep `AITHERLY_DEMO_AUTH=false`.
7. **Staging validation:**
   - the route crawl (`scripts/crawl.mjs` with `WEB_URL` pointed at staging);
   - browser journeys;
   - a Paystack **test-mode** lifecycle, with the webhook URL registered in the Paystack test dashboard;
   - authentication flows, once built;
   - an RLS cross-tenant probe;
   - a PostgREST exposure probe;
   - a backup-restore test.
8. **Create the production Supabase project:** enable PITR and run the migrations. Seed nothing beyond the reference data in the migrations.
9. **Production deployment,** to protected URLs first: the worker and site host, then web, all behind Vercel deployment protection until the owner approves launch.
10. **DNS,** only with owner approval: attach the app domain to Vercel and the published-pages domain to the site host. Then register the production OAuth callbacks and payment webhooks.
11. **Live payments last:** switch to `PAYSTACK_MODE=live` with the live keys and `PAYMENTS_LIVE_APPROVED=true`, after the merchant account is approved and the owner explicitly approves the cutover.
12. **Rollback:**
    - Vercel instant rollback to the previous deployment.
    - The container host keeps the previous image.
    - Migrations are forward-only and additive. Take a backup or PITR marker before each production migration.

---

**Sources consulted for Supabase role behaviour:**
- [Supabase: Roles, superuser access and unsupported operations](https://supabase.com/docs/guides/database/postgres/roles-superuser)
- [Supabase: pg_dump fails with "query would be affected by row-level security policy"](https://supabase.com/docs/guides/troubleshooting/pg_dump-fails-with-query-would-be-affected-by-row-level-security-policy-1d5783.md)
- [Supabase blog: Postgres roles and privileges](https://supabase.com/blog/postgres-roles-and-privileges)
- [PostgreSQL 17: CREATE ROLE](https://www.postgresql.org/docs/17/sql-createrole.html)

Vercel limits mentioned here (4.5 MB request body, function maximum duration, cron frequency) should be confirmed against Vercel's current plan documentation when choosing the plan.
