import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getRun, listRuns, listEvents, cancelRun, provideInput, decideApproval, listApprovals, runChildren, runSteps, runToolCalls, getAgent } from "@aitherly/infra";
import { startRunIdem } from "@/lib/server/runs";
import { ApprovalDecisionBody } from "@aitherly/contracts";
/** T4': decide an approval. Only owners and admins hold approval.decide. */
export const POST = route({ action: "approval.decide", body: ApprovalDecisionBody }, async ({ principal, params, body }) =>
  wsTx(principal, "app_runtime", (tx) => decideApproval(tx, params.id, body.decision, principal.userId, body.note)));
