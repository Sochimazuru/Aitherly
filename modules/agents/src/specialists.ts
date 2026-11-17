/**
 * Specialist runtime on the existing run engine (no second runtime):
 *  - agents.specialist: runs one catalogue specialist with its instructions, tier and credit estimate,
 *    reads the venture context, saves its deliverable on the venture, suggests a hand-off.
 *  - agents.workflow: runs a workflow preset stage by stage; steps inside a stage run in parallel as
 *    child runs (specialists, or existing agents that save into their own modules); a quality gate can
 *    trigger at most one revision; the report and tasks land in the thread and on the team board.
 * Credits are held up front from the plan, carved into child reservations, and settled on actual use.
 */
import { z } from "zod";
import type { AgentDefinition, ChildResult, RunContext, ToolDefinition } from "@aitherly/infra";
import { getProject, getBrief } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { design } from "@aitherly/module-design";
import { getSpecialist, specialistCredits, TIER_CREDIT, memberKey } from "./catalogue";
import { getPreset, planWorkflow, REVISION_ALLOWANCE, type PlannedStep } from "./catalogue/workflows";

const Finding = z.object({ id: z.string().max(80).optional(), from: z.string().max(120), summary: z.string().max(1500) });
export const SpecialistInput = z.object({
  specialistId: z.string().max(80).refine((id) => !!getSpecialist(id), "Unknown specialist"),
  text: z.string().trim().min(1).max(4000),
  findings: z.array(Finding).max(16).optional(),
  handoff: z.object({ from: z.string().max(120), reason: z.string().max(400), deliverable: z.string().max(400).optional() }).optional(),
  feedback: z.string().max(1500).optional(),
});
export type SpecialistOutput = { specialistId: string; name: string; summary: string; deliverables: { title: string; body: string }[]; evidence: string[]; assumptions: string[]; nextSteps: string[]; verdict: "pass" | "needs_work" | null; revise: string | null; handoff: { to: string; reason: string; task: string; deliverable: string } | null };

async function ventureContext(ctx: RunContext) {
  if (!ctx.run.projectId) return { venture: { name: "this workspace", tagline: "", brief: {} as Record<string, string> }, saved: {} as Record<string, unknown>, numbers: null };
  const pid = ctx.run.projectId;
  const p = await ctx.db("app_core", (tx) => getProject(tx, pid));
  const b: any = (await ctx.db("app_core", (tx) => getBrief(tx, pid))) ?? {};
  const { analyses, numbers } = await ctx.db("app_founder", async (tx) => ({ analyses: await founder.latestAnalyses(tx, pid), numbers: (await founder.latestNumbers(tx, pid))?.analysis?.analysis ?? null }));
  // Short summaries of saved work only (never whole documents): what earlier agents already concluded.
  const saved: Record<string, unknown> = {};
  for (const [kind, row] of Object.entries(analyses as Record<string, any>)) {
    const c = row.content ?? {};
    const text = typeof c === "string" ? c : c.summary ?? c.overview ?? c.title ?? null;
    if (text) saved[kind] = String(text).slice(0, 500);
  }
  return { venture: { name: p.name, tagline: p.tagline, brief: { problem: b.problem, customer: b.customer, solution: b.solution, market: b.market, business_model: b.business_model, differentiation: b.differentiation } }, saved, numbers };
}

// ── Tools ──────────────────────────────────────────────────────────────────────
export const prepareDesignSpaceTool: ToolDefinition<{ name: string; brief: string }> = {
  key: "agents.prepare_design_space", module: "agents", title: "Create a design space",
  description: "Creates a web design space for the venture so the Product Designer can draw screens in it.",
  argsSchema: z.object({ name: z.string().trim().min(2).max(80), brief: z.string().max(2000) }), permissions: ["write_artifact"],
  async execute(a, ctx) {
    if (!ctx.run.projectId) throw new Error("A venture is needed to create a design space");
    const principal = { userId: ctx.principal.userId!, workspaceId: ctx.run.workspaceId, role: ctx.principal.role };
    const space = await ctx.db("app_design", (tx) => design.createSpace(tx, principal as any, { projectId: ctx.run.projectId!, name: a.name, platform: "web", brief: a.brief }));
    return { spaceId: space.id };
  },
};

