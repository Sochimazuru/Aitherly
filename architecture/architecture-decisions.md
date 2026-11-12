# Architecture decision records

Status values:

* **Proposed:** awaiting review.
* **[OWNER-DEPENDENT]:** cannot be finalised until owner access confirms the stated evidence.
* **Accepted:** reviewed and agreed. As of 2026-11-11, nothing is Accepted.

Each ADR lists its context, the options considered, the decision and its consequences. Evidence citations point to `../research/`.

---

## ADR-001: Start as a modular monolith

**Status:** Accepted by the platform owner, 2026-11-12.

### Context

* **Modules:** Aitherly has four product modules and two platform layers.
* **Source applications:** both are single Next.js codebases, one self-hosted and one serverless with Supabase (research Reports 1, 2, 4).
* **Runtime needs:** the only workload with a distinct runtime profile is long-running agent execution: minutes per run and LLM-bound.
* **Expected load:** small team, early-stage traffic. The bottleneck is LLM latency and cost, not request volume (Report 5, Scalability).

### Options compared

| Criterion | A. Modular monolith | B. Microservices | C. Hybrid (monolith + extracted worker / site host) |
|---|---|---|---|
| Complexity | Low: one repo, one deploy pipeline, in-process calls | High: service contracts, network failures, distributed transactions, service discovery | Low–Medium: one codebase, 2–3 process types |
| Operational cost | Lowest: one web deployment and one DB | Highest: N deployments, N databases or schemas with separate credentials, tracing required from day one | Low: web + worker + site host, one DB |
| Maintainability | Good *if* boundaries are enforced by lint and package rules; risk of a "big ball of mud" without enforcement | Boundaries enforced by the network, but cross-cutting change touches several repos and services | Same as A, with runtime isolation where it matters |
| Data sharing | Transactions across modules are possible (for example a credit reservation plus run insert, atomically) | Requires sagas or outbox for every cross-service write; the ledger becomes hard | Same as A |
| Security | One trust boundary to harden; a module bug can reach other schemas unless the DB enforces roles or RLS | Strong blast-radius isolation, but a larger attack surface (more endpoints, service credentials) | As A, plus untrusted-content isolation via a separate site-host origin |
| Scaling | Vertical scaling plus horizontal web replicas; long jobs can starve web | Independent scaling per service | Worker scales on queue depth, web on requests: covers the real scaling axis |
| Development speed | Fastest | Slowest | Near A |

### Decision

* **Start with C (hybrid),** which is A in code organisation:
  * one TypeScript monorepo and one Postgres;
  * the processes `web`, `worker` and `site-host`;
  * modules as packages with enforced public interfaces and a schema each.
* **Microservices are rejected** for now. The number of modules alone does not justify them.

### Consequences

* **Boundary enforcement is mandatory from day one:**
  * `eslint-plugin-boundaries` or dependency-cruiser rules;
  * no cross-schema SQL;
  * per-module DB roles (see ADR-006).
