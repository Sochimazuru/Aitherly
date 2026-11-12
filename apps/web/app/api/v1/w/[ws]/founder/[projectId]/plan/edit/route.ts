import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { founder } from "@aitherly/module-founder";
import { startRunIdem } from "@/lib/server/runs";
import { PlanEditBody } from "@aitherly/contracts";
export const POST = route({ action: "founder.write", body: PlanEditBody }, async ({ principal, params, body }) => wsTx(principal, "app_founder", (tx) => founder.editPlan(tx, principal, params.projectId, body.baseVersion, body.sections, body.note)));
