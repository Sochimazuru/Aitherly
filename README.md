# Aitherly

Aitherly is a founder workspace. It takes an entrepreneur from **idea → validation →
strategy → product design → execution → first customers** in one place, and it labels
every claim with where it came from: *verified*, *assumption*, *simulated*, *AI generated*
or *calculated*.

This repository contains a **complete local demo**. Model providers, payments, email,
identity and hosting are mocked; everything else (API, database, row-level security, run
engine, worker, live updates, credit ledger, sandboxed editor, site host) is real.

> Nothing in this build calls an external AI, payment or email service, and nothing is
> deployed. Prices are demo configuration.

## What you can see

- **Public website** at http://localhost:3000: cinematic homepage, product, how it works,
  four solution pages, pricing (provisional), about and contact (stored locally, no email).
- **The application** at http://localhost:3000/app once signed in.

## What you can do

| Module | What works |
|---|---|
| **Founder Intelligence** | Venture brief, editable assumptions (verified vs assumption), validation (market view, alternatives, segments, risks, computed opportunity score), simulated buyer panel (fan-out of 10–100 child runs, tally, Van Westendorp price range), configurable advisory board of analytical lenses (no real people), unit economics calculator ported from the MIT Founder-AI repo, strategy drafts, business plan with a **computed** verdict, editable sections and version history. |
| **Design Studio** | Design spaces per venture, screen generation, visual editor in an isolated frame (select, double-click to edit text, styles, colours, spacing, insert, duplicate, delete, reorder, icons), undo/redo, save as versions, history and restore, AI element rewrite, design tokens, desktop/tablet/mobile preview, exports: `.aitherly-design.json` (layer-tree/1), HTML/CSS, PNG. |
| **Agents** | Agent registry, configurable team (rename, enable), threads, router with @mentions, hand-off suggestions, fan-out (idea sprint), pipeline, clarifying questions (waiting for input), live progress over SSE, run history and details, stop and retry, team task board. |
| **Approvals** | Consequential actions (publishing) pause the run until an owner or admin approves or rejects; decisions are audited. |
| **Growth (limited)** | Landing page builder with live preview, publish to the local site host (approval on first publish), consented opt-in waitlist, unsubscribe and erase, CSV export, outreach drafts you copy and send yourself. No lead collection, no sending. |
| **Notifications** | Notification centre with categories, unread badge, filters, mark read/unread, dismiss, mark all read; per-user in-app preferences and email preferences (stored, never sent). |
| **Platform** | Demo sign-in with seeded roles, workspaces and switching, members and invitations (mock email), BYOK keys (envelope encrypted, no fallback), credits with buckets, holds, settlement, refunds and quotas, mock checkout with idempotent webhooks, audit log, settings (general, profile, workspace, team, notifications, usage, AI providers, security, integrations). |

## Architecture

```
apps/web         Next.js 15 (App Router): UI + internal API (/api/v1), SSE
apps/worker      Node worker: claims jobs (Postgres, SKIP LOCKED), runs agents, outbox, recovery sweeps
apps/site-host   Separate origin for published pages: no scripts, no cookies, two DB functions only
packages/db       Transactions with SET LOCAL ROLE + app.workspace_id (fail closed)
packages/core     Identity, tenancy, authz, billing ledger, audit, notifications
packages/infra    Run engine (T1–T5), model gateway (mock adapters), key vault, sanitiser, frame runtime, artifacts
packages/contracts Shared zod schemas (API, EditOp, design-frame/1)
packages/platform Injects module agents/tools into the runtime (the runtime never imports modules)
modules/*        founder-intelligence, design, agents, growth (public surface in src/public)
db/migrations    Ordered SQL: schema per module, forced RLS, composite FKs, grants
```

One PostgreSQL database, one schema per module, one writing role per schema. The browser
only talks to `/api/v1`. Full design: [`architecture/`](architecture/architecture-overview.md),
accepted decisions in [`architecture/architecture-decisions.md`](architecture/architecture-decisions.md),
build-time decisions in [`DECISIONS.md`](DECISIONS.md).

## Prerequisites

- Node.js 20.11 or later (built and tested on Node 24) and **pnpm 9** (`corepack enable` or `npm i -g pnpm@9`).
- Linux or WSL2 for the embedded PostgreSQL binaries, **or** Docker for `docker-compose.yml`.
- About 2 GB free memory for the Next.js dev server.

## Install and run

```bash
pnpm install
pnpm setup      # writes .env with generated local secrets, starts Postgres, migrates, seeds
pnpm dev        # Postgres + web (3000) + worker + site host (4100)
```

