import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
export const POST = route({ action: "run.start" }, async ({ principal, params, idempotencyKey }) => {
  const page = await wsTx(principal, "app_growth", (tx) => growth.getPage(tx, params.id));
  const r = await startRunIdem(principal, { agentKey: "growth.landing_writer", input: { pageId: page.id }, projectId: page.project_id, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId }, 202);
});
