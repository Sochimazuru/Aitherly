import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
import { OpsBody } from "@aitherly/contracts";
/** Client edits arrive as ops; the server replays them on the base version (0 credits). */
export const POST = route({ action: "design.write", body: OpsBody }, async ({ principal, params, body }) => wsTx(principal, "app_design", (tx) => design.applyScreenOps(tx, principal, params.id, body.baseVersionId, body.ops)));
