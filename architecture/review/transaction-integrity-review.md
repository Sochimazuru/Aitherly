# Transaction integrity review

Phase 3.1, 2026-11-11.

* **Scope:** the lifecycle of credit reservation, run creation, job and outbox creation, execution, settlement and release.
* **Status:** the transaction design below is a **proposed correction** to ADR-007 and ADR-010. Nothing has been accepted.

## 1. Gaps in the Phase 3 documents

| ID | Gap | Source |
|---|---|---|
| T-1 | Transaction boundaries are not stated anywhere. The agent sequence diagram shows "insert run + outbox", then a separate "enqueue". A crash between them leaves either a run with no job or a job with no run. | `agent-architecture.md` §3 |
| T-2 | It does not say whether the job queue shares the database transaction. The answer decides whether an outbox is needed for dispatch at all. | ADR-007 |
| T-3 | Settlement rules are incomplete: it is undefined what happens when actual usage exceeds the amount held. | `database-architecture.md` §5 |
| T-4 | Fan-out child runs (a panel of 100 children) have no reservation rule. A child could fail with `insufficient_credits` halfway through. | `agent-architecture.md` §4 |
| T-5 | Failure, cancellation and budget overrun are treated inconsistently. Failed runs release everything, cancelled runs settle what they used, and `budget_exceeded` counts as a failure, which **releases everything**. A user could therefore exhaust a budget for free. | `agent-architecture.md` §3; `implementation-specification.md` §6 |
| T-6 | Quotas are consumed with no reservation. A failed lead-discovery run would still consume quota, and two concurrent runs could both pass a check-then-consume race. | `database-architecture.md` §5 |
| T-7 | A BYOK run's hold is undefined. If the key becomes invalid mid-run, it is unclear whether the run falls back to the platform key. | ADR-009/010 |
| T-8 | Idempotency keys are unique globally, not per workspace, and job completion is not idempotent. | `database-architecture.md` §3; `api-contracts.md` §1 |

## 2. Proposed design

### 2.1 Principle

