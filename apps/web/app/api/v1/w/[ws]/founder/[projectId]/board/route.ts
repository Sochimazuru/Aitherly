import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { founder } from "@aitherly/module-founder";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
import { AppError, billing } from "@aitherly/core";

export const POST = route({ action: "run.start", body: z.object({ lenses: z.array(z.enum(["economics", "contrarian", "craft", "risk", "customer"])).min(2).max(5).optional() }) }, async ({ principal, params, body, idempotencyKey }) => {
  const r = await startRunIdem(principal, { agentKey: "founder.board", input: body, projectId: params.projectId, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId }, 202);
});
