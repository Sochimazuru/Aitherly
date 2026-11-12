import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
import { LandingContent } from "@aitherly/contracts";
export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_growth", (tx) => growth.getPage(tx, params.id)));
export const PUT = route({ action: "growth.write", body: z.object({ title: z.string().trim().min(2).max(80), content: LandingContent }) }, async ({ principal, params, body }) => {
  await wsTx(principal, "app_growth", (tx) => growth.updatePage(tx, principal, params.id, body.title, body.content)); return { ok: true };
});
