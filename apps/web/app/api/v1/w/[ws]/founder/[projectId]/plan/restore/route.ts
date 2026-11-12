import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { founder } from "@aitherly/module-founder";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const POST = route({ action: "founder.write", body: z.object({ version: z.number().int().min(1) }) }, async ({ principal, params, body }) => wsTx(principal, "app_founder", (tx) => founder.restorePlan(tx, principal, params.projectId, body.version)));
