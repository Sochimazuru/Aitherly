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

const suggestHandoffTool: ToolDefinition<{ to: string; reason: string; text: string }> = {
  key: "agents.suggest_handoff", module: "agents", title: "Suggest a hand-off", description: "Proposes that another team agent continues in the same thread. The user decides.",
  argsSchema: z.object({ to: z.string().max(80), reason: z.string().max(300), text: z.string().max(4000) }),
  permissions: ["write_artifact"],
  async execute(a, ctx) {
    if (!ctx.run.threadId) return { skipped: true };
    return ctx.db("app_agents", async (tx) => {
      const enabled = await tx.maybe("SELECT 1 FROM agents.team_member m JOIN agents.team t ON t.id = m.team_id WHERE t.project_id IS NULL AND m.agent_key = $1 AND m.enabled", [a.to]);
      if (!enabled) return { skipped: true };
      return tx.one(`INSERT INTO agents.handoff_suggestion(workspace_id, thread_id, from_run_id, from_agent, to_agent, reason, proposed_input)
                     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6) RETURNING id`,
        [ctx.run.threadId, ctx.run.id, ctx.run.agentKey, a.to, a.reason, JSON.stringify({ text: a.text })]);
    });
  },
};

export const agentTools = [createTasksTool, suggestHandoffTool];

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
  tools: ["agents.suggest_handoff"], modelTier: "fast", budget: { maxCredits: 3, maxSteps: 6, maxChildren: 1, timeoutSec: 120 }, approvalPolicy: { requireFor: [] },
  prompt: "team_router/v1: pick exactly one enabled agent; mentions override.",
  async execute(ctx) {
    const members = await ctx.db("app_agents", async (tx) => { await ensureTeam(tx); return tx.many<{ agent_key: string; display_name: string }>(
      "SELECT m.agent_key, m.display_name FROM agents.team_member m JOIN agents.team t ON t.id = m.team_id WHERE t.project_id IS NULL AND m.enabled ORDER BY m.position"); });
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
  key: "agents.idea_sprint", version: 1, module: "agents", displayName: "Idea sprint",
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
  key: "agents.launch_pipeline", version: 1, module: "agents", displayName: "Launch pipeline",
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

export const agentAgents = [analystAgent, copywriterAgent, plannerAgent, routerAgent, sprintAgent, pipelineAgent, assistantAgent];
