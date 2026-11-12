import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { createThread, listThreads, getThread, addUserMessage } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const PATCH = route({ action: "project.write", body: z.object({ status: z.enum(["todo", "doing", "done"]) }) }, async ({ principal, params, body }) => { await wsTx(principal, "app_agents", (tx) => agentsService.setTaskStatus(tx, params.id, body.status)); return { ok: true }; });
