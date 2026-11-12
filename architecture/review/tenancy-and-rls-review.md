# Tenancy and RLS review

Phase 3.1, 2026-11-11.

* **Scope:** every entity proposed in `database-architecture.md`, re-homed per `database-ownership-review.md`.
* **Status:** all corrections are **proposed**. None has been accepted.

## 1. Finding

* **What the document says:** `database-architecture.md` §1 states that "every tenant table" carries a `workspace_id = current_setting('app.workspace_id')` policy.
* **What the entity lists show:** **22 tenant-owned tables have no `workspace_id` column.** The policy cannot be written for them as specified.
* **A second gap:** where `workspace_id` *is* present, nothing stops a child row from carrying workspace A while pointing at a parent in workspace B. Plain foreign keys only check that the parent exists.

## 2. Recommendation: put `workspace_id` on every tenant row, with composite foreign keys

| Option | Pros | Cons |
|---|---|---|
| **A. Denormalised `workspace_id NOT NULL` on every tenant row, plus composite FKs `(parent_id, workspace_id) → parent(id, workspace_id)`** | One identical, index-friendly RLS policy everywhere. The **database makes a cross-tenant parent reference impossible**. Policies are trivially testable. No joins inside policies. | About 16 bytes per row and one extra index column. Migrations must carry the value. |
| B. Parent-scoped policies (`EXISTS (select 1 from parent where parent.id = child.parent_id and parent.workspace_id = …)`) | No duplicated column | A join per row on every query. Policy chains 3–4 levels deep (screen_version → screen → space). Bugs hide in the chain. Partitioned high-volume tables (`run_event`) get slow. |

**Recommendation: Option A.** Under Option A:

* Every parent table gets `UNIQUE (id, workspace_id)`.
* Every child references its parent through `(parent_id, workspace_id)`.
* `workspace_id` is made immutable by a trigger (`BEFORE UPDATE … IF NEW.workspace_id <> OLD.workspace_id THEN RAISE`).

With these three rules, tenant ownership cannot be bypassed through inconsistent parent references, even by a buggy service running under the right role.

### Standard policy (fail-closed)

```sql
alter table <t> enable row level security;
alter table <t> force row level security;
create policy tenant_rw on <t>
  using      (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
```

* If `app.workspace_id` is unset, the comparison is with `NULL`, so no rows are visible and inserts fail.
* `current_setting(…, true)` returns `NULL` instead of raising an error, so system code can detect the missing setting.

## 3. Complete tenancy register

Column legend:

* **WS:** whether the row is tenant-owned.
* **Direct:** whether `workspace_id` is in the current proposal (✗ = missing today).
* **Parent:** the composite FK to add.

