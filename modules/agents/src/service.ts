/** Agents module services: team presentation, task board and hand-off decisions. */
import { AppError, notFound, recordAudit, type Principal } from "@aitherly/core";
import { isUuid, type Tx } from "@aitherly/db";
import { listAgents, startRun } from "@aitherly/infra";
import { ensureTeam } from "./agents";
import { getSpecialist, memberKey } from "./catalogue";

const a = <T>(tx: Tx, fn: () => Promise<T>) => tx.as("app_agents", fn);

export async function team(tx: Tx) {
  const t = await ensureTeam(tx);
  return a(tx, () => tx.many("SELECT * FROM agents.team_member WHERE team_id = $1 ORDER BY position", [t.id]));
}
export async function updateMember(tx: Tx, p: Principal, id: string, patch: { displayName?: string; focusNote?: string; enabled?: boolean }) {
  if (!isUuid(id)) throw notFound("Team member");
  const r = await a(tx, () => tx.maybe(
    "UPDATE agents.team_member SET display_name = coalesce($2, display_name), focus_note = coalesce($3, focus_note), enabled = coalesce($4, enabled) WHERE id = $1 RETURNING *",
    [id, patch.displayName ?? null, patch.focusNote ?? null, patch.enabled ?? null]));
  if (!r) throw notFound("Team member");
  await recordAudit(tx, { action: "agents.member_updated", actorKind: "user", actorId: p.userId, targetKind: "team_member", targetId: id, data: patch });
  return r;
}
export async function tasks(tx: Tx) {
  const t = await ensureTeam(tx);
  return a(tx, () => tx.many("SELECT * FROM agents.task WHERE team_id = $1 ORDER BY status = 'done', created_at DESC LIMIT 100", [t.id]));
}
export async function createTask(tx: Tx, title: string) {
  const t = await ensureTeam(tx);
  return a(tx, () => tx.one(`INSERT INTO agents.task(workspace_id, team_id, title, assignee_agent) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, 'You') RETURNING *`, [t.id, title]));
}
export async function setTaskStatus(tx: Tx, id: string, status: "todo" | "doing" | "done") {
  if (!isUuid(id)) throw notFound("Task");
  const r = await a(tx, () => tx.maybe("UPDATE agents.task SET status = $2, updated_at = now() WHERE id = $1 RETURNING id", [id, status]));
  if (!r) throw notFound("Task");
}
export async function handoffs(tx: Tx, threadId: string) {
  return a(tx, () => tx.many("SELECT * FROM agents.handoff_suggestion WHERE thread_id = $1 ORDER BY created_at", [threadId]));
}
/** Accept a hand-off: the suggested agent starts a new run in the same thread (one click, user-approved). */
export async function decideHandoff(tx: Tx, p: Principal, id: string, accept: boolean, idempotencyKey: string) {
  if (!isUuid(id)) throw notFound("Hand-off");
  const h = await a(tx, () => tx.maybe<{ id: string; status: string; thread_id: string; to_agent: string; proposed_input: any }>(
    "SELECT * FROM agents.handoff_suggestion WHERE id = $1 FOR UPDATE", [id]));
  if (!h) throw notFound("Hand-off");
  if (h.status !== "pending") throw new AppError("conflict", "This hand-off was already handled");
  if (!accept) {
    await a(tx, () => tx.query("UPDATE agents.handoff_suggestion SET status = 'dismissed' WHERE id = $1", [id]));
    return { runId: null };
  }
  const thread = await tx.as("app_runtime", () => tx.one<{ project_id: string | null }>("SELECT project_id FROM runtime.thread WHERE id = $1", [h.thread_id]));
  // Specialist hand-offs carry their context, task and expected deliverable, so nothing is asked twice.
  const pi = h.proposed_input ?? {};
  const input = h.to_agent === "agents.specialist"
    ? { specialistId: pi.specialistId, text: pi.text ?? "Continue", findings: pi.findings ?? [], handoff: pi.handoff ?? undefined }
    : { text: [pi.text ?? "Continue", pi.context ? `Context: ${pi.context}` : "", pi.deliverable ? `Expected: ${pi.deliverable}` : ""].filter(Boolean).join("\n\n").slice(0, 4000) };
  const r = await startRun(tx, { agentKey: h.to_agent, input, projectId: thread.project_id, threadId: h.thread_id, startedBy: p.userId, via: "api", idempotencyKey });
  await a(tx, () => tx.query("UPDATE agents.handoff_suggestion SET status = 'accepted', accepted_run_id = $2 WHERE id = $1", [id, r.runId]));
  await recordAudit(tx, { action: "agents.handoff_accepted", actorKind: "user", actorId: p.userId, targetKind: "handoff", targetId: id, data: { runId: r.runId, to: h.to_agent } });
  return { runId: r.runId };
}

/** Registry view for the UI: code-defined agents, never edited at runtime (ADR-017). */
export function registry() {
  return listAgents().map((x) => ({
    key: x.key, module: x.module, displayName: x.displayName, description: x.description, capabilities: x.capabilities,
    strategy: x.strategy, startableVia: x.startableVia, tools: x.tools, modelTier: x.modelTier, budget: x.budget,
    approvalPolicy: x.approvalPolicy, version: x.version,
  }));
}

/** Switch a catalogue specialist on or off for this workspace (stored as a team_member override; audited). */
export async function setSpecialistEnabled(tx: Tx, p: Principal, specialistId: string, enabled: boolean) {
  const s = getSpecialist(specialistId);
  if (!s) throw notFound("Specialist");
  const t = await ensureTeam(tx);
  await a(tx, () => tx.query(
    `INSERT INTO agents.team_member(workspace_id, team_id, agent_key, display_name, focus_note, enabled, position)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, 1000)
     ON CONFLICT (team_id, agent_key) DO UPDATE SET enabled = excluded.enabled`,
    [t.id, memberKey(s.id), s.name, s.capabilities.slice(0, 3).join(", ").slice(0, 200), enabled]));
  await recordAudit(tx, { action: "agents.specialist_toggled", actorKind: "user", actorId: p.userId, targetKind: "specialist", targetId: s.id, data: { enabled } });
  return { id: s.id, enabled };
}
