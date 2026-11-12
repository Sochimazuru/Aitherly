# Database architecture

Status: PROPOSED, 2026-11-11. Postgres 16+, one database, one schema per module (ADR-003). Column types below are indicative.

## 1. Schemas and roles

| Schema | Owner module | DB role (runtime) | Can read | Can write |
|---|---|---|---|---|
| `core` | Core | `app_core` | core | core |
| `billing` | Core / Billing | `app_billing` | billing, core (views) | billing |
| `audit` | Core | `app_audit` | — | audit (insert only) |
| `infra` | Infrastructure | `app_infra` | infra | infra |
| `agents` | Infrastructure (runs) + Agents (registry, threads) | `app_agents` | agents, core (views) | agents |
| `design` | Design | `app_design` | design, core (views) | design |
| `founder` | Founder Intelligence | `app_founder` | founder, core (views) | founder |
| `growth` | Growth (proposed) | `app_growth` | growth, core (views) | growth |

* **Request scope:** each request runs in a transaction that sets:
  * `set_config('app.user_id', $1, true)`
  * `set_config('app.workspace_id', $2, true)`
  * `set_config('app.role', $3, true)`
* **RLS:** every tenant table has `ENABLE` and `FORCE ROW LEVEL SECURITY`, with this policy:

```sql
create policy tenant_isolation on <schema>.<table>
  using (workspace_id = current_setting('app.workspace_id')::uuid)
  with check (workspace_id = current_setting('app.workspace_id')::uuid);
```

* **Public reads:** published artefacts are read by `site-host` through a `SECURITY DEFINER` function that returns only published, sanitised content by hostname and path. That function never exposes `workspace_id` or user ids. This addresses the problem in research PR-S2.

## 2. Core

```mermaid
erDiagram
  USER ||--o{ MEMBERSHIP : has
  WORKSPACE ||--o{ MEMBERSHIP : has
  WORKSPACE ||--o{ INVITATION : issues
  WORKSPACE ||--o{ PROJECT : owns
  WORKSPACE ||--|| SUBSCRIPTION : has
  WORKSPACE ||--o{ PROVIDER_KEY : stores
  USER {
    uuid id PK
    text idp_subject UK
    citext email UK
    text display_name
    text locale
    timestamptz created_at
    timestamptz deleted_at
  }
  WORKSPACE {
    uuid id PK
    text name
    text slug UK
    text region
    timestamptz created_at
  }
  MEMBERSHIP {
    uuid workspace_id PK, FK
    uuid user_id PK, FK
    text role "owner|admin|member|viewer"
  }
  PROJECT {
    uuid id PK
    uuid workspace_id FK
    text name
    text visibility "private|workspace|public"
    timestamptz created_at
    timestamptz archived_at
  }
  PROVIDER_KEY {
    uuid id PK
    uuid workspace_id FK
    text provider
    bytea ciphertext
    bytea nonce
    bytea wrapped_dek
    text kek_id
    text last4
    text default_model
    text status "active|invalid|revoked"
    timestamptz verified_at
  }
```

`audit.events` columns: `id, workspace_id, actor_user_id, actor_type (user|agent|system|admin), action, target_type, target_id, ip_hash, data jsonb, at`. The table is insert-only, has no `UPDATE` or `DELETE` grants, and is partitioned by month.

## 3. Agents and runs

```mermaid
erDiagram
  AGENT_DEFINITION ||--o{ RUN : instantiates
  THREAD ||--o{ RUN : contains
  THREAD ||--o{ MESSAGE : contains
  RUN ||--o{ RUN : "parent_run_id (fan-out)"
  RUN ||--o{ RUN_STEP : has
  RUN ||--o{ RUN_EVENT : emits
  RUN ||--o{ APPROVAL : requests
  RUN ||--o{ TOOL_CALL : makes
  AGENT_DEFINITION {
    text key PK "e.g. design.screen_generator"
    int version PK
    text module
    jsonb input_schema
    jsonb output_schema
    jsonb state_schema
    text[] tools
    text model_tier
    jsonb budget "max_credits, max_steps, max_children"
    jsonb approval_policy
    text prompt_ref
  }
  THREAD {
    uuid id PK
    uuid workspace_id FK
    uuid project_id FK
    text title
    text mode "single|team"
    uuid created_by
  }
  MESSAGE {
    uuid id PK
    uuid thread_id FK
    text author_type "user|agent|system"
    text author_ref
    jsonb content
    uuid run_id FK
    timestamptz created_at
  }
  RUN {
    uuid id PK
    uuid workspace_id FK
    uuid project_id FK
    uuid thread_id FK
    uuid parent_run_id FK
    text agent_key
    int agent_version
    text status "queued|running|waiting_input|waiting_approval|succeeded|failed|cancelled"
    jsonb input
    jsonb state
    jsonb output
    jsonb error
    uuid reservation_id
    int attempt
    text idempotency_key UK
    uuid started_by
    timestamptz created_at
    timestamptz started_at
    timestamptz finished_at
  }
  RUN_STEP {
    uuid id PK
    uuid run_id FK
    int seq
    text kind "model|tool|checkpoint|handoff"
    jsonb data
    int input_tokens
    int output_tokens
    numeric cost_usd
  }
  RUN_EVENT {
    bigint id PK
    uuid run_id FK
    text type "status|log|partial|item|reply|approval|error"
    jsonb data
    timestamptz at
  }
  TOOL_CALL {
    uuid id PK
    uuid run_id FK
    text tool_key
    jsonb args
    jsonb result
    text status
    uuid approval_id
  }
  APPROVAL {
    uuid id PK
    uuid run_id FK
    text action_summary
    jsonb proposed
    text status "pending|approved|rejected|expired"
    uuid decided_by
    timestamptz decided_at
  }
```

