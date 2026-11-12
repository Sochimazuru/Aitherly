import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { revokeInvitation } from "@aitherly/core";
export const DELETE = route({ action: "members.invite" }, async ({ principal, params }) => { await wsTx(principal, "app_core", (tx) => revokeInvitation(tx, principal, params.id)); return { ok: true }; });
