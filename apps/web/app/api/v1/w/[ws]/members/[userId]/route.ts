import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { MemberRoleBody } from "@aitherly/contracts";
import { changeMemberRole, removeMember } from "@aitherly/core";
export const PATCH = route({ action: "members.manage", body: MemberRoleBody }, async ({ principal, params, body }) => {
  await wsTx(principal, "app_core", (tx) => changeMemberRole(tx, principal, params.userId, body.role)); return { ok: true };
});
export const DELETE = route({ action: "members.manage" }, async ({ principal, params }) => {
  await wsTx(principal, "app_core", (tx) => removeMember(tx, principal, params.userId)); return { ok: true };
});
