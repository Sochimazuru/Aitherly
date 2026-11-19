/** Notification centre: badge, filters, read/unread, dismiss, mark all, preferences. */
import { test, expect } from "@playwright/test";
import { apiCall } from "./helpers";

test.describe.configure({ mode: "serial" });

test("notification centre works end to end for a new account", async ({ page }) => {
  // A fresh account so counts are predictable.
  // Demo account (development sign-in), created from the demo panel on the sign-in page.
  await page.goto("/login");
  await page.getByRole("button", { name: "Create a new demo account" }).click();
  await page.getByLabel("Your name").fill("Nia Notify");
  await page.getByLabel("Demo email").fill(`notify-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);
  const ws = (await page.context().cookies()).find((c) => c.name === "aitherly_ws")!.value;

  // Empty state.
  await page.goto("/dashboard/notifications");
  await expect(page.getByText("You are all caught up")).toBeVisible();

  // Generate notifications through real product actions: an invitation (team) and a run (agent runs).
  expect((await apiCall(page, `/api/v1/w/${ws}/invitations`, { body: { email: "teammate@example.com", role: "member" } })).status).toBeLessThan(300);
  const run = await apiCall(page, `/api/v1/w/${ws}/runs`, { body: { agent: "agents.assistant", input: { text: "Say hello" } }, idempotent: true });
  expect(run.status).toBeLessThan(300);
  await expect.poll(async () => (await apiCall(page, `/api/v1/w/${ws}/notifications`)).body.items.length, { timeout: 120_000 }).toBeGreaterThanOrEqual(2);

  await page.goto("/dashboard/notifications");
  const list = page.getByTestId("notification-list");
  await expect(list.getByText("Invitation sent")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Filter by category" })).toBeVisible();
  const badge = page.getByRole("link", { name: /^Notifications/ }).first();
  await expect(badge).toContainText(/\d/);

  // Category filter.
  await page.getByRole("link", { name: /^Team/ }).click();
  await page.waitForURL(/category=team/);
  await expect(page.getByTestId("notification-list").locator("li")).toHaveCount(1);
  await page.getByRole("link", { name: /^All/ }).click();

  // Mark one read, then unread again.
  const item = page.getByTestId("notification-list").locator("li").filter({ hasText: "Invitation sent" });
  await expect(item).toHaveAttribute("data-unread", "true");
  await item.getByRole("button", { name: /Mark .* as read/ }).click();
  await expect(item).toHaveAttribute("data-unread", "false");
  await item.getByRole("button", { name: /Mark .* as unread/ }).click();
  await expect(item).toHaveAttribute("data-unread", "true");

  // Dismiss removes it, and it stays gone after reload.
  await item.getByRole("button", { name: /Dismiss/ }).click();
  await expect(page.getByText("Notification dismissed")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("notification-list").getByText("Invitation sent")).toHaveCount(0);

  // Mark all read clears the unread count and the badge.
  await page.getByRole("button", { name: "Mark all read" }).click();
  await expect(page.getByText("All caught up")).toBeVisible();
  expect((await apiCall(page, `/api/v1/w/${ws}/notifications?unread=1`)).body.items.length).toBe(0);

  // Navigating from a notification opens the related record.
  await page.getByTestId("notification-list").locator("li").first().getByRole("link").click();
  await page.waitForURL(/\/dashboard/);

  // Preferences: the email choice is stored (notification emails are not sent yet); approvals cannot be muted in-app.
  await page.goto("/dashboard/settings#notifications");
  await expect(page.getByText(/Notification emails are not sent yet/)).toBeVisible();
  await page.getByRole("switch", { name: "Team by email" }).click();
  await expect(page.getByText("Notification preferences updated")).toBeVisible();
  await expect(page.getByRole("switch", { name: "Approvals in app" })).toBeDisabled();
  const prefs = (await apiCall(page, `/api/v1/w/${ws}/notifications/preferences`)).body;
  expect(prefs.find((p: any) => p.category === "team")).toMatchObject({ in_app: true, email: true });
});
