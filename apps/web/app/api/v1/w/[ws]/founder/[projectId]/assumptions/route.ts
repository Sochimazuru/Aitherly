import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { founder } from "@aitherly/module-founder";
import { startRunIdem } from "@/lib/server/runs";
import { AssumptionBody } from "@aitherly/contracts";
export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_founder", (tx) => founder.listAssumptions(tx, params.projectId)));
export const POST = route({ action: "founder.write", body: AssumptionBody }, async ({ principal, params, body }) =>
  json(await wsTx(principal, "app_founder", (tx) => founder.createAssumption(tx, principal, params.projectId, body)), 201));
