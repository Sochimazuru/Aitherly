/**
 * Agents module: product agents for the workspace team (router, hand-off) plus generic
 * orchestration demos (single, fan-out, pipeline) on the Infrastructure run engine.
 * Team presentation lives in schema `agents`; execution lives in `runtime`.
 */
import { z } from "zod";
import type { AgentDefinition, RunContext, ToolDefinition } from "@aitherly/infra";
import { getProject, getBrief } from "@aitherly/core";
import { founder } from "@aitherly/module-founder";
import { SPECIALISTS, type SpecialistKey } from "./mock";
import { getAgent } from "@aitherly/infra";
import { enabledByDefault, fromMemberKey, getSpecialist, memberKey, specialistCredits, SPECIALIST_CATALOGUE } from "./catalogue";
import { recommendSpecialists } from "./catalogue/router";
import { getPreset } from "./catalogue/workflows";
import { specialistAgents, specialistTools } from "./specialists";

/** Catalogue specialists performed by the three original team agents (routing keeps using those). */
const TEAM_EQUIVALENT: Record<string, SpecialistKey> = { financial_analyst: "agents.analyst", copywriting_specialist: "agents.copywriter", project_planner: "agents.planner" };

const TextInput = z.object({ text: z.string().trim().min(1).max(4000), mention: z.string().max(80).optional() });

async function venture(ctx: RunContext) {
  if (!ctx.run.projectId) return { name: "this workspace", tagline: "", brief: {} as Record<string, string> };
  const p = await ctx.db("app_core", (tx) => getProject(tx, ctx.run.projectId!));
  const b: any = (await ctx.db("app_core", (tx) => getBrief(tx, ctx.run.projectId!))) ?? {};
  return { name: p.name, tagline: p.tagline, brief: b };
}

// ── Tools ──────────────────────────────────────────────────────────────────────
const createTasksTool: ToolDefinition<{ tasks: string[]; assignee?: string }> = {
  key: "agents.create_tasks", module: "agents", title: "Add tasks to the team board", description: "Creates tasks on the workspace team board.",
  argsSchema: z.object({ tasks: z.array(z.string().min(2).max(200)).min(1).max(10), assignee: z.string().max(80).optional() }),
  permissions: ["write_artifact"],
  async execute(a, ctx) {
    return ctx.db("app_agents", async (tx) => {
      const team = await ensureTeam(tx);
      for (const t of a.tasks) {
        await tx.query(`INSERT INTO agents.task(workspace_id, team_id, title, assignee_agent, created_by_run_id)
                        VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4)`, [team.id, t, a.assignee ?? null, ctx.run.id]);
      }
      return { created: a.tasks.length };
    });
  },
};

/**
 * Hand-off: proposes that another team agent or catalogue specialist continues in the same thread. It
 * carries the context (previous findings), the task and the expected deliverable plus the credit
 * estimate, so the user never repeats themselves. The user still decides (accept or dismiss).
 */
