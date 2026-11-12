import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { BriefBody } from "@aitherly/contracts";
import { saveBrief } from "@aitherly/core";
export const PUT = route({ action: "project.write", body: BriefBody }, async ({ principal, params, body }) => wsTx(principal, "app_core", (tx) => saveBrief(tx, principal, params.id, body)));
