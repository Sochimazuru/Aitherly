# Aitherly: Architecture overview

Status: **PROPOSED, for review.** Version 0.1, 2026-11-11.

* **Implementation:** none has started.
* **Owner-dependent decisions:** marked **[OWNER-DEPENDENT]**, listed in [architecture-decisions.md](architecture-decisions.md).
* **Naming:** this document uses Aitherly names only. Where each capability came from is recorded in [build-versus-reuse.md](build-versus-reuse.md) and in `../research/`.

## 1. What Aitherly is

Aitherly is a workspace for founders and small product teams. It takes an idea through validation, then design, then first customers, with AI agents doing the heavy lifting and a human approving anything that leaves the platform.

| Product module | What the user gets | Primary output |
|---|---|---|
| **Aitherly Founder Intelligence** | Idea validation: an advisory board, a competitor scan, a simulated buyer panel, pricing, an offer, unit economics, and a compiled business plan with a computed verdict | Plan artefacts and a verdict |
| **Aitherly Design** | AI-generated product screens from a brief, a visual editor, design systems, and export to Figma and code | Screen documents, design systems, exports |
| **Aitherly Agents** | A conversational agent workspace: start goals, follow up, watch runs live, approve actions, and see history. Agents come from a registry; each module contributes agents and tools. | Runs, threads, approvals |
| **Aitherly Growth** *(proposed; see ADR-004)* | Customer acquisition: lead discovery, generated demo sites for prospects, outreach drafts, and site hosting | Leads, sites, outreach drafts |

Platform layers:

* **Aitherly Core:** identity, workspaces, authorization, entitlements, usage accounting and audit. Every module uses it.
* **Aitherly Infrastructure:** the run engine, background jobs, the model gateway, the key vault, file storage, the artefact renderer and host, notifications, integrations and observability.

## 2. High-level architecture

```mermaid
flowchart TB
  subgraph Clients
    U[Signed-in user · browser]
    V[Public visitor]
    FP[Figma plugin]
  end
  subgraph APP["apps/web: Next.js (UI + API)"]
    UI[Module UIs · shared run view · design canvas]
    API["/api/v1 route handlers · server actions"]
  end
  subgraph HOST["apps/site-host: separate registrable domain"]
    PUBH[Published artefacts · custom domains]
  end
  subgraph WORKER["apps/worker: Node process(es)"]
    EXE[Run executor]
    JOBS[Scheduled & background jobs]
  end
  subgraph CORE[Aitherly Core]
    ID[Identity · workspaces · membership]
    AZ[Authorization · can]
    ENT[Entitlements · plans]
    USE[Usage & credit ledger]
    AUD[Audit log]
  end
  subgraph INFRA[Aitherly Infrastructure]
    RUN[Run engine · threads · events]
    Q[Job queue - Postgres]
    GW[Model gateway]
    KV[Key vault - envelope encryption]
    ST[Object storage]
    REN[Artefact renderer]
    NOTIF[Notifications]
    INT[Integration adapters]
  end
  subgraph MODS[Product modules]
    FI[Founder Intelligence]
    DE[Design]
    AG[Agents]
    GR[Growth · proposed]
  end
  U --> UI --> API
  V --> PUBH
  FP --> API
  API --> CORE & MODS
  MODS --> CORE & INFRA
  API --> RUN
  RUN --> Q --> EXE
  EXE --> MODS
  EXE --> GW --> KV
  GW --> LLM[(LLM providers)]
  PUBH --> REN --> ST
  CORE & INFRA --> PG[(Postgres)]
  INT --> EXT[(Payments · email · places data · domains · Figma)]
```

### How it fits together

* **One codebase, one database, three deployable processes:**
  * `web`: UI and API.
  * `worker`: agent runs and jobs.
  * `site-host`: public artefacts on a separate domain.
* **Module isolation:** modules are isolated in code (packages with explicit public interfaces, each owning its database schema), not by the network. See ADR-001.
* **Durable runs:** every AI action that takes longer than about 2 seconds or spends credits is a **run**. It is persisted, queued, executed by the worker, metered, cancellable and observable live.
* **Untrusted output:** generated HTML is always treated as untrusted. It renders only in opaque-origin sandboxes inside the app, and on the separate site-host domain when published.
* **Server-side data access:** the browser never queries the database directly. Every read and write goes through the API, which calls `can()`.

## 3. Communication between modules

