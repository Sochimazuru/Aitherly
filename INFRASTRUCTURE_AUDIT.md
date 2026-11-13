# Infrastructure audit: Vercel and Supabase readiness

**Date:** 2026-11-13
**Scope:** read-only audit of `/mnt/c/Users/XPS/Desktop/Aitherly`. No files were changed apart from this report. Nothing was installed or deployed, no cloud resources were created, and no credentials or databases were touched.

**Branch state at audit time:**
- Branch `feat/aitherly-production-transition`, created from `feat/aitherly-v1-demo` at commit `7ba31ea`.
- The production-transition work listed in §0 was uncommitted when this audit was first written. It has since been committed as `902c311`.
- §14 was added on the same day: a read-only review of the linked Supabase staging project.
- Environment variables are reported by **name only**.

---

## 0. Production-transition work included in this audit

Uncommitted when the audit was first written; now committed in `902c311`:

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
5. **Supabase role model:** largely resolved by the staging review (§14).
   - `BYPASSRLS` role creation is allowed, because Supabase's `postgres` role itself has `BYPASSRLS`.
   - **`SET ROLE aitherly_owner` will fail** unless `postgres` is first granted membership with `SET`.
   - A one-statement preamble is needed before migration `0001`. See §14.4.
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

## 14. Supabase staging review (2026-11-13, read-only)

### 14.0 How this was checked

**Method:**
- Local Supabase CLI link files.
- One read-only CLI call (`projects list`).
- Read-only Supabase Management API `GET` calls. The token was read from `~/.supabase/access-token` straight into the request header and never printed.
- Supabase's Postgres image source (`supabase/postgres`, commit `16f8970`, 2026-11-12).
- Supabase documentation.

**What was not done:**
- No SQL was executed against the remote database.
- No remote roles or settings were changed.
- No migration was run.

### 14.1 CLI, link and project

| Check | Result |
|---|---|
| CLI | Used through `npx` (cached `supabase` 2.121.0, not on `PATH`). The link metadata was written by CLI 3.1.0. Update the CLI before running any database command. |
| Authenticated | **Yes.** `~/.supabase/access-token` is present (permissions `600`), and `projects list` succeeded. |
| Linked project | **Yes.** `supabase/.temp/project-ref` = `jbjhkvvuhrxdzegmdeuo`, name **`aitherly-staging`**, `linked: true`. It is the only project in the organisation. |
| Repository files | The CLI created `supabase/.temp/`, which is **not git-ignored** yet. Its `pooler-url` holds a connection string with a username but no password. Add `supabase/.temp/` to `.gitignore` before any commit. |
| Status | `ACTIVE_HEALTHY`, created 2026-11-13 10:48 UTC. |
| Region | **`eu-west-1` (Ireland).** Choose the Vercel function region and the worker host region to match, for example Vercel `dub1`. |
| Postgres | **17.11.0.019** (engine 17, GA channel). This matches local development (Postgres 17). |
| Plan | **Free.** No point-in-time recovery, no stored backups yet (WAL-G enabled, 0 backups) and a small compute size. Free projects pause after inactivity. Acceptable for staging, not for production. |

### 14.2 Connection options

