/** Founder Intelligence repository and services (schema `founder`, role app_founder). */
import type { NumbersSpec, PlanSection } from "@aitherly/contracts";
import { AppError, getBrief, getProject, notFound, recordAudit, type Principal } from "@aitherly/core";
import { isUuid, type Tx } from "@aitherly/db";
import { analyse, sensitivity, toJson, NumbersError } from "./calculators/unit-economics";

export const ANALYSIS_KINDS = ["market", "segments", "risks", "opportunity", "panel_summary",
  "strategy.value_proposition", "strategy.positioning", "strategy.pricing", "strategy.offer", "strategy.business_model",
  "strategy.gtm", "strategy.launch", "strategy.operations", "board_synthesis", "research_sources", "competitor_research"] as const;

const f = <T>(tx: Tx, fn: () => Promise<T>) => tx.as("app_founder", fn);

export async function ventureContext(tx: Tx, projectId: string) {
  const project = await getProject(tx, projectId);
  const brief = (await getBrief(tx, projectId)) ?? {};
  const numbers = await latestNumbers(tx, projectId);
  const assumptions = await listAssumptions(tx, projectId);
  return {
    name: project.name, tagline: project.tagline, brief,
    price: numbers?.spec?.price ?? null, unit: numbers?.spec?.unit ?? null,
    assumptions: assumptions.map((a: any) => ({ category: a.category, statement: a.statement, provenance: a.provenance })),
  };
}

// ── Assumptions ────────────────────────────────────────────────────────────────
export async function listAssumptions(tx: Tx, projectId: string) {
  return f(tx, () => tx.many("SELECT * FROM founder.assumption WHERE project_id = $1 ORDER BY position, created_at", [projectId]));
}
export async function createAssumption(tx: Tx, p: Principal, projectId: string, a: { category: string; statement: string; provenance: string; evidence: string; confidence: number }) {
  await getProject(tx, projectId);
  const row = await f(tx, () => tx.one(
    `INSERT INTO founder.assumption(workspace_id, project_id, category, statement, provenance, evidence, confidence, position)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6,
       (SELECT coalesce(max(position), 0) + 1 FROM founder.assumption WHERE project_id = $1)) RETURNING *`,
    [projectId, a.category, a.statement, a.provenance, a.evidence, a.confidence]));
  await recordAudit(tx, { action: "assumption.created", actorKind: "user", actorId: p.userId, targetKind: "assumption", targetId: row.id });
  return row;
}
export async function updateAssumption(tx: Tx, p: Principal, id: string, a: { category: string; statement: string; provenance: string; evidence: string; confidence: number }) {
  if (!isUuid(id)) throw notFound("Assumption");
  if (a.provenance === "verified" && !a.evidence.trim()) throw new AppError("validation_failed", "Add the evidence before marking an assumption as verified");
  const row = await f(tx, () => tx.maybe(
    `UPDATE founder.assumption SET category = $2, statement = $3, provenance = $4, evidence = $5, confidence = $6, updated_at = now() WHERE id = $1 RETURNING *`,
    [id, a.category, a.statement, a.provenance, a.evidence, a.confidence]));
  if (!row) throw notFound("Assumption");
  await recordAudit(tx, { action: "assumption.updated", actorKind: "user", actorId: p.userId, targetKind: "assumption", targetId: id, data: { provenance: a.provenance } });
  return row;
}
export async function deleteAssumption(tx: Tx, p: Principal, id: string) {
  if (!isUuid(id)) throw notFound("Assumption");
  const r = await f(tx, () => tx.query("DELETE FROM founder.assumption WHERE id = $1", [id]));
  if (!r.rowCount) throw notFound("Assumption");
  await recordAudit(tx, { action: "assumption.deleted", actorKind: "user", actorId: p.userId, targetKind: "assumption", targetId: id });
}