* **Extraction criteria are written down.** A module is split into a service only if at least one holds:
  * it needs a different runtime (GPU, Python sandbox);
  * it has independent scaling with a measured bottleneck;
  * a separate team owns it end to end;
  * a compliance isolation requirement applies (for example Growth's personal data).

---

## ADR-002: TypeScript, Next.js (stable) and Node worker

**Status:** Accepted by the platform owner, 2026-11-12. Implemented with Next.js 15.5 (stable line) and React 19 stable packages.

| Area | Choice |
|---|---|
| Language | TypeScript (strict) everywhere |
| Web framework | Next.js App Router on a **stable** React release, never canary builds; both source apps ran canary, research Risk #7 |
| Worker | Node.js process sharing the packages |
| Calculators | Python only where a deterministic calculator would cost more to port than to sandbox. Default is to port to TypeScript, with the existing tests as the spec (ADR-011). |

---

## ADR-003: Postgres as the single system of record

**Status:** Accepted with the Phase 3.1 revision (ADR-017 runtime schema), 2026-11-12. Local development uses PostgreSQL 17; the hosted provider stays [OWNER-DEPENDENT].

### Decision

* **One managed Postgres** with schemas `core`, `infra`, `agents`, `design`, `founder`, `growth`, `billing`, `audit`.
* **Uses:** JSONB for run state and design documents; `pgvector` only when retrieval is a proven need.
* **Provider:** Supabase or a plain managed Postgres (Neon, RDS). This depends on ADR-005 (auth) and on the owners' existing Supabase contract.

### Why

* One existing source already runs on Supabase Postgres.
* Transactions are needed across ledger, run and artefact writes.

---

## ADR-004: Module set and the "Growth" module

**Status:** Decided 2026-11-12: limited Growth (Option B). Landing pages, opt-in waitlists and founder-sent outreach drafts only; no lead collection or automated sending.

### Context

* **The brief's proposed modules:** Core, Design, Agents, Founder Intelligence.
* **The gap:** the brief describes *Aitherly Agents* as the "execution capabilities" derived from the lead-generation source product.
* **What the code shows:** that product's customer value is not its agent runtime. It is lead discovery, generated demo sites, site hosting and outreach (research `prospo/05`, Report 2). The runtime is generic infrastructure that Design (team agents) and Founder Intelligence (board and panel fan-out) need equally.
* **Consequence:** putting the runtime *inside* a product module would force the other modules to depend on it.

### Options

1. **Agents = runtime plus all lead and site features.** This mixes infrastructure with a regulated product domain.
2. **Agents = the user-facing agent workspace and registry; the runtime goes to Infrastructure; lead, site and outreach features become tool packs inside Agents.** This keeps the module count at four, but puts third-party personal data inside a generic module.
3. **Agents as option 2, plus a separate Growth module that owns leads, prospect sites, outreach and site publishing, and exposes them as tools and UI.**

### Decision

Option 3 (proposed).

* Growth owns the only third-party personal data in the platform. It needs its own schema, retention policy, lawful-basis records and possibly regional isolation, so it is the strongest candidate for later extraction (ADR-001 criteria).
* If the owners decide not to carry customer-acquisition features into Aitherly, Growth is simply not built, and nothing else changes.

### Naming

"Aitherly Growth" is a proposed name under the approved naming direction. It needs confirmation.

---

## ADR-005: Identity provider

**Status:** Proposed. [OWNER-DEPENDENT].

### Options

| | Supabase Auth | Auth library in-app (Better Auth / Auth.js) | Hosted IdP (Clerk / WorkOS) |
|---|---|---|---|
| Migration from the sources | Source B users are already in Supabase Auth; source A has custom password hashes (algorithm UNKNOWN) | Imports both if the hash algorithms are supported | Imports both if the hash algorithms are supported |
| Organisations / workspaces | Built in-app, in Core | Plugin or in-app | Built in (organisations, SSO) |
| Cost | Low | Lowest | Per-MAU |
| Lock-in | Medium | Low | High |

### Decision

* **Recommended:** **Supabase Auth for authentication only**, with workspaces, membership and roles modelled in Core (not in the IdP).
* **Behind an interface:** the IdP sits behind a `core/identity` interface, so it can be swapped.
* **Owner inputs needed:** password-hash algorithm and user counts (V1, P1, S6).

---

## ADR-006: Server-side data access only; RLS as a second line

**Status:** Accepted with the Phase 3.1 revision (fail-closed policy, SET LOCAL ROLE, composite FKs), 2026-11-12.

### Decision

* **No browser-side database queries.** Every query goes through the API and `can()`.
* **Connection role:** the app connects with a non-owner role. Each request's transaction sets:
  * `set_config('app.user_id', …, true)`
  * `set_config('app.workspace_id', …, true)`
* **RLS:** policies on every tenant table check `workspace_id = current_setting('app.workspace_id')::uuid`.
* **Per-module roles:** each module runs as a role that can touch only its own schema plus `core` read views.

### Why

* Research PR-S1 and PR-S2 show a browser-side read path whose safety rests on unverifiable RLS.
* Two enforcement points (application and RLS) that are both mandatory beat one implicit point.

---

## ADR-007: Durable run engine on a Postgres queue

**Status:** Accepted with the Phase 3.1 revision (enqueue inside T1, idempotent completion, runtime ownership, startableVia), 2026-11-12.

### Decision

* **Tables:** `agents.runs`, `agents.run_steps` and `agents.run_events`, plus a Postgres-backed job queue (pg-boss or Graphile Worker) in the worker process.
* **Long-running orchestration:** threads and child runs, not a workflow engine.
* **Revisit:** Temporal or Inngest only when cross-day timers or fan-out beyond about 100 children per run become routine.

---

## ADR-008: Live updates via SSE over a run-event log

**Status:** Accepted with the Phase 3.1 revision (workspace-scoped path, long-lived processes), 2026-11-12.

### Decision

* **Delivery:** the worker appends ordered `run_events`. `GET /api/v1/runs/:id/events` streams them as SSE with `Last-Event-ID` resume.
* **Wake-up:** the server is woken by `LISTEN/NOTIFY`, with a 2-second polling fallback.
* **Client cache:** list views are invalidated by an SSE `run.status` event, not by browser-only custom events.

### Why

* SSE is one-directional, which is all a run view needs.
* It needs no extra infrastructure, and it works behind the same authorization as REST.

---

## ADR-009: Model gateway with envelope-encrypted BYOK

**Status:** Accepted with the C-12 amendment (infra.secret + core.ai_provider_setting), 2026-11-12. Source key migration stays [OWNER-DEPENDENT].

### Decision

* **One `gateway` interface:** `complete`, `stream`, `embed` and `image`, behind provider adapters (Anthropic, OpenAI, Google, and others).
* **Routing and policy:** routing by *tier* (`fast`, `standard`, `deep`) and by workspace policy.
* **Key choice:** BYOK first if the workspace has an active key for that provider, otherwise the platform key.
* **Metering:** the gateway emits a `usage_event` for every call, including tokens, cost estimate and key source.
* **Key storage:** envelope encryption with AES-256-GCM, a per-row random 96-bit nonce, and a per-workspace data key wrapped by a KMS key-encryption key.

**Source key migration [OWNER-DEPENDENT]:**

* Existing BYOK ciphertexts are **not** migrated unless the source key-encryption scheme is documented (V5).
* Otherwise, users re-enter their keys.

---

## ADR-010: Credits ledger with grant buckets; quotas separate from credits

**Status:** Accepted with the Phase 3.1 revision and the owner's policy, 2026-11-12: reserve up front, settle billable work, release unused credits, fully refund platform failures with no usable output; a failing BYOK key fails explicitly and never falls back to the platform key.

### Context

The two sources have different semantics:

* **Source A:** a monthly allowance per plan, with refund-on-failure and BYOK at 0 credits.
* **Source B:** plan credits, plus top-ups that "never expire", plus separate lead and site quotas. The edit cost is estimated client-side.

### Decision

* **Append-only ledger:** an append-only `billing.credit_ledger` with grant buckets (`allowance` expiring at period end, `topup` non-expiring, `promo` with an expiry).
* **Consumption order:** allowance, then promo, then topup.
* **Reservations:** each metered action holds a reservation that is settled or released.
* **Quotas are not credits:** they are counters in `billing.quota_usage`.
* **Prices:** come from a server-side `price_catalog (module, action) → credits`, never from the client.
* **Migration:** legacy balances become tagged grant buckets, and are **not** merged until the owners confirm rollover and refund rules (V6, P9).

---

## ADR-011: Founder-method integration model

**Status:** Accepted with the C-14/C-24 amendments (property-based panel tests, no marketing use of named people), 2026-11-12.

### Context

The source is MIT-licensed:

* 11 prompt skills plus 4 standard-library Python calculators;
* a file blackboard;
* Claude Code sub-agent fan-out (Report 3).

### Options

1. Embed it as a Claude Code plugin (users run it locally).
2. Adapt it into registry agents, with typed artefacts and ported calculators.
3. Rewrite it from scratch.

### Decision

Option 2.

* **Agents and artefacts:** each skill becomes an agent definition (prompt, schemas, tools). The `founder/` files become typed rows in `founder.*`.
* **Calculators:** ported to TypeScript, using the repository's `unittest` cases as golden tests.
* **Fan-out:** board and panel fan-out become child runs with concurrency caps and budget limits.
* **Attribution:** the MIT notice ships in `THIRD_PARTY_NOTICES` and on an About page. The board's lens-naming rule (no impersonation of named authors) carries over.
* **Prerequisite:** the source tests must be run in a sandbox before the port (G-FA-1).

---

## ADR-012: Design screens stay HTML-first documents

**Status:** Accepted, 2026-11-12. Source screen import stays [OWNER-DEPENDENT].

### Decision

* **Source of truth:** the editable source of truth is a **sanitised HTML fragment plus a design-system object**, versioned per screen.
* **Edits:** path-addressed operations are applied in the sandboxed frame and persisted as new versions. Element identity uses stable `data-aid` attributes instead of positional paths.
* **Derived formats:** the Figma layer tree and code export are derived formats, never edited directly.

---

## ADR-013: Published artefacts on a separate registrable domain

**Status:** Accepted with the C-06 amendment (single publication path), 2026-11-12. The production domain is deferred; locally pages are served by apps/site-host.

### Decision

* **Hosting:** published sites and public design previews are served by `site-host` on a separate registrable domain (for example `aitherly.site`; the name is to be decided).
* **Content Security Policy:** strict, with scripts stripped from generated output by default.
* **Visitor analytics:** cookieless and aggregate only.

### Why

* Research VP-S1 (public share pages run generated scripts).
* Research PR-S3 (permissive sandbox) and Risk #5 (visitor tracking).

---

## ADR-014: Billing provider

**Status:** [OWNER-DEPENDENT].

* **Options:** a merchant of record, which handles global tax, or a payment processor, which gives more control.
* **Deciding factors:** the decision depends on the legal entity, the countries of sale and the subscriber counts (S7).
* **Design:** the billing adapter interface (`api-contracts.md` §5) is provider-neutral either way.

---

## ADR-015: Naming and identity

**Status:** Accepted, 2026-11-12.

* **Product and code naming:**
  * All modules, packages, routes, tables and UI use Aitherly names.
  * Neutral technical names are used internally (`design-frame` protocol, `.aitherly-design.json` export).
* **Source-product names:** they appear only in `research/` and in `architecture/build-versus-reuse.md`, for attribution and traceability.
* **Correction:** this supersedes the Phase 1 blueprint, which used the working names "Studio" and "Prospect".


## Owner decision record (2026-11-12)

The platform owner approved, in the build instruction of 2026-11-12:

1. All Phase 3.1 technical corrections (ADR-016 to ADR-021 as written in `review/architecture-approval-register.md`), and the revisions to ADR-003, ADR-006, ADR-007, ADR-008 and ADR-010.
2. Local-first development: no production hosting or deployment yet (ADR-016 provider deferred).
3. Mock AI providers only: no real external AI API connections yet.
4. Demo authentication over the real identity and permission architecture (ADR-005 provider deferred).
5. Limited Growth module (ADR-004 Option B).
6. The credit policy recorded under ADR-010.
7. No domain yet (ADR-013 domain deferred).

These approvals do not authorise connecting real external services or deploying publicly. Implementation notes and deviations are in `/DECISIONS.md`.
