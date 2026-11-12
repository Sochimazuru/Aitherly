import { z } from "zod";
import { NOTIFICATION_CATEGORIES, notificationPreferences, setNotificationPreference } from "@aitherly/core";
import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";

export const GET = route({ action: "workspace.read" }, async ({ principal }) =>
  wsTx(principal, "app_core", (tx) => notificationPreferences(tx, principal.userId)));

/** Email is stored as a preference only: the email adapter is a mock and never sends. */
export const PUT = route({ action: "workspace.read", body: z.object({ category: z.enum(NOTIFICATION_CATEGORIES), in_app: z.boolean(), email: z.boolean() }) },
  async ({ principal, body }) => wsTx(principal, "app_core", async (tx) => {
    await setNotificationPreference(tx, principal.userId, body);
    return notificationPreferences(tx, principal.userId);
  }));
