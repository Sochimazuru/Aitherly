import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getRun, listRuns, listEvents, cancelRun, provideInput, decideApproval, listApprovals, runChildren, runSteps, runToolCalls, getAgent } from "@aitherly/infra";
import { startRunIdem } from "@/lib/server/runs";
export const POST = route({ action: "run.cancel" }, async ({ principal, params }) => wsTx(principal, "app_runtime", (tx) => cancelRun(tx, params.id, principal.userId)));