// ── One specialist ─────────────────────────────────────────────────────────────
export const specialistAgent: AgentDefinition<z.infer<typeof SpecialistInput>, SpecialistOutput> = {
  key: "agents.specialist", version: 1, module: "agents", displayName: "Specialist",
  description: "Runs one specialist from the catalogue with its own instructions and model tier, using your venture's saved context.",
  capabilities: ["Any catalogue specialist", "Structured deliverable", "Saved on the venture", "Hand-off suggestion"],
  strategy: "single", startableVia: "api", inputSchema: SpecialistInput as any,
  outputSchema: z.any(), tools: ["founder.save_analysis", "agents.suggest_handoff"], modelTier: "standard",
  budget: { maxCredits: 4, maxSteps: 6, timeoutSec: 180 }, approvalPolicy: { requireFor: ["publish", "external_message", "spend"] },
  estimateCredits: (i) => specialistCredits(getSpecialist(i.specialistId) ?? { tier: "standard" }),
  prompt: "specialist/v1: follow the specialist's instructions for this venture; structured deliverable; evidence vs assumptions; no invented facts.",
  async execute(ctx) {
    const s = getSpecialist(ctx.run.input.specialistId)!;
    const vc = await ventureContext(ctx);
    const r = await ctx.model({
      task: "agents.specialist_task", tier: s.tier, stream: !ctx.run.parentRunId, label: s.name,
      input: { specialist: { id: s.id, name: s.name, instructions: s.instructions, capabilities: s.capabilities, workflow: s.workflow }, text: ctx.run.input.text, ...vc, findings: ctx.run.input.findings ?? [], handoff: ctx.run.input.handoff ?? null, feedback: ctx.run.input.feedback ?? null },
    });
    const out: SpecialistOutput = { specialistId: s.id, name: s.name, ...r.data };
    if (ctx.run.projectId) {
      await ctx.tool("founder.save_analysis", { kind: `specialist.${s.id}`, content: { ...out, request: ctx.run.input.text.slice(0, 500) }, provenance: "ai_generated" });
    }
    await ctx.markUsable();
    if (out.handoff && ctx.run.threadId && !ctx.run.parentRunId) {
      await ctx.tool("agents.suggest_handoff", { to: memberKey(out.handoff.to), reason: out.handoff.reason, text: out.handoff.task, context: out.summary, deliverable: out.handoff.deliverable, fromName: s.name });
    }
    if (!ctx.run.parentRunId) await ctx.reply(r.text);
    return out;
  },
};

// ── Workflows ──────────────────────────────────────────────────────────────────
export const WorkflowInput = z.object({
  presetId: z.string().max(60).refine((id) => !!getPreset(id), "Unknown workflow"),
  request: z.string().trim().max(2000).optional(),
  disabled: z.array(z.string().max(100)).max(60).optional(),
  enabled: z.array(z.string().max(100)).max(60).optional(),
  added: z.array(z.object({ stageId: z.string().max(40), id: z.string().max(80) })).max(12).optional(),
});
type WorkflowIn = z.infer<typeof WorkflowInput>;
const planFor = (i: WorkflowIn, hasProject: boolean) => planWorkflow(i.presetId, { disabled: i.disabled, enabled: i.enabled, added: i.added, hasProject });

