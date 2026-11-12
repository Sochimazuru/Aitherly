/**
 * Run engine lifecycle (T1–T5): settlement policy, approvals, input, budget, cancellation,
 * crash recovery with memoised replay, fan-out sub-reservations, BYOK without fallback,
 * startableVia, idempotency and ordered events.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { billing } from "@aitherly/core";
import {
  registerAgent, registerTool, registerMockResponder, startRun, decideApproval, provideInput, cancelRun, listEvents, faults, syncAgentVersions,
  vault, type AgentDefinition, ProviderError,
} from "@aitherly/infra";
import { boot, drain, newTenant, owner, as, runRow, type Tenant } from "./helpers";

let T: Tenant;
let toolCalls = 0;

const base = { version: 1, module: "agents" as const, capabilities: [], startableVia: "module" as const, inputSchema: z.object({}).passthrough(), outputSchema: z.any(), modelTier: "standard" as const, approvalPolicy: { requireFor: ["publish" as const] }, prompt: "test" };

beforeAll(async () => {
  await boot();
  registerMockResponder("test.echo", (input: any) => ({ text: `echo ${input.n ?? ""}`, data: { n: input.n } }));
  registerTool({ key: "test.publish", module: "agents", title: "Test publish", description: "", argsSchema: z.object({ v: z.number() }), permissions: ["publish"], approvalSummary: () => ({ summary: "Publish test" }),
    async execute(a) { toolCalls++; return { published: a.v }; } });
  const agents: AgentDefinition[] = [
    { ...base, key: "test.steps", displayName: "Steps", description: "", strategy: "single", tools: [], budget: { maxCredits: 6, maxSteps: 10, timeoutSec: 60 },
      async execute(ctx) { for (let n = 1; n <= 3; n++) await ctx.model({ task: "test.echo", input: { n }, label: `step ${n}` }); await ctx.markUsable(); return { ok: true }; } },
    { ...base, key: "test.fail", displayName: "Fail", description: "", strategy: "single", tools: [], budget: { maxCredits: 6, maxSteps: 10, timeoutSec: 60 },
      async execute(ctx) { await ctx.model({ task: "test.echo", input: { n: 1 } }); throw new ProviderError("mock", "upstream down"); } },
    { ...base, key: "test.partial_fail", displayName: "Partial", description: "", strategy: "single", tools: [], budget: { maxCredits: 6, maxSteps: 10, timeoutSec: 60 },
      async execute(ctx) { await ctx.model({ task: "test.echo", input: { n: 1 } }); await ctx.markUsable(); throw new Error("boom after usable output"); } },
    { ...base, key: "test.budget", displayName: "Budget", description: "", strategy: "single", tools: [], budget: { maxCredits: 4, maxSteps: 10, timeoutSec: 60 },
      async execute(ctx) { for (let n = 1; n <= 5; n++) await ctx.model({ task: "test.echo", input: { n } }); return {}; } },
    { ...base, key: "test.approval", displayName: "Approval", description: "", strategy: "single", tools: ["test.publish"], budget: { maxCredits: 2, maxSteps: 10, timeoutSec: 60 },
      async execute(ctx) { await ctx.model({ task: "test.echo", input: { n: 1 } }); const r = await ctx.tool("test.publish", { v: 7 }); return r; } },
    { ...base, key: "test.input", displayName: "Input", description: "", strategy: "single", tools: [], budget: { maxCredits: 2, maxSteps: 10, timeoutSec: 60 },
      async execute(ctx) { const a = await ctx.askUser("Which colour?"); return { answer: a }; } },
    { ...base, key: "test.internal", displayName: "Internal", description: "", strategy: "single", startableVia: "internal", tools: [], budget: { maxCredits: 1, maxSteps: 3, timeoutSec: 60 }, modelTier: "fast",
      async execute(ctx) { await ctx.model({ task: "test.echo", input: { n: 1 }, tier: "fast" }); return { ok: 1 }; } },
    { ...base, key: "test.fanout", displayName: "Fan", description: "", strategy: "fanout", tools: [], budget: { maxCredits: 20, maxSteps: 10, maxChildren: 20, timeoutSec: 120 },
      estimateCredits: (i: any) => i.n,
      async execute(ctx) { const ids = await ctx.startChildren("test.internal", Array.from({ length: (ctx.run.input as any).n }, () => ({})), { perChildCredits: 1 }); const r = await ctx.awaitChildren(ids); return { done: r.filter((x) => x.status === "succeeded").length }; } },
  ];
  for (const a of agents) registerAgent(a);
  await syncAgentVersions();
  T = await newTenant("studio");
});

const start = (agentKey: string, input: unknown = {}, key?: string) =>
  as(T, "app_runtime", (tx) => startRun(tx, { agentKey, input, projectId: T.projectId, startedBy: T.userId, via: "module", idempotencyKey: key ?? `${agentKey}-${Math.random()}` }));
const balance = () => as(T, "app_billing", (tx) => billing.balance(tx));

describe("T1–T5 and the settlement policy", () => {
  it("success settles the work done (3 standard steps = 6) and leaves nothing held", async () => {
    const before = await balance();
    const { runId } = await start("test.steps");
    expect((await balance()).held).toBe(6);
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.credits_consumed).toBe(6);
    expect(await balance()).toEqual({ remaining: before.remaining - 6, held: 0, available: before.available - 6 });
  });

  it("a platform failure with no usable output is fully refunded", async () => {
    const before = await balance();
    const { runId } = await start("test.fail");
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("failed");
    expect(r.error.code).toBe("provider_error");
    expect(r.credits_consumed).toBe(0);
    expect(await balance()).toEqual(before);
  });

  it("a failure after usable output settles only what was consumed", async () => {
    const before = await balance();
    const { runId } = await start("test.partial_fail");
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("failed");
    expect(r.credits_consumed).toBe(2);
    expect((await balance()).available).toBe(before.available - 2);
  });

  it("budget overrun fails with budget_exceeded and settles consumed credits (no free work)", async () => {
    const before = await balance();
    const { runId } = await start("test.budget");
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("failed");
    expect(r.error.code).toBe("budget_exceeded");
    expect(r.credits_consumed).toBe(4);
    expect((await balance()).available).toBe(before.available - 4);
  });

  it("cancelling a queued run releases its hold and closes its job", async () => {
    const before = await balance();
    const { runId } = await start("test.steps");
    await as(T, "app_runtime", (tx) => cancelRun(tx, runId, T.userId));
    const r = await runRow(runId);
    expect(r.status).toBe("cancelled");
    expect(await balance()).toEqual(before);
    const open = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM jobs.job WHERE run_id = $1 AND status IN ('ready','active')", [runId])).rows[0].n);
    expect(open).toBe(0);
  });

  it("the same idempotency key returns the existing run and holds credits once", async () => {
    const a = await start("test.steps", {}, "idem-run-1");
    const held = (await balance()).held;
    const b = await start("test.steps", {}, "idem-run-1");
    expect(b.runId).toBe(a.runId);
    expect(b.existing).toBe(true);
    expect((await balance()).held).toBe(held);
    await drain();
  });

  it("ADR-021: an internal agent cannot be started through the generic API", async () => {
    const err = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "test.internal", input: {}, startedBy: T.userId, via: "api" })).catch((e) => e);
    expect(err.code).toBe("forbidden");
    const err2 = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "founder.buyer_panel", input: { size: 10 }, startedBy: T.userId, via: "api" })).catch((e) => e);
    expect(err2.code).toBe("forbidden");
  });

  it("events are strictly ordered and resumable after any id (Last-Event-ID)", async () => {
    const { runId } = await start("test.steps");
    await drain();
    const all = await as(T, "app_runtime", (tx) => listEvents(tx, runId));
    const ids = all.map((e) => e.id);
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
    expect(all[0].data.status).toBe("queued");
    expect(all.at(-1)!.data.status).toBe("succeeded");
    const resumed = await as(T, "app_runtime", (tx) => listEvents(tx, runId, ids[2]));
    expect(resumed.map((e) => e.id)).toEqual(ids.slice(3));
  });
});

describe("approvals and input (T4, T4')", () => {
  it("approve: the run pauses before the consequential tool, then runs it exactly once", async () => {
    toolCalls = 0;
    const { runId } = await start("test.approval");
    await drain();
    let r = await runRow(runId);
    expect(r.status).toBe("waiting_approval");
    expect(toolCalls).toBe(0);
    const ap = await owner(async (c) => (await c.query("SELECT id, status FROM runtime.approval WHERE run_id = $1", [runId])).rows[0]);
    expect(ap.status).toBe("pending");
    await as(T, "app_runtime", (tx) => decideApproval(tx, ap.id, "approve", T.userId, "fine"));
    await drain();
    r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.output).toEqual({ published: 7 });
    expect(toolCalls).toBe(1);
    expect(r.credits_consumed).toBe(2); // the model step before the pause is not charged twice
    const audit = await owner(async (c) => (await c.query("SELECT action FROM audit.events WHERE target_id = $1", [ap.id])).rows.map((x) => x.action));
    expect(audit).toContain("approval.approved");
  });

  it("reject: nothing is performed, the run is stopped and the decision is audited", async () => {
    toolCalls = 0;
    const { runId } = await start("test.approval");
    await drain();
    const ap = await owner(async (c) => (await c.query("SELECT id FROM runtime.approval WHERE run_id = $1", [runId])).rows[0]);
    await as(T, "app_runtime", (tx) => decideApproval(tx, ap.id, "reject", T.userId, "not now"));
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("cancelled");
    expect(r.error.code).toBe("approval_rejected");
    expect(toolCalls).toBe(0);
    const denied = await owner(async (c) => (await c.query("SELECT status FROM runtime.tool_call WHERE run_id = $1", [runId])).rows.map((x) => x.status));
    expect(denied).toEqual(["denied"]);
    const err = await as(T, "app_runtime", (tx) => decideApproval(tx, ap.id, "approve", T.userId)).catch((e) => e);
    expect(err.code).toBe("conflict");
  });

  it("waiting_input resumes with the user's answer", async () => {
    const { runId } = await start("test.input");
    await drain();
    expect((await runRow(runId)).status).toBe("waiting_input");
    await as(T, "app_runtime", (tx) => provideInput(tx, runId, "Spruce green", T.userId));
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.output).toEqual({ answer: "Spruce green" });
  });
});

describe("crash recovery", () => {
  it("a worker crash mid-run is recovered from the last completed step without repeating it", async () => {
    const { runId } = await start("test.steps");
    faults.crashAfterStep = (id, seq) => id === runId && seq === 1;
    await drain(5);
    faults.crashAfterStep = undefined;
    let r = await runRow(runId);
    expect(r.status).toBe("running");
    // Simulate the lease expiring (the crashed worker never renews it).
    await owner(async (c) => {
      await c.query("UPDATE runtime.run SET lease_until = now() - interval '1 second' WHERE id = $1", [runId]);
      await c.query("UPDATE jobs.job SET locked_until = now() - interval '1 second' WHERE run_id = $1 AND status = 'active'", [runId]);
    });
    await drain();
    r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.attempt).toBe(2);
    const usage = await owner(async (c) => (await c.query("SELECT step_seq, count(*)::int AS n FROM infra.usage_event WHERE run_id = $1 GROUP BY 1 ORDER BY 1", [runId])).rows);
    expect(usage).toEqual([{ step_seq: 1, n: 1 }, { step_seq: 2, n: 1 }, { step_seq: 3, n: 1 }]);
    expect(r.credits_consumed).toBe(6);
  });
});

describe("fan-out", () => {
  it("20 children complete when the balance exactly equals the hold, and it never goes negative", async () => {
    const t = await newTenant("starter");
    // Leave exactly 20 credits available.
    await owner((c) => c.query("UPDATE billing.credit_grant SET remaining = 20, amount = 150 WHERE workspace_id = $1", [t.workspaceId]));
    await owner((c) => c.query("INSERT INTO billing.ledger_entry(workspace_id, kind, amount, memo) VALUES ($1, 'adjust', -130, 'test setup')", [t.workspaceId]));
    const { runId } = await as(t, "app_runtime", (tx) => startRun(tx, { agentKey: "test.fanout", input: { n: 20 }, projectId: t.projectId, startedBy: t.userId, via: "module" }));
    expect((await as(t, "app_billing", (tx) => billing.balance(tx))).available).toBe(0);
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.output).toEqual({ done: 20 });
    expect(r.credits_consumed).toBe(20);
    const b = await as(t, "app_billing", (tx) => billing.balance(tx));
    expect(b).toEqual({ remaining: 0, held: 0, available: 0 });
    expect(await as(t, "app_billing", (tx) => billing.reconcile(tx))).toEqual([]);
  });

  it("a fan-out bigger than the balance is refused up front", async () => {
    const t = await newTenant("starter");
    await owner((c) => c.query("UPDATE billing.credit_grant SET remaining = 5 WHERE workspace_id = $1", [t.workspaceId]));
    const err = await as(t, "app_runtime", (tx) => startRun(tx, { agentKey: "test.fanout", input: { n: 10 }, projectId: t.projectId, startedBy: t.userId, via: "module" })).catch((e) => e);
    expect(err.code).toBe("insufficient_credits");
  });
});

describe("bring your own key", () => {
  it("a working workspace key costs 0 credits and is recorded as byok usage", async () => {
    const t = await newTenant("studio");
    await as(t, "app_core", async (tx) => {
      const s = await vault.putSecret(tx, "ai:openai", "sk-test0123456789abcdefghijklmnop");
      await tx.query(`INSERT INTO core.ai_provider_setting(workspace_id, provider, secret_id, last4, default_model) VALUES ($1, 'openai', $2, $3, 'openai-mock-model')`, [t.workspaceId, s.id, s.last4]);
      await tx.query(`UPDATE core.workspace SET settings = settings || '{"aiProvider":"openai"}'`);
    });
    const before = await as(t, "app_billing", (tx) => billing.balance(tx));
    const { runId } = await as(t, "app_runtime", (tx) => startRun(tx, { agentKey: "test.steps", input: {}, projectId: t.projectId, startedBy: t.userId, via: "module" }));
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.credits_consumed).toBe(0);
    expect(await as(t, "app_billing", (tx) => billing.balance(tx))).toEqual(before);
    const sources = await owner(async (c) => (await c.query("SELECT DISTINCT key_source FROM infra.usage_event WHERE run_id = $1", [runId])).rows.map((x) => x.key_source));
    expect(sources).toEqual(["byok"]);
  });

  it("a failing workspace key fails the run explicitly and never falls back to the platform key", async () => {
    const t = await newTenant("studio");
    await as(t, "app_core", async (tx) => {
      const s = await vault.putSecret(tx, "ai:openai", "sk-test-will-fail-0123456789abcd");
      await tx.query(`INSERT INTO core.ai_provider_setting(workspace_id, provider, secret_id, last4, default_model) VALUES ($1, 'openai', $2, $3, 'openai-mock-model')`, [t.workspaceId, s.id, s.last4]);
      await tx.query(`UPDATE core.workspace SET settings = settings || '{"aiProvider":"openai"}'`);
    });
    const before = await as(t, "app_billing", (tx) => billing.balance(tx));
    const { runId } = await as(t, "app_runtime", (tx) => startRun(tx, { agentKey: "test.steps", input: {}, projectId: t.projectId, startedBy: t.userId, via: "module" }));
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("failed");
    expect(r.error.code).toBe("provider_error");
    expect(r.error.message).toMatch(/not retried with the platform key/);
    const usage = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM infra.usage_event WHERE run_id = $1", [runId])).rows[0].n);
    expect(usage).toBe(0);
    expect(await as(t, "app_billing", (tx) => billing.balance(tx))).toEqual(before);
  });

  it("stored keys are envelope encrypted: no plaintext in the database", async () => {
    const t = await newTenant("studio");
    const key = "sk-test-plaintext-should-not-appear-123";
    await as(t, "app_core", (tx) => vault.putSecret(tx, "ai:openai", key));
    const leaked = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM infra.secret WHERE position(convert_to($1, 'UTF8') in ciphertext) > 0 OR position(convert_to($1, 'UTF8') in wrapped_dek) > 0", [key])).rows[0].n);
    expect(leaked).toBe(0);
    const err = await as(t, "app_core", (tx) => tx.query("SELECT ciphertext FROM infra.secret")).catch((e) => e);
    expect(err.code).toBe("42501"); // only app_vault may read ciphertext
  });
});
