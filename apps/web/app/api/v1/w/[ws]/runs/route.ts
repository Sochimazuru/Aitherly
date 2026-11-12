import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getRun, listRuns, listEvents, cancelRun, provideInput, decideApproval, listApprovals, runChildren, runSteps, runToolCalls, getAgent } from "@aitherly/infra";
import { startRunIdem } from "@/lib/server/runs";
import { StartRunBody } from "@aitherly/contracts";
/** Generic run start. ADR-021: only agents with startableVia 'api' are accepted here. */
export const POST = route({ action: "run.start", body: StartRunBody }, async ({ principal, body, idempotencyKey }) => {
  const r = await startRunIdem(principal, { agentKey: body.agent, input: body.input, projectId: body.projectId ?? null, threadId: body.threadId ?? null, via: "api", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId, threadId: r.threadId }, 202);
});
export const GET = route({ action: "project.read" }, async ({ principal, req }) => {
  const u = req.nextUrl.searchParams;
  return wsTx(principal, "app_runtime", (tx) => listRuns(tx, { projectId: u.get("projectId") ?? undefined, agentPrefix: u.get("agent") ?? undefined, status: u.get("status") ?? undefined, limit: 100 }));
});