function summarise(r: ChildResult): string {
  const o: any = r.output ?? {};
  if (typeof o.summary === "string") return o.summary;
  if (typeof o.text === "string") return o.text;
  if (o.verdict && o.version) return `Business plan version ${o.version}, verdict ${o.verdict}.`;
  if (Array.isArray(o.screens)) return `${o.screens.length} screens drawn and reviewed${o.reviews ? `: ${o.reviews.map((x: any) => `${x.name} ${x.score}/100`).join(", ")}` : ""}.`;
  if (o.opportunityScore != null) return `${o.summary ?? "Validation saved"} (opportunity score ${o.opportunityScore}).`;
  return "Completed; results are saved in the relevant module.";
}

export const workflowAgent: AgentDefinition<WorkflowIn, { stages: number; completed: number; failed: number; revised: boolean }> = {
  key: "agents.workflow", version: 1, module: "agents", displayName: "Workflow",
  description: "Runs a workflow preset (for example First Customer Launch) with only the specialists you keep switched on, stage by stage, with a quality gate.",
  capabilities: ["Workflow presets", "Parallel specialists per stage", "Existing agents that save into their modules", "Quality gate with one revision", "Report and tasks"],
  strategy: "pipeline", startableVia: "api", inputSchema: WorkflowInput as any, outputSchema: z.any(),
  tools: ["agents.create_tasks", "agents.prepare_design_space"], modelTier: "fast",
  budget: { maxCredits: 160, maxSteps: 140, maxChildren: 24, timeoutSec: 3600 }, approvalPolicy: { requireFor: ["publish", "external_message", "spend"] },
  // Held up front: every active step's budget + synthesis + one revision. Unused credits are released.
  estimateCredits: (i) => planFor(i, true).credits.total,
  prompt: "workflow/v1: stages in order; steps in a stage in parallel; gate may revise once; report and tasks.",
  async execute(ctx) {
    const input = ctx.run.input;
    const plan = planFor(input, !!ctx.run.projectId);
    if (!plan.activeSteps) throw new Error("Every step is switched off. Switch at least one on.");
    const preset = getPreset(input.presetId)!;
    const request = input.request?.trim() || preset.summary;
    await ctx.item("workflow_plan", { name: plan.name, credits: plan.credits, stages: plan.stages.map((s) => ({ id: s.id, title: s.title, gate: s.gate, steps: s.steps.filter((x) => x.active).map((x) => ({ key: x.key, title: x.title, credits: x.credits })) })) });
    const vc = ctx.run.projectId ? await ventureContext(ctx) : null;
    const findings: z.infer<typeof Finding>[] = [];
    let completed = 0, failed = 0, revised = false;
    let plannerSteps: string[] = [];

    for (const stage of plan.stages) {
      const active = stage.steps.filter((x) => x.active);
      if (!active.length) continue;
      await ctx.item("workflow_stage", { stage: stage.id, title: stage.title, status: "running", steps: active.map((x) => x.title) });
      const launched: { step: PlannedStep; runId: string }[] = [];
      // Specialists: one batch per credit tier (each child holds exactly its own estimate).
      const specs = active.filter((x) => x.kind === "specialist");
      for (const credits of [...new Set(specs.map((x) => x.credits))]) {
        const group = specs.filter((x) => x.credits === credits);
        const ids = await ctx.startChildren("agents.specialist", group.map((st) => ({ specialistId: st.ref, text: `${request}\n\nYour task in the "${stage.title}" stage: ${st.task}`, findings: findings.slice(-10) })), { perChildCredits: credits });
        ids.forEach((id, n) => launched.push({ step: group[n], runId: id }));
      }
      // Existing agents: they save their real results in their own modules.
      for (const st of active.filter((x) => x.kind === "agent")) {
        let child: unknown = {};
        if (st.ref === "founder.strategy") child = { sections: ["value_proposition", "pricing", "offer"] };
        else if (st.ref === "growth.outreach_writer") child = { audience: String(vc?.venture.brief.customer || "early adopters").split(/[.;,\n]/)[0].slice(0, 190) || "early adopters", channel: "email", count: 3 };
        else if (st.ref === "agents.analyst") child = { text: `${request}. ${st.task}`.slice(0, 3900) };
        else if (st.ref === "design.screen_generator") {
          const { spaceId } = await ctx.tool("agents.prepare_design_space", { name: `${plan.name} screens`, brief: `${request}\n\n${findings.map((f) => `${f.from}: ${f.summary}`).join("\n").slice(0, 1600)}` });
          child = { spaceId, prompt: "landing page and sign up", count: 2 };
        }
        const [id] = await ctx.startChildren(st.ref, [child], { perChildCredits: st.credits });
        launched.push({ step: st, runId: id });
      }
      const results = await ctx.awaitChildren(launched.map((x) => x.runId));
      for (const [n, r] of results.entries()) {
        const st = launched[n].step;
        if (r.status === "succeeded") {
          completed++;
          const summary = summarise(r).slice(0, 1400);
          findings.push({ id: st.kind === "specialist" ? st.ref : undefined, from: st.title, summary });
          if (st.ref === "project_planner" && Array.isArray(r.output?.nextSteps)) plannerSteps = r.output.nextSteps;
          await ctx.item("workflow_step", { stage: stage.id, key: st.key, title: st.title, status: "succeeded", runId: launched[n].runId, summary: summary.slice(0, 400) });
        } else {
          failed++;
          await ctx.item("workflow_step", { stage: stage.id, key: st.key, title: st.title, status: r.status, runId: launched[n].runId, error: r.error?.message ?? r.status });
        }
      }
      // Quality gate: a NEEDS WORK verdict may revise one specialist deliverable, once per workflow.
      if (stage.gate && !revised) {
        const gate = results.find((r, n) => launched[n].step.ref === "launch_reality_checker" && r.status === "succeeded");
        const verdict = gate?.output?.verdict;
        // Only a specialist whose step fits the revision allowance held in the estimate can be revised.
        const target = gate?.output?.revise && getSpecialist(gate.output.revise) && specialistCredits(getSpecialist(gate.output.revise)!) <= REVISION_ALLOWANCE ? gate.output.revise : null;
        if (verdict === "needs_work" && target) {
          revised = true;
          await ctx.item("workflow_stage", { stage: stage.id, title: `Revision: ${getSpecialist(target)!.name}`, status: "revising" });
          const [id] = await ctx.startChildren("agents.specialist", [{ specialistId: target, text: request, findings: findings.slice(-10), feedback: String(gate!.output.summary).slice(0, 1400) }], { perChildCredits: specialistCredits(getSpecialist(target)!) });
          const [rr] = await ctx.awaitChildren([id]);
          if (rr.status === "succeeded") findings.push({ id: target, from: `${getSpecialist(target)!.name} (revised)`, summary: summarise(rr).slice(0, 1400) });
          await ctx.item("workflow_step", { stage: stage.id, key: `revise:${target}`, title: `${getSpecialist(target)!.name} (revised)`, status: rr.status, runId: id });
        }
        await ctx.item("workflow_stage", { stage: stage.id, title: stage.title, status: "done", verdict: verdict ?? null });
      } else {
        await ctx.item("workflow_stage", { stage: stage.id, title: stage.title, status: "done" });
      }
      await ctx.markUsable();
    }

    if (plannerSteps.length) await ctx.tool("agents.create_tasks", { tasks: plannerSteps.slice(0, 10).map((t) => t.slice(0, 200)), assignee: "You" });
    const report = await ctx.model({ task: "agents.workflow_report", tier: "fast", input: { name: plan.name, request, findings, completed, failed, revised }, label: "Workflow report" });
    await ctx.reply(report.text);
    return { stages: plan.stages.filter((s) => s.steps.some((x) => x.active)).length, completed, failed, revised };
  },
};

export const specialistAgents = [specialistAgent, workflowAgent];
export const specialistTools = [prepareDesignSpaceTool];
export { TIER_CREDIT };
