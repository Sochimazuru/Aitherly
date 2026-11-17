/**
 * Durable run engine (ADR-007, ADR-019). Transactions follow the accepted lifecycle:
 *
 *  T1  startRun        idempotency → credit hold → run(queued) + event → job enqueue → audit   (one tx)
 *  T2  claim           lock run, status running, lease, attempt+1                              (one tx)
 *  T3a/b step          step row + budget check + lease / step completion + usage + checkpoint  (short txs)
 *  T4  suspend         approval or input request + status + job completion                     (one tx)
 *  T4' decide/resume   approval decision or user input + status queued + enqueue               (one tx)
 *  T5  finalize        terminal status + settle/release + quota close + events + wake parent  (one tx)
 *
 * Model and tool calls never run inside a transaction. Steps are memoised by sequence
 * number, so a resumed run (after approval, input, children or a worker crash) replays
 * completed steps from storage instead of executing them again.
 */
import { isTerminal, type RunStatus, type WorkspaceRole } from "@aitherly/contracts";
import { AppError, recordAudit, billing, notify, maybeWarnLowCredits, notFound } from "@aitherly/core";
import { canFetch, canSearch, webPolicyFor } from "../research/policy";
import { withTx, type Tx, type ModuleRole, isUuid } from "@aitherly/db";
import { complete, getTaskSpec, plannedModel, plannedRequest, providerMode, OpenRouterError, type ProviderId } from "../gateway";
import { env } from "@aitherly/config";
import { redactSecrets } from "../vault";
import { getAgent, getTool } from "./registry";
import {
  type AgentDefinition, type ChildResult, type ModelCall, type ModelResult, type ModelTier, type RunContext, type RunInfo, type ToolContext, type ToolPermission,
  ApprovalRejected, BudgetExceeded, ProviderError, RunCancelled, Suspend,
} from "./sdk";

export const TIER_CREDITS = { fast: 1, standard: 2, deep: 4 } as const;
const LEASE_SECONDS = 60;
const VIA_RANK = { api: 0, module: 1, internal: 2 } as const;

export interface RunRow {
  id: string; workspace_id: string; project_id: string | null; thread_id: string | null; parent_run_id: string | null;
  agent_key: string; agent_version: number; status: RunStatus; input: any; output: any; state: any; error: any;
  reservation_id: string | null; started_by: string | null; attempt: number; lease_until: string | null;
  cancel_requested: boolean; usable_output: boolean; credits_held: number; credits_consumed: number; key_source: "platform" | "byok";
  created_at: string; started_at: string | null; finished_at: string | null; retry_of: string | null; started_via: string;
}

// ── helpers ────────────────────────────────────────────────────────────────────
async function event(tx: Tx, runId: string, type: string, data: unknown) {
  await tx.as("app_runtime", () => tx.query(
    `INSERT INTO runtime.run_event(workspace_id, run_id, type, data)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3)`, [runId, type, JSON.stringify(data ?? {})]));
}

async function enqueue(tx: Tx, runId: string, delaySec = 0) {
  await tx.as("app_runtime", () => tx.query(
    `INSERT INTO jobs.job(kind, workspace_id, run_id, run_at)
     VALUES ('run.execute', nullif(current_setting('app.workspace_id', true), '')::uuid, $1, now() + make_interval(secs => $2))
     ON CONFLICT (run_id) WHERE (status IN ('ready','active') AND kind = 'run.execute') DO NOTHING`, [runId, delaySec]));
}

async function closeJobs(tx: Tx, runId: string) {
  await tx.as("app_runtime", () => tx.query(
    "UPDATE jobs.job SET status = 'done', finished_at = now() WHERE run_id = $1 AND status IN ('ready','active')", [runId]));
}

async function workspaceProvider(tx: Tx): Promise<{ provider: ProviderId | "platform"; secretId: string | null }> {
  return tx.as("app_runtime", async () => {
    const ws = await tx.one<{ settings: any }>("SELECT settings FROM core.workspace");
    const p = (ws.settings?.aiProvider ?? "platform") as ProviderId | "platform";
    if (p === "platform") return { provider: "platform", secretId: null };
    const s = await tx.maybe<{ secret_id: string; status: string }>("SELECT secret_id, status FROM core.ai_provider_setting WHERE provider = $1", [p]);
    return { provider: p, secretId: s && s.status !== "revoked" ? s.secret_id : null };
  });
}

// ── T1: start ──────────────────────────────────────────────────────────────────
export interface StartRunOptions {
  agentKey: string;
  input: unknown;
  projectId?: string | null;
  threadId?: string | null;
  parentRunId?: string | null;
  parentReservationId?: string | null;
  holdOverride?: number;
  idempotencyKey?: string | null;
  startedBy: string | null;
  via: "api" | "module" | "internal";
  retryOf?: string | null;
}

