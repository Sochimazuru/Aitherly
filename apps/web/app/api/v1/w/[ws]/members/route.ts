import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { listMembers } from "@aitherly/core";
export const GET = route({ action: "workspace.read" }, async ({ principal }) => wsTx(principal, "app_core", (tx) => listMembers(tx)));
