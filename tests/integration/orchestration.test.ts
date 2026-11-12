/** Orchestration patterns through the real agents and the run engine (mock model provider). */
import { beforeAll, describe, expect, it } from "vitest";
import { createThread, startRun, getThread } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { founder } from "@aitherly/module-founder";
import { design } from "@aitherly/module-design";
import { growth } from "@aitherly/module-growth";
import { saveBrief } from "@aitherly/core";
import { boot, drain, newTenant, owner, as, runRow, type Tenant } from "./helpers";

let T: Tenant;
beforeAll(async () => {
  await boot();
  T = await newTenant("studio");
  await as(T, "app_core", (tx) => saveBrief(tx, T.p, T.projectId, { problem: "Pottery classes are booked out", customer: "Busy adults who want a hobby", solution: "A members studio with bookable wheels", market: "Portland", business_model: "Sessions", differentiation: "Evening hours" }));
  await as(T, "app_founder", (tx) => founder.saveNumbers(tx, T.p, T.projectId, { unit: "session", price: 18, variable: [{ label: "Clay", cost: 3 }], fixed_monthly: [{ label: "Rent", cost: 3000 }], startup: [{ label: "Kit", cost: 9000 }], days_per_month: 26, capacity_per_day: 48, plan_per_day: 30 } as any));
});

async function thread(agent: string, text: string, mention?: string) {
  const th = await as(T, "app_runtime", (tx) => createThread(tx, { title: text, projectId: T.projectId, kind: "team", userId: T.userId }));
  const { runId } = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: agent, input: { text, ...(mention ? { mention } : {}) }, projectId: T.projectId, threadId: th.id, startedBy: T.userId, via: "api" }));
  await drain();
  return { threadId: th.id, runId };
}

describe("router", () => {
  it("routes a numbers question to the analyst and records a hand-off suggestion", async () => {
    const { runId, threadId } = await thread("agents.team_router", "What margin do we make per session?");
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.output.routedTo).toBe("agents.analyst");
    expect(r.output.text).toMatch(/contributes \$15\.00/);
    const hs = await as(T, "app_agents", (tx) => agentsService.handoffs(tx, threadId));
    expect(hs.map((h: any) => h.to_agent)).toEqual(["agents.planner"]);
  });
  it("a mention overrides the router", async () => {
    const { runId } = await thread("agents.team_router", "What margin do we make?", "agents.copywriter");
    expect((await runRow(runId)).output.routedTo).toBe("agents.copywriter");
  });
  it("disabled team members are never chosen", async () => {
    const team = await as(T, "app_agents", (tx) => agentsService.team(tx));
    const analyst = team.find((m: any) => m.agent_key === "agents.analyst");
    await as(T, "app_agents", (tx) => agentsService.updateMember(tx, T.p, analyst.id, { enabled: false }));
    const { runId } = await thread("agents.team_router", "What margin do we make?");
    expect((await runRow(runId)).output.routedTo).not.toBe("agents.analyst");
    await as(T, "app_agents", (tx) => agentsService.updateMember(tx, T.p, analyst.id, { enabled: true }));
  });
});

describe("hand-off", () => {
  it("accepting a suggestion starts the suggested agent in the same thread", async () => {
    const { threadId } = await thread("agents.team_router", "What margin do we make per session?");
    const [h] = await as(T, "app_agents", (tx) => agentsService.handoffs(tx, threadId));
    const { runId } = await as(T, "app_agents", (tx) => agentsService.decideHandoff(tx, T.p, h.id, true, `handoff-${h.id}`));
    await drain();
    const r = await runRow(runId!);
    expect(r.agent_key).toBe("agents.planner");
    expect(r.thread_id).toBe(threadId);
    expect(r.status).toBe("succeeded");
    const t = await as(T, "app_runtime", (tx) => getThread(tx, threadId));
    expect(t.messages.filter((m: any) => m.role === "agent").length).toBeGreaterThanOrEqual(2);
  });
});

