import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { design } from "@aitherly/module-design";
export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_design", (tx) => design.versions(tx, params.id)));
