import { route, json, requireIdem } from "@/lib/server/api";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";

export const POST = route({ action: "run.start", body: z.object({ sections: z.array(z.enum(["value_proposition", "positioning", "pricing", "offer", "business_model", "gtm", "launch", "operations"])).min(1).optional() }) }, async ({ principal, params, body, idempotencyKey }) => {
  const r = await startRunIdem(principal, { agentKey: "founder.strategy", input: body, projectId: params.projectId, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId }, 202);
});
