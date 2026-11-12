import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
export const DELETE = route({ action: "growth.write" }, async ({ principal, params }) => { await wsTx(principal, "app_growth", (tx) => growth.eraseEntry(tx, principal, params.id)); return { ok: true }; });
export const POST = route({ action: "growth.write" }, async ({ principal, params }) => { await wsTx(principal, "app_growth", (tx) => growth.unsubscribe(tx, principal, params.id)); return { ok: true }; });
