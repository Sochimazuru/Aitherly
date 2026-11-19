/** Phone width (390 px): no page may scroll sideways, and the app menu fits on screen. */
import { test, expect, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const PUBLIC = ["/", "/pricing", "/faq", "/contact", "/sample", "/legal/privacy", "/legal/terms", "/legal/acceptable-use", "/login"];
const APP = ["/dashboard", "/dashboard/history", "/dashboard/library", "/dashboard/billing", "/dashboard/academy", "/dashboard/notifications", "/dashboard/settings", "/dashboard/profile"];

async function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test("public pages do not scroll sideways at 390 px", async ({ page }) => {
  for (const path of PUBLIC) {
    await page.goto(path);
    await page.waitForLoadState("load");
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
});

test("application pages do not scroll sideways at 390 px, and the menu fits", async ({ page }) => {
  await page.goto("/login");
  await page.getByTestId("demo-user-maya").click();
  await page.waitForURL(/\/dashboard/);
  for (const path of APP) {
    await page.goto(path);
    await page.waitForLoadState("load");
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Open menu" }).click();
  const close = page.getByRole("button", { name: "Close menu" });
  await expect(close).toBeInViewport();
  await expect(page.getByRole("link", { name: /^Notifications/ }).last()).toBeInViewport();
  await close.click();
});