| Table | Owning module | WS | Direct today | Parent relationship | RLS strategy | Required indexes | Required FKs |
|---|---|---|---|---|---|---|---|
| core.user | Core | No (global identity) | n/a | — | `self_or_comember`: `id = app.user_id` OR shares a membership with `app.user_id` (security-definer helper) | `idp_subject` UK, `email` UK | — |
| core.workspace | Core | Is the tenant | n/a (`id`) | — | `id = app.workspace_id`, plus a `member_of` list policy for the workspace switcher | PK | — |
| core.membership | Core | Yes | ✓ | workspace | Standard, plus a `user_id = app.user_id` read policy (list my workspaces) | (workspace_id, user_id) PK; (user_id) | workspace(id); user(id) |
| core.invitation | Core | Yes | ✓ (implied) | workspace | Standard. Token lookup by a security-definer function for accept. | (workspace_id, email); token_hash UK | workspace(id) |
| core.project | Core | Yes | ✓ | workspace | Standard | (workspace_id, created_at); UNIQUE(id, workspace_id) | workspace(id) |
| core.project_brief *(moved)* | Core | Yes | ✗ (was founder.brief ✓) | project | Standard | (workspace_id, project_id, version) UK | (project_id, workspace_id) → project |
| core.ai_provider_setting *(split from provider_key)* | Core | Yes | ✓ | workspace | Standard; admin role for writes in `can()` | (workspace_id, provider) UK | workspace(id); (secret_id, workspace_id) → infra.secret |
| infra.secret | Infrastructure | Yes | ✓ | workspace | Standard. **SELECT is granted only to `app_vault`.** | (workspace_id, purpose) | workspace(id) |
| audit.events | Core | Mixed (NULL = platform event) | ✓ nullable | workspace | Tenant read: standard. Platform rows readable only by `app_admin_audit`. Insert only. | (workspace_id, at) partitioned monthly | — (no FK, retention-safe) |
| billing.subscription | Billing | Yes | ✓ (PK) | workspace | Standard | PK | workspace(id) |
| billing.provider_event *(new)* | Billing | No (system) | n/a | — | No tenant access; app_billing only | (provider, event_id) UK | — |
| billing.credit_grant | Billing | Yes | ✓ | subscription/workspace | Standard (read); writes app_billing only | (workspace_id, bucket, expires_at); UNIQUE(id, workspace_id) | workspace(id) |
| billing.ledger_entry | Billing | Yes | ✓ | grant, reservation | Standard (read) | (workspace_id, at); (grant_id) | (grant_id, workspace_id) → credit_grant; (reservation_id, workspace_id) → reservation |
| billing.reservation | Billing | Yes | ✓ | workspace (and parent reservation) | Standard | (workspace_id, status, expires_at); (workspace_id, idempotency_key) UK; UNIQUE(id, workspace_id) | (parent_reservation_id, workspace_id) → reservation |
| billing.credit_balance | Billing | Yes | ✓ | workspace | Standard | PK(workspace_id) | workspace(id) |
| billing.price_catalog | Billing | No (global) | n/a | — | Read-all; write app_billing | PK(module, action, version) | — |
| billing.quota_usage | Billing | Yes | ✓ | workspace | Standard | PK(workspace_id, quota_key, period_start) | workspace(id) |
| billing.quota_reservation *(new)* | Billing | Yes | ✗ (new) | quota_usage | Standard | (workspace_id, status) | (workspace_id) → workspace |
| runtime.agent_version | Infrastructure | No (global) | n/a | — | Read-all; write by deploy job | PK(key, version) | — |
| runtime.thread | Infrastructure | Yes | ✓ | project | Standard | (workspace_id, project_id, updated_at); UNIQUE(id, workspace_id) | (project_id, workspace_id) → core.project |
| runtime.message | Infrastructure | Yes | **✗** | thread | Standard | (workspace_id, thread_id, created_at) | (thread_id, workspace_id) → thread; (run_id, workspace_id) → run |
| runtime.run | Infrastructure | Yes | ✓ | thread, parent run, project, reservation | Standard | (workspace_id, thread_id, created_at); (workspace_id, status); (workspace_id, idempotency_key) UK; (parent_run_id); UNIQUE(id, workspace_id) | (thread_id, workspace_id) → thread; (parent_run_id, workspace_id) → run; (project_id, workspace_id) → project; (reservation_id, workspace_id) → billing.reservation; (agent_key, agent_version) → agent_version |
| runtime.run_step | Infrastructure | Yes | **✗** | run | Standard | (run_id, seq) UK; (workspace_id) | (run_id, workspace_id) → run |
| runtime.run_event | Infrastructure | Yes | **✗** | run | Standard (partitioned by month) | (run_id, id); (workspace_id, at) | (run_id, workspace_id) → run |
| runtime.tool_call | Infrastructure | Yes | **✗** | run, approval | Standard | (run_id); (workspace_id, idempotency_key) UK | (run_id, workspace_id) → run; (approval_id, workspace_id) → approval |
| runtime.approval | Infrastructure | Yes | **✗** | run | Standard | (workspace_id, status, created_at); UNIQUE(id, workspace_id) | (run_id, workspace_id) → run |
| agents.team | Agents | Yes | ✗ (new) | project | Standard | (workspace_id, project_id) UK; UNIQUE(id, workspace_id) | (project_id, workspace_id) → project |
| agents.team_member | Agents | Yes | ✗ (new) | team | Standard | (team_id, agent_key) UK | (team_id, workspace_id) → team |
| agents.task | Agents | Yes | ✗ (new) | team, run | Standard | (workspace_id, team_id, status) | (team_id, workspace_id) → team; (created_by_run_id, workspace_id) → run |
| infra.artifact | Infrastructure | Yes | ✓ | project | Standard. Public reads only via `resolve_published()`. | (workspace_id, module, kind); (hostname, path) UK where published; UNIQUE(id, workspace_id) | (project_id, workspace_id) → project |
| infra.artifact_version | Infrastructure | Yes | **✗** | artifact | Standard | (artifact_id, version) UK | (artifact_id, workspace_id) → artifact |
| infra.custom_domain | Infrastructure | Yes | ✓ | workspace | Standard; hostname resolution via security-definer function | hostname UK | workspace(id) |
| infra.form_submission *(moved from growth)* | Infrastructure | Yes | **✗** (was growth, ✗) | artifact | Standard; inserts by `site_writer` via a security-definer function that derives `workspace_id` from the artifact | (workspace_id, artifact_id, received_at) | (artifact_id, workspace_id) → artifact |
| infra.usage_event | Infrastructure | Yes | ✓ | run | Standard (partitioned) | (workspace_id, at); (run_id) | (run_id, workspace_id) → run (nullable) |
| infra.outbox | Infrastructure | System | ✗, nullable column added | — | No tenant access; app_infra only | (dispatched_at nulls first) | — |
| jobs.* | Infrastructure | System | Library-defined; `workspace_id` carried in the job payload | — | No tenant access | Library | — |
| design.design_space | Design | Yes | ✓ | project | Standard | (workspace_id, project_id); UNIQUE(id, workspace_id) | (project_id, workspace_id) → project; (design_system_id, workspace_id) → design_system |
| design.design_system | Design | Yes | ✓ | workspace | Standard | UNIQUE(id, workspace_id) | workspace(id) |
| design.screen | Design | Yes | **✗** | design_space | Standard | (workspace_id, space_id, order); UNIQUE(id, workspace_id) | (space_id, workspace_id) → design_space; (current_version_id, workspace_id) → screen_version (deferrable) |
| design.screen_version | Design | Yes | **✗** | screen | Standard | (screen_id, created_at); UNIQUE(id, workspace_id) | (screen_id, workspace_id) → screen; (parent_version_id, workspace_id) → screen_version; (run_id, workspace_id) → runtime.run |
| design.screen_op | Design | Yes | **✗** | screen, versions | Standard | (screen_id, base_version_id) | (screen_id, workspace_id) → screen; base/result version composite FKs |
| design.export | Design | Yes | **✗** | design_space | Standard | (workspace_id, space_id, created_at) | (space_id, workspace_id) → design_space |
| design.share_link | Design | — | **✗** | — | **Retired.** Replaced by `infra.artifact(kind='design_share')`. | — | — |
| founder.board_review | Founder | Yes | **✗** | run | Standard | (workspace_id, project_id) | (run_id, workspace_id) → run; (project_id, workspace_id) → project |
| founder.competitor | Founder | Yes | **✗** | project | Standard | (workspace_id, project_id) | (project_id, workspace_id) → project |
| founder.persona_card | Founder | Yes | **✗** | project | Standard | (workspace_id, project_id, seed) | (project_id, workspace_id) → project |
| founder.panel_answer | Founder | Yes | **✗** | run, persona | Standard | (run_id, persona_id) UK | (run_id, workspace_id) → run; (persona_id, workspace_id) → persona_card |
| founder.pricing_study | Founder | Yes | **✗** | project | Standard | (workspace_id, project_id) | (project_id, workspace_id) → project |
| founder.numbers | Founder | Yes | **✗** | project | Standard | (workspace_id, project_id, version) UK | (project_id, workspace_id) → project |
| founder.plan | Founder | Yes | **✗** | project | Standard | (workspace_id, project_id, created_at) | (project_id, workspace_id) → project |
| growth.lead_source | Growth | Yes | ✓ | workspace | Standard | (workspace_id) | workspace(id) |
| growth.campaign | Growth | Yes | **✗** | project | Standard | (workspace_id, project_id); UNIQUE(id, workspace_id) | (project_id, workspace_id) → project |
| growth.lead | Growth | Yes | ✓ | campaign, source | Standard, plus a retention job (security-definer, deletes by `expires_at`) | (workspace_id, campaign_id); (expires_at); UNIQUE(id, workspace_id) | (campaign_id, workspace_id) → campaign; (source_id, workspace_id) → lead_source |
| growth.prospect_site | Growth | Yes | **✗** | lead | Standard | (workspace_id, lead_id) | (lead_id, workspace_id) → lead; (published_artifact_id, workspace_id) → infra.artifact |
| growth.outreach_draft | Growth | Yes | **✗** | lead, approval | Standard | (workspace_id, status) | (lead_id, workspace_id) → lead; (approval_id, workspace_id) → runtime.approval |
| growth.site_form_submission | — | — | **✗** | — | **Moved** to `infra.form_submission` | — | — |
| growth.suppression *(new)* | Growth | Yes | new | workspace | Standard. A platform-wide hashed suppression list is also proposed (opt-out honoured across workspaces). | (workspace_id, contact_hash) UK | workspace(id) |

