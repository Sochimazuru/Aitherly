import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { founder } from "@aitherly/module-founder";
import { AssumptionBody } from "@aitherly/contracts";
export const PATCH = route({ action: "founder.write", body: AssumptionBody }, async ({ principal, params, body }) => wsTx(principal, "app_founder", (tx) => founder.updateAssumption(tx, principal, params.id, body)));
export const DELETE = route({ action: "founder.write" }, async ({ principal, params }) => { await wsTx(principal, "app_founder", (tx) => founder.deleteAssumption(tx, principal, params.id)); return { ok: true }; });
