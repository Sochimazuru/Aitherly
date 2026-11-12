import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { growth } from "@aitherly/module-growth";
import { startRunIdem } from "@/lib/server/runs";
import { LandingCreateBody } from "@aitherly/contracts";
export const GET = route({ action: "project.read" }, async ({ principal, req }) => wsTx(principal, "app_growth", (tx) => growth.listPages(tx, req.nextUrl.searchParams.get("projectId") ?? undefined)));
export const POST = route({ action: "growth.write", body: LandingCreateBody }, async ({ principal, body }) => json(await wsTx(principal, "app_growth", (tx) => growth.createPage(tx, principal, body.projectId, body.title)), 201));
