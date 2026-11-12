/** Read side of the runtime public interface (used by the API and by module UIs). */
import type { Tx } from "@aitherly/db";
import { isUuid } from "@aitherly/db";
import { notFound } from "@aitherly/core";
import type { RunRow } from "./engine";

export async function getRun(tx: Tx, id: string): Promise<RunRow> {
  if (!isUuid(id)) throw notFound("Run");
  const r = await tx.as("app_runtime", () => tx.maybe<RunRow>("SELECT * FROM runtime.run WHERE id = $1", [id]));
  if (!r) throw notFound("Run");
  return r;
}

export async function listRuns(tx: Tx, f: { projectId?: string; agentPrefix?: string; status?: string; limit?: number; topLevelOnly?: boolean } = {}) {
  return tx.as("app_runtime", () => tx.many<RunRow & { child_count: number }>(
    `SELECT r.*, (SELECT count(*)::int FROM runtime.run c WHERE c.parent_run_id = r.id) AS child_count
     FROM runtime.run r
     WHERE ($1::uuid IS NULL OR r.project_id = $1) AND ($2::text IS NULL OR r.agent_key LIKE $2 || '%')
       AND ($3::text IS NULL OR r.status = $3) AND (NOT $4 OR r.parent_run_id IS NULL)
     ORDER BY r.created_at DESC LIMIT $5`,
    [f.projectId ?? null, f.agentPrefix ?? null, f.status ?? null, f.topLevelOnly ?? true, f.limit ?? 50]));
}

export async function runChildren(tx: Tx, id: string) {
  return tx.as("app_runtime", () => tx.many<RunRow>("SELECT * FROM runtime.run WHERE parent_run_id = $1 ORDER BY created_at", [id]));
}

export async function runSteps(tx: Tx, id: string) {
  return tx.as("app_runtime", () => tx.many(
    "SELECT seq, name, kind, status, credits, tokens_in, tokens_out, provider, key_source, started_at, finished_at FROM runtime.run_step WHERE run_id = $1 ORDER BY seq", [id]));
}

export async function runToolCalls(tx: Tx, id: string) {
  return tx.as("app_runtime", () => tx.many(
    "SELECT id, step_seq, tool_key, args, result, status, approval_id, created_at, finished_at FROM runtime.tool_call WHERE run_id = $1 ORDER BY step_seq", [id]));
}

export async function listEvents(tx: Tx, runId: string, afterId = 0, limit = 500) {
  return tx.as("app_runtime", () => tx.many<{ id: number; type: string; data: any; at: string }>(
    "SELECT id, type, data, at FROM runtime.run_event WHERE run_id = $1 AND id > $2 ORDER BY id LIMIT $3", [runId, afterId, limit]));
}

export async function listApprovals(tx: Tx, status?: string) {
  return tx.as("app_runtime", () => tx.many(
    `SELECT a.*, r.agent_key, r.project_id, r.started_by, r.status AS run_status, u.display_name AS decided_by_name
     FROM runtime.approval a JOIN runtime.run r ON r.id = a.run_id LEFT JOIN core."user" u ON u.id = a.decided_by
     WHERE ($1::text IS NULL OR a.status = $1) ORDER BY a.created_at DESC LIMIT 100`, [status ?? null]));
}

export async function pendingApprovalCount(tx: Tx) {
  return tx.as("app_runtime", async () => (await tx.one<{ n: number }>("SELECT count(*)::int AS n FROM runtime.approval WHERE status = 'pending'")).n);
}

// ── Threads ────────────────────────────────────────────────────────────────────
export async function createThread(tx: Tx, t: { title: string; projectId?: string | null; kind?: "chat" | "team"; userId: string }) {
  return tx.as("app_runtime", () => tx.one<{ id: string }>(
    `INSERT INTO runtime.thread(workspace_id, project_id, title, kind, created_by)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4) RETURNING id`,
    [t.projectId ?? null, t.title, t.kind ?? "chat", t.userId]));
}

export async function listThreads(tx: Tx, projectId?: string | null) {
  return tx.as("app_runtime", () => tx.many(
    `SELECT t.*, (SELECT count(*)::int FROM runtime.message m WHERE m.thread_id = t.id) AS message_count,
            (SELECT r.status FROM runtime.run r WHERE r.thread_id = t.id ORDER BY r.created_at DESC LIMIT 1) AS last_status
     FROM runtime.thread t WHERE ($1::uuid IS NULL OR t.project_id = $1) ORDER BY t.updated_at DESC LIMIT 100`, [projectId ?? null]));
}

export async function getThread(tx: Tx, id: string) {
  if (!isUuid(id)) throw notFound("Thread");
  return tx.as("app_runtime", async () => {
    const thread = await tx.maybe("SELECT * FROM runtime.thread WHERE id = $1", [id]);
    if (!thread) throw notFound("Thread");
    const messages = await tx.many(
      `SELECT m.*, u.display_name AS author_name FROM runtime.message m LEFT JOIN core."user" u ON u.id = m.author_user_id
       WHERE m.thread_id = $1 ORDER BY m.created_at`, [id]);
    const runs = await tx.many<RunRow>("SELECT * FROM runtime.run WHERE thread_id = $1 ORDER BY created_at", [id]);
    return { thread, messages, runs };
  });
}

export async function addUserMessage(tx: Tx, threadId: string, userId: string, body: string, data: Record<string, unknown> = {}) {
  return tx.as("app_runtime", async () => {
    await tx.query("UPDATE runtime.thread SET updated_at = now() WHERE id = $1", [threadId]);
    return tx.one<{ id: string }>(
      `INSERT INTO runtime.message(workspace_id, thread_id, role, author_user_id, body, data)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, 'user', $2, $3, $4) RETURNING id`,
      [threadId, userId, body, JSON.stringify(data)]);
  });
}

export async function usageSummary(tx: Tx, days = 30) {
  return tx.as("app_runtime", () => tx.many<{ day: string; credits: number; runs: number }>(
    `SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
            coalesce((SELECT sum(credits_consumed) FROM runtime.run r WHERE r.parent_run_id IS NULL AND r.finished_at::date = d.day), 0)::int AS credits,
            coalesce((SELECT count(*) FROM runtime.run r WHERE r.parent_run_id IS NULL AND r.created_at::date = d.day), 0)::int AS runs
     FROM generate_series(current_date - ($1::int - 1), current_date, interval '1 day') AS d(day) ORDER BY d.day`, [days]));
}
