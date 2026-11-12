import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_design", (tx) => design.getSpace(tx, params.id)));
export const PATCH = route({ action: "design.write", body: z.object({ name: z.string().trim().min(1).max(80).optional(), brief: z.string().trim().max(2000).optional() }) },
  async ({ principal, params, body }) => { await wsTx(principal, "app_design", (tx) => design.updateSpace(tx, params.id, body)); return { ok: true }; });
