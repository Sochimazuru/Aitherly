import { beforeAll, describe, expect, it } from "vitest";
import {
  dismissNotification, listNotifications, markNotificationsRead, markNotificationUnread, maybeWarnLowCredits,
  notificationPreferences, notify, setNotificationPreference, unreadCount,
} from "@aitherly/core";
import { boot, newTenant, newUser, owner, as, type Tenant } from "./helpers";

let A: Tenant, B: Tenant;
let teammate: string;
const asMate = <T,>(fn: Parameters<typeof as<T>>[2]) => as({ workspaceId: A.workspaceId, userId: teammate }, "app_core", fn);

beforeAll(async () => {
  await boot();
  [A, B] = [await newTenant(), await newTenant()];
  teammate = await newUser("Teammate");
  await owner((c) => c.query("INSERT INTO core.membership(workspace_id, user_id, role) VALUES ($1, $2, 'member')", [A.workspaceId, teammate]));
});

describe("notification centre", () => {
  it("derives the category from the kind", async () => {
    await as(A, "app_core", (tx) => notify(tx, { kind: "growth.signup", title: "Sign-up" }));
    await as(A, "app_core", (tx) => notify(tx, { kind: "design.export_completed", title: "Export" }));
    const items = await as(A, "app_core", (tx) => listNotifications(tx, A.userId));
    expect(items.find((n) => n.kind === "growth.signup")?.category).toBe("growth");
    expect(items.find((n) => n.kind === "design.export_completed")?.category).toBe("design");
  });

  it("keeps read state per user for workspace-wide notifications", async () => {
    await as(A, "app_core", (tx) => notify(tx, { kind: "project.milestone", title: "Live" }));
    const before = await asMate((tx) => unreadCount(tx, teammate));
    await as(A, "app_core", (tx) => markNotificationsRead(tx, A.userId));
    expect(await as(A, "app_core", (tx) => unreadCount(tx, A.userId))).toBe(0);
    expect(await asMate((tx) => unreadCount(tx, teammate))).toBe(before); // still unread for the teammate
  });

  it("marks unread again and dismisses for one user only", async () => {
    const [n] = await as(A, "app_core", (tx) => listNotifications(tx, A.userId, { category: "projects" }));
    await as(A, "app_core", (tx) => markNotificationUnread(tx, A.userId, n.id));
    expect((await as(A, "app_core", (tx) => listNotifications(tx, A.userId, { unread: true }))).some((x) => x.id === n.id)).toBe(true);
    await as(A, "app_core", (tx) => dismissNotification(tx, A.userId, n.id));
    expect((await as(A, "app_core", (tx) => listNotifications(tx, A.userId))).some((x) => x.id === n.id)).toBe(false);
    expect((await asMate((tx) => listNotifications(tx, teammate))).some((x) => x.id === n.id)).toBe(true);
  });

  it("hides notifications addressed to another user", async () => {
    await as(A, "app_core", (tx) => notify(tx, { kind: "run.succeeded", title: "Mine only", userId: A.userId }));
    expect((await asMate((tx) => listNotifications(tx, teammate))).some((x) => x.title === "Mine only")).toBe(false);
  });

  it("mutes a category in-app per user, but never approvals", async () => {
    await asMate((tx) => setNotificationPreference(tx, teammate, { category: "growth", in_app: false, email: false }));
    expect((await asMate((tx) => listNotifications(tx, teammate))).some((x) => x.category === "growth")).toBe(false);
    expect((await as(A, "app_core", (tx) => listNotifications(tx, A.userId))).some((x) => x.category === "growth")).toBe(true);
    await asMate((tx) => setNotificationPreference(tx, teammate, { category: "approvals", in_app: false, email: true }));
    const prefs = await asMate((tx) => notificationPreferences(tx, teammate));
    expect(prefs.find((p) => p.category === "approvals")).toMatchObject({ in_app: true, email: true });
  });

  it("refuses to dismiss another workspace's notification", async () => {
    const [n] = await as(A, "app_core", (tx) => listNotifications(tx, A.userId));
    await expect(as(B, "app_core", (tx) => dismissNotification(tx, B.userId, n.id))).rejects.toThrow();
    expect((await as(A, "app_core", (tx) => listNotifications(tx, A.userId))).some((x) => x.id === n.id)).toBe(true);
  });

  it("warns about a low credit balance once per day", async () => {
    await owner((c) => c.query("UPDATE billing.credit_grant SET remaining = 5 WHERE workspace_id = $1", [A.workspaceId]));
    await as(A, "app_core", (tx) => maybeWarnLowCredits(tx));
    await as(A, "app_core", (tx) => maybeWarnLowCredits(tx));
    const warnings = (await as(A, "app_core", (tx) => listNotifications(tx, A.userId, { category: "billing" }))).filter((n) => n.kind === "credits.low");
    expect(warnings).toHaveLength(1);
    expect(warnings[0].link).toBe("/billing");
  });
});