* **Threads:** follow-ups create a new `run` in the same `thread_id`. The conversation history is `message` rows, so context is rebuilt from messages and run outputs, not from a JSON field. This replaces the source pattern of keying threads on a JSON field (research `prospo/05`).
* **Fan-out:** `parent_run_id` records it.
* **Run state:** `state` is validated against the agent's `state_schema` and versioned with the agent.

## 4. Design, Founder Intelligence, Growth (module schemas)

| Schema | Entities (key columns) |
|---|---|
| `design` | `design_space(id, workspace_id, project_id, platform web\|mobile, design_system_id)`, `design_system(id, workspace_id, tokens jsonb, version)`, `screen(id, space_id, name, order, current_version_id)`, `screen_version(id, screen_id, html text, sanitised bool, source user\|agent\|op, run_id, parent_version_id, created_by, created_at)`, `screen_op(id, screen_id, base_version_id, ops jsonb, result_version_id)`, `export(id, space_id, format figma\|html\|png, storage_key, schema_version)`, `share_link(id, space_id, slug, published_version_ids, expires_at)` |
| `founder` | `brief(id, workspace_id, project_id, idea, audience, problem, version)`, `board_review(run_id, lens, memo)`, `competitor(id, project_id, name, url, facts jsonb, source_urls text[])`, `persona_card(id, project_id, seed, card jsonb)`, `panel_answer(id, run_id, persona_id, answer jsonb, valid bool)`, `pricing_study(id, project_id, method, result jsonb)`, `numbers(id, project_id, spec jsonb, version)`, `plan(id, project_id, markdown, verdict computed\|incomplete, checks jsonb)` |
| `growth` | `lead_source(id, workspace_id, vendor, licence_ref)`, `lead(id, workspace_id, campaign_id, business_name, category, location, contact jsonb, source_id, lawful_basis, collected_at, expires_at, opted_out_at)`, `campaign(id, project_id, target jsonb)`, `prospect_site(id, lead_id, html, status draft\|published, published_artifact_id)`, `outreach_draft(id, lead_id, channel, body, status draft\|approved\|sent, approval_id)`, `site_form_submission(id, artifact_id, data jsonb encrypted, received_at)` |
| `infra` | `artifact(id, workspace_id, module, kind, current_version, published bool, hostname, path)`, `artifact_version(id, artifact_id, storage_key, sha256, csp_profile)`, `custom_domain(id, workspace_id, hostname, status, verified_at)`, `outbox(id, topic, payload, created_at, dispatched_at)`, `job_*` (queue tables), `usage_event(id, workspace_id, run_id, provider, model, key_source platform\|byok, input_tokens, output_tokens, cost_usd, at)` |

`growth.lead` has a retention job that deletes or anonymises rows after `expires_at`. It is the only table holding third-party personal data.

## 5. Billing: ledger, reservations, quotas

```mermaid
erDiagram
  SUBSCRIPTION ||--o{ CREDIT_GRANT : creates
  CREDIT_GRANT ||--o{ LEDGER_ENTRY : "debited by"
  RESERVATION ||--o{ LEDGER_ENTRY : settles
  PRICE_CATALOG ||--o{ RESERVATION : prices
  SUBSCRIPTION {
    uuid workspace_id PK
    text plan_key
    text status
    text provider
    text provider_ref
    timestamptz period_start
    timestamptz period_end
  }
  CREDIT_GRANT {
    uuid id PK
    uuid workspace_id
    text bucket "allowance|topup|promo|legacy"
    int amount
    timestamptz expires_at
    text source_ref
    text legacy_origin "null or source system tag"
  }
  LEDGER_ENTRY {
    bigint id PK
    uuid workspace_id
    uuid grant_id
    uuid reservation_id
    int delta
    text reason "grant|debit|refund|expire|adjust"
    uuid actor
    timestamptz at
  }
  RESERVATION {
    uuid id PK
    uuid workspace_id
    text module
    text action
    int amount_held
    int amount_settled
    text status "held|settled|released"
    text idempotency_key UK
    timestamptz expires_at
  }
  PRICE_CATALOG {
    text module PK
    text action PK
    int version PK
    int credits
    text pricing_rule "fixed|per_token|per_child"
    bool byok_free
  }
```

* **Balance** = the sum of `ledger_entry.delta` over unexpired grants, minus held reservations. It is computed by a view and cached in a row-locked `credit_balance` table, updated in the same transaction.
* **`reserve()`:** `SELECT … FOR UPDATE` on `credit_balance`. It fails with `insufficient_credits` before any model call.
* **`settle(actual)`:** debits the grants in bucket order and releases the remainder. **`release()`** happens on failure, which keeps the "failed generations are refunded" behaviour without a dedicated refund path.
* **Quotas:** `billing.quota_usage(workspace_id, quota_key, period_start, used)` with `consume(key, n)`, atomic, using `UPDATE … WHERE used + n <= limit`.
* **Legacy migration [OWNER-DEPENDENT]:** source balances become `bucket='legacy'` grants, with `legacy_origin` set and expiry rules confirmed by the owners.

## 6. Migrations and operations

* **Migrations:** Drizzle-generated SQL, reviewed by hand, applied in CI to an ephemeral database. RLS policies live in `db/policies/` and are tested by the RLS suite (implementation spec §7).
* **Backups:** point-in-time recovery enabled, with a restore drill every quarter. This addresses Risk #2.
* **Partitioning:** `run_events`, `usage_event` and `audit.events` are partitioned by month and archived after 13 months (configurable).
