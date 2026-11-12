# Architecture approval register

Phase 3.1, 2026-11-11.

* **Purpose:** this is the decision gate for the platform owner.
* **Approval status (updated 2026-11-12):** the platform owner approved the decisions marked ✅ below in the build instruction of 2026-11-12. Items still marked ☐ remain open.

**Categories:**

* **Ready:** ready for acceptance as written, or with the noted amendment.
* **Owner-dependent:** needs evidence from the source owners (research `shared/11`).
* **User decision:** a business or product choice for the platform owner.
* **Revision:** technical revision required before acceptance; the proposed revision is written.
* **Deferred:** intentionally postponed.

## 1. Existing ADRs

| ADR | Title | Category | Why | Condition to accept | Decision |
|---|---|---|---|---|---|
| ADR-001 | Hybrid modular monolith (web / worker / site-host, one DB) | **Ready** | Reviewed against the alternatives; no inconsistency found | — || ✅ Accepted (2026-11-12) |
| ADR-002 | TypeScript, stable Next.js, Node worker | **Ready** | — | — || ✅ Accepted (2026-11-12) |
| ADR-003 | Single Postgres, schema per module | **Revision** + **Owner-dependent** (provider) | The schema list changes: `runtime` is added and the `agents` scope changes (C-01). The provider depends on the ADR-005 and Supabase contract. | Apply the ownership review; the owner states the existing Supabase commitments || ✅ Accepted with revision; provider deferred (2026-11-12) |
| ADR-004 | Module set incl. Growth | **User decision** | See the Growth decision paper. Recommended: Option B (defer Growth; ship the consent-safe Launch slice). | Choose A, B or C || ✅ Option B (limited Growth) (2026-11-12) |
| ADR-005 | Identity provider (Supabase Auth recommended) | **Owner-dependent** | Password-hash formats and user counts are unknown (V1, P1, S6) | Owner access || ☐ Deferred (demo auth locally) (2026-11-12) |
| ADR-006 | Server-side data access; RLS second line | **Revision** | Fail-closed `current_setting(…, true)`; `SET LOCAL ROLE`; composite FKs; Supabase Data API lockdown (C-02, C-10, C-11) | Accept the tenancy review || ✅ Accepted with revision (2026-11-12) |
| ADR-007 | Durable run engine on a Postgres queue | **Revision** | Enqueue inside the T1 transaction; idempotent completion; `runtime` ownership; `startableVia` (C-01, C-03, C-04) | Accept the transaction review and C-03 || ✅ Accepted with revision (2026-11-12) |
| ADR-008 | SSE over the run-event log | **Revision** | Needs long-lived processes (C-09) and the workspace-scoped path (C-19) | Accept ADR-016 || ✅ Accepted with revision (2026-11-12) |
| ADR-009 | Model gateway and envelope-encrypted BYOK | **Ready** (design); migration **Owner-dependent** | `infra.secret` split (C-12) is a small amendment | Accept the C-12 amendment || ✅ Accepted with amendment (2026-11-12) |
| ADR-010 | Credit ledger with grant buckets; quotas separate | **Revision** + **User decision** | Settlement and fan-out rules, quota reservations, BYOK hold (C-05). **User decision:** the refund policy for failed runs (full release, matching the source, is proposed) and `fallback_to_platform` defaulting to off. | Accept the transaction review and both policy choices || ✅ Accepted with revision and policy (2026-11-12) |
| ADR-011 | Founder method adapted as native agents | **Ready** with amendment | Tests verified, 29 of 29 passing. Amendments: property-based panel tests; packaging tests excluded; marketing-copy restriction (C-14, C-24). | Accept the amendments || ✅ Accepted with amendments (2026-11-12) |
| ADR-012 | Screens as HTML-first documents | **Ready** (new design); import path **Owner-dependent** (V4) | — | — || ✅ Accepted (2026-11-12) |
| ADR-013 | Published artefacts on a separate registrable domain | **Ready**; domain name is a **User decision** | Single publication path via `infra.artifact` (C-06) folded in | Choose a domain || ✅ Accepted; domain deferred (2026-11-12) |
| ADR-014 | Billing provider | **Owner-dependent / User decision** | Legal entity and countries of sale (S7) | Owner input || ☐ Deferred (mock payments locally) (2026-11-12) |
| ADR-015 | Naming and identity | **Ready** (direction mandated by brief §11) | Relabel from "Accepted direction" (C-20). Confirm the name "Aitherly Growth" if Growth proceeds. | — || ✅ Accepted (2026-11-12) |

## 2. New decisions raised by this review

ADR-017 to ADR-021 were **accepted** by the platform owner on 2026-11-12. ADR-016 is accepted as "local-first, long-lived processes" with the hosting provider deferred. ADR-022 stays deferred.

| ID | Title | Category | Summary | Source |
|---|---|---|---|---|
| ADR-016 | Deployment topology | **User decision** | `web` and `worker` as long-lived Node containers (SSE, long runs); `site-host` behind a CDN; managed Postgres with point-in-time recovery; the provider choice is open | C-09 |
| ADR-017 | `runtime` schema and single-owner table register | **Revision** (ready once reviewed) | Generic execution in `runtime` (Infrastructure); product agent features in `agents` | database-ownership-review |
| ADR-018 | `workspace_id` on every tenant row plus composite FKs | **Revision** (ready once reviewed) | Option A of the tenancy review | tenancy-and-rls-review |
| ADR-019 | Transactional run lifecycle T1–T5 | **Revision** (ready once reviewed) | Atomic reserve, run and enqueue; settlement rules; integrity jobs | transaction-integrity-review |
| ADR-020 | Project brief owned by Core | **Revision** (ready once reviewed) | `core.project_brief`, written by any module through the Core interface | C-08 |
| ADR-021 | Agent start policy (`startableVia`) | **Revision** (ready once reviewed) | Closes the generic-run bypass | C-03 |
| ADR-022 | Public API, vector memory, workflow engine | **Deferred** | Not needed for the MVP (ADR-007, Report 5) | — |

## 3. Owner and user actions, in order

| # | Who | Action | Unblocks |
|---|---|---|---|
| 1 | Platform owner (user) | Review and accept or reject ADR-017 to ADR-021 (technical corrections) | Database and transaction design freeze |
| 2 | Platform owner | Growth decision (ADR-004): A, B or C | MVP scope |
| 3 | Platform owner | ADR-016 deployment provider; ADR-013 public domain | Infrastructure setup |
| 4 | Platform owner | ADR-010 policies: failed-run refund; BYOK fallback | Billing rules |
| 5 | Source owners | Grant the access in research `shared/11` Part 1, especially P8 (RLS dump) and V5 (BYOK) | Verification of PR-S1/PQ1, VQ4; ADR-005, ADR-009 migration, ADR-014 |
| 6 | Source owners and the platform owner | Legal entity and countries of sale | ADR-014 |
| 7 | Platform owner | Accept ADR-001, 002, 009, 011, 012, 013, 015 (Ready) | Implementation stage 1 can be planned |

## 4. Gate status

**Superseded 2026-11-12:** implementation of a local demo was authorised by the platform owner. Production hosting, real providers and deployment remain out of scope.

* **Current state:** stage 1 (Foundation) is **not cleared**. It requires these actions from §3:
  * action 1 (technical corrections accepted);
  * action 3 (deployment topology);
  * action 7 (the Ready ADRs accepted).
* **Not required for stage 1:** Growth and source-data migration. They depend on actions 2, 5 and 6, and do not block the Foundation stage.
