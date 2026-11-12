import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_design", (tx) => design.versions(tx, params.id)));