const suggestHandoffTool: ToolDefinition<{ to: string; reason: string; text: string; context?: string; deliverable?: string; fromName?: string }> = {
  key: "agents.suggest_handoff", module: "agents", title: "Suggest a hand-off", description: "Proposes that another team agent or specialist continues in the same thread. The user decides.",
  argsSchema: z.object({ to: z.string().max(100), reason: z.string().max(400), text: z.string().max(4000), context: z.string().max(1500).optional(), deliverable: z.string().max(400).optional(), fromName: z.string().max(120).optional() }),
  permissions: ["write_artifact"],
  async execute(a, ctx) {
    if (!ctx.run.threadId) return { skipped: true };
    const specId = fromMemberKey(a.to);
    const spec = specId ? getSpecialist(specId) : null;
    if (specId && !spec) return { skipped: true };
    return ctx.db("app_agents", async (tx) => {
      const row = await tx.maybe<{ enabled: boolean }>("SELECT m.enabled FROM agents.team_member m JOIN agents.team t ON t.id = m.team_id WHERE t.project_id IS NULL AND m.agent_key = $1", [a.to]);
      const enabled = row ? row.enabled : !!spec && enabledByDefault(spec);
      if (!enabled) return { skipped: true };
      const from = a.fromName ?? ctx.run.agentKey;
      const proposed = spec
        ? { text: a.text, specialistId: spec.id, findings: a.context ? [{ from, summary: a.context }] : [], handoff: { from, reason: a.reason, deliverable: a.deliverable }, estimatedCredits: specialistCredits(spec), targetName: spec.name }
        : { text: a.text, context: a.context ?? null, deliverable: a.deliverable ?? null, estimatedCredits: getAgent(a.to)?.budget.maxCredits ?? null };
      return tx.one(`INSERT INTO agents.handoff_suggestion(workspace_id, thread_id, from_run_id, from_agent, to_agent, reason, proposed_input)
                     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6) RETURNING id`,
        [ctx.run.threadId, ctx.run.id, ctx.run.agentKey, spec ? "agents.specialist" : a.to, a.reason, JSON.stringify(proposed)]);
    });
  },
};

export const agentTools = [createTasksTool, suggestHandoffTool, ...specialistTools];

/** Specialists switched on for this workspace: catalogue defaults overridden by team_member rows. */
export async function enabledSpecialists(tx: import("@aitherly/db").Tx): Promise<Set<string>> {
  const rows = await tx.as("app_agents", () => tx.many<{ agent_key: string; enabled: boolean }>("SELECT m.agent_key, m.enabled FROM agents.team_member m JOIN agents.team t ON t.id = m.team_id WHERE t.project_id IS NULL AND m.agent_key LIKE 'specialist:%'"));
  const over = new Map(rows.map((r) => [fromMemberKey(r.agent_key)!, r.enabled]));
  return new Set(SPECIALIST_CATALOGUE.filter((s) => over.get(s.id) ?? enabledByDefault(s)).map((s) => s.id));
}

// ── Team presentation (schema agents) ──────────────────────────────────────────
export const DEFAULT_TEAM: { key: SpecialistKey; name: string; focus: string }[] = [
  { key: "agents.analyst", name: "Analyst", focus: "Numbers, margins and what to measure" },
  { key: "agents.copywriter", name: "Copywriter", focus: "Headlines, emails and announcements" },
  { key: "agents.planner", name: "Planner", focus: "Turning goals into this week's tasks" },
];

export async function ensureTeam(tx: import("@aitherly/db").Tx) {
  return tx.as("app_agents", async () => {
    const found = await tx.maybe<{ id: string }>("SELECT id FROM agents.team WHERE project_id IS NULL");
    if (found) return found;
    {
      const team = await tx.one<{ id: string }>(`INSERT INTO agents.team(workspace_id, name) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, 'Workspace team') RETURNING id`);
      let i = 0;
      for (const m of DEFAULT_TEAM) {
        await tx.query(`INSERT INTO agents.team_member(workspace_id, team_id, agent_key, display_name, focus_note, position)
                        VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5)`, [team.id, m.key, m.name, m.focus, i++]);
      }
      return team;
    }
  });
}

