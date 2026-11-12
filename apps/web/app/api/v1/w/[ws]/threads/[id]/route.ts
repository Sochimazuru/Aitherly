import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { createThread, listThreads, getThread, addUserMessage } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { startRunIdem } from "@/lib/server/runs";
export const GET = route({ action: "project.read" }, async ({ principal, params }) => {
  const t = await wsTx(principal, "app_runtime", (tx) => getThread(tx, params.id));
  const handoffs = await wsTx(principal, "app_agents", (tx) => agentsService.handoffs(tx, params.id));
  return { ...t, handoffs };
});
