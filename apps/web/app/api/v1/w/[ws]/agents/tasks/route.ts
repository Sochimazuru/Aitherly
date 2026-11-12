import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { createThread, listThreads, getThread, addUserMessage } from "@aitherly/infra";
import { agentsService } from "@aitherly/module-agents";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const GET = route({ action: "project.read" }, async ({ principal }) => wsTx(principal, "app_agents", (tx) => agentsService.tasks(tx)));
export const POST = route({ action: "project.write", body: z.object({ title: z.string().trim().min(2).max(200) }) }, async ({ principal, body }) => wsTx(principal, "app_agents", (tx) => agentsService.createTask(tx, body.title)));
