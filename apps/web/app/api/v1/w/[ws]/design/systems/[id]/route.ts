import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
import { DesignTokensBody } from "@aitherly/contracts";
export const PUT = route({ action: "design.write", body: DesignTokensBody }, async ({ principal, params, body }) => wsTx(principal, "app_design", (tx) => design.updateSystem(tx, principal, params.id, body)));
