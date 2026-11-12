import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { listApprovals } from "@aitherly/infra";
export const GET = route({ action: "project.read" }, async ({ principal, req }) => wsTx(principal, "app_runtime", (tx) => listApprovals(tx, req.nextUrl.searchParams.get("status") ?? undefined)));