// ── Numbers (deterministic, 0 credits) ─────────────────────────────────────────
export async function latestNumbers(tx: Tx, projectId: string) {
  return f(tx, () => tx.maybe("SELECT * FROM founder.numbers WHERE project_id = $1 ORDER BY version DESC LIMIT 1", [projectId]));
}
export function computeNumbers(spec: NumbersSpec) {
  try {
    const a = analyse(spec as any);
    return { analysis: toJson(a), sensitivity: sensitivity(spec as any).map(([name, s]) => ({ name, ...pickSens(toJson(s)) })) };
  } catch (e) {
    if (e instanceof NumbersError) throw new AppError("validation_failed", e.message);
    throw e;
  }
}
const pickSens = (s: any) => ({ margin_at_plan: s.margin_at_plan, breakeven_per_day: s.breakeven_per_day, year1_profit: s.year1_profit, payback_month: s.payback_month });

export async function saveNumbers(tx: Tx, p: Principal, projectId: string, spec: NumbersSpec) {
  await getProject(tx, projectId);
  const computed = computeNumbers(spec);
  const row = await f(tx, async () => {
    const { v } = await tx.one<{ v: number }>("SELECT coalesce(max(version), 0)::int + 1 AS v FROM founder.numbers WHERE project_id = $1", [projectId]);
    return tx.one(`INSERT INTO founder.numbers(workspace_id, project_id, version, spec, analysis, created_by)
                   VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5) RETURNING *`,
      [projectId, v, JSON.stringify(spec), JSON.stringify(computed), p.userId]);
  });
  await recordAudit(tx, { action: "numbers.saved", actorKind: "user", actorId: p.userId, targetKind: "project", targetId: projectId, data: { version: row.version } });
  return row;
}

// ── Reads for the UI ───────────────────────────────────────────────────────────
export async function latestAnalyses(tx: Tx, projectId: string) {
  const rows = await f(tx, () => tx.many(
    `SELECT DISTINCT ON (kind) id, kind, content, provenance, run_id, created_at FROM founder.analysis WHERE project_id = $1 ORDER BY kind, created_at DESC`, [projectId]));
  return Object.fromEntries(rows.map((r: any) => [r.kind, r]));
}
export async function competitors(tx: Tx, projectId: string) {
  return f(tx, () => tx.many(
    `SELECT * FROM founder.competitor WHERE project_id = $1 AND run_id IS NOT DISTINCT FROM
       (SELECT run_id FROM founder.competitor WHERE project_id = $1 ORDER BY created_at DESC LIMIT 1) ORDER BY threat DESC, name`, [projectId]));
}
export async function boardReviews(tx: Tx, projectId: string) {
  return f(tx, () => tx.many(
    `SELECT * FROM founder.board_review WHERE project_id = $1 AND run_id = (SELECT run_id FROM founder.board_review WHERE project_id = $1 ORDER BY created_at DESC LIMIT 1) ORDER BY lens_key`, [projectId]));
}
export async function latestPanel(tx: Tx, projectId: string) {
  return f(tx, async () => {
    const summary = await tx.maybe(`SELECT * FROM founder.analysis WHERE project_id = $1 AND kind = 'panel_summary' ORDER BY created_at DESC LIMIT 1`, [projectId]);
    if (!summary) return null;
    const answers = await tx.many(
      `SELECT a.*, p.code, p.name, p.age, p.segment, p.income, p.behaviour FROM founder.panel_answer a JOIN founder.persona_card p ON p.id = a.persona_id
       WHERE a.run_id = $1 ORDER BY p.code`, [summary.run_id]);
    const pricing = await tx.maybe("SELECT * FROM founder.pricing_study WHERE run_id = $1", [summary.run_id]);
    return { summary, answers, pricing };
  });
}
export async function latestPricing(tx: Tx, projectId: string) {
  return f(tx, () => tx.maybe("SELECT * FROM founder.pricing_study WHERE project_id = $1 ORDER BY created_at DESC LIMIT 1", [projectId]));
}