describe("fan-out and pipeline", () => {
  it("idea sprint runs three specialists in parallel and synthesises", async () => {
    const { runId } = await thread("agents.idea_sprint", "How do we get the first 20 customers?");
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    const kids = await owner(async (c) => (await c.query("SELECT agent_key, status FROM runtime.run WHERE parent_run_id = $1", [runId])).rows);
    expect(kids.map((k: any) => k.agent_key).sort()).toEqual(["agents.analyst", "agents.copywriter", "agents.planner"]);
    expect(kids.every((k: any) => k.status === "succeeded")).toBe(true);
    expect(r.output.text).toMatch(/Combined view from 3 specialists/);
  });
  it("the launch pipeline runs its steps in order and writes tasks to the team board", async () => {
    const before = (await as(T, "app_agents", (tx) => agentsService.tasks(tx))).length;
    const { runId } = await thread("agents.launch_pipeline", "Soft launch next month");
    const steps = await owner(async (c) => (await c.query("SELECT name FROM runtime.run_step WHERE run_id = $1 AND kind = 'model' ORDER BY seq", [runId])).rows.map((s: any) => s.name));
    expect(steps).toEqual(["1. Plan", "2. Draft announcement", "3. Check the numbers"]);
    expect((await as(T, "app_agents", (tx) => agentsService.tasks(tx))).length).toBe(before + 4);
  });
});

describe("module agents persist real results", () => {
  it("validation saves analyses, competitors and a calculated opportunity score", async () => {
    await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "founder.validation", input: {}, projectId: T.projectId, startedBy: T.userId, via: "module" }));
    await drain();
    const a = await as(T, "app_founder", (tx) => founder.latestAnalyses(tx, T.projectId));
    expect(Object.keys(a).sort()).toEqual(expect.arrayContaining(["market", "opportunity", "risks", "segments"]));
    expect(a.opportunity.provenance).toBe("calculated");
    expect((await as(T, "app_founder", (tx) => founder.competitors(tx, T.projectId))).length).toBe(4);
  });
  it("the plan compiler computes the verdict and versions the plan", async () => {
    await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "founder.plan_compiler", input: {}, projectId: T.projectId, startedBy: T.userId, via: "module" }));
    await drain();
    const p = await as(T, "app_founder", (tx) => founder.getPlan(tx, T.projectId));
    expect(["Profitable", "Not yet", "Incomplete"]).toContain(p.verdict);
    expect(p.sections.find((s: any) => s.key === "verdict").provenance).toBe("calculated");
    const edited = await as(T, "app_founder", (tx) => founder.editPlan(tx, T.p, T.projectId, p.version, p.sections.map((s: any) => s.key === "summary" ? { ...s, body: "My own summary" } : s), "edit"));
    expect(edited.version).toBe(p.version + 1);
    expect(edited.verdict).toBe(p.verdict);
    expect(edited.sections.find((s: any) => s.key === "summary").provenance).toBe("assumption");
  });
  it("the screen designer saves sanitised screens one at a time", async () => {
    const space = await as(T, "app_design", (tx) => design.createSpace(tx, T.p, { projectId: T.projectId, name: "Web", platform: "web", brief: "" }));
    await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "design.screen_generator", input: { spaceId: space.id, prompt: "landing and pricing", count: 2 }, projectId: T.projectId, startedBy: T.userId, via: "module" }));
    await drain();
    const s = await as(T, "app_design", (tx) => design.getSpace(tx, space.id));
    expect(s.screens.map((x: any) => x.name)).toEqual(["Landing page", "Pricing"]);
    expect(s.screens.every((x: any) => !/<script|on[a-z]+=/i.test(x.html))).toBe(true);
  });
  it("outreach drafts are saved and nothing is sent", async () => {
    const { runId } = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "growth.outreach_writer", input: { audience: "Local makers", channel: "email", count: 2 }, projectId: T.projectId, startedBy: T.userId, via: "module" }));
    await drain();
    expect((await runRow(runId)).status).toBe("succeeded");
    const drafts = await as(T, "app_growth", (tx) => growth.listDrafts(tx, T.projectId));
    expect(drafts).toHaveLength(2);
    expect(drafts.every((d: any) => d.status === "draft" && d.sent_manually_at === null)).toBe(true);
    const sendTools = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM runtime.tool_call WHERE tool_key LIKE '%send%'")).rows[0].n);
    expect(sendTools).toBe(0);
  });
});
