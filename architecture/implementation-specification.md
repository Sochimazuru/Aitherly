# Implementation specification

Status: PROPOSED, 2026-11-11. This document specifies what will be built; it contains no application code. Items marked **[OWNER-DEPENDENT]** must not be built until the evidence in `../research/shared/11-owner-access-and-verification.md` is in hand.

## 1. Delivery stages

| Stage | Scope | Exit criteria |
|---|---|---|
| 0. Preserve | Owner access (research `shared/11` Part 1). Security verification (Part 2). Source DB snapshots. Backups and monitoring on the source products. | Every PQ/VQ item has a verified status. Gap register rows G-*-1…9 are closed or explicitly deferred. |
| 1. Foundation | Core (identity, tenancy, authz, entitlements, audit), billing ledger, `infra/db`, `runs`, `jobs`, `model-gateway`, `key-vault`, `render`, app shell, run view | §6 acceptance criteria for Core and Infrastructure pass. Cross-tenant suite green. |
| 2. Founder Intelligence | First product module: smallest, no legacy users, MIT source | Golden calculator tests pass. Board and panel run within budget. |
| 3. Design | Editor, generation, versions, export, Figma plugin | Fidelity matrix published. Parity checklist against the source passes. |
| 4. Agents workspace + team | Router, hand-off, approvals inbox, cross-module team | Evals pass. Approvals audited. |
| 5. Growth [OWNER-DEPENDENT] | Leads (licensed source), sites, outreach, hosting | Legal review signed off. Retention job verified. |

## 2. Module specifications

### 2.1 Core

| Component | Responsibility | Key rules |
|---|---|---|
| `identity` | IdP adapter. Mirrors `core.user` on first login. Handles session lookup. | IdP swappable behind the interface. No password handling in Aitherly code. |
| `tenancy` | Workspaces, memberships, invitations, projects | Every user gets a personal workspace on sign-up. The last owner cannot leave or be demoted. |
| `authz` | `can(principal, action, resource)`. Policy table: action × role. Sets `app.*` settings per transaction. | Deny by default. A resource's workspace is resolved server-side, never taken from the client. |
| `entitlements` | Plan → `{features[], quotas{}, monthlyCredits, byok: bool}` | Checked server-side at run start and on feature routes |
| `billing` | Subscriptions, webhooks, ledger, reservations, quotas, price catalogue | Webhooks are idempotent on the provider event id. A nightly reconciliation job runs. |
| `audit` | `record(event)` | Insert-only; no update or delete path exists |

### 2.2 Infrastructure

| Component | Responsibility | Key rules |
|---|---|---|
| `runs` | Lifecycle, steps, events, leases, approvals, SSE | Status changes only through the engine. Events are strictly ordered per run. |
| `jobs` | Queue, schedules, retries, dead-letter | Every handler is idempotent |
| `model-gateway` | Provider adapters, tier routing, streaming, retry with backoff, fallback provider, `usage_event` | BYOK first, then the platform key. Never logs prompts that contain secrets. |
| `key-vault` | `put/use/revoke`, KMS adapter, key rotation | Plaintext exists only inside `use()`, in the worker |
| `render` | `sanitize(profile)`, `buildSrcdoc`, design-frame runtime bundle, `publish` | The sanitiser allowlist is versioned. Published output is immutable per version. |
| `storage` | Object storage adapter and signed URLs | Object keys are prefixed by workspace |
| `notify` | In-app and email notifications | Preference-aware |
| `integrations` | Connection store, webhook verification, egress proxy client | Every outbound HTTP call from a tool goes through the proxy |

### 2.3 Product modules

Each module's contract is in [api-contracts.md](api-contracts.md):

* **Agents:** [agent-architecture.md](agent-architecture.md).
* **Design:** [design-engine-architecture.md](design-engine-architecture.md).
* **Founder Intelligence:** agents `founder.board_member` (×3 lenses), `founder.competitor_scout`, `founder.buyer` (panel), `founder.pricing`, `founder.offer`, `founder.cfo`, `founder.marketing`, `founder.brand`, `founder.ops`, `founder.launch`, `founder.plan_compiler`.
  * Deterministic tools: `founder.unit_economics`, `founder.van_westendorp`, `founder.deal_personas`, `founder.validate_answer`, `founder.compile_verdict`.
* **Growth [OWNER-DEPENDENT]:**
  * Agents: `growth.lead_scout`, `growth.site_builder`, `growth.outreach_writer`.
  * Tools: `growth.places_search` (licensed vendor), `growth.publish_site`, `growth.send_message` (needs approval).

## 3. Core database entities

The entity list is [database-architecture.md](database-architecture.md). These are the minimum for stage 1:

