import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { blueprint } from "@aitherly/module-blueprint";

/** Job progress, polled by the progress tracker while the worker runs. */
export const GET = route({ action: "project.read" }, async ({ principal, params }) => wsTx(principal, "app_blueprint", (tx) => blueprint.getJob(tx, params.id)));