**Count:** 22 tables in the Phase 3 proposal lacked `workspace_id`:

* `runtime`: 5 (message, run_step, run_event, tool_call, approval).
* `infra`: 1 (artifact_version).
* `design`: 5 (screen, screen_version, screen_op, export, share_link).
* `founder`: 7, including `brief` → `project_brief`, which keeps its column (the 7 are board_review, competitor, persona_card, panel_answer, pricing_study, numbers, plan).
* `growth`: 4 (campaign, prospect_site, outreach_draft, site_form_submission).

The register above fixes or retires each of them.

## 4. Runtime and process rules

| Context | How `app.workspace_id` is set | Notes |
|---|---|---|
| Web request | After `can()` has resolved the resource's workspace **from the database** (never from a client parameter alone), `SET LOCAL app.workspace_id`, `app.user_id` and `ROLE` at transaction start | One workspace per transaction. A request that needs two workspaces is forbidden. |
| Worker job | Read from the job payload, then verified against `runtime.run.workspace_id` under a security-definer lookup before switching | Prevents a forged payload from switching tenant |
| System sweepers (reservation expiry, lead retention, lease recovery) | Security-definer SQL functions with narrow, audited behaviour. **No `BYPASSRLS` login role** is used by application code. | Each function is unit-tested |
| site-host | `site_reader` and `site_writer` roles with EXECUTE on two functions only | Never sees `workspace_id` or user ids in results (fixes inherited PR-S2) |
| Supabase (if chosen, ADR-003/005) | Revoke all grants from `anon` and `authenticated` on every app schema, and exclude the schemas from the Data API | Otherwise PostgREST would re-open a browser data path, contradicting ADR-006 |

## 5. Testability

Tenant isolation is **implementable and testable**:

1. **Static check (CI):** every table in a tenant schema has `workspace_id NOT NULL`, RLS enabled and forced, the standard policy, the immutability trigger, and composite FKs for every FK column. This is a SQL query over `pg_catalog`, and it fails the build on any miss.
2. **Policy test:** for each table, insert fixtures in workspaces A and B. Under every `app_*` role with `app.workspace_id = A`, expect 0 B rows on SELECT, and expect UPDATE/DELETE of B rows to affect 0 rows.
3. **Parent-forgery test:** with `app.workspace_id = A`, inserting a child row whose parent belongs to B fails with an FK violation.
4. **Unset-context test:** a query without `app.workspace_id` returns 0 rows and its inserts fail.
5. **API cross-tenant suite:** the API suite from `implementation-specification.md` §7, which every route must pass.
