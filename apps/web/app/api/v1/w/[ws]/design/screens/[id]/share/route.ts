import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
export const POST = route({ action: "run.start" }, async ({ principal, params, idempotencyKey }) => {
  const { screen } = await wsTx(principal, "app_design", (tx) => design.getScreen(tx, params.id));
  const slug = `preview-${screen.id.slice(0, 8)}`;
  const r = await startRunIdem(principal, { agentKey: "design.share_publisher", input: { screenId: screen.id, slug }, projectId: screen.project_id, via: "module", idempotencyKey: requireIdem(idempotencyKey) });
  return json({ runId: r.runId }, 202);
});