// ── Business plan versions ─────────────────────────────────────────────────────
export async function plans(tx: Tx, projectId: string) {
  return f(tx, () => tx.many(
    `SELECT p.id, p.version, p.verdict, p.source, p.note, p.created_at, p.run_id, u.display_name AS author
     FROM founder.plan p LEFT JOIN core."user" u ON u.id = p.created_by WHERE p.project_id = $1 ORDER BY p.version DESC`, [projectId]));
}
export async function getPlan(tx: Tx, projectId: string, version?: number) {
  return f(tx, () => version
    ? tx.maybe("SELECT * FROM founder.plan WHERE project_id = $1 AND version = $2", [projectId, version])
    : tx.maybe("SELECT * FROM founder.plan WHERE project_id = $1 ORDER BY version DESC LIMIT 1", [projectId]));
}
export async function insertPlan(tx: Tx, projectId: string, p: { verdict: string; checks: unknown; sections: PlanSection[]; source: "agent" | "edit" | "restore"; note?: string; runId?: string | null; userId: string | null }) {
  return f(tx, async () => {
    const { v } = await tx.one<{ v: number }>("SELECT coalesce(max(version), 0)::int + 1 AS v FROM founder.plan WHERE project_id = $1", [projectId]);
    return tx.one(`INSERT INTO founder.plan(workspace_id, project_id, version, verdict, checks, sections, source, note, run_id, created_by)
                   VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [projectId, v, p.verdict, JSON.stringify(p.checks), JSON.stringify(p.sections), p.source, p.note ?? "", p.runId ?? null, p.userId]);
  });
}
export async function editPlan(tx: Tx, pr: Principal, projectId: string, baseVersion: number, sections: PlanSection[], note: string) {
  const latest = await getPlan(tx, projectId);
  if (!latest) throw notFound("Business plan");
  if (latest.version !== baseVersion) throw new AppError("conflict", `The plan changed (now version ${latest.version}). Reload to continue.`);
  // Keep the computed verdict: edits change text, never the verdict.
  const keep = new Map((latest.sections as PlanSection[]).map((s) => [s.key, s]));
  const next = sections.map((s) => {
    const prev = keep.get(s.key);
    const changed = prev && prev.body !== s.body;
    return { ...s, provenance: s.key === "verdict" ? "calculated" : changed ? "assumption" : (prev?.provenance ?? s.provenance) } as PlanSection;
  });
  const row = await insertPlan(tx, projectId, { verdict: latest.verdict, checks: latest.checks, sections: next, source: "edit", note: note || "Edited sections", userId: pr.userId });
  await recordAudit(tx, { action: "plan.edited", actorKind: "user", actorId: pr.userId, targetKind: "project", targetId: projectId, data: { version: row.version } });
  return row;
}
export async function restorePlan(tx: Tx, pr: Principal, projectId: string, version: number) {
  const old = await getPlan(tx, projectId, version);
  if (!old) throw notFound("Plan version");
  const row = await insertPlan(tx, projectId, { verdict: old.verdict, checks: old.checks, sections: old.sections, source: "restore", note: `Restored version ${version}`, userId: pr.userId });
  await recordAudit(tx, { action: "plan.restored", actorKind: "user", actorId: pr.userId, targetKind: "project", targetId: projectId, data: { from: version, version: row.version } });
  return row;
}

export async function founderOverview(tx: Tx, projectId: string) {
  // Sequential on purpose: one pg client per transaction, and role switches must not interleave.
  const analyses = await latestAnalyses(tx, projectId);
  const comps = await competitors(tx, projectId);
  const board = await boardReviews(tx, projectId);
  const panel = await latestPanel(tx, projectId);
  const numbers = await latestNumbers(tx, projectId);
  const assumptions = await listAssumptions(tx, projectId);
  const planList = await plans(tx, projectId);
  return { analyses, competitors: comps, board, panel, numbers, assumptions, plans: planList };
}