* `core`: `user`, `workspace`, `membership`, `invitation`, `project`, `provider_key`.
* `audit`: `events`.
* `billing`: `subscription`, `credit_grant`, `ledger_entry`, `reservation`, `credit_balance`, `price_catalog`, `quota_usage`.
* `agents`: `agent_definition`, `thread`, `message`, `run`, `run_step`, `run_event`, `tool_call`, `approval`.
* `infra`: `artifact`, `artifact_version`, `usage_event`, `outbox`, plus the queue tables.

## 4. Agent interfaces

`AgentDefinition`, `ToolDefinition` and `RunContext` are defined in [agent-architecture.md](agent-architecture.md) §2. Every agent must also ship:

* input, output and state schemas;
* a prompt template;
* a budget;
* an approval policy;
* an eval set of at least 10 cases;
* a price-catalogue entry, or an explicit `free` flag.

## 5. Security boundaries (summary)

* **Browser → API:** session, CSRF protection (SameSite plus origin check on mutations), rate limits.
* **API → DB:** per-module role, `app.workspace_id`, forced RLS.
* **Worker → providers:** the vault and the egress proxy.
* **Generated content:** sanitise before storage; opaque sandbox plus CSP in the app; separate domain when public.
* **Agents:** the starting user's permissions, limited to the agent's tools, plus approvals for `spend`, `external_message` and `publish`.

## 6. Acceptance criteria

| Area | Criteria |
|---|---|
| Tenancy | A member of workspace A cannot read, list, update or delete any resource of workspace B through any API route. This is proven by the generated cross-tenant suite, which runs every route against a foreign id and expects `404`. A direct SQL check under the app role with `app.workspace_id=A` returns 0 rows of B for every tenant table. |
| Authz | Each route has a declared action. A CI check fails if a route handler does not call `can()`. |
| Runs | A run survives a worker crash and resumes from its checkpoint. Cancel takes effect within one step. SSE reconnects with `Last-Event-ID` and receives no duplicate or missing events. Budget overrun yields `failed: budget_exceeded`. |
| Credits | 1,000 concurrent reservations against a balance of 100 never let the balance go negative. A failed run releases its full reservation. Ledger sum = balance. Replaying a webhook does not double-grant. A BYOK run debits 0 credits and records a `usage_event`. |
| BYOK | API responses never include key material (contract tests on every serializer). Logs contain no key-like strings (log-scan test). Rotating the KEK re-wraps all data keys without downtime. |
| Rendering | Sanitiser test corpus (OWASP XSS cheat-sheet vectors plus model-generated samples) produces no executable script. The frame cannot reach the network (CSP violation test). Messages with a wrong nonce or schema are dropped. |
| Design | Every `EditOp` replayed server-side yields identical HTML to the client result for the test corpus. Conflicting ops return 409. Export fidelity matrix: frames, text, fills, borders, radii, shadows, gradients, images, SVG icons, auto-layout. Each is marked pass, approximate or lost from automated Figma import tests (run in the plugin test harness). |
| Founder | Ported calculators match the source `unittest` expectations exactly. The verdict is always computed. A panel run of 100 respects its concurrency cap and budget. The "upper bound" caveat is present in every panel output. |
| Growth | Every lead has a `lawful_basis` and `expires_at`. Opted-out leads cannot receive messages. `send_message` without an approved approval is rejected. Published sites have no scripts and no cookies. |
| Ops | Point-in-time restore tested. Error rate and run-failure dashboards exist. Every run step has a trace. |

## 7. Testing requirements

| Layer | Tooling | Requirement |
|---|---|---|
| Unit | Vitest | Domain rules, calculators (golden files from the founder repo tests), sanitiser, ledger maths |
| Integration | Vitest + ephemeral Postgres (Testcontainers) | Repos under real RLS. Ledger concurrency. Run engine with fake model provider. |
| Cross-tenant | Generated from the route manifest | Every route × foreign resource gives 404/403 |
| Contract | zod schemas shared with the client; schema snapshot tests | No breaking change without a version bump |
| E2E | Playwright | Sign-up → workspace → founder run → design generate/edit/export → share. Approvals. Billing in test mode. |
| Security | ZAP baseline on staging, dependency audit, secret scan, CSP report-only monitoring | Run on every release |
| Agent evals | `evals/` harness with LLM-as-judge plus deterministic checks | Prompt or model change requires the eval pass rate to stay at or above baseline |
| Load | k6: SSE fan-out, reservation contention, queue throughput | Targets set from owner metrics (S6) [OWNER-DEPENDENT] |

## 8. Decisions still dependent on owner access

