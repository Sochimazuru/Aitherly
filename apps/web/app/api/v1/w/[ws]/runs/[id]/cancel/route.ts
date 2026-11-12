import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { cancelRun } from "@aitherly/infra";
export const POST = route({ action: "run.cancel" }, async ({ principal, params }) => wsTx(principal, "app_runtime", (tx) => cancelRun(tx, params.id, principal.userId)));
