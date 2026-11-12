import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
import { OutreachEditBody } from "@aitherly/contracts";
export const PATCH = route({ action: "growth.write", body: OutreachEditBody }, async ({ principal, params, body }) => { await wsTx(principal, "app_growth", (tx) => growth.updateDraft(tx, principal, params.id, body)); return { ok: true }; });
export const DELETE = route({ action: "growth.write" }, async ({ principal, params }) => { await wsTx(principal, "app_growth", (tx) => growth.deleteDraft(tx, principal, params.id)); return { ok: true }; });