| Decision | Blocked on | Default if access never arrives |
|---|---|---|
| ADR-004 Growth module scope | Owner product decision; P5 data-source legality | Do not build Growth |
| ADR-005 IdP and user migration | Password-hash algorithms, user counts | Supabase Auth; users re-verify by email |
| ADR-009 BYOK ciphertext migration | V5 | Users re-enter their keys |
| ADR-010 legacy credit balances | V6, P9 | Honour balances as one-time `legacy` grants, with an expiry announced to users |
| ADR-012 screen import | V4 | Import latest screen HTML as v1 and assign ids |
| ADR-014 billing provider | S7 | — (blocking for launch) |
| Agent ports (team router, lead scout) | V3, P3, P5 | Rebuild from UI-level requirements only |
| Figma plugin | V7 | Rebuild against `layer-tree/1` |

## 9. Phase 3.1 review: technical corrections (PROPOSED, pending approval)

The Phase 3.1 review (`review/`) found inconsistencies that must be resolved before stage 1.

* **None of the corrections below is accepted.** Each one becomes binding only when the platform owner approves the matching entry in `review/architecture-approval-register.md`.
* **§1–§8 above are unchanged.** Where a correction conflicts with them, the correction is the **proposed** replacement, and the earlier text stays in force until approval.

| # | Correction | Replaces / amends | Detail | Approval item |
|---|---|---|---|---|
| R1 | New `runtime` schema (Infrastructure) for agent_version, thread, message, run, run_step, run_event, tool_call, approval. The `agents` schema keeps only team, team_member, task and handoff_suggestion. | §3 `agents` list; database-architecture §1/§3 | review/database-ownership-review.md | ADR-017 |
| R2 | `workspace_id NOT NULL` on every tenant row; `UNIQUE(id, workspace_id)` on parents; composite FKs; immutability trigger; fail-closed policy `nullif(current_setting('app.workspace_id', true), '')::uuid` | database-architecture §1 policy; §3 entities | review/tenancy-and-rls-review.md | ADR-018 |
| R3 | Run lifecycle transactions T1–T5. The job is enqueued in the same transaction as the reservation and the run. Settlement rules; fan-out sub-reservations; quota reservations; BYOK hold; budget overruns settle what was consumed. | §2.2 `runs`; §6 Runs/Credits criteria | review/transaction-integrity-review.md | ADR-019 |
| R4 | `core.project_brief` replaces `founder.brief`; modules read it through Core | §2.1 Core; §2.3 Founder | review/database-ownership-review.md O-6 | ADR-020 |
| R5 | `AgentDefinition.startableVia` (`api` / `module` / `internal`); the generic `POST /runs` accepts only `api` agents | §4 Agent interfaces | review/architecture-consistency-report.md C-03 | ADR-021 |
| R6 | Secret split: `infra.secret` (vault-only) plus `core.ai_provider_setting` | §3 `core.provider_key` | C-12 | ADR-009 amendment |
| R7 | One publication path through `infra.artifact`; `design.share_link` retired; `infra.form_submission` replaces `growth.site_form_submission`; `resolve_published()` returns metadata and a storage key | §3 entities | C-06, C-07 | ADR-013 amendment |
| R8 | Idempotency keys unique per `(workspace_id, key)` | §3 entities | C-13 | ADR-019 |
| R9 | Founder golden tests: exact values for `unit_economics`, `van_westendorp` and `compile` (from `review/evidence/founder-ai-golden-values.json`); **property-based** tests for `panel.deal`; packaging tests not ported; no marketing use of named individuals | §6 Founder criteria; §7 Unit | review/founder-ai-test-report.md | ADR-011 amendment |
| R10 | Deployment topology: long-lived Node containers for `web` and `worker`; CDN in front of `site-host` | (new) | C-09 | ADR-016 (user decision) |
| R11 | Supabase Data API lockdown if Supabase is chosen | §5 Security boundaries | C-10 | ADR-006 revision |
| R12 | Growth: recommended **out of the initial scope**; a consent-safe Launch slice (landing page, first-party waitlist, user-sent outreach drafts) in Design and Infrastructure instead | §1 stage 5 | review/growth-module-decision-paper.md | ADR-004 (user decision) |

### Proposed additions to §6 acceptance criteria

These are pending R2 and R3.

* **Tenancy:**
  * A CI catalogue check confirms that every tenant table has `workspace_id NOT NULL`, forced RLS, the standard policy, the immutability trigger and composite FKs.
  * The parent-forgery insert fails.
  * A query with an unset context returns 0 rows.
* **Transactions:**
  * Crash injection at T1, T3b and T5 leaves every reconciliation invariant true.
  * Concurrent duplicate Idempotency-Key requests produce exactly one run.
  * A 100-child fan-out completes when the balance exactly equals the hold.
  * A budget-overrun run debits only consumed credits.
  * A duplicate webhook produces one grant.
