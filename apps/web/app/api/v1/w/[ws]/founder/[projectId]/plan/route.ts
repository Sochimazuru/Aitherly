import { route, json, requireIdem } from "@/lib/server/api";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";

export const POST = route({ action: "run.start", body: z.object({}) }, async ({ principal, params, body, idempotencyKey }) => {
  const r = await startRunIdem(principal, { agentKey: "founder.plan_compiler", input: body, projectId: params.projectId, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId }, 202);
});