// ── Specialists (single) ───────────────────────────────────────────────────────
const SpecialistOut = z.object({ text: z.string(), handoff: z.object({ to: z.string(), reason: z.string() }).optional() });
function specialist(key: SpecialistKey, description: string, capabilities: string[], extra?: (ctx: RunContext, data: any) => Promise<void>): AgentDefinition<z.infer<typeof TextInput>, z.infer<typeof SpecialistOut>> {
  return {
    key, version: 1, module: "agents", displayName: SPECIALISTS[key].name, description, capabilities,
    strategy: "single", startableVia: "api", inputSchema: TextInput, outputSchema: SpecialistOut,
    tools: ["agents.create_tasks", "agents.suggest_handoff"], modelTier: "standard",
    budget: { maxCredits: 2, maxSteps: 6, timeoutSec: 90 }, approvalPolicy: { requireFor: ["publish", "external_message", "spend"] },
    prompt: `${key}/v1: answer as a ${SPECIALISTS[key].name.toLowerCase()} for this venture; be specific; suggest one hand-off.`,
    async execute(ctx) {
      const v = await venture(ctx);
      let numbers: any = null;
      if (key === "agents.analyst" && ctx.run.projectId) {
        numbers = (await ctx.db("app_founder", (tx) => founder.latestNumbers(tx, ctx.run.projectId!)))?.analysis?.analysis ?? null;
      }
      const r = await ctx.model({ task: key, input: { text: ctx.run.input.text, venture: v, numbers }, stream: true, label: SPECIALISTS[key].name });
      if (extra) await extra(ctx, r.data);
      await ctx.markUsable();
      if (r.data.handoff && ctx.run.threadId) await ctx.tool("agents.suggest_handoff", { to: r.data.handoff.to, reason: r.data.handoff.reason, text: ctx.run.input.text });
      if (!ctx.run.parentRunId) await ctx.reply(r.text);
      return { text: r.text, handoff: r.data.handoff };
    },
  };
}

export const analystAgent = specialist("agents.analyst", "Reads your saved numbers and explains margins, break-even and the lever to test first.", ["Unit economics", "Break-even", "What to measure"]);
export const copywriterAgent = specialist("agents.copywriter", "Writes headline and message options in plain words from your brief.", ["Headlines", "Emails", "Announcements"]);
export const plannerAgent = specialist("agents.planner", "Turns a goal into a short task list and adds it to the team board.", ["Task lists", "Weekly plan", "Team board"],
  async (ctx, data) => { await ctx.tool("agents.create_tasks", { tasks: data.tasks, assignee: "You" }); });

