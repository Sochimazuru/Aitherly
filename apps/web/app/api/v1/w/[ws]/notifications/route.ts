import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { z } from "zod";
import { listNotifications, markNotificationsRead } from "@aitherly/core";
export const GET = route({ action: "workspace.read" }, async ({ principal }) => wsTx(principal, "app_core", (tx) => listNotifications(tx, principal.userId)));
export const POST = route({ action: "workspace.read", body: z.object({ id: z.string().uuid().optional() }) }, async ({ principal, body }) => { await wsTx(principal, "app_core", (tx) => markNotificationsRead(tx, principal.userId, body.id)); return { ok: true }; });
