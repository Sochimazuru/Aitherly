import "server-only";
import { withTx, pgCode, PG, type Tx } from "@aitherly/db";
import { startRun, type StartRunOptions } from "@aitherly/infra";
import type { Principal } from "@aitherly/core";

/**
 * T1 for API routes. Concurrent duplicates with the same Idempotency-Key collapse to one
 * run: the loser's transaction fails on the unique index and re-reads the winner's run.
 */
export async function startRunIdem(p: Principal, o: Omit<StartRunOptions, "startedBy">, extra?: (tx: Tx, runId: string) => Promise<void>) {
  try {
    return await withTx({ role: "app_runtime", workspaceId: p.workspaceId, userId: p.userId }, async (tx) => {
      const r = await startRun(tx, { ...o, startedBy: p.userId });
      if (!r.existing && extra) await extra(tx, r.runId);
      return r;
    });
  } catch (e) {
    if (pgCode(e) === PG.uniqueViolation && o.idempotencyKey) {
      const r = await withTx({ role: "app_runtime", workspaceId: p.workspaceId, userId: p.userId }, (tx) =>
        tx.maybe<{ id: string; thread_id: string | null }>("SELECT id, thread_id FROM runtime.run WHERE idempotency_key = $1", [o.idempotencyKey]));
      if (r) return { runId: r.id, threadId: r.thread_id, existing: true };
    }
    throw e;
  }
}