// ── Router (team channel) ──────────────────────────────────────────────────────
export const routerAgent: AgentDefinition<z.infer<typeof TextInput>, { routedTo: string; text: string }> = {
  key: "agents.team_router", version: 1, module: "agents", displayName: "Team channel",
  description: "Reads your message and hands it to the right enabled team member. Mention an agent to choose yourself.",
  capabilities: ["Routing", "Mentions", "Hand-off suggestions"], strategy: "router", startableVia: "api",
  inputSchema: TextInput, outputSchema: z.object({ routedTo: z.string(), text: z.string() }),
  tools: ["agents.suggest_handoff"], modelTier: "fast", budget: { maxCredits: 5, maxSteps: 6, maxChildren: 1, timeoutSec: 180 }, approvalPolicy: { requireFor: [] },
  prompt: "team_router/v2: smallest useful set; catalogue specialists when no team agent covers it; mentions override; explain the choice.",
  async execute(ctx) {
    const members = await ctx.db("app_agents", async (tx) => { await ensureTeam(tx); return tx.many<{ agent_key: string; display_name: string }>(
      "SELECT m.agent_key, m.display_name FROM agents.team_member m JOIN agents.team t ON t.id = m.team_id WHERE t.project_id IS NULL AND m.enabled AND m.agent_key NOT LIKE 'specialist:%' ORDER BY m.position"); });
    // A catalogue specialist answers when it is the best match and no team agent covers that role.
    const mention = ctx.run.input.mention ?? null;
    const mentioned = mention ? fromMemberKey(mention) : null;
    const enabledSpecs = await ctx.db("app_agents", (tx) => enabledSpecialists(tx));
    const rec = recommendSpecialists(ctx.run.input.text, { enabled: enabledSpecs, max: 2 });
    const specId = mentioned && getSpecialist(mentioned) ? mentioned : !mention && rec.ids[0] && !TEAM_EQUIVALENT[rec.ids[0]] ? rec.ids[0] : null;
    if (specId) {
      const spec = getSpecialist(specId)!;
      await ctx.log(`Routing to ${spec.name}. ${mentioned ? "You mentioned this specialist directly." : rec.why}${rec.names.length > 1 ? ` ${rec.names[1]} could also help.` : ""}`);
      const [child] = await ctx.startChildren("agents.specialist", [{ specialistId: specId, text: ctx.run.input.text }], { perChildCredits: specialistCredits(spec) });
      const [res] = await ctx.awaitChildren([child]);
      if (res.status !== "succeeded") throw new Error(`${spec.name} could not finish: ${res.error?.message ?? res.status}`);
      await ctx.markUsable();
      const preset = rec.preset && !mentioned ? getPreset(rec.preset) : null;
      await ctx.reply(`${spec.name}: ${res.output.summary}${preset ? `\n\nFor the whole job, the ${preset.name} workflow runs a small team in stages. Open Agents → Workflows to see the plan and its cost.` : ""}`);
      if (ctx.run.threadId && res.output.handoff) {
        await ctx.tool("agents.suggest_handoff", { to: memberKey(res.output.handoff.to), reason: res.output.handoff.reason, text: res.output.handoff.task, context: res.output.summary, deliverable: res.output.handoff.deliverable, fromName: spec.name });
      }
      return { routedTo: memberKey(specId), text: res.output.summary };
    }
    if (!members.length) throw new Error("Every team member is disabled. Enable one in Team settings.");
    const enabled = members.map((m) => m.agent_key) as SpecialistKey[];
    const route = await ctx.model({ task: "agents.route", input: { text: ctx.run.input.text, enabled, mention: ctx.run.input.mention ?? null }, label: "Route message" });
    const chosen = route.data.agent as SpecialistKey;
    const label = members.find((m) => m.agent_key === chosen)?.display_name ?? SPECIALISTS[chosen].name;
    await ctx.log(`${route.text.replace(SPECIALISTS[chosen].name, label)}`);
    const [child] = await ctx.startChildren(chosen, [{ text: ctx.run.input.text }], { perChildCredits: 2 });
    const [res] = await ctx.awaitChildren([child]);
    if (res.status !== "succeeded") throw new Error(`${label} could not finish: ${res.error?.message ?? res.status}`);
    await ctx.markUsable();
    await ctx.reply(`${label}: ${res.output.text}`);
    if (ctx.run.threadId && res.output.handoff) {
      await ctx.tool("agents.suggest_handoff", { to: res.output.handoff.to, reason: res.output.handoff.reason, text: ctx.run.input.text });
    }
    return { routedTo: chosen, text: res.output.text };
  },
};

// ── Fan-out ────────────────────────────────────────────────────────────────────
export const sprintAgent: AgentDefinition<z.infer<typeof TextInput>, { text: string }> = {
  key: "agents.idea_sprint", version: 1, module: "agents", displayName: "Idea Sprint",
  description: "Asks every specialist the same question in parallel, then combines their answers.",
  capabilities: ["Parallel specialists", "Synthesis"], strategy: "fanout", startableVia: "api",
  inputSchema: TextInput, outputSchema: z.object({ text: z.string() }),
  tools: [], modelTier: "fast", budget: { maxCredits: 7, maxSteps: 6, maxChildren: 3, timeoutSec: 180 }, approvalPolicy: { requireFor: [] },
  prompt: "idea_sprint/v1: fan out to all specialists; synthesise agreements.",
  async execute(ctx) {
    const keys = Object.keys(SPECIALISTS) as SpecialistKey[];
    const ids = await ctx.startChildren(keys[0], [{ text: ctx.run.input.text }], { perChildCredits: 2 })
      .then(async (a) => [...a, ...(await ctx.startChildren(keys[1], [{ text: ctx.run.input.text }], { perChildCredits: 2 })), ...(await ctx.startChildren(keys[2], [{ text: ctx.run.input.text }], { perChildCredits: 2 }))]);
    const results = await ctx.awaitChildren(ids);
    const parts = results.filter((r) => r.status === "succeeded").map((r, i) => ({ agent: SPECIALISTS[keys[i]].name, text: r.output.text as string }));
    if (!parts.length) throw new Error("No specialist finished");
    await ctx.markUsable();
    const s = await ctx.model({ task: "agents.synthesis", input: { parts }, stream: true, label: "Synthesis" });
    await ctx.reply(s.text);
    return { text: s.text };
  },
};

