import "server-only";
import type { Principal } from "@aitherly/core";
import { listProjects, getBrief, billing } from "@aitherly/core";
import { listRuns, listApprovals, getAgent, usageSummary } from "@aitherly/infra";
import { founder } from "@aitherly/module-founder";
import { design } from "@aitherly/module-design";
import { growth } from "@aitherly/module-growth";
import { wsTx } from "./auth";

export const STAGES = ["Idea", "Validation", "Strategy", "Design", "Launch"] as const;

export async function ventureProgress(p: Principal, projectId: string) {
  const brief: any = await wsTx(p, "app_core", (tx) => getBrief(tx, projectId));
  const f = await wsTx(p, "app_founder", async (tx) => ({
    analyses: await founder.latestAnalyses(tx, projectId), numbers: await founder.latestNumbers(tx, projectId),
    plan: await founder.getPlan(tx, projectId), assumptions: await founder.listAssumptions(tx, projectId),
  }));
  const spaces = await wsTx(p, "app_design", (tx) => design.listSpaces(tx, projectId));
  const pages = await wsTx(p, "app_growth", (tx) => growth.listPages(tx, projectId));
  const briefFields = brief ? ["problem", "customer", "solution", "market", "business_model", "differentiation"].filter((k) => brief[k]?.trim()).length : 0;
  const steps = [
    { key: "brief", label: "Brief written", done: briefFields >= 4, href: "" },
    { key: "validation", label: "Validation run", done: !!f.analyses.market, href: "/validation" },
    { key: "numbers", label: "Numbers entered", done: !!f.numbers, href: "/numbers" },
    { key: "panel", label: "Buyer panel", done: !!f.analyses.panel_summary, href: "/panel" },
    { key: "strategy", label: "Strategy drafted", done: Object.keys(f.analyses).some((k) => k.startsWith("strategy.")), href: "/strategy" },
    { key: "plan", label: "Business plan", done: !!f.plan, href: "/plan" },
    { key: "design", label: "Screens designed", done: spaces.some((s: any) => s.screen_count > 0), href: "design" },
    { key: "launch", label: "Page published", done: pages.some((x: any) => x.status === "published"), href: "growth" },
  ];
  const stageIdx = steps[7].done ? 4 : steps[6].done ? 3 : steps[4].done || steps[5].done ? 2 : steps[1].done || steps[3].done ? 1 : 0;
  return {
    steps, stage: STAGES[stageIdx], stageIdx, briefFields, verdict: f.plan?.verdict ?? null,
    verified: f.assumptions.filter((a: any) => a.provenance === "verified").length, assumptions: f.assumptions.length,
    opportunity: f.analyses.opportunity?.content?.score ?? null, buyRate: f.analyses.panel_summary?.content?.buy_rate ?? null,
    subscribers: pages.reduce((s: number, x: any) => s + (x.subscribers ?? 0), 0), pages, spaces,
  };
}

export async function dashboardData(p: Principal) {
  const projects = await wsTx(p, "app_core", (tx) => listProjects(tx));
  const ventures = [];
  for (const pr of projects) ventures.push({ project: pr, progress: await ventureProgress(p, pr.id) });
  const runs = await wsTx(p, "app_runtime", (tx) => listRuns(tx, { limit: 12 }));
  const approvals = await wsTx(p, "app_runtime", (tx) => listApprovals(tx, "pending"));
  const label = (k: string) => getAgent(k)?.displayName ?? k;
  const waitingInput = runs.filter((r) => r.status === "waiting_input").map((r) => ({ ...r, label: label(r.agent_key) }));
  const bal = await wsTx(p, "app_billing", (tx) => billing.balance(tx));
  const plan = await wsTx(p, "app_billing", (tx) => billing.currentPlan(tx));
  const daily = await wsTx(p, "app_runtime", (tx) => usageSummary(tx, 14));
  const drafts = await wsTx(p, "app_growth", (tx) => growth.listDrafts(tx));
  return { ventures, runs: runs.map((r) => ({ ...r, label: label(r.agent_key) })), approvals: approvals.map((a: any) => ({ ...a, label: label(a.agent_key) })), waitingInput, bal, plan, daily, drafts };
}

export async function latestRun(p: Principal, projectId: string, agentKey: string) {
  const runs = await wsTx(p, "app_runtime", (tx) => listRuns(tx, { projectId, agentPrefix: agentKey, limit: 1 }));
  return runs.find((r) => r.agent_key === agentKey) ?? null;
}
export const isLive = (s?: string | null) => !!s && ["queued", "running", "waiting_input", "waiting_approval"].includes(s);