export async function startRun(tx: Tx, o: StartRunOptions): Promise<{ runId: string; threadId: string | null; existing: boolean }> {
  const agent = getAgent(o.agentKey);
  if (!agent) throw new AppError("not_found", `Unknown agent ${o.agentKey}`);
  // ADR-021: the generic API may only start agents marked startableVia 'api'.
  if (VIA_RANK[agent.startableVia] > VIA_RANK[o.via]) {
    throw new AppError("forbidden", `${agent.displayName} can only be started from its module`);
  }
  const parsed = agent.inputSchema.safeParse(o.input ?? {});
  if (!parsed.success) throw new AppError("validation_failed", "Invalid run input", parsed.error.flatten());
  if (o.projectId != null && !isUuid(o.projectId)) throw notFound("Venture");
  if (o.threadId != null && !isUuid(o.threadId)) throw notFound("Thread");

  return tx.as("app_runtime", async () => {
    if (o.idempotencyKey) {
      const ex = await tx.maybe<{ id: string; thread_id: string | null }>("SELECT id, thread_id FROM runtime.run WHERE idempotency_key = $1", [o.idempotencyKey]);
      if (ex) return { runId: ex.id, threadId: ex.thread_id, existing: true };
    }
    if (o.projectId) {
      const p = await tx.maybe("SELECT 1 FROM core.project WHERE id = $1", [o.projectId]);
      if (!p) throw notFound("Venture");
    }
    if (o.threadId) {
      const t = await tx.maybe("SELECT 1 FROM runtime.thread WHERE id = $1", [o.threadId]);
      if (!t) throw notFound("Thread");
    }
    const hold = Math.max(0, Math.ceil(o.holdOverride ?? agent.estimateCredits?.(parsed.data) ?? agent.budget.maxCredits));
    const reservation = await billing.reserve(tx, {
      action: `agent:${agent.key}`, amount: hold, idempotencyKey: o.idempotencyKey ?? null, parentReservationId: o.parentReservationId ?? null,
    });
    const { provider } = await workspaceProvider(tx);
    const run = await tx.one<{ id: string }>(
      `INSERT INTO runtime.run(workspace_id, project_id, thread_id, parent_run_id, agent_key, agent_version, input, reservation_id,
         idempotency_key, started_by, started_via, credits_held, key_source, retry_of)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [o.projectId ?? null, o.threadId ?? null, o.parentRunId ?? null, agent.key, agent.version, JSON.stringify(parsed.data),
        reservation.id, o.idempotencyKey ?? null, o.startedBy, o.via, hold, provider === "platform" ? "platform" : "byok", o.retryOf ?? null]);
    await billing.attachRun(tx, reservation.id, run.id);
    await event(tx, run.id, "status", { status: "queued", held: hold });
    if (o.threadId) await tx.query("UPDATE runtime.thread SET updated_at = now() WHERE id = $1", [o.threadId]);
    await enqueue(tx, run.id);
    if (!o.parentRunId) {
      await recordAudit(tx, { action: "run.started", actorKind: o.startedBy ? "user" : "system", actorId: o.startedBy,
        targetKind: "run", targetId: run.id, data: { agent: agent.key, held: hold, via: o.via } });
      await notify(tx, { kind: "run.started", title: `${agent.displayName} started`, body: `${hold} credit${hold === 1 ? "" : "s"} reserved. Unused credits are released when it ends.`,
        link: `/runs/${run.id}`, userId: o.startedBy ?? null }, "app_runtime");
    }
    return { runId: run.id, threadId: o.threadId ?? null, existing: false };
  });
}

// ── T5: finalize ───────────────────────────────────────────────────────────────
type Final =
  | { status: "succeeded"; output: unknown }
  | { status: "failed"; error: { code: string; message: string }; settleConsumed: boolean }
  | { status: "cancelled"; error?: { code: string; message: string } };

export async function finalizeRun(tx: Tx, runId: string, f: Final): Promise<boolean> {
  return tx.as("app_runtime", async () => {
    const run = await tx.maybe<RunRow>("SELECT * FROM runtime.run WHERE id = $1 FOR UPDATE", [runId]);
    if (!run || isTerminal(run.status)) return false; // re-entrant
    // Children still open are cancelled first; their consumed credits settle into this hold.
    const openKids = await tx.many<{ id: string }>(
      "SELECT id FROM runtime.run WHERE parent_run_id = $1 AND status NOT IN ('succeeded','failed','cancelled')", [runId]);
    for (const k of openKids) await finalizeRun(tx, k.id, { status: "cancelled", error: { code: "parent_finished", message: "Parent run finished" } });

    const { own } = await tx.one<{ own: number }>("SELECT coalesce(sum(credits), 0)::int AS own FROM runtime.run_step WHERE run_id = $1 AND status = 'completed'", [runId]);
    const kids = run.reservation_id ? await billing.childSettled(tx, run.reservation_id) : 0;
    const consumed = own + kids;
    let charge: number;
    if (f.status === "succeeded" || f.status === "cancelled") charge = consumed;
    else charge = f.settleConsumed || run.usable_output ? consumed : 0; // full refund: platform failure, no usable output
    charge = Math.min(charge, run.credits_held);
    let settledInfo: { settled: number; released: number } | null = null;
    if (run.reservation_id) {
      settledInfo = await billing.settle(tx, run.reservation_id, charge, `${f.status}${"error" in f && f.error ? `:${f.error.code}` : ""}`);
    }
    await billing.quotaClose(tx, runId, f.status === "succeeded");
    await tx.query(
      `UPDATE runtime.run SET status = $2, output = coalesce($3, output), error = $4, finished_at = now(), lease_until = NULL,
         credits_consumed = $5 WHERE id = $1`,
      [runId, f.status, f.status === "succeeded" ? JSON.stringify(f.output ?? null) : null,
        "error" in f && f.error ? JSON.stringify(f.error) : null, charge]);
    await tx.query("UPDATE runtime.approval SET status = 'expired' WHERE run_id = $1 AND status = 'pending'", [runId]);
    await closeJobs(tx, runId);
    if ("error" in f && f.error) await event(tx, runId, "error", f.error);
    await event(tx, runId, "status", { status: f.status, charged: charge, released: settledInfo?.released ?? 0 });

    if (run.parent_run_id) {
      // Wake the parent (lock its row so a concurrent suspend sees this commit; see suspend()).
      const parent = await tx.maybe<{ status: string }>("SELECT status FROM runtime.run WHERE id = $1 FOR UPDATE", [run.parent_run_id]);
      if (parent && parent.status === "running") await enqueue(tx, run.parent_run_id);
    } else {
      const agent = getAgent(run.agent_key);
      const label = agent?.displayName ?? run.agent_key;
      const title = f.status === "succeeded" ? `${label} finished` : f.status === "cancelled" ? `${label} was stopped` : `${label} failed`;
      const body = f.status === "failed" ? (f.error.message + (charge === 0 ? " No credits were charged." : ` ${charge} credits were charged for completed work.`))
        : `${charge} credit${charge === 1 ? "" : "s"} charged${settledInfo?.released ? `, ${settledInfo.released} released` : ""}.`;
      // Completed founder analyses and design generations get their own type so people can follow them separately.
      const kind = f.status !== "succeeded" ? `run.${f.status}`
        : agent?.module === "founder" ? "founder.analysis_completed"
        : run.agent_key === "design.screen_generator" ? "design.generation_completed" : "run.succeeded";
      const link = kind === "founder.analysis_completed" && run.project_id ? `/projects/${run.project_id}` : `/runs/${runId}`;
      await notify(tx, { kind, title, body, link, userId: run.started_by }, "app_runtime");
      if (charge > 0) await maybeWarnLowCredits(tx);
      await recordAudit(tx, { action: `run.${f.status}`, actorKind: "system", targetKind: "run", targetId: runId, data: { charged: charge, consumed } });
    }
    return true;
  });
}

// ── T4: suspend ────────────────────────────────────────────────────────────────
async function suspend(run: RunInfo, s: Suspend, startedBy: string | null) {
  await withTx({ role: "app_runtime", workspaceId: run.workspaceId, userId: startedBy }, async (tx) => {
    const row = await tx.maybe<RunRow>("SELECT * FROM runtime.run WHERE id = $1 FOR UPDATE", [run.id]);
    if (!row || isTerminal(row.status)) return;
    if (s.reason === "approval") {
      const i = s.info as { seq: number; tool: string; permission: ToolPermission; summary: string; proposed: unknown };
      const ap = await tx.one<{ id: string }>(
        `INSERT INTO runtime.approval(workspace_id, run_id, step_seq, tool_key, permission, summary, proposed)
         VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6)
         ON CONFLICT (run_id, step_seq) DO UPDATE SET summary = EXCLUDED.summary RETURNING id`,
        [run.id, i.seq, i.tool, i.permission, i.summary, JSON.stringify(i.proposed ?? {})]);
      await tx.query("UPDATE runtime.run SET status = 'waiting_approval', lease_until = NULL WHERE id = $1", [run.id]);
      await event(tx, run.id, "approval", { approvalId: ap.id, summary: i.summary, permission: i.permission, tool: i.tool });
      await event(tx, run.id, "status", { status: "waiting_approval" });
      await closeJobs(tx, run.id);
      await notify(tx, { kind: "approval.requested", title: "Approval needed", body: i.summary, link: `/approvals` }, "app_runtime");
      await tx.as("app_infra", () => tx.query(
        `INSERT INTO infra.outbox(workspace_id, topic, payload) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, 'approval.requested', $1)`,
        [JSON.stringify({ approvalId: ap.id, runId: run.id })]));
    } else if (s.reason === "input") {
      const q = String(s.info.question ?? "");
      await tx.query("UPDATE runtime.run SET status = 'waiting_input', lease_until = NULL, state = state || $2 WHERE id = $1",
        [run.id, JSON.stringify({ pendingQuestion: { seq: s.info.seq, question: q } })]);
      await event(tx, run.id, "reply", { text: q, question: true });
      await event(tx, run.id, "status", { status: "waiting_input" });
      if (row.thread_id) {
        await tx.query(`INSERT INTO runtime.message(workspace_id, thread_id, run_id, role, agent_key, body, data)
                        VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, 'agent', $3, $4, '{"question":true}')`,
          [row.thread_id, run.id, row.agent_key, q]);
      }
      await closeJobs(tx, run.id);
    } else {
      // Waiting for children: stay 'running' without a lease; children wake us on completion.
      await tx.query("UPDATE runtime.run SET lease_until = NULL WHERE id = $1", [run.id]);
      await closeJobs(tx, run.id);
      const { open } = await tx.one<{ open: number }>(
        "SELECT count(*)::int AS open FROM runtime.run WHERE parent_run_id = $1 AND status NOT IN ('succeeded','failed','cancelled')", [run.id]);
      if (open === 0) await enqueue(tx, run.id);
    }
  });
}

// ── T4': decisions and resumption (called from the API) ────────────────────────
export async function decideApproval(tx: Tx, approvalId: string, decision: "approve" | "reject", userId: string, note?: string) {
  if (!isUuid(approvalId)) throw notFound("Approval");
  return tx.as("app_runtime", async () => {
    const ap = await tx.maybe<{ id: string; run_id: string; status: string; summary: string; tool_key: string }>(
      "SELECT id, run_id, status, summary, tool_key FROM runtime.approval WHERE id = $1 FOR UPDATE", [approvalId]);
    if (!ap) throw notFound("Approval");
    if (ap.status !== "pending") throw new AppError("conflict", `This approval was already ${ap.status}`);
    const run = await tx.one<RunRow>("SELECT * FROM runtime.run WHERE id = $1 FOR UPDATE", [ap.run_id]);
    await tx.query("UPDATE runtime.approval SET status = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1",
      [ap.id, decision === "approve" ? "approved" : "rejected", userId, note ?? null]);
    if (run.status === "waiting_approval") {
      await tx.query("UPDATE runtime.run SET status = 'queued' WHERE id = $1", [run.id]);
      await event(tx, run.id, "log", { text: decision === "approve" ? "Approved. Resuming." : "Rejected. The action will not be performed.", level: "info" });
      await event(tx, run.id, "status", { status: "queued" });
      await enqueue(tx, run.id);
    }
    if (run.started_by && run.started_by !== userId) {
      await notify(tx, { kind: decision === "approve" ? "approval.approved" : "approval.rejected",
        title: decision === "approve" ? "Your request was approved" : "Your request was declined",
        body: ap.summary + (note ? ` Note: ${note}` : ""), link: `/runs/${run.id}`, userId: run.started_by }, "app_runtime");
    }
    await recordAudit(tx, { action: `approval.${decision === "approve" ? "approved" : "rejected"}`, actorKind: "user", actorId: userId,
      targetKind: "approval", targetId: ap.id, data: { runId: run.id, tool: ap.tool_key, note: note ?? null } });
    return { runId: run.id, status: decision === "approve" ? "approved" : "rejected" };
  });
}

export async function provideInput(tx: Tx, runId: string, message: string, userId: string) {
  if (!isUuid(runId)) throw notFound("Run");
  return tx.as("app_runtime", async () => {
    const run = await tx.maybe<RunRow>("SELECT * FROM runtime.run WHERE id = $1 FOR UPDATE", [runId]);
    if (!run) throw notFound("Run");
    if (run.status !== "waiting_input") throw new AppError("conflict", "This run is not waiting for input");
    const seq = run.state?.pendingQuestion?.seq;
    const answers = { ...(run.state?.answers ?? {}), [seq]: message };
    await tx.query("UPDATE runtime.run SET status = 'queued', state = (state - 'pendingQuestion') || $2 WHERE id = $1",
      [runId, JSON.stringify({ answers })]);
    if (run.thread_id) {
      await tx.query(`INSERT INTO runtime.message(workspace_id, thread_id, run_id, role, author_user_id, body)
                      VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, 'user', $3, $4)`, [run.thread_id, runId, userId, message]);
    }
    await event(tx, runId, "status", { status: "queued" });
    await enqueue(tx, runId);
  });
}

export async function cancelRun(tx: Tx, runId: string, userId: string) {
  if (!isUuid(runId)) throw notFound("Run");
  return tx.as("app_runtime", async () => {
    const run = await tx.maybe<RunRow>("SELECT * FROM runtime.run WHERE id = $1 FOR UPDATE", [runId]);
    if (!run) throw notFound("Run");
    if (isTerminal(run.status)) throw new AppError("conflict", `This run already ${run.status}`);
    await recordAudit(tx, { action: "run.cancel_requested", actorKind: "user", actorId: userId, targetKind: "run", targetId: runId });
    if (run.status === "running") {
      // Takes effect before the next step (checked in T3a).
      await tx.query("UPDATE runtime.run SET cancel_requested = true WHERE id = $1", [runId]);
      await event(tx, runId, "log", { text: "Stop requested. Finishing the current step.", level: "warn" });
      // A run waiting for children has no active worker: finalize it directly.
      if (!run.lease_until) await finalizeRun(tx, runId, { status: "cancelled", error: { code: "cancelled_by_user", message: "Stopped by a user" } });
      return { status: "cancelling" as const };
    }
    await finalizeRun(tx, runId, { status: "cancelled", error: { code: "cancelled_by_user", message: "Stopped by a user" } });
    return { status: "cancelled" as const };
  });
}

// ── Execution context ──────────────────────────────────────────────────────────
interface StoredStep { seq: number; name: string; status: string; output: any; credits: number }

const PERMISSION_ACTION: Record<ToolPermission, (r: WorkspaceRole) => boolean> = {
  read_project: () => true,
  write_artifact: (r) => r !== "viewer",
  network_fetch: (r) => r !== "viewer",
  publish: (r) => r !== "viewer",
  external_message: (r) => r !== "viewer",
  spend: (r) => r === "owner" || r === "admin",
};

class Ctx implements RunContext {
  run: RunInfo;
  principal: { userId: string | null; role: WorkspaceRole };
  private seq = 0;
  private steps = new Map<number, StoredStep>();
  private replayUntil = 0;
  private held: number;
  private consumedOwn = 0;
  private provider: { provider: ProviderId | "platform"; secretId: string | null } = { provider: "platform", secretId: null };

  constructor(private row: RunRow, private agent: AgentDefinition, role: WorkspaceRole, steps: StoredStep[]) {
    this.run = {
      id: row.id, workspaceId: row.workspace_id, projectId: row.project_id, threadId: row.thread_id, parentRunId: row.parent_run_id,
      agentKey: row.agent_key, attempt: row.attempt, input: row.input, state: row.state ?? {}, keySource: row.key_source,
    };
    this.principal = { userId: row.started_by, role };
    this.held = row.credits_held;
    for (const s of steps) {
      this.steps.set(s.seq, s);
      if (s.status === "completed") { this.replayUntil = Math.max(this.replayUntil, s.seq); this.consumedOwn += s.credits; }
    }
  }

  async init() {
    this.provider = await this.tx("app_runtime", (tx) => workspaceProvider(tx));
  }

  private get replaying() { return this.seq < this.replayUntil; }

  private tx<T>(role: ModuleRole, fn: (tx: Tx) => Promise<T>) {
    return withTx({ role, workspaceId: this.run.workspaceId, userId: this.principal.userId }, fn);
  }

  db<T>(role: ModuleRole, fn: (tx: Tx) => Promise<T>) { return this.tx(role, fn); }

  private async emit(type: string, data: unknown) {
    if (this.replaying) return;
    await this.tx("app_runtime", (tx) => event(tx, this.run.id, type, data));
  }

  async log(text: string, level: "info" | "warn" = "info") { await this.emit("log", { text: redactSecrets(text), level }); }
  async item(kind: string, item: unknown) { await this.emit("item", { kind, item }); }

  async reply(text: string) {
    await this.step("reply", async () => {
      await this.tx("app_runtime", async (tx) => {
        await event(tx, this.run.id, "reply", { text });
        if (this.run.threadId) {
          await tx.query(`INSERT INTO runtime.message(workspace_id, thread_id, run_id, role, agent_key, body)
                          VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, 'agent', $3, $4)`,
            [this.run.threadId, this.run.id, this.run.agentKey, text]);
          await tx.query("UPDATE runtime.thread SET updated_at = now() WHERE id = $1", [this.run.threadId]);
        }
      });
      return true;
    });
  }

  async checkpoint(patch: Record<string, unknown>) {
    this.run.state = { ...this.run.state, ...patch };
    await this.tx("app_runtime", (tx) => tx.query("UPDATE runtime.run SET state = state || $2 WHERE id = $1", [this.run.id, JSON.stringify(patch)]));
  }

  async markUsable() {
    await this.tx("app_runtime", (tx) => tx.query("UPDATE runtime.run SET usable_output = true WHERE id = $1", [this.run.id]));
  }

  /** Core step machinery: memoised replay, T3a (cancel/budget/lease), body, T3b. */
  private async runStep<T>(name: string, kind: "model" | "tool" | "children" | "compute",
    maxCredits: number, body: (seq: number) => Promise<{ output: T; credits?: number; tokensIn?: number; tokensOut?: number; provider?: string; keySource?: string }>): Promise<T> {
    const seq = ++this.seq;
    const stored = this.steps.get(seq);
    if (stored && stored.name !== name) throw new Error(`Non-deterministic replay at step ${seq}: expected ${stored.name}, got ${name}`);
    if (stored?.status === "completed") return stored.output as T;
    if (seq > this.agent.budget.maxSteps) throw new BudgetExceeded(`The run reached its step limit (${this.agent.budget.maxSteps})`);

    // T3a
    await this.tx("app_runtime", async (tx) => {
      const r = await tx.one<{ cancel_requested: boolean }>(
        `UPDATE runtime.run SET lease_until = now() + make_interval(secs => $2) WHERE id = $1 RETURNING cancel_requested`, [this.run.id, LEASE_SECONDS]);
      if (r.cancel_requested) throw new RunCancelled();
      const kids = await tx.one<{ s: number }>(
        `SELECT coalesce(sum(CASE WHEN b.status = 'held' THEN b.amount_held ELSE b.amount_settled END), 0)::int AS s
         FROM runtime.run c JOIN billing.reservation b ON b.id = c.reservation_id WHERE c.parent_run_id = $1`, [this.run.id]);
      if (this.consumedOwn + kids.s + maxCredits > this.held) throw new BudgetExceeded();
      await tx.query(
        `INSERT INTO runtime.run_step(workspace_id, run_id, seq, name, kind, request_key)
         VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5)
         ON CONFLICT (run_id, seq) DO UPDATE SET status = 'started', started_at = now()`,
        [this.run.id, seq, name, kind, `${this.run.id}:${seq}`]);
      // A real "this step has started" signal for the live view (completion is the existing step event).
      await event(tx, this.run.id, "step", { seq, name, kind, phase: "start" });
    });
    const res = await body(seq);
    const credits = res.credits ?? 0;
    // T3b
    await this.tx("app_runtime", async (tx) => {
      await tx.query(
        `UPDATE runtime.run_step SET status = 'completed', output = $3, credits = $4, tokens_in = $5, tokens_out = $6, provider = $7,
           key_source = $8, finished_at = now() WHERE run_id = $1 AND seq = $2`,
        [this.run.id, seq, JSON.stringify(res.output ?? null), credits, res.tokensIn ?? 0, res.tokensOut ?? 0, res.provider ?? null, res.keySource ?? null]);
      await tx.query("UPDATE runtime.run SET lease_until = now() + make_interval(secs => $2) WHERE id = $1", [this.run.id, LEASE_SECONDS]);
      if (kind === "model") {
        const o = res.output as unknown as ModelResult;
        // Cost is priced in SQL from the effective-dated price row in force now (mock and BYOK
        // calls cost the platform nothing). Written once per step, so a replay never bills twice.
        await tx.as("app_infra", () => tx.query(
          `INSERT INTO infra.usage_event(workspace_id, run_id, step_seq, provider, model, key_source, tokens_in, tokens_out, credits, mock,
             task, feature, user_id, cache_read_tokens, cache_write_tokens, request_id, price_id, cost_usd_micros, reasoning_tokens, served_provider, cost_source)
           SELECT nullif(current_setting('app.workspace_id', true), '')::uuid, $1::uuid, $2::int, $3::text, $4::text, $5::text, $6::int, $7::int, $8::int, $9::boolean, $10::text, $11::text, $12::uuid, $13::int, $14::int, $15::text, p.id,
             -- Platform cost: OpenRouter's billed cost when reported, else the effective-dated price row. Mock and BYOK cost the platform nothing.
             CASE WHEN $9::boolean OR $5::text <> 'platform' THEN 0 WHEN $16::bigint IS NOT NULL THEN $16::bigint WHEN p.id IS NULL THEN 0 ELSE round(
               CASE WHEN p.long_context_threshold IS NOT NULL AND ($6::int + $13::int + $14::int) > p.long_context_threshold
                 THEN $6::int * p.long_input_usd_per_mtok + $7::int * p.long_output_usd_per_mtok
                 ELSE $6::int * p.input_usd_per_mtok + $7::int * p.output_usd_per_mtok END
               + $14::int * p.cache_write_usd_per_mtok + $13::int * p.cache_read_usd_per_mtok)::bigint END,
             $17::int, $18::text,
             CASE WHEN $9::boolean OR $5::text <> 'platform' THEN 'none' WHEN $16::bigint IS NOT NULL THEN 'provider' WHEN p.id IS NULL THEN 'none' ELSE 'price_table' END
           FROM (SELECT 1) one LEFT JOIN LATERAL (
             SELECT * FROM infra.model_price WHERE provider = 'openrouter' AND model = $4::text AND effective_from <= now()
             ORDER BY effective_from DESC LIMIT 1) p ON NOT $9::boolean
           WHERE NOT EXISTS (SELECT 1 FROM infra.usage_event WHERE run_id = $1::uuid AND step_seq = $2::int)`,
          [this.run.id, seq, o?.provider ?? res.provider ?? "mock", o?.model ?? "mock", o?.keySource ?? res.keySource ?? "platform",
           o?.tokensIn ?? 0, o?.tokensOut ?? 0, credits, o?.mock ?? true, (o as any)?.task ?? null, this.agent.module,
           this.principal.userId, o?.cacheReadTokens ?? 0, o?.cacheWriteTokens ?? 0, o?.requestId ?? null,
           o?.costUsdMicros ?? null, o?.reasoningTokens ?? 0, o?.servedProvider ?? null]));
      }
      await event(tx, this.run.id, "step", { seq, name, kind, credits, phase: "done" });
    });
    this.consumedOwn += credits;
    this.steps.set(seq, { seq, name, status: "completed", output: res.output, credits });
    return res.output;
  }

  step<T>(name: string, fn: () => Promise<T>, opts?: { kind?: "compute" | "tool" }): Promise<T> {
    return this.runStep(name, opts?.kind ?? "compute", 0, async () => ({ output: await fn() }));
  }

  /**
   * Live platform calls only: a priced model, room under the daily caps, and a reservation of the call's
   * worst-case cost against the shared monthly ceiling (AI_PLATFORM_MONTHLY_USD). Returns the reservation
   * to settle after the call, or null when nothing is platform-funded (mock, BYOK).
   * Fails closed: if accounting is unavailable, the call is not made.
   */
  private async spendGuard(tier: ModelTier, task: string, input: Record<string, unknown>): Promise<{ id: string; inPerTok: number; outPerTok: number } | null> {
    if (providerMode() !== "live" || this.provider.provider !== "platform") return null;
    const { model } = plannedModel("platform", tier);
    const e = env();
    const spec = getTaskSpec(task);
    return this.tx("app_runtime", async (tx) => {
      const price = await tx.maybe<{ input: string; output: string; long_threshold: number | null; long_input: string | null; long_output: string | null }>(
        `SELECT input_usd_per_mtok AS input, output_usd_per_mtok AS output, long_context_threshold AS long_threshold, long_input_usd_per_mtok AS long_input, long_output_usd_per_mtok AS long_output
           FROM infra.model_price WHERE provider = 'openrouter' AND model = $1 AND effective_from <= now() ORDER BY effective_from DESC LIMIT 1`, [model]);
      if (!price) throw new ProviderError("OpenRouter", `No price is configured for ${model}, so it cannot be used yet.`);
      const ws = await tx.one<{ s: string }>(
        `SELECT coalesce(sum(cost_usd_micros), 0)::text AS s FROM infra.usage_event
         WHERE at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AND key_source = 'platform' AND NOT mock`);
      if (Number(ws.s) >= e.AI_WORKSPACE_DAILY_USD * 1e6) throw new ProviderError("OpenRouter", "This workspace reached today's AI spending limit. It resets at midnight UTC.");
      const all = await tx.one<{ s: string }>("SELECT infra.platform_ai_spend_since(date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')::text AS s");
      if (Number(all.s) >= e.AI_PLATFORM_DAILY_USD * 1e6) throw new ProviderError("OpenRouter", "Aitherly reached today's AI capacity. Please try again later.");
      // Worst case: a generous input estimate (chars/3 + structured-output overhead, +25 %) and the full output allowance.
      const req = spec ? plannedRequest(spec, input, tier) : null;
      const chars = req ? req.messages.reduce((a, m) => a + m.content.length, 0) + JSON.stringify(req.response_format).length : 20_000;
      const inTok = Math.ceil((chars / 3 + 1500) * 1.25), outTok = req?.max_tokens ?? 12_000;
      const long = price.long_threshold != null && inTok > price.long_threshold;
      const micros = Math.max(1, Math.ceil(inTok * Number(long ? price.long_input : price.input) + outTok * Number(long ? price.long_output : price.output)));
      const r = await tx.one<{ id: string | null }>("SELECT infra.ai_budget_reserve($1, $2, $3, $4, $5) AS id",
        [Math.round(e.AI_PLATFORM_MONTHLY_USD * 1e6), micros, this.run.workspaceId, this.run.id, model]);
      if (!r.id) throw new ProviderError("OpenRouter", "Aitherly reached this month's AI capacity. Please try again next month or use your own OpenRouter key.");
      return { id: r.id, inPerTok: Number(long ? price.long_input : price.input), outPerTok: Number(long ? price.long_output : price.output) };
    });
  }

  /** Moves a monthly reservation to spent: the actual cost, 0 for a request refused before billing, or the full reservation if unknown. */
  private async settleBudget(reservation: string, actualMicros: number | null) {
    const crossed = await this.tx("app_runtime", async (tx) => {
      await tx.query("SELECT infra.ai_budget_settle($1, $2)", [reservation, actualMicros]);
      return (await tx.many<{ t: number }>("SELECT infra.ai_budget_crossed() AS t")).map((x) => x.t);
    });
    for (const t of crossed) console.warn(`[ai-budget] platform AI spend reached ${t}% of the monthly ceiling ($${env().AI_PLATFORM_MONTHLY_USD})`);
  }

  async model(call: ModelCall): Promise<ModelResult> {
    const tier = call.tier ?? this.agent.modelTier;
    const byok = this.provider.provider !== "platform";
    const price = byok ? 0 : TIER_CREDITS[tier];
    const out = await this.runStep(call.label ?? `model:${call.task}`, "model", price, async (seq) => {
      const reservation = await this.spendGuard(tier, call.task, call.input);
      let pending = "";
      let last = Date.now();
      const flush = async () => {
        if (!pending) return;
        const d = pending; pending = "";
        await this.tx("app_runtime", (tx) => event(tx, this.run.id, "partial", { seq, delta: d }));
      };
      let r: ModelResult;
      try {
        r = await complete({
          task: call.task, input: call.input, tier, provider: this.provider.provider, secretId: this.provider.secretId, workspaceId: this.run.workspaceId,
          onDelta: call.stream ? async (d) => { pending += d; if (Date.now() - last > 90) { last = Date.now(); await flush(); } } : undefined,
        });
      } catch (err) {
        if (reservation) await this.settleBudget(reservation.id, err instanceof OpenRouterError && err.unbilled ? 0 : null);
        throw err;
      }
      // Actual spend: OpenRouter's billed cost, else tokens at the reserved price (never less than what was used).
      if (reservation) await this.settleBudget(reservation.id, r.costUsdMicros ?? Math.ceil(r.tokensIn * reservation.inPerTok + r.tokensOut * reservation.outPerTok));
      await flush();
      return { output: { ...r, task: call.task }, credits: price, tokensIn: r.tokensIn, tokensOut: r.tokensOut, provider: r.provider, keySource: r.keySource };
    });
    return out;
  }

  async tool<R = any>(key: string, args: unknown): Promise<R> {
    if (!this.agent.tools.includes(key)) throw new Error(`${this.agent.key} is not allowed to use ${key}`);
    const tool = getTool(key);
    if (!tool) throw new Error(`Unknown tool ${key}`);
    // Internet access is a property of the agent (its reviewed web policy), checked here in code before
    // any network tool runs. Listing a tool is not enough, and nothing in a prompt can change this.
    if (tool.permissions.includes("network_fetch")) {
      const level = webPolicyFor(this.agent.key).accessLevel;
      if (!canSearch(level) || (key === "web.fetch_source" && !canFetch(level))) {
        throw new AppError("forbidden", `${this.agent.displayName} has no permission for ${tool.title.toLowerCase()}`);
      }
    }
    const parsed = tool.argsSchema.parse(args);
    for (const p of tool.permissions) {
      if (!PERMISSION_ACTION[p](this.principal.role)) throw new AppError("forbidden", `The starting user's role cannot use ${tool.title}`);
    }
    return this.runStep<R>(`tool:${key}`, "tool", 0, async (seq) => {
      const tctx: ToolContext = {
        run: this.run, principal: this.principal, idempotencyKey: `${this.run.id}:${seq}`,
        db: (role, fn) => this.tx(role, fn), log: (t) => this.log(t),
      };
      const gated = tool.permissions.filter((p) => this.agent.approvalPolicy.requireFor.includes(p));
      let approvalId: string | null = null;
      if (gated.length && (tool.needsApproval ? await tool.needsApproval(parsed, tctx) : true)) {
        const ap = await this.tx("app_runtime", (tx) => tx.maybe<{ id: string; status: string; decision_note: string | null }>(
          "SELECT id, status, decision_note FROM runtime.approval WHERE run_id = $1 AND step_seq = $2", [this.run.id, seq]));
        if (!ap || ap.status === "pending") {
          const s = tool.approvalSummary?.(parsed) ?? { summary: `${this.agent.displayName} wants to use ${tool.title}` };
          throw new Suspend("approval", { seq, tool: key, permission: gated[0], summary: s.summary, proposed: s.proposed ?? parsed });
        }
        if (ap.status !== "approved") {
          await this.tx("app_runtime", (tx) => tx.query(
            `INSERT INTO runtime.tool_call(workspace_id, run_id, step_seq, tool_key, args, status, approval_id, idempotency_key)
             VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, 'denied', $5, $6) ON CONFLICT DO NOTHING`,
            [this.run.id, seq, key, JSON.stringify(parsed), ap.id, tctx.idempotencyKey]));
          throw new ApprovalRejected(key, ap.decision_note);
        }
        approvalId = ap.id;
      }
      await this.tx("app_runtime", (tx) => tx.query(
        `INSERT INTO runtime.tool_call(workspace_id, run_id, step_seq, tool_key, args, approval_id, idempotency_key)
         VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6)
         ON CONFLICT (workspace_id, idempotency_key) DO NOTHING`,
        [this.run.id, seq, key, JSON.stringify(parsed), approvalId, tctx.idempotencyKey]));
      let result: any;
      try {
        result = await tool.execute(parsed, tctx);
      } catch (e) {
        await this.tx("app_runtime", (tx) => tx.query(
          "UPDATE runtime.tool_call SET status = 'failed', result = $2, finished_at = now() WHERE workspace_id = $3 AND idempotency_key = $1",
          [tctx.idempotencyKey, JSON.stringify({ error: String((e as Error).message) }), this.run.workspaceId]));
        throw e;
      }
      const stored = tool.untrustedOutput ? { untrusted_data: result } : result;
      await this.tx("app_runtime", (tx) => tx.query(
        "UPDATE runtime.tool_call SET status = 'succeeded', result = $2, finished_at = now() WHERE workspace_id = $3 AND idempotency_key = $1",
        [tctx.idempotencyKey, JSON.stringify(stored ?? null), this.run.workspaceId]));
      return { output: result };
    });
  }

  async startChildren(agentKey: string, inputs: unknown[], opts?: { perChildCredits?: number }): Promise<string[]> {
    const child = getAgent(agentKey);
    if (!child) throw new Error(`Unknown agent ${agentKey}`);
    const max = this.agent.budget.maxChildren ?? 0;
    if (inputs.length > max) throw new BudgetExceeded(`${this.agent.displayName} may start at most ${max} children`);
    const per = opts?.perChildCredits ?? child.budget.maxCredits;
    return this.runStep(`children:${agentKey}:${inputs.length}`, "children", 0, async (seq) => {
      const ids = await this.tx("app_runtime", async (tx) => {
        const parent = await tx.one<{ reservation_id: string }>("SELECT reservation_id FROM runtime.run WHERE id = $1", [this.run.id]);
        const out: string[] = [];
        for (let i = 0; i < inputs.length; i++) {
          const r = await startRun(tx, {
            agentKey, input: inputs[i], projectId: this.run.projectId, threadId: null, parentRunId: this.run.id,
            parentReservationId: parent.reservation_id, holdOverride: per, startedBy: this.principal.userId, via: "internal",
            // Unique per step and index: a run may start several batches of children.
            idempotencyKey: `${this.run.id}:child:${seq}:${i}`,
          });
          out.push(r.runId);
        }
        return out;
      });
      await this.log(`Started ${ids.length} ${child.displayName} run${ids.length === 1 ? "" : "s"}`);
      return { output: ids };
    });
  }

  async awaitChildren(ids: string[]): Promise<ChildResult[]> {
    const unique = [...new Set(ids)];
    const rows = await this.tx("app_runtime", (tx) => tx.many<{ id: string; status: RunStatus; output: any; error: any; input: any }>(
      "SELECT id, status, output, error, input FROM runtime.run WHERE id = ANY($1::uuid[]) AND parent_run_id = $2 ORDER BY created_at", [unique, this.run.id]));
    // Never wait for children that do not exist: that would resume the parent forever.
    if (rows.length < unique.length) throw new Error(`Expected ${unique.length} child runs, found ${rows.length}`);
    const done = rows.filter((r) => isTerminal(r.status)).length;
    if (done < unique.length) {
      await this.emit("item", { kind: "progress", item: { done, total: unique.length } });
      throw new Suspend("children", { done, total: unique.length });
    }
    return rows.map((r) => ({ runId: r.id, status: r.status, output: r.output, error: r.error, input: r.input }));
  }

  async askUser(question: string): Promise<string> {
    const seq = this.seq + 1;
    const answer = this.run.state?.answers?.[seq];
    if (typeof answer === "string") {
      this.seq = seq; // consume the slot deterministically
      return answer;
    }
    throw new Suspend("input", { seq, question });
  }
}

