import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { founder } from "@aitherly/module-founder";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
import { AppError, billing } from "@aitherly/core";

export const POST = route({ action: "run.start", body: z.object({ size: z.union([z.literal(10), z.literal(20), z.literal(50), z.literal(100)]), price: z.number().positive().max(1e6).optional(), pitch: z.string().trim().max(2000).optional() }) }, async ({ principal, params, body, idempotencyKey }) => {
  const plan = await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx));
  const max = plan.quotas.panel_size_max ?? 20;
  if (body.size > max) throw new AppError("plan_required", `Your ${plan.name} plan allows panels of up to ${max} simulated buyers.`);
  const r = await startRunIdem(principal, { agentKey: "founder.buyer_panel", input: body, projectId: params.projectId, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId }, 202);
});
