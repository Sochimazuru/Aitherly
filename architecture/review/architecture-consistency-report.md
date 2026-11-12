# Architecture consistency report

Phase 3.1, independent review, 2026-11-11.

* **Reviewed together:** all 11 documents under `architecture/`, plus `research/README.md`.
* **Reviewer stance:** each document was assumed to be wrong until another document agreed with it.

**Severity levels:**

* **High:** the issue blocks implementation or creates a security or billing defect.
* **Medium:** the issue would cause rework or a module-boundary violation.
* **Low:** a clarity or documentation issue.

## 1. Verdict

| Question | Answer |
|---|---|
| Is the architecture internally consistent? | **Not as written: 4 high, 11 medium and 11 low inconsistencies.** All have proposed fixes, and none needs a structural rethink. The hybrid modular monolith, the module set, server-side access with RLS, the run engine, the ledger, the sandboxed rendering and the separate site host all hold up. |
| Is database ownership unambiguous? | **No.** The `agents` schema has two owners, Infrastructure depends on a module, and secrets and publication are split. Resolved by the proposed `runtime` schema ([database-ownership-review.md](database-ownership-review.md)). |
| Is tenant isolation implementable and testable? | **Not as written:** 22 tables lack `workspace_id`. It **is** implementable and testable with the proposed composite-FK model ([tenancy-and-rls-review.md](tenancy-and-rls-review.md)). |
| Are billing and run execution transactionally safe? | **Not as written:** boundaries unstated, settlement rules incomplete, budget-overrun loophole. **Yes, with the proposed T1–T5 design** ([transaction-integrity-review.md](transaction-integrity-review.md)). |
| Are the diagrams valid? | **Yes:** 9 of 9 after two syntax-only fixes ([mermaid-validation-report.md](mermaid-validation-report.md)). |

## 2. Findings

