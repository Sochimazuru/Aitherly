import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { listAudit } from "@aitherly/core";
export const GET = route({ action: "audit.read" }, async ({ principal }) => wsTx(principal, "app_core", (tx) => listAudit(tx, 100)));
