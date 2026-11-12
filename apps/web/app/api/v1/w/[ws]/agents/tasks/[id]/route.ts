import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { agentsService } from "@aitherly/module-agents";
import { z } from "zod";
export const PATCH = route({ action: "project.write", body: z.object({ status: z.enum(["todo", "doing", "done"]) }) }, async ({ principal, params, body }) => { await wsTx(principal, "app_agents", (tx) => agentsService.setTaskStatus(tx, params.id, body.status)); return { ok: true }; });
