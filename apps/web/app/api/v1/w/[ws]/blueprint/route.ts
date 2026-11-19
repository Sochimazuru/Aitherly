import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

/** What this workspace can do right now: plan, credits, free breakdowns and allowance left. */
export const GET = route({ action: "project.read" }, async ({ principal }) =>
  wsTx(principal, "app_blueprint", (tx) => blueprint.entitlements(tx, principal)));