// ── Worker entry points ────────────────────────────────────────────────────────
export interface JobRow { id: number; kind: string; workspace_id: string | null; run_id: string | null; payload: any; attempts: number }

export async function claimJobs(workerId: string, limit: number): Promise<JobRow[]> {
  return withTx({ role: "app_runtime" }, (tx) => tx.many<JobRow>(
    `UPDATE jobs.job SET status = 'active', locked_by = $1, locked_until = now() + interval '5 minutes', attempts = attempts + 1
     WHERE id IN (SELECT id FROM jobs.job WHERE status = 'ready' AND run_at <= now() ORDER BY run_at, id LIMIT $2 FOR UPDATE SKIP LOCKED)
     RETURNING id, kind, workspace_id, run_id, payload, attempts`, [workerId, limit]));
}

async function finishJob(jobId: number, status: "done" | "failed", error?: string) {
  await withTx({ role: "app_runtime" }, (tx) => tx.query(
    "UPDATE jobs.job SET status = $2, finished_at = now(), last_error = $3 WHERE id = $1 AND status = 'active'", [jobId, status, error ?? null]));
}

/** Test hook: simulate a worker crash after a given number of completed steps. */
export const faults: { crashAfterStep?: (runId: string, seq: number) => boolean } = {};

export async function executeRunJob(job: JobRow): Promise<void> {
  if (!job.run_id || !job.workspace_id) return finishJob(job.id, "failed", "malformed job");
  // Never trust the payload's tenant: verify against the run row (tenancy review §4).
  const realWs = await withTx({ role: "app_runtime" }, async (tx) => (await tx.one<{ ws: string | null }>("SELECT runtime.run_workspace($1) AS ws", [job.run_id])).ws);
  if (!realWs || realWs !== job.workspace_id) return finishJob(job.id, "failed", "workspace mismatch");

  // T2: claim.
  const claimed = await withTx({ role: "app_runtime", workspaceId: realWs }, async (tx) => {
    const run = await tx.maybe<RunRow>("SELECT * FROM runtime.run WHERE id = $1 FOR UPDATE", [job.run_id]);
    if (!run || isTerminal(run.status) || run.status === "waiting_approval" || run.status === "waiting_input") {
      await tx.query("UPDATE jobs.job SET status = 'done', finished_at = now() WHERE id = $1", [job.id]);
      return null;
    }
    if (run.cancel_requested) {
      await finalizeRun(tx, run.id, { status: "cancelled", error: { code: "cancelled_by_user", message: "Stopped by a user" } });
      return null;
    }
    const role = run.started_by
      ? (await tx.as("app_core", () => tx.maybe<{ role: WorkspaceRole }>("SELECT role FROM core.membership WHERE user_id = $1", [run.started_by])))?.role ?? null
      : "owner";
    if (!role) {
      await finalizeRun(tx, run.id, { status: "failed", error: { code: "forbidden", message: "The user who started this run is no longer a member" }, settleConsumed: false });
      return null;
    }
    const updated = await tx.one<RunRow>(
      `UPDATE runtime.run SET status = 'running', attempt = attempt + 1, lease_until = now() + make_interval(secs => $2),
         started_at = coalesce(started_at, now()) WHERE id = $1 RETURNING *`, [run.id, LEASE_SECONDS]);
    if (run.status !== "running") await event(tx, run.id, "status", { status: "running" });
    else await event(tx, run.id, "log", { text: run.lease_until ? `Resumed after an interruption (attempt ${updated.attempt})` : "Resuming", level: "info" });
    const steps = await tx.many<StoredStep>("SELECT seq, name, status, output, credits FROM runtime.run_step WHERE run_id = $1 ORDER BY seq", [run.id]);
    return { run: updated, role, steps };
  });
  if (!claimed) return;
  const agent = getAgent(claimed.run.agent_key);
  const ws = claimed.run.workspace_id;
  const fin = (f: Final) => withTx({ role: "app_runtime", workspaceId: ws }, (tx) => finalizeRun(tx, claimed.run.id, f));
  if (!agent) { await fin({ status: "failed", error: { code: "internal", message: `Agent ${claimed.run.agent_key} is not deployed` }, settleConsumed: false }); return; }

  const ctx = new Ctx(claimed.run, agent, claimed.role, claimed.steps);
  const hook = faults.crashAfterStep;
  if (hook) {
    const orig = (ctx as any).runStep.bind(ctx);
    (ctx as any).runStep = async (...a: any[]) => {
      const out = await orig(...a);
      if (hook(claimed.run.id, (ctx as any).seq)) throw new Error("__simulated_crash__");
      return out;
    };
  }
  let timer: NodeJS.Timeout | undefined;
  try {
    await ctx.init();
    const timeout = new Promise<never>((_, rej) => { timer = setTimeout(() => rej(new Error(`timed out after ${agent.budget.timeoutSec}s`)), agent.budget.timeoutSec * 1000); });
    const output = await Promise.race([agent.execute(ctx), timeout]);
    const valid = agent.outputSchema.safeParse(output);
    if (!valid.success) {
      await fin({ status: "failed", error: { code: "invalid_output", message: "The agent produced output that failed validation" }, settleConsumed: false });
      return;
    }
    await fin({ status: "succeeded", output: valid.data });
  } catch (e) {
    if (e instanceof Suspend) { await suspend(ctx.run, e, claimed.run.started_by); return; }
    if ((e as Error).message === "__simulated_crash__") return; // leave the lease to expire (crash test)
    if (e instanceof RunCancelled) { await fin({ status: "cancelled", error: { code: "cancelled_by_user", message: "Stopped by a user" } }); return; }
    if (e instanceof ApprovalRejected) { await fin({ status: "cancelled", error: { code: "approval_rejected", message: `The approval was rejected${e.note ? `: ${e.note}` : ""}. Nothing was performed.` } }); return; }
    if (e instanceof BudgetExceeded) { await fin({ status: "failed", error: { code: "budget_exceeded", message: e.message }, settleConsumed: true }); return; }
    if (e instanceof ProviderError) { await fin({ status: "failed", error: { code: "provider_error", message: e.message }, settleConsumed: false }); return; }
    if (e instanceof AppError) { await fin({ status: "failed", error: { code: e.code, message: e.message }, settleConsumed: false }); return; }
    console.error(`[run ${claimed.run.id}]`, redactSecrets(String((e as Error).stack ?? e)));
    await fin({ status: "failed", error: { code: "internal", message: redactSecrets((e as Error).message || "Unexpected error") }, settleConsumed: false });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Recovery sweeper (transaction review §2.5). Safe to run on every worker. */
export async function sweep(): Promise<{ requeued: number; failed: number; reclaimedJobs: number; orphans: number; woken: number }> {
  const stats = { requeued: 0, failed: 0, reclaimedJobs: 0, orphans: 0, woken: 0 };
  stats.reclaimedJobs = (await withTx({ role: "app_runtime" }, (tx) => tx.query(
    "UPDATE jobs.job SET status = 'ready', locked_by = NULL, locked_until = NULL WHERE status = 'active' AND locked_until < now()"))).rowCount ?? 0;
  const expired = await withTx({ role: "app_runtime" }, (tx) => tx.many<{ run_id: string; workspace_id: string; attempt: number }>(
    "SELECT * FROM runtime.expired_leases(50)"));
  for (const r of expired) {
    await withTx({ role: "app_runtime", workspaceId: r.workspace_id }, async (tx) => {
      const run = await tx.maybe<RunRow>("SELECT * FROM runtime.run WHERE id = $1 FOR UPDATE", [r.run_id]);
      if (!run || run.status !== "running" || !run.lease_until || new Date(run.lease_until) > new Date()) return;
      if (run.attempt >= 3) {
        await finalizeRun(tx, run.id, { status: "failed", error: { code: "worker_lost", message: "The worker stopped responding three times" }, settleConsumed: false });
        stats.failed++;
      } else {
        await tx.query("UPDATE runtime.run SET lease_until = NULL WHERE id = $1", [run.id]);
        await closeJobs(tx, run.id);
        await event(tx, run.id, "log", { text: "Worker interruption detected. The run was requeued and will resume from its last completed step.", level: "warn" });
        await enqueue(tx, run.id);
        stats.requeued++;
      }
    });
  }
  const orphans = await withTx({ role: "app_runtime" }, (tx) => tx.many<{ run_id: string; workspace_id: string; status: RunStatus }>("SELECT * FROM runtime.orphaned_holds(50)"));
  for (const o of orphans) {
    await withTx({ role: "app_runtime", workspaceId: o.workspace_id }, async (tx) => {
      const run = await tx.one<RunRow>("SELECT * FROM runtime.run WHERE id = $1", [o.run_id]);
      if (run.reservation_id) await billing.settle(tx, run.reservation_id, o.status === "failed" && !run.usable_output ? 0 : run.credits_consumed, "reconciled");
      stats.orphans++;
    });
  }
  const stalled = await withTx({ role: "app_runtime" }, (tx) => tx.many<{ run_id: string; workspace_id: string }>("SELECT * FROM runtime.stalled_parents(50)"));
  for (const s of stalled) {
    await withTx({ role: "app_runtime", workspaceId: s.workspace_id }, (tx) => enqueue(tx, s.run_id));
    stats.woken++;
  }
  return stats;
}

