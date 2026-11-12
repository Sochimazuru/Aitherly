# Database ownership review

Phase 3.1, 2026-11-11.

* **Reviewed:** `database-architecture.md`, `module-boundaries.md`, `proposed-repository-structure.md`, `agent-architecture.md` and `api-contracts.md`, read together.
* **Status:** every resolution below is a **proposed correction**. None has been accepted.

## 1. Problems found

| ID | Problem | Where the documents disagree |
|---|---|---|
| O-1 | **The `agents` schema has two owners.** | `database-architecture.md` §1 lists its owner as "Infrastructure (runs) + Agents (registry, threads)" behind one role, `app_agents`. `module-boundaries.md` §2 gives Agents ownership of "registry, threads, approvals", while Infrastructure owns "`agents` (run tables)". `proposed-repository-structure.md` puts the run engine in `packages/infra/runs` and threads and approvals in `modules/agents`. |
| O-2 | **Infrastructure depends on a module.** | `run.thread_id` is a foreign key to `agents.thread`, and the engine suspends runs on `approval` rows owned by the Agents module. That breaks the rule "`core`/`infra` never import from `modules`" (`proposed-repository-structure.md`, dependency rules). |
| O-3 | **Provider keys are split across owners.** | `core.provider_key` holds the ciphertext columns, but `module-boundaries.md` gives encryption to `infra/key-vault`. Two owners touch the same secret material. |
| O-4 | **Growth form submissions are written by the wrong process.** | `growth.site_form_submission` would be written by `site-host`, which runs Infrastructure code, into the Growth schema. |
| O-5 | **There are two publication mechanisms.** | Design has `design.share_link`; Infrastructure has `infra.artifact` with `published` and `hostname`. The site host would need to read both. |
| O-6 | **The project brief lives in an optional module.** | `founder.brief` is owned by Founder Intelligence, but Design and Growth depend on it through `founder.getBrief`. A Design-only workspace would still need Founder Intelligence installed. |
| O-7 | **The agent definition has two sources.** | `agent-architecture.md` keeps prompts and definitions in code; `database-architecture.md` has an `agent_definition` table with `prompt_ref`. It does not say which one is authoritative. |
| O-8 | **Team customisation has no table.** | The research shows users rename, add and remove team agents (`team.editSub`). `agent_definition` is global, so there is nowhere to store a workspace's team. |

## 2. Proposed ownership model

The approach is to split generic execution from product-specific agent functionality by creating a new schema called **`runtime`**.

| Schema | Single owner | Contents | Rationale |
|---|---|---|---|
| `core` | Core | user, workspace, membership, invitation, project, **project_brief**, ai_provider_setting | Identity, tenancy and the cross-module project brief. The brief moves here (fixes O-6). |
| `billing` | Core (Billing) | subscription, provider_event, credit_grant, ledger_entry, reservation, credit_balance, price_catalog, quota_usage, quota_reservation | Unchanged, plus webhook deduplication and quota reservations (see `transaction-integrity-review.md`) |
| `audit` | Core | events | Unchanged |
| `runtime` *(new)* | **Infrastructure** | agent_version (registry mirror), thread, message, run, run_step, run_event, tool_call, approval | Generic execution primitives that every module uses. Threads and approvals are part of the run lifecycle, not product features (fixes O-1, O-2). |
| `jobs` | Infrastructure (queue library) | The queue library's own tables | Owned by the library; app code never touches them directly. |
| `infra` | Infrastructure | **secret** (ciphertext), artifact, artifact_version, custom_domain, **form_submission**, usage_event, outbox | Secret material sits with the vault (fixes O-3). Every publication goes through `artifact` (fixes O-5). Every public form submission lands here (fixes O-4). |
| `agents` | **Agents module** | team, team_member (per-workspace agent customisation), task (team task board), handoff_suggestion | Product-specific agent functionality only (fixes O-8). |
| `design` | Design | design_space, design_system, screen, screen_version, screen_op, export | `share_link` is retired, and sharing creates an `infra.artifact` of kind `design_share` (fixes O-5). |
| `founder` | Founder Intelligence | board_review, competitor, persona_card, panel_answer, pricing_study, numbers, plan | `brief` moved to `core.project_brief` |
| `growth` | Growth *(proposed)* | lead_source, campaign, lead, prospect_site, outreach_draft, suppression | Reads `infra.form_submission` through an interface plus the outbox event `form.submitted` |

### Agent definitions (O-7)

* **The code is the source of truth.** `AgentDefinition` objects live in each module's `agents/` folder, and prompts are versioned files.
* **The database mirrors them.** On deploy, the worker upserts `runtime.agent_version(key, version, module, schema_hashes, prompt_hash, deployed_at)`. The table exists for foreign keys from `run`, for audit ("which prompt produced this output") and for evals. It is never edited at runtime.
* **Workspace changes are limited to presentation and selection:** names, avatars, and whether an agent is enabled in the team. They live in `agents.team_member` and never alter prompts or tools.

### Resulting dependency direction

```text
modules/*  ──uses──▶  runtime (Infrastructure) ──uses──▶ core, billing
modules/*  ──uses──▶  core (project, project_brief)
runtime    ──never──▶ modules/*   (it only stores agent keys; definitions are injected via agents-sdk registry at boot)
```

## 3. Table ownership register

Every table has exactly one owner and one writing role.

| Table | Owner | Writing DB role | Other roles may read via |
|---|---|---|---|
| core.user, workspace, membership, invitation, project, project_brief, ai_provider_setting | Core | app_core | `core` read views (`v_project`, `v_project_brief`, `v_member`) |
| billing.* | Core (Billing) | app_billing | `billing.v_balance` (read) |
| audit.events | Core | app_audit (insert only) | — |
| runtime.* | Infrastructure | app_runtime | `runtime` public interface only. Modules never write `runtime.*` directly. |
| jobs.* | Infrastructure | app_runtime (through the library) | — |
| infra.secret | Infrastructure (vault) | app_vault (the only role with SELECT on ciphertext) | — |
| infra.artifact, artifact_version, custom_domain, form_submission, usage_event, outbox | Infrastructure | app_infra | `infra.v_artifact` (read) |
| agents.* | Agents | app_agents | — |
| design.* | Design | app_design | — |
| founder.* | Founder Intelligence | app_founder | — |
| growth.* | Growth | app_growth | — |
| site-host public reads | Infrastructure | `site_reader`: EXECUTE on `infra.resolve_published(hostname, path)` only | — |

### Role switching

* The web and worker processes log in as `app_login`, which has no table privileges and is a member of every `app_*` role.
* Each module's repository layer opens its transaction with `SET LOCAL ROLE app_<module>` before any query. A query sent without that switch fails, because `app_login` has no privileges. This is a deliberate fail-closed default.

## 4. Impact on other documents

These are proposed edits and have **not** been applied. They are recorded in `architecture-approval-register.md`:

* `database-architecture.md` §1 and §3, plus the ER diagram: rename `agents` → `runtime` for the run tables, and add the `agents` product tables.
* `module-boundaries.md` §2: the Agents row owns `agents` (team, task, handoff). The Infrastructure row owns `runtime`.
* `api-contracts.md` §3: approvals and threads are served by the runtime public interface; the URLs are unchanged.
* `agent-architecture.md`: generic strategies (`single`, `fanout`, `pipeline`) live in `infra/runs`. Team strategies (`router`, `handoff`) live in `modules/agents`.