Open http://localhost:3000 for the website, or http://localhost:3000/login and pick a demo account. The first visit to each page compiles
it in development mode, which can take 30–60 seconds on a Windows-mounted drive (WSL);
later visits are fast.

### Environment

`.env` is created from [`.env.example`](.env.example) by `pnpm setup` and is never
committed. Validation runs at startup (`packages/config`); invalid values stop the process
with a readable list. `AITHERLY_PROVIDER_MODE` only accepts `mock`.
`AITHERLY_DEMO_AUTH=true` is refused when `NODE_ENV=production`.

### Database

| Command | What it does |
|---|---|
| `pnpm db:start` / `db:stop` / `db:status` | Embedded PostgreSQL 17 (data in `~/.local/share/aitherly/pg`) |
| `pnpm db:migrate` | Applies `db/migrations/*.sql` in order |
| `pnpm db:seed` | Seeds demo users and data by running the real agents with the mock provider |
| `pnpm db:reset` | Drops the Aitherly schemas, migrates and reseeds (development only) |

Docker alternative: set `AITHERLY_PG_MODE=external` in `.env`, run `docker compose up -d`,
then `pnpm db:migrate && pnpm db:seed`.

### Running processes separately

```bash
pnpm --filter @aitherly/web dev          # http://localhost:3000
pnpm --filter @aitherly/worker dev       # job worker
pnpm --filter @aitherly/site-host dev    # http://localhost:4100/p/<slug>
```

Health checks: `GET /api/health` (web) and `GET /health` (site host).

## Demo accounts

| Account | Role | Workspace |
|---|---|---|
| Maya Okonkwo | Owner | Kiln & Keep (Studio plan) |
| Jonah Reyes | Admin | Kiln & Keep |
| Priya Raman | Member | Kiln & Keep |
| Sam Whitaker | Viewer | Kiln & Keep |
| Leo Brandt | Owner | Tidewell Tutoring (Builder plan), a second tenant for isolation checks |

You can also create a new demo account from the sign-in page; it gets a personal
workspace on the Starter plan with 150 credits and goes through onboarding.

## Tests

```bash
pnpm typecheck           # every package
pnpm lint                # ESLint + module boundary and naming checks
pnpm test:unit           # calculators (golden values), sanitiser corpus, EditOp replay, frame protocol
pnpm test:integration    # real Postgres (aitherly_test): RLS isolation, credits, run lifecycle, recovery, orchestration
pnpm test:e2e            # Playwright: journeys A–F, public site, notifications
```

The browser tests are meant to run against a production build, which compiles every route
up front. It uses its own output directory and port, so `pnpm dev` can keep running:

```bash
pnpm --filter @aitherly/web build:test   # AITHERLY_LOCAL_BUILD build into apps/web/.next-test
pnpm --filter @aitherly/web start:test   # http://localhost:3100 (worker and site host from `pnpm dev`)
WEB_URL=http://localhost:3100 pnpm test:e2e
WEB_URL=http://localhost:3100 node scripts/screenshots.mjs   # refreshes docs/screenshots/
```

`AITHERLY_LOCAL_BUILD` only enables demo sign-in in a production build when `WEB_URL` is a
localhost address; it can never apply to a deployed site.

Results of the last run are in [`TEST_REPORT.md`](TEST_REPORT.md).

## Mock providers

- **Models** (`packages/infra/src/gateway`): OpenAI, Anthropic and Gemini adapters exist as
  ports but contain no HTTP client. Each module registers deterministic *mock responders*
  per task, built from your own brief and inputs. Output streams word by word to show
  progress (`MOCK_STREAM_DELAY_MS`) and is labelled **AI generated** wherever it appears.
- **BYOK**: keys are checked offline by format. A key containing `fail` or `revoked`
  simulates a provider rejection, so you can see a run fail with no fallback.
- **Payments**: the mock checkout signs a webhook and delivers it to
  `/api/v1/billing/webhooks/mock`; a duplicate delivery grants nothing.
- **Email**: invitations and approval notices are logged as "not sent".
- **Business data**: the adapter refuses; lead collection is not part of this release.
- **Hosting**: published pages are served by `apps/site-host` on localhost only.

## Known limitations

See [`BUILD_STATUS.md`](BUILD_STATUS.md) and [`BLOCKERS.md`](BLOCKERS.md). In short: no
real providers, identity provider, payments or hosting; the Figma import plugin is a
documented extension point ([`docs/figma-export.md`](docs/figma-export.md)). What it takes
to go to production is in [`PRODUCTION_READINESS.md`](PRODUCTION_READINESS.md).

## Licence notices

Founder Intelligence calculators are ported from the MIT-licensed Founder-AI repository.
See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