| ID | Sev. | Area | Inconsistency (documents) | Proposed resolution |
|---|---|---|---|---|
| C-01 | **High** | DB ownership | The `agents` schema is owned by both Infrastructure and Agents (database-architecture §1 vs module-boundaries §2 vs repository structure). Infrastructure references module tables (`run.thread_id`, approvals), breaking the dependency rule. | New `runtime` schema owned by Infrastructure; `agents` keeps only team, task and hand-off tables (ownership review O-1, O-2) |
| C-02 | **High** | Tenancy | "Every tenant table" has `workspace_id` RLS (database-architecture §1), but 22 entities lack the column. Child rows can reference parents in another tenant. | `workspace_id NOT NULL` everywhere, composite FKs, immutability trigger (tenancy review) |
| C-03 | **High** | API / authz | `POST /runs {agent}` (api-contracts §3) lets a client start **any** registered agent, including internal or child agents and agents whose module endpoint enforces quotas or approvals (for example a Growth sender). This bypasses module-level checks. | Add `AgentDefinition.startableVia: 'api' \| 'module' \| 'internal'`. The generic endpoint accepts only `'api'` agents, and children are always `'internal'`. |
| C-04 | **High** | Transactions | Run insert, outbox and enqueue are drawn as separate steps (agent-architecture §3, sequence). The queue's transactional relationship is unstated (ADR-007). A crash can orphan a run or a job. | Enqueue in the same transaction; T1–T5 (transaction review T-1, T-2) |
| C-05 | Medium | Billing | Settlement over the hold is undefined. Fan-out children have no reservation rule. `budget_exceeded` releases the full hold, so budgets can be exhausted for free. Quotas have no reservation. The BYOK hold is undefined. | Transaction review §2.3–2.5 |
| C-06 | Medium | Public hosting | The site host reads content through a `SECURITY DEFINER` function (database-architecture §1), yet the content lives in object storage (`artifact_version.storage_key`). Design keeps its own `share_link` beside `infra.artifact`, so there are two publication paths. | One publication path through `infra.artifact`. `resolve_published()` returns metadata and a storage key, and the host streams from storage. Retire `share_link`. |
| C-07 | Medium | DB ownership | `growth.site_form_submission` is written by site-host (Infrastructure). | `infra.form_submission` plus the `form.submitted` event |
| C-08 | Medium | Module coupling | The project brief is owned by Founder Intelligence, yet Design and Growth require it (`founder.getBrief`). A Design-only workspace depends on an optional module. | `core.project_brief` |
| C-09 | Medium | Deployment | No document states where `web`, `worker` and `site-host` run. ADR-008 (SSE) needs long-lived connections; serverless function limits may cut streams. The superseded Report 5 suggested a serverless web tier. | New **ADR-016, deployment topology**: long-lived Node containers for `web` (SSE) and `worker`; `site-host` behind a CDN. Choosing a provider is a user decision. |
| C-10 | Medium | Security | If Supabase is chosen (ADR-003/005), its Data API exposes database schemas to the `anon` and `authenticated` roles by default. That re-opens the browser data path ADR-006 forbids. | Revoke grants and exclude app schemas from the Data API; add a CI check (tenancy review §4) |
| C-11 | Medium | RLS mechanics | `current_setting('app.workspace_id')` raises an error when unset, and how the system and worker set context is unspecified. The per-module role switch has no mechanism. | `current_setting(…, true)` fail-closed; `SET LOCAL ROLE`; security-definer sweepers; no `BYPASSRLS` app role (tenancy review §4, ownership review §3) |
| C-12 | Medium | Secrets ownership | `core.provider_key` stores ciphertext, but the vault lives in Infrastructure. | `infra.secret` (vault-only SELECT) plus `core.ai_provider_setting` |
| C-13 | Medium | Idempotency | `runs.idempotency_key` is globally unique (database-architecture §3); the API dedupes for 24 h with no scope. | Unique on `(workspace_id, key)` for runs, reservations and tool calls |
| C-14 | Medium | Founder port | ADR-011 says to "use the source tests as golden tests", but `panel.deal` output depends on CPython's PRNG and cannot be reproduced exactly in TypeScript. | Property-based golden tests ([founder-ai-test-report.md](founder-ai-test-report.md) §6) |
| C-15 | Medium | Agents data | Team customisation (rename, add, remove — required by research BR-D8) has no table. `agent_definition` is global. | `agents.team`, `agents.team_member` |
| C-16 | Low | Agents data | Agent definitions are described both as code ("prompts in repo") and as a DB table with `prompt_ref`. | Code is authoritative; `runtime.agent_version` is a deploy-time mirror |
| C-17 | Low | Frame protocol | api-contracts §4 says MessageChannel "replaces `window.postMessage` with a wildcard target", but the one-time init to an opaque-origin frame must still use `targetOrigin '*'`. | Reword: only `init` uses `'*'`; it carries no content, only the transferred port, and the frame verifies the nonce embedded in its srcdoc |
| C-18 | Low | API | `POST /runs/:id/input` and `POST /threads/:id/messages` overlap. | `input` answers a run that is `waiting_input`; `messages` starts a new run in the thread |
| C-19 | Low | API | ADR-008 uses `/api/v1/runs/:id/events`; api-contracts uses `/api/v1/w/:ws/runs/:id/events`. | Use the workspace-scoped path everywhere |
| C-20 | Low | Status labels | ADR-015 is labelled "Accepted direction", while the ADR header says "nothing is Accepted". | Relabel as "Proposed (direction mandated by brief §11)" |
| C-21 | Low | Naming | The overview shows "Usage & credit ledger" in Core; module-boundaries calls it "Billing (part of Core)"; the repository has `packages/core/billing` with `Usage` and `Quota` interfaces. | Name the package `core/billing`; `usage` and `quota` are its interfaces |
| C-22 | Low | RLS | Policies for `core.user` (global) and `audit.events` (nullable workspace) are not defined. | Tenancy review register |
| C-23 | Low | Diagrams | Two Mermaid syntax errors (agent-architecture #2, module-boundaries #1). | **Fixed** (syntax only) |
| C-24 | Low | Research | Report 3 says the founder repository avoids impersonation, but its README and plugin description market "trained on" three named people. | Corrected in founder-ai-test-report §7; marketing-copy restriction added |
| C-25 | Low | Scope signalling | Growth appears unconditionally in the overview diagram, repository tree, API and DB, marked only as "proposed". | After the Growth decision, mark it "reserved, not in MVP" (decision paper) |
| C-26 | Low | Testing / deploy | Migration order across schemas with cross-schema FKs (`core` before modules; `runtime` before `design`/`founder`) is unspecified. | Add an ordered migration manifest to `db/migrations` |

## 3. Areas checked with no inconsistency found

* **Module names:** Aitherly names are used throughout. Source names appear only in `build-versus-reuse.md` and in research citation paths.
* **Authentication:** session cookie; Figma personal access token scoped to export.
* **Design rendering:** sanitise before storage, opaque sandbox, CSP, self-hosted assets.
* **External integrations:** adapter pattern and egress proxy.
* **Security controls:** they map one-to-one onto the inherited-risk table.
* **Testing requirements:** they cover every acceptance-criteria area.

## 4. Corrections applied in this phase

* Two Mermaid syntax fixes (C-23). Nothing else in the 11 architecture documents was edited.
* Every other resolution is listed as **pending approval** in [architecture-approval-register.md](architecture-approval-register.md) and in `implementation-specification.md` §9.
