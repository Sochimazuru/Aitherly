import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

export const GET = route({ action: "project.read" }, async ({ principal }) => wsTx(principal, "app_blueprint", (tx) => blueprint.listLibrary(tx)));
