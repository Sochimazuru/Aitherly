import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { decideApproval } from "@aitherly/infra";
import { ApprovalDecisionBody } from "@aitherly/contracts";
/** T4': decide an approval. Only owners and admins hold approval.decide. */
export const POST = route({ action: "approval.decide", body: ApprovalDecisionBody }, async ({ principal, params, body }) =>
  wsTx(principal, "app_runtime", (tx) => decideApproval(tx, params.id, body.decision, principal.userId, body.note)));
