/** Outbox dispatcher: delivers domain events to registered handlers (in the worker). */
import { withTx } from "@aitherly/db";

export type OutboxHandler = (e: { id: number; workspaceId: string | null; topic: string; payload: any }) => Promise<void>;
const g = globalThis as unknown as { __aitherlyOutbox?: Map<string, OutboxHandler[]> };
g.__aitherlyOutbox ??= new Map();

export function onOutbox(topic: string, h: OutboxHandler) {
  const list = g.__aitherlyOutbox!.get(topic) ?? [];
  list.push(h);
  g.__aitherlyOutbox!.set(topic, list);
}

export async function dispatchOutbox(limit = 25): Promise<number> {
  const rows = await withTx({ role: "app_infra" }, (tx) => tx.many<{ id: number; workspace_id: string | null; topic: string; payload: any }>(
    `SELECT id, workspace_id, topic, payload FROM infra.outbox WHERE dispatched_at IS NULL AND attempts < 5
     ORDER BY id LIMIT $1`, [limit]));
  let n = 0;
  for (const r of rows) {
    const claimed = await withTx({ role: "app_infra" }, (tx) => tx.maybe(
      "UPDATE infra.outbox SET attempts = attempts + 1 WHERE id = $1 AND dispatched_at IS NULL RETURNING id", [r.id]));
    if (!claimed) continue;
    try {
      for (const h of g.__aitherlyOutbox!.get(r.topic) ?? []) await h({ id: r.id, workspaceId: r.workspace_id, topic: r.topic, payload: r.payload });
      await withTx({ role: "app_infra" }, (tx) => tx.query("UPDATE infra.outbox SET dispatched_at = now(), last_error = NULL WHERE id = $1", [r.id]));
      n++;
    } catch (e) {
      await withTx({ role: "app_infra" }, (tx) => tx.query("UPDATE infra.outbox SET last_error = $2 WHERE id = $1", [r.id, String((e as Error).message).slice(0, 500)]));
    }
  }
  return n;
}