// ── Pipeline ───────────────────────────────────────────────────────────────────
export const pipelineAgent: AgentDefinition<z.infer<typeof TextInput>, { text: string }> = {
  key: "agents.launch_pipeline", version: 1, module: "agents", displayName: "Launch Pipeline",
  description: "Runs a fixed sequence: plan the week, draft the announcement, then check the numbers.",
  capabilities: ["Plan", "Draft", "Check", "Fixed order"], strategy: "pipeline", startableVia: "api",
  inputSchema: TextInput, outputSchema: z.object({ text: z.string() }),
  tools: ["agents.create_tasks"], modelTier: "standard", budget: { maxCredits: 6, maxSteps: 10, timeoutSec: 180 }, approvalPolicy: { requireFor: [] },
  prompt: "launch_pipeline/v1: plan → copy → numbers check.",
  async execute(ctx) {
    const v = await venture(ctx);
    const plan = await ctx.model({ task: "agents.planner", input: { text: ctx.run.input.text, venture: v }, stream: true, label: "1. Plan" });
    await ctx.tool("agents.create_tasks", { tasks: plan.data.tasks, assignee: "Planner" });
    await ctx.markUsable();
    const copy = await ctx.model({ task: "agents.copywriter", input: { text: `announcement for: ${ctx.run.input.text}`, venture: v }, stream: true, label: "2. Draft announcement" });
    const numbers = ctx.run.projectId ? (await ctx.db("app_founder", (tx) => founder.latestNumbers(tx, ctx.run.projectId!)))?.analysis?.analysis ?? null : null;
    const check = await ctx.model({ task: "agents.analyst", input: { text: "launch readiness", venture: v, numbers }, label: "3. Check the numbers" });
    const text = `${plan.text}\n\n${copy.text}\n\n${check.text}`;
    await ctx.reply(text);
    return { text };
  },
};

// ── Single agent with a clarifying question (waiting_input) ────────────────────
export const assistantAgent: AgentDefinition<z.infer<typeof TextInput>, { text: string }> = {
  key: "agents.assistant", version: 1, module: "agents", displayName: "Assistant",
  description: "A general helper. If your request is too short to act on, it asks one clarifying question first.",
  capabilities: ["Clarifying questions", "General help"], strategy: "single", startableVia: "api",
  inputSchema: TextInput, outputSchema: z.object({ text: z.string() }),
  tools: ["agents.create_tasks"], modelTier: "standard", budget: { maxCredits: 2, maxSteps: 6, timeoutSec: 600 }, approvalPolicy: { requireFor: [] },
  prompt: "assistant/v1: ask one clarifying question when the goal is unclear.",
  async execute(ctx) {
    let text = ctx.run.input.text;
    if (text.split(/\s+/).length < 4) {
      const answer = await ctx.askUser(`What outcome do you want from "${text}"? One sentence is enough.`);
      text = `${text}: ${answer}`;
    }
    const r = await ctx.model({ task: "agents.planner", input: { text, venture: await venture(ctx) }, stream: true, label: "Answer" });
    await ctx.markUsable();
    await ctx.reply(r.text);
    return { text: r.text };
  },
};

export const agentAgents = [analystAgent, copywriterAgent, plannerAgent, routerAgent, sprintAgent, pipelineAgent, assistantAgent, ...specialistAgents];
