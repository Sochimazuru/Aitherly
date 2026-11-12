import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design, ExportBody } from "@aitherly/module-design";
import { startRunIdem } from "@/lib/server/runs";
import { z } from "zod";
export const POST = route({ action: "design.write", body: z.object({ versionId: z.string().uuid() }) }, async ({ principal, params, body }) => wsTx(principal, "app_design", (tx) => design.restoreVersion(tx, principal, params.id, body.versionId)));