> **All state changes that must agree are committed in one Postgres transaction.**
>
> * Network calls (model, tool, payment provider) never run inside a transaction.
> * The job queue uses Postgres tables in the same database (pg-boss `send` with the caller's transaction, or Graphile Worker `add_job()` called in SQL). **Enqueueing is therefore atomic with the run insert.**
> * The outbox is used only for side effects outside the database: emails, webhooks to third parties and domain events to other processes.

### 2.2 Lifecycle transactions

| # | Step | Single transaction contains | On failure |
|---|---|---|---|
| **T1** | **Start run** (API `POST /runs` or a module endpoint) | 1. Insert the idempotency record. If `(workspace_id, key)` already exists, return the existing `runId` and commit nothing new.<br>2. `SELECT … FOR UPDATE` on `billing.credit_balance`.<br>3. Compute the hold: `price_catalog` fixed price, or for `per_token`/`per_child` pricing the agent's `budget.maxCredits`.<br>4. Check `available ≥ hold`, else raise `insufficient_credits`.<br>5. Insert `reservation(held)`, and `credit_balance.held += hold`.<br>6. If the action is quota-metered, `quota_reservation` with `UPDATE quota_usage SET reserved = reserved + n WHERE used + reserved + n <= limit`. 0 rows updated means `quota_exceeded`.<br>7. Insert `runtime.run(queued, reservation_id)` and `run_event(status=queued)`.<br>8. **Enqueue the job** (same transaction).<br>9. `audit.record`.<br>10. `pg_notify('run', id)`, which is delivered only on commit. | Full rollback. No reservation, run or job exists. The client receives the error. |
| **T2** | **Claim** (worker) | Queue claim (`SKIP LOCKED`); if `run.status` is not `queued`, finish the job as a no-op; otherwise `status=running`, `lease_until=now()+60s`, `attempt+=1`, event | Rollback; the job stays available |
| **T3a** | **Before each step** | `run_step(seq, status=started, request_key=runId:seq)`, budget check against `reservation.amount_held − settled-so-far`, lease renewal | If the budget is exhausted, go to T5b |
| — | Model or tool call | Outside any transaction. Uses `request_key` as the provider or tool idempotency key where supported. | A network failure is retried with backoff, up to N times, then T5a |
| **T3b** | **After each step** | `run_step.status=completed` with tokens and cost, `infra.usage_event(key_source)`, `run_event`s, `run.state` checkpoint, lease renewal | Rollback, then retry the step, which is idempotent through `request_key` |
| **T4** | **Approval needed** | `approval(pending)`, `run.status=waiting_approval`, lease cleared, the job **completes**, event, outbox `approval.requested` (notification) | — |
| **T4'** | **Approval decided** (API) | `approval.status`, `run.status=queued`, **enqueue** (same transaction), event, audit | Rollback |
| **T5** | **Succeeded** | Validate the output first (outside the transaction). Then: `run.output`, `status=succeeded`, `finished_at`; **settle**; quota `reserved → used` for the actual count and release the rest; event; outbox `run.completed`; queue job complete (same transaction where the library allows it) | Rollback, and the job retries. On retry T2 sees `running` with an expired lease and resumes; T5 is re-entrant because settle is keyed on `reservation.status='held'`. |
| **T5a** | **Failed (platform or provider fault)** | `status=failed`, `error`; **release the full reservation** (source parity: "failed generations are refunded"); release quota reservations; event; outbox | Same as T5 |
| **T5b** | **Budget exceeded** | `status=failed`, `error.code=budget_exceeded`, partial output kept; **settle what was consumed** (not a full release, which fixes T-5); quota: settle actual | Same as T5 |
| **T5c** | **Cancelled by the user** | `status=cancelled`; settle what was consumed; release the rest | Same as T5 |

### 2.3 Settlement rules (fix for T-3)

* **Fixed-price actions:** `settle(held)` on success, `release(held)` on failure. Actual usage never exceeds the hold.
* **Metered actions** (`per_token` / `per_child`):
  * The hold equals the agent's budget.
  * The engine checks before each step (T3a) that `settled_so_far + next_step_max ≤ held`, so **actual usage can never exceed the hold**.
  * No over-hold debits exist.
* **BYOK (fix for T-7):**
  * T1 holds as if the platform key would be used.
  * Each step's `usage_event.key_source` decides its charge: BYOK steps cost 0 and platform steps are charged.
  * **No silent fallback:** if the BYOK key fails, the run fails with `provider_error`, and it uses the platform key only if the workspace setting `fallback_to_platform=true` is on (default off).

### 2.4 Fan-out (fix for T-4)

* **Up-front hold:** the parent's T1 holds the whole fan-out budget, for example `per_child × maxChildren`.
* **Sub-reservations:** each child gets a sub-reservation (`parent_reservation_id`) carved from the parent's hold within the child's own T1, with no new balance lock. Children therefore cannot fail for lack of credits.
* **Child settlement:** a finished child settles into its parent's reservation.
* **Parent settlement:** the parent settles the sum of its children plus its own steps, and releases the remainder.

### 2.5 Background integrity jobs

| Job | Rule | Implementation |
|---|---|---|
| Lease recovery | `running` with `lease_until < now()`: requeue (`attempt+1`) up to 3 attempts, then T5a | Security-definer function plus enqueue in one transaction |
| Reservation expiry | `held` reservations whose run is terminal: settle or release by run status. `held` reservations older than `agent.timeoutSec + 15 min` with a non-terminal run: mark the run failed (timeout) and release | Same |
| Webhook ingestion | Insert `billing.provider_event(provider, event_id)` with UNIQUE. On conflict, do nothing. Otherwise apply the grant, ledger entry, balance change and subscription change in the same transaction. | Idempotent |
| Allowance rollover | Per workspace per period, keyed `(workspace_id, period_start)`: `expire` the ledger entry for the previous allowance remainder and grant the new allowance | Idempotent |
| **Reconciliation (nightly)** | Invariants:<br>(1) `credit_balance` equals the sum of the ledger over unexpired grants.<br>(2) `held` equals the sum of held reservations.<br>(3) Every terminal run's reservation is settled or released.<br>(4) Every held reservation has a non-terminal run.<br>(5) `quota_usage.reserved` equals the sum of open quota reservations. | Alert on any violation. Never auto-correct silently. |

### 2.6 Failure analysis

| Crash point | Resulting state | Recovery |
|---|---|---|
| During T1 | Nothing persisted | The client retries with the same Idempotency-Key |
| After T1, before T2 | Run queued and job queued, consistent | The worker picks it up |
| After a model call, before T3b | The step is recorded as started but not completed, and the provider cost was incurred | Lease recovery re-runs the step. The cost may be paid twice to the provider but is charged to credits once. This is an accepted platform cost; provider spend is reconciled monthly from provider usage reports. |
| After an external tool effect, before T3b | `tool_call` is pending, and the effect happened | On retry the tool is called with the same idempotency key, and the vendor deduplicates. Tools whose vendor cannot deduplicate must check the effect before acting (documented per tool). |
| After T5 commit, before the job completes | Run terminal, job still open | T2 sees a terminal status and completes the job as a no-op |

**Conclusion:** with T1–T5 as specified, a failed request cannot leave inconsistent billing or execution state. A partial failure leaves either nothing or a state that a named recovery job repairs. That claim holds **after** these corrections. The Phase 3 text alone did not guarantee it.

## 3. Acceptance tests to add

These are proposed additions to `implementation-specification.md` §6.

* **Crash injection at T1 and T3b:** fault points that kill the worker or abort the transaction at each step, followed by an invariant check.
* **Concurrent T1 calls with the same Idempotency-Key:** exactly one run is created.
* **Fan-out with 100 children and a balance exactly equal to the hold:** every child completes, and the balance is never negative.
* **Budget-exceeded run:** consumed credits are debited and the remainder released.
* **BYOK with an invalid key mid-run:** the run fails and nothing falls back when `fallback_to_platform=false`.
* **Duplicate webhook delivery:** produces one grant.
* **Reconciliation:** a deliberately corrupted fixture is detected.