| Endpoint | Host and port | Mode | Use for |
|---|---|---|---|
| Direct | `db.<ref>.supabase.co:5432` | No pooler. IPv6 only unless the IPv4 add-on is enabled. | Not usable from WSL or most container hosts without IPv6. |
| Shared pooler, session mode | `aws-0-eu-west-1.pooler.supabase.com:5432` (the CLI's `pooler-url`) | Session | **Migrations** (`DATABASE_OWNER_URL`), the **worker**, the **site host** |
| Shared pooler, transaction mode | `aws-0-eu-west-1.pooler.supabase.com:6543` (Management API: `pool_mode: transaction`) | Transaction | **Vercel web functions** (`DATABASE_URL`) |

**Usernames on the shared pooler:** `<role>.<project-ref>`, for example `app_login.jbjhkvvuhrxdzegmdeuo`. Custom roles need no registration: the pooler looks up the role's credentials in Postgres when connecting. Supabase sets `password_encryption = scram-sha-256`, which the pooler requires.

**Transaction-mode compatibility (confirmed by code review):**
- `withTx` sets the tenant context with transaction-local `set_config(…, true)` and switches role with `SET LOCAL ROLE`. Both reset at `COMMIT`, which is exactly what transaction pooling needs.
- `pg` uses unnamed statements; no `name:` prepared statements exist in the code.
- No `LISTEN/NOTIFY`, advisory session locks or temporary tables are used.

**Pool sizing (code change needed later; the size is hard-coded today):**
- `packages/db` creates `max: 24` (app) and `max: 6` (site).
- Under Vercel, each function instance would open up to 24 connections to the pooler. Make `max` configurable: about 3 per web instance, 10–20 for the worker.
- The pooler's client limit depends on the compute size. Supabase manages it on Free.

**SSL:**
- The project's **SSL enforcement is off** (`ssl-enforcement: database=false`).
- The installed `pg-connection-string` 2.14.1 treats `sslmode=require` as **full verification** (`verify-full`). Connections therefore need Supabase's CA certificate, through `sslrootcert=<path>` in the connection string or code.
- Recommended:
  - turn on SSL enforcement (approval A6);
  - use `sslmode=verify-full` with the Supabase CA bundled into each service;
  - never use `sslmode=no-verify`.

**Network restrictions:** none (`0.0.0.0/0` and `::/0`). Vercel has no fixed outbound IPs on standard plans, so an IP allow-list is only practical for the worker or migration hosts. Strong role passwords and SSL are the primary controls.

### 14.3 Data API exposure

| Setting | Current value |
|---|---|
| Exposed schemas | `public, graphql_public` (default) |
| `db_extra_search_path` | `public, extensions` |
| API keys present | legacy `anon` and `service_role`, new `publishable` and `secret` |
| Default privileges | Supabase's image runs `alter default privileges in schema public grant all on tables to postgres, anon, authenticated, service_role` (init script `00000000000000-initial-schema.sql`, lines 40–42), and the same for `graphql_public`. |

**Risk:**
- Aitherly's migration runner creates `public.schema_migrations` as `postgres`. Under these default privileges, `anon` (the publishable key) would get `ALL` on that table through the REST and GraphQL APIs: it could read, insert and delete migration records.
- All other Aitherly objects live in non-exposed schemas and grant nothing to `anon`, `authenticated` or `service_role`.
- `service_role` has `BYPASSRLS`, but without table grants it still cannot read Aitherly schemas.
- Supabase now offers new projects the option of not exposing tables automatically (since 2026-04-28). This project's setting could not be confirmed read-only.

**Recommended restriction:**
1. **Disable the Data API** in the dashboard (Project Settings → Data API → Enable Data API: off). Aitherly uses no Supabase client library, REST or GraphQL.
   - Supabase documents that the database stays fully usable directly and through the pooler.
   - PostgREST keeps running with a placeholder schema (`pg_pgrst_no_exposed_schemas`) and exposes nothing.
2. **Also revoke the grants**, so a later re-enable cannot expose anything. Run as part of the first migration step, after approval:
   ```sql
   REVOKE ALL ON public.schema_migrations FROM anon, authenticated, service_role;
   ```
   As defence in depth, also turn off "Automatically expose new tables" if the option is shown.
3. **Disable the legacy JWT `anon` and `service_role` keys** once nothing uses them. Aitherly never needs either key.
4. **Verify** with an unauthenticated request:
   - `GET https://<ref>.supabase.co/rest/v1/schema_migrations` with the publishable key returns an error, not rows;
   - the GraphQL endpoint returns no Aitherly types.

### 14.4 Migration compatibility

| Migration feature | Supabase behaviour | Verdict |
|---|---|---|
| `CREATE ROLE aitherly_owner NOLOGIN BYPASSRLS` (0001) | `postgres` is `NOSUPERUSER CREATEDB CREATEROLE LOGIN REPLICATION BYPASSRLS` (`10000000000000_demote-postgres.sql`). In PostgreSQL 17, a `CREATEROLE` role may grant `BYPASSRLS` only if it has it itself, and it does. | **Compatible.** |
| `CREATE ROLE` for the 12 module roles (`NOBYPASSRLS`), plus `app_login` and `site_login` (`LOGIN NOINHERIT`) | Allowed with `CREATEROLE`. No name collides with `supautils.reserved_roles` (anon\*, authenticated\*, service_role\*, authenticator\*, supabase_\*, dashboard_user, pgbouncer). | **Compatible.** The login roles are created **without passwords**. Passwords must be set before the services can connect (approval A3). |
| `GRANT app_core, … TO app_login` | The creator holds `ADMIN OPTION` on roles it creates, so it may grant membership. | **Compatible.** |
| **`SET ROLE aitherly_owner`** (start of every migration 0001–0015) | PostgreSQL 16 and later give the creator `ADMIN` but **no `SET` and no `INHERIT`** on a role it creates, unless `createrole_self_grant` is set. Supabase does not set it (not present in the image configuration). | **Incompatible as written.** It needs a preamble right after the role creation (see the next row). |
| Preamble to add | `GRANT aitherly_owner TO postgres WITH INHERIT FALSE, SET TRUE;` (allowed through `postgres`'s `ADMIN OPTION`). `INHERIT FALSE` keeps `postgres` from silently gaining the owner's privileges. | A small Supabase-specific change to `0001` or a new `0000` file. It needs approval A2 because it changes a migration. |
| `GRANT CREATE ON DATABASE <current_database()> TO aitherly_owner` | Needs `postgres` to own the `postgres` database or hold `CREATE … WITH GRANT OPTION`. The image grants database privileges to other roles as the superuser. Ownership by `postgres` is not proven read-only. | **Verify in preflight** (P4). Fallback without loosening anything: create the 10 schemas as `postgres`, then `ALTER SCHEMA … OWNER TO aitherly_owner`. That works once the `SET` membership exists. |
| `CREATE EXTENSION IF NOT EXISTS pgcrypto` | Already installed in the `extensions` schema, so this is a no-op. Aitherly calls only `gen_random_uuid()`, which is built into Postgres 13 and later. | **Compatible.** pgcrypto is not actually needed. |
| Object ownership | Every Aitherly object is owned by `aitherly_owner`, a `NOLOGIN` role with `BYPASSRLS`, used by the narrow `SECURITY DEFINER` functions. `postgres` can administer the role but does not inherit its privileges. | **Compatible, and desirable.** |
| Forced RLS on tenant tables, fail-closed policy | Standard Postgres. Supabase does not interfere with schemas it does not manage. | **Compatible.** |
| Schema names (`core`, `billing`, `audit`, `runtime`, `jobs`, `infra`, `agents`, `design`, `founder`, `growth`) | No clash with Supabase schemas (`auth`, `storage`, `realtime`, `extensions`, `graphql`, `graphql_public`, `vault`, `pgbouncer`, `supabase_functions`, `supabase_migrations`, `net`, `cron`). | **Compatible.** |
| `public.schema_migrations` | No clash: the Supabase CLI uses `supabase_migrations.schema_migrations`. Exposure risk covered in §14.3. | **Compatible**, once the grants are revoked. |
| Database name | Local development uses `aitherly`; Supabase's database is `postgres`. The app takes any `DATABASE_URL`. Supabase backups and the pooler expect the `postgres` database. | **Use `postgres`.** Do not create a separate `aitherly` database on Supabase. |
| Reference data (0008) and demo personas (0014) | Plans, top-ups and the price catalogue are inserted. 0014 updates five seed emails, which matches nothing on an empty database. | **Compatible.** Do not run `db/seed.ts` on staging unless demo data is wanted there. |
| Migration transport | Each file runs in its own `BEGIN … COMMIT` over one client connection, as multi-statement simple-protocol SQL. | Run it through the **session pooler (5432)** as `postgres.<ref>`. Never through the transaction pooler. |
| Scripts that must never target Supabase | `db:reset` (drops schemas), `tests/integration/global-setup.ts` and `scripts/e2e.mjs` (`DROP DATABASE`), and `pg_terminate_backend` calls in the test runners. | Keep `DATABASE_OWNER_URL` for Supabase **out of `.env`**. Pass it only to the migration command, in a separate environment file. |

### 14.5 Staging migration execution plan

**Preflight (all read-only, or local only):**
- **P1.** Update the Supabase CLI to 3.x. Add `supabase/.temp/` to `.gitignore`.
- **P2.** Rehearse locally against a **throwaway** Postgres 17 cluster that copies Supabase's `postgres` role: create it as `NOSUPERUSER CREATEDB CREATEROLE LOGIN REPLICATION BYPASSRLS`, run the preamble and all 15 migrations as that role, then run the tenancy test suite against it. This proves the `SET ROLE` preamble and the database-grant fallback without touching Supabase. It needs approval A1, because it creates and removes a local scratch cluster.
- **P3.** Confirm the migration set and its checksums: the 15 files at commit `902c311`, plus the preamble.
- **P4.** Run read-only catalogue queries on staging (approval A4):
  - `SELECT rolname, rolbypassrls, rolcreaterole FROM pg_roles WHERE rolname = current_user`;
  - `SELECT datdba::regrole FROM pg_database WHERE datname = current_database()`;
  - `SELECT has_database_privilege('postgres', current_database(), 'CREATE WITH GRANT OPTION')`;
  - `SHOW createrole_self_grant`;
  - check that none of the Aitherly role or schema names exists yet.
- **P5.** Record the Data API state, then disable it (approval A5).
- **P6.** Take a baseline. The project is empty, so restoring means deleting and recreating the staging project; no data is at risk. Download a `pg_dump --schema-only` before migrating for the record.

**Execution (approval A2/A3):**
- **E1.** Apply the preamble and migrations with `DATABASE_OWNER_URL=postgresql://postgres.<ref>:<password>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert=<ca>`. Supply it inline for this one command only; never write it to `.env`.
- **E2.** Set strong, generated passwords for `app_login` and `site_login` (`ALTER ROLE … PASSWORD`). Store them only in the secret managers of Vercel and the worker host.
- **E3.** Revoke the `public.schema_migrations` grants (§14.3 step 2).

**Security tests after migration (all read-only on staging):**
- **S1.** The catalogue gate: every table in a tenant schema is registered or an explicit system table. Every tenant table has forced RLS, the fail-closed policy and the immutability trigger. `app_login` and `site_login` own no table grants. These are the same queries as `tests/integration/tenancy.test.ts`, run as read-only `SELECT`s.
- **S2.** As `app_login`, with no workspace context, `SELECT` from each tenant table returns 0 rows (fail closed).
- **S3.** `anon` and `authenticated` hold no privileges on any Aitherly schema. The REST and GraphQL probes from §14.3 return no data.
- **S4.** `service_role` has no grants on Aitherly schemas.
- **S5.** A transaction-pooler connection as `app_login` can run `SET LOCAL ROLE app_core` and `set_config('app.workspace_id', …, true)`, and the settings are gone in the next transaction.
- **S6.** A connection with `sslmode=verify-full` succeeds and one with a wrong CA fails. After SSL enforcement is on, a non-SSL connection is refused.

**Functional smoke test (after the web app is pointed at staging; later approval):**
- the route crawl;
- one sign-up through the real authentication once it is built;
- the Paystack **test-mode** lifecycle.

**Rollback considerations:**
- **Empty staging, before any data:** delete and recreate the project, or drop the 10 Aitherly schemas, `public.schema_migrations` and the 15 Aitherly roles. Do this only on staging, and only with explicit approval.
- **After staging holds data:**
  - Migrations are forward-only and additive.
  - A bad migration is fixed with a new forward migration.
  - Each migration file runs in one transaction, so a failing file leaves the database at the previous version. Role creation in `0001` is idempotent (`IF NOT EXISTS`).
- **Production (later, separate project):**
  - a paid plan with point-in-time recovery;
  - a backup marker before every migration;
  - the same preflight.

### 14.6 Approvals needed before the first staging migration

| # | Approval | Why |
|---|---|---|
| **A1** | Run a throwaway local Postgres 17 cluster for the rehearsal (P2), then remove it. | Proves the role preamble without touching Supabase. |
| **A2** | Add the Supabase role preamble (`GRANT aitherly_owner TO postgres WITH INHERIT FALSE, SET TRUE`) as a new migration file, plus the schema-ownership fallback if P4 shows `postgres` cannot grant `CREATE` on the database. | Changes the migration set. Without it, every migration fails at `SET ROLE`. |
| **A3** | Run the 15 migrations on `aitherly-staging` as `postgres` through the session pooler, then set passwords for `app_login` and `site_login`. | First remote write. Creates roles and schemas. |
| **A4** | Run the read-only catalogue queries (P4) on staging. | Executes SQL remotely, read-only. |
| **A5** | Disable the Data API on staging, revoke the `public.schema_migrations` grants, and later disable the legacy `anon` and `service_role` keys. | Changes Supabase services and grants. |
| **A6** | Turn on SSL enforcement on staging. | Changes a Supabase setting. Existing clients must already use SSL. |
| **A7** | Decide where the staging database password lives: your password manager plus the secret managers of Vercel and the worker host, never `.env` in this folder. | Credential handling. |
| A8 (later) | Paid plan with point-in-time recovery for production, and a separate production project. | Cost. |

---

## 15. Staging preparation executed (2026-11-13, owner approvals A1, A2, A4, A5, A6, A7)

A3 (the first remote migration and the application-role passwords) was approved and **completed on 2026-11-13**: see §17.

### 15.1 A4: read-only catalogue results on `aitherly-staging`

**How it ran:** through the Management API query endpoint with `read_only: true`. It runs as `supabase_read_only_user` with `transaction_read_only = on`, and no database password is involved.

| Check | Result |
|---|---|
| `postgres` attributes | `NOSUPERUSER CREATEROLE CREATEDB LOGIN REPLICATION BYPASSRLS INHERIT` (matches the image source) |
| `postgres` database | Owned by **`postgres`**, which holds `CREATE WITH GRANT OPTION`. `GRANT CREATE ON DATABASE … TO aitherly_owner` therefore works, and **the schema-ownership fallback is not needed.** |
| `createrole_self_grant` | `''` (default). Confirms the `SET ROLE` incompatibility. |
| `ssl` / `max_connections` / `password_encryption` | `on` / `60` / `scram-sha-256` |
| Aitherly roles and schemas | **None exist.** The project is clean. |
| Extensions | `pgcrypto` 1.3 in `extensions`. `supabase_vault` 0.3.2 in `vault`, which doesn't clash. **`pg_graphql` is not installed**, so the GraphQL endpoint answers "pg_graphql extension is not enabled". |
| Default privileges | For `postgres` in `public`: `ALL` on tables, sequences and functions to `anon`, `authenticated` and `service_role`. The same for `supabase_admin` in `public` and `graphql_public`. This confirms the `schema_migrations` exposure risk. |
| `public` tables | None. |
| `postgres` memberships | `ADMIN`, `INHERIT` and `SET` on `anon`, `authenticated`, `authenticator`, `service_role`, `pg_read_all_data`, `pg_signal_backend`, `pg_monitor` and `pg_create_subscription`. |

### 15.2 A2: compatibility changes

These are narrow and keep every guarantee: forced RLS, module roles, `NOINHERIT` login roles, the single owner, and workspace isolation.

1. **`0001_roles_and_schemas.sql`:** after the role and database grants, a guarded block runs `GRANT aitherly_owner TO <migrator> WITH INHERIT FALSE, SET TRUE`.
   - It runs only when the migrator is not a superuser and lacks `SET`, so local superuser runs are unaffected.
   - `INHERIT FALSE` means the migrator can switch to the owner explicitly, but never silently gains the owner's privileges.
   - The file was edited rather than a new one added, because the first `SET ROLE` is inside 0001 itself. The migration runner tracks files by name, so databases that already applied 0001 are unaffected; they are all local superuser databases.
2. **`db/migrate.ts`:**
   - After creating `public.schema_migrations`, it revokes all privileges on it from `anon`, `authenticated` and `service_role` (when those roles exist) and from `PUBLIC`.
   - `AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS=true` stops the runner from setting login-role passwords, so a remote migration does not also write credentials (A3).
3. **`packages/db`:**
   - `pgConfig(url)` provides certificate-verified TLS, equivalent to libpq's `verify-full`, when `DATABASE_SSL_CA` or `DATABASE_SSL_CA_FILE` is set. It strips SSL parameters from the URL, because node-pg lets URL parameters override the `ssl` option.
   - The migration runner and seed use it too.
   - The pool size is now set by `DATABASE_POOL_MAX` and `SITE_DATABASE_POOL_MAX`.
4. **`packages/config`:** production refuses to start against a non-loopback database without a CA.

### 15.3 A1: disposable rehearsal (`scripts/supabase-rehearsal.mjs`)

**The rehearsal cluster:**
- a disposable Postgres 17 cluster on port 54331, under `~/.cache/aitherly/rehearsal-*`;
- a superuser `supabase_admin` and a **non-superuser `postgres` with the exact staging attributes**, owning the `postgres` database;
- `anon`, `authenticated` and `service_role` with Supabase's default privileges on `public`;
- `pgcrypto` in `extensions`.

**Result: 16/16 checks passed. Run twice; the second run followed a lint-only edit.**

| Check | Result |
|---|---|
| The rehearsal cluster reproduces staging (`createrole_self_grant` unset; role attributes) | PASS |
| The **original** 0001 (commit `902c311`) fails for this migrator, as expected | PASS (`permission denied to set role "aitherly_owner"`) |
| All 15 migrations apply as the non-superuser migrator; login-role passwords not set | PASS |
| Every Aitherly relation is owned by `aitherly_owner`; the migrator holds `SET` but not `INHERIT` | PASS |
| Only `aitherly_owner` has `BYPASSRLS` among Aitherly roles | PASS |
| Forced RLS on all 53 registered tenant tables | PASS |
| `anon`, `authenticated`, `service_role` and `PUBLIC` hold no table privileges on any Aitherly table or on `public.schema_migrations`, and no `USAGE` on any Aitherly schema | PASS |
| Login roles own no direct table grants. `app_login` is refused without `SET LOCAL ROLE`, and a module role with no workspace context sees 0 rows | PASS |
| **Full integration suite (81 tests) passes against a database migrated by the non-superuser migrator** | PASS |
| Cluster stopped and its data directory deleted | Done |

The local suite was also re-run after the changes: typecheck clean (14/14), lint and boundary checks clean, **134/134 unit and integration tests pass.**

### 15.4 A5: Data API (staging)

- **Before:** exposed schemas `public, graphql_public`. With the publishable key and the legacy `anon` key, `/rest/v1/<table>` returned `PGRST205` (table not found), because no tables existed yet. The REST root required a secret key.
- **Change:** Management API `PATCH /v1/projects/{ref}/postgrest {"db_schema":"pg_pgrst_no_exposed_schemas"}`, Supabase's documented "Data API disabled" state. The API now reports `db_schema: ""`.
- **After (re-probed twice, one minute apart):**
  - every REST and GraphQL data request with the publishable or legacy `anon` key returns **HTTP 503 `PGRST002`**, so no schema is served;
  - the REST root still requires a secret key.
  - PostgREST keeps running and logs schema-cache errors, a documented side effect. Supabase's workaround for the log noise (an empty schema plus an `authenticator` setting) is a database write and was **not** applied.
- **`public.schema_migrations` revoke:** the table does not exist on staging yet. The revoke runs automatically in the migration runner on the first migration (A3), and the A3 report will verify it.
- **Legacy keys:** **not disabled.** Dependency check: no Aitherly code, configuration or environment variable references any Supabase API key (`anon`, `service_role`, publishable or secret). Only Supabase's own services could use them. Disable them after A3, once no dashboard integrations rely on them.

### 15.5 A6: TLS

**CA certificate:** Supabase Root 2021 CA, downloaded from Supabase's official distribution bucket and committed as a public certificate at `deploy/certs/supabase-root-2021-ca.crt`.

| Property | Value |
|---|---|
| SHA-256 fingerprint | `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA` |
| Valid until | 2031-04-26 |

**Chain verification** (`openssl`, no credentials): the pooler presents `*.pooler.supabase.com` → Supabase Intermediate 2021 CA → Supabase Root 2021 CA. It verifies against the committed CA (`0 ok`), and a wrong hostname is rejected (`62 hostname mismatch`). The direct host is not reachable from this machine, which has no IPv6.

**Driver tests through `pgConfig()`** (no credentials; the probe user does not exist):

| Connection | Result |
|---|---|
| Correct CA | Reaches authentication (`EAUTHQUERY user not found`), so TLS is verified |
| Wrong CA | Refused at TLS (`SELF_SIGNED_CERT_IN_CHAIN`) |

**SSL enforcement on staging:** **enabled**, after the tests above and with no application clients connected (`appliedSuccessfully: true`). Re-tested on both pooler ports (5432 and 6543):

| Connection | Result |
|---|---|
| Plain (non-TLS) | Refused (`ESSLREQUIRED`) |
| Verified TLS | Reaches authentication |

**Distribution:** each environment sets `DATABASE_SSL_CA` (the PEM as one line with `\n` escapes) or `DATABASE_SSL_CA_FILE`:
- Vercel (web), staging and production;
- the worker host;
- the site host;
- the one-off migration command.

Connection strings carry **no** `sslmode` parameter; `pgConfig()` enforces verification. A credentialed end-to-end connection test is part of A3, because it needs the role passwords.

### 15.6 A7: credentials

- No database password, owner connection string, access token or API key has been written to the project, `.env`, git, logs or chat.
- The Management API token is read from `~/.supabase/access-token`, the CLI's own store, straight into request headers.
- **Before A3**, the owner must:
  1. generate passwords for `app_login` and `site_login`;
  2. store them, together with the `postgres` password, in a password manager;
  3. enter them only in the secret managers of Vercel and the worker host.

### 15.7 A3 execution plan, ready for confirmation

| Step | Command or action | Writes |
|---|---|---|
| 1 | Confirm migration checksums (below) equal the reviewed commit | none |
| 2 | Re-run the A4 queries: no Aitherly objects exist | none |
| 3 | `cd db && DATABASE_OWNER_URL=postgresql://postgres.jbjhkvvuhrxdzegmdeuo:<from password manager>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres DATABASE_SSL_CA_FILE=../deploy/certs/supabase-root-2021-ca.crt AITHERLY_MIGRATE_SKIP_ROLE_PASSWORDS=true pnpm exec tsx migrate.ts`<br>Typed by the owner in their own terminal (`! …`), so the password never enters the chat. A placeholder `DATABASE_URL` for the `app_login` user is also exported: the environment schema requires it, but it is not used for connecting. | Roles, schemas, objects, reference data |
| 4 | The owner sets the `app_login` and `site_login` passwords with `ALTER ROLE … PASSWORD` in the Supabase SQL editor (values from the password manager) | Credentials |
| 5 | Read-only verification queries S1–S4 and the Data API probes | none |
| 6 | Credentialed TLS connection tests as `app_login.<ref>` on ports 6543 and 5432 (S5 and S6) | none |
| 7 | Disable the legacy keys once nothing depends on them (separate approval) | settings |

**Checksums of the files to be applied (SHA-256):**

| File | SHA-256 |
|---|---|
| 0001 | `47ab942669280a6a26b85f55e9fa00ae930a8ea35c779c45c29d8d4f32852120` |
| 0002 | `56123f6d27b40076aa22fc5f087838b07264561d7a61a9dd40d3f15d3381f161` |
| 0003 | `edd2c21b27ec16753f73032ef419a09934c63d5d39805e977e264c8e1c529e0b` |
| 0004 | `63e407b5719350d0651a25e66d2f8abf7fae053f572e02c9869fd3fdc0d90607` |
| 0005 | `a84b1a2f2f583818604cc00456ce82554d4f9cc5d4248a247e313a6e2cddb327` |
| 0006 | `2a66fa6f007d72b5b3e017c06363ea035a32c01529850362c46fd9d632ebc4c8` |
| 0007 | `926b6ae67c99a02c40f9c6fe6c57da9ef1c8d52fdfc5ce8f3a9b8dd3f49afcce` |
| 0008 | `2eb7a10babeba2deae4670edbad35d9379d43b7bba0caee6854e55d727217cdd` |
| 0009 | `627a0e350e62e5108d81c171d7274dd41efc45a2b7cffa9fd5a3256c70936600` |
| 0010 | `c7156ae3f429fbd059db2c874a6a89e74524a4943aad5afcdd4f67154e93264d` |
| 0011 | `cc8cf4ba3a9fff6b388660b94cd60c4a824f2760b2cdc095cd21d0006930b4ab` |
| 0012 | `c09dbdfcfae8232f6573e17e7cfcc6ac9734bf1ec37aa0e9a0e6d81906fa507e` |
| 0013 | `a7834af632c9d4d1e0f17f7ae0e40f74bd27527bf8a5a3f4f6acb6e70fb06792` |
| 0014 | `794f400b8614c35396712b47b1c100e2ae26949e98d8006a966de20ea436c9c1` |
| 0015 | `69397b0905685c9c4852b86fb3104e3a0d7d5715cd2542419a131b858935c7f7` |
| `db/migrate.ts` | `917e662f5bddd69b66c8192dec1d1993630ec04d46b01ebf5e4819296eceadc0` |

These are the final contents, including the `pgConfig` change. Re-check them at step 1 against the pushed commit.

**Rollback for A3:** staging is empty. If anything fails, a migration file's own transaction rolls back that file. A partial run leaves earlier files applied; resume after the fix. Removing everything (dropping the 10 schemas, `public.schema_migrations` and the 15 Aitherly roles) needs a separate approval.

---

## 16. Render chosen for the worker and site host (2026-11-13)

**Owner decision:** Render, Frankfurt region, existing project **Aitherly** and environment **staging**, GitHub connected.

**Prepared, not created:**
- `render.yaml`, which validates against Render's published schema;
- `deploy/docker/{worker,site-host}.Dockerfile`, built from the repository root;
- `.dockerignore`;
- `deploy/RENDER_SETUP.md`, with the exact dashboard steps.

**Code changes that make the processes deployable without widening privileges:**

| Change | Effect |
|---|---|
| `AITHERLY_PROCESS` | Each process requires only its own credentials: the site host needs only `SITE_DATABASE_URL` (`site_login`); the worker and web need `DATABASE_URL` (`app_login`) and the KEK. |
| `AITHERLY_ENV` | `staging` or `production`. The real-email-provider rule applies to production only. |
| Site host | Binds `0.0.0.0:$PORT` when `PORT` is set. `/health` checks the database and returns 503 if it is unreachable. |
| Worker | Waits for loop ticks already in progress before closing its pools on SIGTERM. |

The services must not be created until A3 has run (the login roles need passwords first), because Render deploys on Blueprint creation.

---

## 17. A3 execution package (approved 2026-11-13; run by the owner)

### Verified immediately before the run (read-only)

| Check | Result |
|---|---|
| Repository | `HEAD` = `c9f0bd1`, clean, `db/` identical to the rehearsed commit |
| Supabase CLI | Authenticated and linked to `jbjhkvvuhrxdzegmdeuo` (`aitherly-staging`, eu-west-1, `ACTIVE_HEALTHY`) |
| Database | 0 Aitherly schemas, 0 Aitherly roles, no `public.schema_migrations`, no relations in `public` |
| Data API | Disabled (`db_schema: ""`); not changed under A3 |
| SSL enforcement | On |

**Baseline snapshot:** `deploy/staging/baseline-before-a3.json`, a catalog snapshot via the read-only query endpoint. It replaces a schema-only dump because `pg_dump` is not installed on the workstation.

**Re-rehearsal at `c9f0bd1`** with the exact remote invocation (`AITHERLY_PROCESS=migrate`, role passwords skipped): 16/16 checks, 16 migrations, 105/105 integration tests.

### The run

**Migration checksums (SHA-256, at `c9f0bd1`):** 0001–0015 as in §15.7, plus:

| File | SHA-256 |
|---|---|
| `0016_auth.sql` | `c0e090a72bc03ee2…` (full value recorded in `deploy/staging/a3-result.json` by the run) |
| `db/migrate.ts` | `917e662f5bddd69b66c8192dec1d1993630ec04d46b01ebf5e4819296eceadc0` |

**Execution script:** `scripts/supabase-staging-a3.mjs`, procedure in `deploy/staging/A3_RUNBOOK.md`. The owner runs it in their own terminal:
- the `postgres` password and the two new role passwords are typed at hidden prompts;
- only SCRAM-SHA-256 verifiers are sent, exactly like psql's `\password`;
- the migrations run through the existing runner over the session pooler (5432) with verified TLS;
- it stops at the first failure.

**Tested** on a disposable cluster mirroring staging: 14/14 checks; refuses to overwrite existing objects.

**Result: completed successfully on 2026-11-13.** The owner ran it from 18:05:18 to 18:15:08 UTC. The migrations were applied between 18:06:52 and 18:06:56 UTC.

### Script output (`deploy/staging/a3-result.json`)

The result file is kept locally and not committed. It contains no secrets.

- 16 migrations applied (`0001_roles_and_schemas.sql` … `0016_auth.sql`), runner exit 0.
- `0016_auth.sql` SHA-256: `c0e090a72bc03ee21c7f827656d210593c71e5208e6bceeb24011458f1010f3a`.
- All 15 verification checks passed:
  - migrations recorded in order;
  - 10 schemas and 16 roles;
  - forced RLS and a policy on 53 tenant tables;
  - single owner (`aitherly_owner`);
  - login-role attributes and memberships;
  - no ownership by or direct grants to the login roles;
  - BYPASSRLS only on `aitherly_owner`;
  - no Data API role privileges;
  - migrator membership SET without INHERIT;
  - three TLS logins.
- **TLS logins**, all as the expected role with an encrypted and verified client connection:
  - `app_login` on the session pooler (5432) and the transaction pooler (6543): refused without `SET LOCAL ROLE`, and fail-closed with it;
  - `site_login` on the session pooler (5432), with `site_reader` reachable.

### Independent read-only verification (Claude, 2026-11-13)

Via the Management API query endpoint as `supabase_read_only_user` (`transaction_read_only = on`). **It matches the script on every item.**

| Check | Result |
|---|---|
| `public.schema_migrations` | 16 rows, exactly `0001`…`0016` in order |
| Schemas, roles | 10 Aitherly schemas; 16 Aitherly roles |
| Tenant tables | 53 registered; 0 without forced RLS; 0 without a policy |
| Ownership | Every relation in the Aitherly schemas is owned by `aitherly_owner` |
| `app_login`, `site_login` | LOGIN, NOINHERIT, no BYPASSRLS, SUPERUSER, CREATEROLE or CREATEDB. Passwords set (`pg_roles` shows only that one exists, never its value). |
| Memberships | `app_login`: `app_agents, app_audit, app_auth, app_billing, app_core, app_design, app_founder, app_growth, app_infra, app_runtime, app_vault`<br>`site_login`: `site_reader, site_writer` |
| Login roles | Own 0 relations; hold 0 direct table grants |
| BYPASSRLS among Aitherly roles | `aitherly_owner` only |
| Data API roles | `anon`, `authenticated`, `service_role` and `PUBLIC` have 0 privileges on Aitherly tables and on `public.schema_migrations` |
| `postgres` → `aitherly_owner` | ADMIN (from creation), plus SET without INHERIT (from the A2 preamble) |
| Data | Reference data present (3 plans). 0 users and 0 workspaces, as expected: no seed was run. |
| Project settings (read only, unchanged) | Data API still disabled (`db_schema: ""`); SSL enforcement on; project `ACTIVE_HEALTHY` |

### Remaining database items (none blocking staging)

| Item | Notes |
|---|---|
| Legacy `anon` / `service_role` API keys | Still enabled. Aitherly does not use them. Disabling them is a separate approval (A5 follow-up). |
| Free plan | No point-in-time recovery or stored backups. Acceptable for staging. Production needs a separate project with PITR. |
| Log noise | PostgREST logs schema-cache errors while the Data API is disabled. This is documented Supabase behaviour and harmless. |
| Credentials | Login-role passwords are in the owner's password manager only. They still need entering in Vercel (`DATABASE_URL`, transaction pooler) and Render (`DATABASE_URL` for the worker, `SITE_DATABASE_URL` for the site host) when those services are created. |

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
- [supabase/postgres image source](https://github.com/supabase/postgres) (commit `16f8970`): `migrations/db/migrations/10000000000000_demote-postgres.sql`, `migrations/db/init-scripts/00000000000000-initial-schema.sql`, `ansible/files/postgresql_config/supautils.conf.j2`
- [Supabase: Securing your API (hardening the Data API)](https://supabase.com/docs/guides/database/hardening-data-api)
- [Supabase blog: Hardening Supabase](https://supabase.com/blog/hardening-supabase)
- [Supabase: schema "pg_pgrst_no_exposed_schemas" does not exist](https://supabase.com/docs/guides/troubleshooting/schema-pg_pgrst_no_exposed_schemas-does-not-exist)
- [Supabase changelog: tables not exposed to the Data and GraphQL API automatically](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically.md)
- [Supabase: Tenant or user not found when connecting through the shared pooler](https://supabase.com/docs/guides/troubleshooting/tenant-or-user-not-found)
- [Supabase: Supavisor error after password rotation](https://supabase.com/docs/guides/troubleshooting/supavisor-error-password-authentication-failed-after-password-rotation)
- [Supabase: Postgres roles](https://supabase.com/docs/guides/database/postgres/roles)
- [Supabase: Roles, superuser access and unsupported operations](https://supabase.com/docs/guides/database/postgres/roles-superuser)
- [Supabase: pg_dump fails with "query would be affected by row-level security policy"](https://supabase.com/docs/guides/troubleshooting/pg_dump-fails-with-query-would-be-affected-by-row-level-security-policy-1d5783.md)
- [Supabase blog: Postgres roles and privileges](https://supabase.com/blog/postgres-roles-and-privileges)
- [PostgreSQL 17: CREATE ROLE](https://www.postgresql.org/docs/17/sql-createrole.html)

Vercel limits mentioned here (4.5 MB request body, function maximum duration, cron frequency) should be confirmed against Vercel's current plan documentation when choosing the plan.
