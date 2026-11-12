import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getRun, listRuns, listEvents, cancelRun, provideInput, decideApproval, listApprovals, runChildren, runSteps, runToolCalls, getAgent } from "@aitherly/infra";
import { startRunIdem } from "@/lib/server/runs";
export const GET = route({ action: "project.read" }, async ({ principal, req }) => wsTx(principal, "app_runtime", (tx) => listApprovals(tx, req.nextUrl.searchParams.get("status") ?? undefined)));
