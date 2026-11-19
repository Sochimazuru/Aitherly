import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

/** Academy dashboard: seat settings, this month's usage per member, curriculum collections. */
export const GET = route({ action: "workspace.read" }, async ({ principal }) => wsTx(principal, "app_blueprint", (tx) => blueprint.academy(tx)));
