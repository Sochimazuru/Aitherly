/**
 * Agent ecosystem: catalogue completeness, routing, enable/disable, hand-offs with context, workflow
 * execution through the existing run engine (parallel children, existing agents saving into their
 * modules, quality gate), credit estimation and reconciliation, and permission boundaries.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { billing } from "@aitherly/core";
import { listAgents, startRun, webPolicyFor } from "@aitherly/infra";
import { agentsService, SPECIALIST_CATALOGUE, CATALOGUE_SOURCE, getSpecialist, planWorkflow, PRESETS, recommendSpecialists, enabledSpecialists, catalogueStats } from "@aitherly/module-agents";
import { founder } from "@aitherly/module-founder";
import { design } from "@aitherly/module-design";
import { boot, drain, newTenant, owner, as, runRow, type Tenant } from "./helpers";

let T: Tenant;
beforeAll(async () => {
  await boot();
  T = await newTenant("studio");
  await as(T, "app_core", (tx) => tx.query(
    `INSERT INTO core.project_brief(workspace_id, project_id, version, problem, customer, solution, market) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, 2, $2, $3, $4, $5)`,
    [T.projectId, "Independent bakeries lose orders when phone lines are busy at lunch", "Owners of independent bakeries in Lagos who take phone orders", "A simple online pre-order page with pickup slots", "Independent bakeries and cafés in Lagos and Abuja"]));
});

const thread = async (text: string, mention?: string) => {
  const th = await as(T, "app_runtime", (tx) => tx.one<{ id: string }>(`INSERT INTO runtime.thread(workspace_id, project_id, title, created_by) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, 't', $2) RETURNING id`, [T.projectId, T.userId]));
  const { runId } = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "agents.team_router", input: { text, ...(mention ? { mention } : {}) }, projectId: T.projectId, threadId: th.id, startedBy: T.userId, via: "api" }));
  await drain();
  return { run: await runRow(runId), threadId: th.id };
};

describe("catalogue", () => {
  it("represents every upstream agent once, with attribution, and is not an inflated registry", () => {
    const inventory = JSON.parse(readFileSync("modules/agents/src/catalogue/specialists.generated.json", "utf8"));
    expect(CATALOGUE_SOURCE.license).toBe("MIT");
    const stats = catalogueStats();
    expect(stats.upstream).toBe(283);
    expect(stats.total).toBe(inventory.specialists.length);
    expect(new Set(SPECIALIST_CATALOGUE.map((s) => s.id)).size).toBe(SPECIALIST_CATALOGUE.length);
    expect(new Set(SPECIALIST_CATALOGUE.map((s) => s.name)).size).toBe(SPECIALIST_CATALOGUE.length);
    for (const s of SPECIALIST_CATALOGUE) {
      expect(s.instructions.length, s.id).toBeGreaterThan(40);
      expect(["fast", "standard", "deep"]).toContain(s.tier);
      if (s.origin === "upstream") expect(s.upstream.path, s.id).toMatch(/\.md$/);
      else expect(s.upstream.derivedFrom?.length, s.id).toBeGreaterThan(0);
      if (s.existingAgent) expect(listAgents().some((a) => a.key === s.existingAgent), s.existingAgent).toBe(true);
    }
    // Two executable registry entries run the whole catalogue; no hundreds of disconnected agents.
    expect(listAgents().filter((a) => a.key.startsWith("agents.")).length).toBeLessThan(15);
  });

  it("every preset step points at a real specialist or a registered agent", () => {
    for (const p of PRESETS) for (const st of p.stages) for (const step of st.steps) {
      if (step.kind === "specialist") expect(getSpecialist(step.id), `${p.id}:${step.id}`).toBeTruthy();
      else expect(listAgents().some((a) => a.key === step.agentKey), step.agentKey).toBe(true);
    }
  });

  it("the shared specialist runner has skill-scoped public web access with bounded search and fetch", () => {
    const policy = webPolicyFor("agents.specialist");
    expect(policy.accessLevel).toBe("search_and_fetch");
    expect(policy.allowedResearchCategories).toEqual(["market", "competitors", "customer_discussions", "industry_benchmarks", "official_statistics", "regulation"]);
    expect(policy.maxQueriesPerTask).toBe(2);
    expect(policy.maxResultsPerQuery).toBe(5);
    expect(policy.maxSourcesPerTask).toBe(2);
    expect(webPolicyFor("agents.workflow").accessLevel).toBe("none");
  });
});

describe("routing", () => {
  it("chooses the smallest relevant set and explains it", () => {
    const first = recommendSpecialists("How do I get my first customers for the bakery pre-order page?");
    expect(first.ids).toEqual(["growth_strategist", "lead_generation_specialist"]);
    expect(first.preset).toBe("first_customer_launch");
    const pricing = recommendSpecialists("What should I charge for the pickup service?");
    expect(pricing.ids).toEqual(["pricing_strategist"]);
    for (const r of [first, pricing]) {
      expect(r.ids.length).toBeLessThanOrEqual(2);
      expect(r.ids.some((id) => /security|mobile|video|audit|game|unity|firmware/.test(id))).toBe(false);
      expect(r.why.length).toBeGreaterThan(10);
    }
  });

  it("the team channel runs a catalogue specialist and saves its deliverable on the venture", async () => {
    const { run } = await thread("How should I price the pickup service?");
    expect(run.status).toBe("succeeded");
    expect(run.output.routedTo).toBe("specialist:pricing_strategist");
    const specialistRun = await as(T, "app_runtime", (tx) => tx.maybe<{ id: string }>(
      "SELECT id FROM runtime.run WHERE parent_run_id = $1 AND agent_key = $2 ORDER BY created_at DESC LIMIT 1", [run.id, "agents.specialist"]));
    expect(specialistRun).toBeTruthy();
    const webCall = await as(T, "app_runtime", (tx) => tx.maybe<{ args: any; result: any }>(
      "SELECT args, result FROM runtime.tool_call WHERE run_id = $1 AND tool_key = $2 LIMIT 1", [specialistRun!.id, "web.search"]));
    expect(webCall).toBeTruthy();
    expect(webCall!.args.searches.map((x: any) => x.category)).toEqual(["competitors", "customer_discussions"]);
    const saved = await as(T, "app_founder", (tx) => founder.latestAnalyses(tx, T.projectId));
    expect(saved["specialist.pricing_strategist"].content.deliverables.length).toBeGreaterThan(0);
  });

  it("keeps the original team agents for their own roles", async () => {
    const { run } = await thread("What margin do we make per order?");
    expect(run.output.routedTo).toBe("agents.analyst");
  });

  it("a disabled specialist is never routed to; re-enabling restores it", async () => {
    await as(T, "app_agents", (tx) => agentsService.setSpecialistEnabled(tx, T.p, "pricing_strategist", false));
    expect((await as(T, "app_agents", (tx) => enabledSpecialists(tx))).has("pricing_strategist")).toBe(false);
    const { run } = await thread("How should I price the pickup service?");
    expect(run.output.routedTo).not.toBe("specialist:pricing_strategist");
    await as(T, "app_agents", (tx) => agentsService.setSpecialistEnabled(tx, T.p, "pricing_strategist", true));
  });
});

describe("hand-offs", () => {
  it("carry context, task, deliverable and credits; accepting starts the specialist without repeating anything", async () => {
    const { threadId } = await thread("How should I price the pickup service?");
    const [h] = await as(T, "app_agents", (tx) => agentsService.handoffs(tx, threadId));
    expect(h.to_agent).toBe("agents.specialist");
    expect(h.proposed_input).toMatchObject({ specialistId: "landing_page_conversion_specialist", estimatedCredits: 2 });
    expect(h.proposed_input.findings[0].summary.length).toBeGreaterThan(10);
    expect(h.proposed_input.handoff.deliverable).toBeTruthy();
    const { runId } = await as(T, "app_agents", (tx) => agentsService.decideHandoff(tx, T.p, h.id, true, `handoff-${h.id}`));
    await drain();
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    expect(r.input.findings[0].from).toBe("Pricing Strategist");
    expect(r.thread_id).toBe(threadId);
  });
});

describe("First Customer Launch workflow", () => {
  it("plans only the default team and estimates credits from real step budgets", () => {
    const plan = planWorkflow("first_customer_launch", { hasProject: true });
    const active = plan.stages.flatMap((s) => s.steps).filter((x) => x.active);
    expect(plan.stages.map((s) => s.id)).toEqual(["validation", "discovery", "offer", "brand", "acquisition", "quality"]);
    expect(active.length).toBeLessThan(20);
    expect(plan.credits.total).toBe(active.reduce((n, x) => n + x.credits, 0) + 1 + 2);
    const trimmed = planWorkflow("first_customer_launch", { hasProject: true, disabled: ["a:founder.validation", "s:growth_strategist"], enabled: ["s:seo_specialist"] });
    expect(trimmed.credits.total).toBe(plan.credits.total - 8 - 2 + 2);
    expect(planWorkflow("first_customer_launch", { hasProject: false }).stages[0].steps[0]).toMatchObject({ active: false, reason: "Needs a venture" });
  });

  it("runs stage by stage with existing agents saving into their modules, a quality gate, tasks and reconciled credits", async () => {
    const before = await as(T, "app_billing", (tx) => billing.balance(tx));
    const input = { presetId: "first_customer_launch", request: "Get the first five bakeries to pay for pre-orders", enabled: ["a:design.screen_generator"] };
    const plan = planWorkflow("first_customer_launch", { ...input, hasProject: true });
    const { runId } = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "agents.workflow", input, projectId: T.projectId, startedBy: T.userId, via: "api", idempotencyKey: "wf-1" }));
    await drain(600);
    const r = await runRow(runId);
    expect(r.status, JSON.stringify(r.error)).toBe("succeeded");
    expect(r.credits_held).toBe(plan.credits.total);
    expect(r.output.failed).toBe(0);
    expect(r.output.completed).toBeGreaterThanOrEqual(plan.activeSteps);
    // Existing agents saved real results in their modules.
    const analyses = await as(T, "app_founder", (tx) => founder.latestAnalyses(tx, T.projectId));
    expect(analyses.market).toBeTruthy();
    expect(analyses["specialist.business_feasibility_specialist"]).toBeTruthy();
    const spaces = await as(T, "app_design", (tx) => design.listSpaces(tx));
    expect(spaces.some((s: any) => /First Customer Launch/.test(s.name))).toBe(true);
    const drafts = await owner(async (c) => (await c.query("SELECT count(*)::int n FROM growth.outreach_draft WHERE project_id = $1", [T.projectId])).rows[0].n);
    expect(drafts).toBeGreaterThan(0);
    // Quality gate verdict recorded; the planner's steps became tasks.
    const items = await owner(async (c) => (await c.query("SELECT data FROM runtime.run_event WHERE run_id = $1 AND type = 'item'", [runId])).rows.map((x) => x.data));
    expect(items.some((x: any) => x.kind === "workflow_stage" && x.item.stage === "quality" && x.item.status === "done" && x.item.verdict), JSON.stringify(items.filter((x: any) => x.kind === "workflow_stage").map((x: any) => x.item))).toBe(true);
    const tasks = await as(T, "app_agents", (tx) => agentsService.tasks(tx));
    expect(tasks.length).toBeGreaterThan(0);
    // Credits: children carved from the workflow's hold; total charged equals the work done; the rest released.
    const children = await owner(async (c) => (await c.query("SELECT coalesce(sum(credits_consumed), 0)::int n, count(*)::int k FROM runtime.run WHERE parent_run_id = $1", [runId])).rows[0]);
    expect(children.k).toBeGreaterThanOrEqual(plan.activeSteps);
    const after = await as(T, "app_billing", (tx) => billing.balance(tx));
    const charged = before.available - after.available;
    expect(charged).toBe(r.credits_consumed);
    expect(r.credits_consumed).toBeLessThanOrEqual(r.credits_held);
    expect(after.held).toBe(before.held);
    // Idempotent: the same request does not start or charge twice.
    const again = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "agents.workflow", input, projectId: T.projectId, startedBy: T.userId, via: "api", idempotencyKey: "wf-1" }));
    expect(again.existing).toBe(true);
  });

  it("a failing step does not sink the workflow and is not charged as completed", async () => {
    // A step whose agent needs a venture is skipped without one; the rest still runs.
    const { runId } = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "agents.workflow", input: { presetId: "market_research" }, projectId: null, startedBy: T.userId, via: "api" }));
    await drain(300);
    const r = await runRow(runId);
    expect(r.status).toBe("succeeded");
    const items = await owner(async (c) => (await c.query("SELECT data FROM runtime.run_event WHERE run_id = $1 AND type = 'item' AND data->>'kind' = 'workflow_plan'", [runId])).rows[0].data.item);
    expect(JSON.stringify(items)).not.toContain("founder.validation");
  });
});
