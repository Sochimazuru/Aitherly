import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { createThread, listThreads, getThread, addUserMessage } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const PATCH = route({ action: "workspace.update", body: z.object({ displayName: z.string().trim().min(1).max(40).optional(), focusNote: z.string().trim().max(160).optional(), enabled: z.boolean().optional() }) },
  async ({ principal, params, body }) => wsTx(principal, "app_agents", (tx) => agentsService.updateMember(tx, principal, params.id, body)));