| From → To | Mechanism | Example |
|---|---|---|
| UI → module | HTTP (`/api/v1/...`), server actions | `POST /api/v1/design/projects/:id/screens:generate` |
| Module → Core / Infrastructure | In-process TypeScript service interface | `usage.reserve(...)`, `runs.start(...)`, `gateway.complete(...)` |
| Module → module | **Only through the published service interface** of the other module, or a domain event | Design reads the project brief through `founder.getBrief(projectId)` |
| Async work | Postgres job queue; the run engine dispatches by `agent.module` | Growth lead discovery runs as a run with tools |
| Live updates to the UI | Server-Sent Events from `run_events`, using a cursor | `GET /api/v1/runs/:id/events` |
| Domain events | An `outbox` table in the same transaction, dispatched by the worker | `run.completed`, `artefact.published`, `subscription.changed` |

## 4. Agent orchestration (summary)

* **Agents are data:** registry entries with a prompt, input and output schemas, allowed tools, a model tier, a budget and an approval policy.
* **Tools are typed functions:** each module registers its own tools, with explicit permissions and cost.
* **The run engine** drives a step loop: model call → tool calls → checkpoint → events. It supports `waiting_for_input`, `waiting_for_approval`, cancel, resume and retry.
* **Multi-agent patterns:** fan-out (board, panel), routing (team channel) and hand-off are orchestration strategies over child runs. They are not separate runtimes.

Details are in [agent-architecture.md](agent-architecture.md).

## 5. Data protection (summary)

* Every tenant row carries `workspace_id`. Authorization is enforced server-side in `can()`, and Postgres RLS acts as a second line, keyed on a per-transaction `app.workspace_id`.
* Bring-your-own provider keys use envelope encryption: a per-workspace data key, wrapped by a KMS-held key-encryption key. They are never returned to clients and never logged.
* Third-party personal data (Growth leads) lives in its own schema, with retention limits, lawful-basis records and an export/delete path.
* Details are in [security-architecture.md](security-architecture.md).

## 6. Billing and usage (summary)

* **Plans grant entitlements:** feature flags and quotas, plus a credit allowance.
* **Credits are kept in a ledger, never as a mutable balance:**
  * Every metered action is **reserved** before execution, **settled** on its actual usage, and **released** on failure.
  * Credits sit in grant buckets: monthly allowance (expires), top-up (no expiry) and promotional.
* **Quotas** (leads per month, published sites) are separate counters, not credits.
* **BYOK actions** are metered for usage reporting but charged 0 credits, subject to plan policy.

Details are in [database-architecture.md](database-architecture.md) §5 and [module-boundaries.md](module-boundaries.md) §3.

## 7. Document map

| Document | Contents |
|---|---|
| [architecture-decisions.md](architecture-decisions.md) | ADRs, including the monolith / microservices / hybrid comparison |
| [module-boundaries.md](module-boundaries.md) | Validated module list, responsibilities, shared-versus-specific services |
| [proposed-repository-structure.md](proposed-repository-structure.md) | Monorepo layout and dependency rules |
| [database-architecture.md](database-architecture.md) | Schemas, core entities, ledger, RLS |
| [api-contracts.md](api-contracts.md) | HTTP, SSE, frame-protocol and service-interface contracts |
| [agent-architecture.md](agent-architecture.md) | Registry, run engine, tools, approvals, orchestration patterns |
| [design-engine-architecture.md](design-engine-architecture.md) | Screen document model, editor, generation, export |
| [security-architecture.md](security-architecture.md) | Threat model, controls, inherited-risk classification |
| [build-versus-reuse.md](build-versus-reuse.md) | Per-component reuse decisions with source attribution |
| [implementation-specification.md](implementation-specification.md) | Module specs, interfaces, testing, acceptance criteria |

## 8. Critical assumptions to review before any build

| # | Assumption | Depends on |
|---|---|---|
| A1 | A modular monolith on one Postgres is enough for the first 12–18 months | Owner metrics (S6) |
| A2 | Both source products can migrate users to one identity provider | Owner auth exports and legal review |
| A3 | One billing provider can serve all markets | The owners' legal entity and countries of sale (S7) |
| A4 | Growth's lead data can be sourced lawfully (licensed places data) | The source repository's data source (P5) |
| A5 | The generic run model fits all agent workloads, including team routing and fan-out | Source orchestration code (V3, P3) |
| A6 | Screens stored as sanitised HTML documents (not a proprietary tree) remain the editable source of truth | Design persistence code (V4) |
| A7 | The founder-method skill set can be adapted under MIT with attribution | Confirmed: MIT licence text |
