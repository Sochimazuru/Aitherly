import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { z } from "zod";
import { getProject, getBrief, updateProject } from "@aitherly/core";
export const GET = route({ action: "project.read" }, async ({ principal, params }) =>
  wsTx(principal, "app_core", async (tx) => ({ project: await getProject(tx, params.id), brief: await getBrief(tx, params.id) })));
export const PATCH = route({ action: "project.write", body: z.object({ name: z.string().trim().min(1).max(80).optional(), tagline: z.string().trim().max(160).optional(), stage: z.enum(["idea", "validation", "strategy", "design", "launch"]).optional(), archived: z.boolean().optional() }) },
  async ({ principal, params, body }) => { await wsTx(principal, "app_core", (tx) => updateProject(tx, principal, params.id, body)); return { ok: true }; });
