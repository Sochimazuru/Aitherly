import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { getRun, listRuns, listEvents, cancelRun, provideInput, decideApproval, listApprovals, runChildren, runSteps, runToolCalls, getAgent } from "@aitherly/infra";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const POST = route({ action: "run.start", body: z.object({ message: z.string().trim().min(1).max(4000) }) }, async ({ principal, params, body }) => {
  await wsTx(principal, "app_runtime", (tx) => provideInput(tx, params.id, body.message, principal.userId)); return { ok: true };
});
