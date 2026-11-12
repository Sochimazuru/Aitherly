import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { createThread, listThreads, getThread, addUserMessage } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const POST = route({ action: "run.start", body: z.object({ accept: z.boolean() }) }, async ({ principal, params, body, idempotencyKey }) =>
  wsTx(principal, "app_agents", (tx) => agentsService.decideHandoff(tx, principal, params.id, body.accept, requireIdem(idempotencyKey))));
