import { z } from "zod";
import { dismissNotification, listNotifications, markNotificationsRead, markNotificationUnread, NOTIFICATION_CATEGORIES, unreadCount } from "@aitherly/core";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";

const Category = z.enum(NOTIFICATION_CATEGORIES);

/** GET ?category=runs&unread=1 → this user's visible notifications and unread count. */
export const GET = route({ action: "workspace.read" }, async ({ principal, req }) => {
  const q = req.nextUrl.searchParams;
  const category = q.get("category") ? Category.parse(q.get("category")) : null;
  return wsTx(principal, "app_core", async (tx) => ({
    items: await listNotifications(tx, principal.userId, { category, unread: q.get("unread") === "1", limit: 100 }),
    unread: await unreadCount(tx, principal.userId),
  }));
});

const Body = z.union([
  z.object({ action: z.enum(["read", "unread", "dismiss"]), id: z.string().uuid() }),
  z.object({ action: z.literal("read_all") }),
  z.object({ id: z.string().uuid().optional() }), // legacy: {} marks all read, {id} marks one read
]);

export const POST = route({ action: "workspace.read", body: Body }, async ({ principal, body }) => {
  return wsTx(principal, "app_core", async (tx) => {
    const action = "action" in body ? body.action : body.id ? "read" : "read_all";
    const id = "id" in body ? body.id : undefined;
    if (action === "read_all") await markNotificationsRead(tx, principal.userId);
    else if (action === "read") await markNotificationsRead(tx, principal.userId, id);
    else if (action === "unread") await markNotificationUnread(tx, principal.userId, id!);
    else await dismissNotification(tx, principal.userId, id!);
    return { ok: true, unread: await unreadCount(tx, principal.userId) };
  });
});
