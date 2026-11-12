import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { founder } from "@aitherly/module-founder";
import { startRunIdem } from "@/lib/server/runs";
import { NumbersSpec } from "@aitherly/contracts";
import { z } from "zod";
export const PUT = route({ action: "founder.write", body: NumbersSpec }, async ({ principal, params, body }) => wsTx(principal, "app_founder", (tx) => founder.saveNumbers(tx, principal, params.projectId, body)));
/** Live preview: deterministic calculation, nothing stored, 0 credits. */
export const POST = route({ action: "project.read", body: z.object({ spec: NumbersSpec }) }, async ({ body }) => founder.computeNumbers(body.spec));
