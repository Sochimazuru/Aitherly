# Module boundaries

Status: PROPOSED, 2026-11-11. Each module below was checked against the evidence in `../research/` (source code where it was available, otherwise the public bundles) and against what the user actually gets from it.

## 1. Validation of the proposed modules

| Proposed module | Verdict | Evidence-based reasoning |
|---|---|---|
| **Aitherly Core** | **Keep.** Narrow it to identity, tenancy, authorization, entitlements, usage accounting and audit. | Neither source has workspaces or roles (users only; Report 4), so this part is net new. Every module needs it. |
| **Aitherly Design** | **Keep.** | The design source has a mature, self-contained capability set: HTML screens, an in-frame editor, design systems, generation and a layer-tree export (research `visionpeek/01–04`). The value to users is clear: "editable layers, not screenshots". |
| **Aitherly Agents** | **Keep, re-scoped.** It owns the user-facing agent workspace, the agent registry, threads, approvals and orchestration strategies. The **run engine itself moves to Infrastructure.** | All three sources run agents: a team channel with routing, a single tool agent with stop and nudge, and skill fan-out. The runtime is shared plumbing (ADR-004). |
| **Aitherly Founder Intelligence** | **Keep.** | The MIT method is the "validate before you build" entry point. Its deterministic calculators and computed verdict set it apart from a generic chat (Report 3). |
| **Aitherly Growth** | **Add. Proposed, owner decision needed.** | The lead-generation source's real value is leads, demo sites, outreach and hosting. None of the proposed modules covers it, and it holds the only third-party personal data (ADR-004). |
| **Aitherly Infrastructure** | **Keep** as the platform layer. | Model gateway, key vault, run engine, jobs, storage, renderer, notifications and integrations. |

## 2. Responsibilities and public interfaces

| Module | Owns (schema) | Responsibilities | Public interface (in-process) | Must not |
|---|---|---|---|---|
| Core | `core`, `audit` | Users (mirror of IdP), workspaces, memberships, roles, invitations, `can()`, plans → entitlements, audit log | `identity.*`, `authz.can()`, `entitlements.check()`, `audit.record()` | Contain product logic |
| Billing (part of Core) | `billing` | Subscriptions, price catalogue, credit ledger, quotas, payment adapter, webhooks | `usage.reserve/settle/release()`, `quota.consume()`, `billing.checkout()` | Be called from the client with prices |
| Infrastructure | `infra`, `agents` (run tables) | Run engine, queue, model gateway, key vault, storage, renderer, notifications, integration adapters, outbox | `runs.*`, `gateway.*`, `vault.*`, `storage.*`, `render.*`, `notify.*` | Know any module's domain types |
| Agents | `agents` (registry, threads, approvals) | Agent registry, tool registry, threads and messages, approval inbox, orchestration strategies (single, fan-out, router, hand-off), shared run-view UI | `agents.register()`, `tools.register()`, `threads.*`, `approvals.*` | Implement domain tools itself |
| Design | `design` | Projects' design spaces, screens and versions, design systems, editor ops, generation agents and tools, exports (Figma, code, image) | `design.getScreens()`, `design.exportTree()`; tools `design.generate_screen`, `design.edit_screen` | Host public sites (it uses Infrastructure `render`) |
| Founder Intelligence | `founder` | Ideas and briefs, board, competitor set, buyer panel, pricing, offer, unit economics, plan compilation, verdict | `founder.getBrief(projectId)`; tools `founder.*`; calculators | Present simulated buyers as real demand |
| Growth (proposed) | `growth` | Lead sources, leads, prospect sites, outreach drafts, campaigns, site publishing, retention jobs | `growth.*` tools; `growth.publishSite()` | Send outbound messages without approval |

**Shared unit across modules: the `Project`** (in Core). It is one venture or idea, owned by a workspace. Each module attaches its own entities to `project_id`. This is the only cross-module key.

```mermaid
flowchart LR
  subgraph Core
    WS[Workspace] --> PJ[Project]
  end
  PJ --> FB[founder.brief]
  PJ --> DS[design.space]
  PJ --> GC[growth.campaign]
  PJ --> TH[agents.thread]
  DS -.->|reads brief via founder.getBrief| FB
  GC -.->|reads brief via founder.getBrief| FB
```

### Dependency rules

These are enforced by tooling; see [proposed-repository-structure.md](proposed-repository-structure.md).

* **Allowed dependencies:**
  * `modules/*` → `core/*`, `infra/*`, `agents-sdk`.
  * `modules/X` → `modules/Y/public` only (not internals).
* **Forbidden dependencies:** `core` and `infra` never import from `modules`.
* **Who may touch a schema:** only module X's repository layer may query schema X.

## 3. Shared platform services: share or keep specific?

| Service | Share? | Shared part | Product-specific part | Reason |
|---|---|---|---|---|
| Identity and workspace management | **Shared** | Users, workspaces, membership, roles, invitations, sessions | — | One login; neither source differentiates on auth |
| AI model-provider abstraction | **Shared** | Provider adapters, tier routing, retries, fallbacks, streaming, token metering | Prompts and output schemas stay in each module's agent definitions | Every module calls LLMs; one place for keys, cost and limits |
| API key vault | **Shared** | Envelope encryption, KEK in KMS, masked read, test-on-save, rotation | — | Secrets handling must exist exactly once |
| Agent execution infrastructure | **Shared** | Runs, steps, events, queue, cancel, resume, retry, budgets, approvals, SSE | Tools, agent definitions, the run `output` schema per agent type | All three sources run agents with similar lifecycles |
| Usage metering | **Shared** | `usage_events` from the gateway and tools | Which actions count is defined in each module's price-catalogue entries | Needed for cost control even at 0 credits (BYOK) |
| Credit and billing service | **Shared ledger, module-specific prices** | Ledger, reservations, grant buckets, subscription state, payment adapter | Price per action; quotas such as leads and sites; plan feature flags | **The source balances are not merged** until their semantics are confirmed (ADR-010) |
| File storage | **Shared** | Buckets, signed URLs, content scanning, retention | Object key layout per module | Commodity |
| Notifications | **Shared** | In-app inbox, email, templates, preferences | Message content | Approvals and run completions span modules |
| Audit logs | **Shared** | Append-only audit events, admin actions, data exports and deletions | Module-specific event types | Compliance needs one trail |
| Background jobs | **Shared** | Queue, schedules, idempotency, dead-letter | Job handlers live in modules | One worker runtime |
| Integration management | **Shared framework, specific adapters** | OAuth connection store, webhook ingress and verification, rate limiting, egress proxy | Figma (Design), places data and messaging (Growth), payments (Billing) | The framework is generic; each vendor contract is specific |
| Artefact rendering and hosting | **Shared** | Sandboxed renderer, sanitiser, CSP, site host, custom domains, cache | What gets rendered: screens (Design), prospect sites (Growth), reports (Founder) | Both sources implement the same pattern twice |

### Explicitly not merged

* **Agent-run state schemas.**
  * The two sources store different things: a single tool agent's `{log, current, items, reply, waiting}`, versus a team channel's messages, hand-offs, tasks and outputs.
  * The shared run engine owns the envelope: status, steps, events, cost and parent/thread.
  * Each agent type owns a versioned `output_schema` and `state_schema`.
  * Source data is migrated per agent type, after its schema is confirmed (P6, V3).
* **Credit balances.** See ADR-010.
* **Design documents and prospect websites.**
  * Both are HTML, but with different lifecycles: an editable versioned screen, versus a published site with forms and analytics.
  * They share only the renderer and sanitiser.
