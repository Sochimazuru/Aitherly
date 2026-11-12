import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getRun, listRuns, listEvents, cancelRun, provideInput, decideApproval, listApprovals, runChildren, runSteps, runToolCalls, getAgent } from "@aitherly/infra";
import { startRunIdem } from "@/lib/server/runs";
import { AppError } from "@aitherly/core";
export const POST = route({ action: "run.start" }, async ({ principal, params, idempotencyKey }) => {
  const run = await wsTx(principal, "app_runtime", (tx) => getRun(tx, params.id));
  if (!["failed", "cancelled"].includes(run.status)) throw new AppError("conflict", "Only failed or stopped runs can be retried");
  if (run.parent_run_id) throw new AppError("conflict", "Retry the parent run instead");
  const agent = getAgent(run.agent_key);
  const r = await startRunIdem(principal, { agentKey: run.agent_key, input: run.input, projectId: run.project_id, threadId: run.thread_id, via: agent?.startableVia === "api" ? "api" : "module", idempotencyKey: requireIdem(idempotencyKey), retryOf: run.id });
  return json({ runId: r.runId }, 202);
});
