import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
import { billing } from "@aitherly/core";
/** First publish reserves the published_pages quota in T1 and waits for approval. */
export const POST = route({ action: "growth.write" }, async ({ principal, params, idempotencyKey }) => {
  const page = await wsTx(principal, "app_growth", (tx) => growth.getPage(tx, params.id));
  const plan = await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx));
  const r = await startRunIdem(principal, { agentKey: "growth.page_publisher", input: { pageId: page.id }, projectId: page.project_id, via: "module", idempotencyKey: requireIdem(idempotencyKey) },
    async (tx, runId) => { if (page.status !== "published") await billing.quotaReserve(tx, "published_pages", 1, plan.quotas.published_pages ?? 1, runId); });
  return json({ runId: r.runId }, 202);
});
