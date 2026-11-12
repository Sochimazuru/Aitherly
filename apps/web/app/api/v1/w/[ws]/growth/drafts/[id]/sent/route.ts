import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
/** Records that the founder sent this themselves outside Aitherly. Aitherly sends nothing. */
export const POST = route({ action: "growth.write" }, async ({ principal, params }) => { await wsTx(principal, "app_growth", (tx) => growth.markSentManually(tx, principal, params.id)); return { ok: true, sentByAitherly: false }; });
