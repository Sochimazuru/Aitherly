/** Phone width (390 px): no page may scroll sideways, and the app menu fits on screen. */
import { test, expect, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const PUBLIC = ["/", "/product", "/how-it-works", "/pricing", "/about", "/contact", "/solutions/founder-intelligence", "/solutions/design-studio", "/solutions/ai-agents", "/solutions/growth", "/login"];
const APP = ["/app", "/app/projects", "/app/founder", "/app/design", "/app/agents", "/app/runs", "/app/approvals", "/app/growth", "/app/growth/sites", "/app/growth/waitlist",
  "/app/growth/outreach", "/app/notifications", "/app/billing", "/app/settings"];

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
  await page.waitForURL(/\/app/);
  for (const path of APP) {
    await page.goto(path);
    await page.waitForLoadState("load");
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
  await page.goto("/app");
  await page.getByRole("button", { name: "Open menu" }).click();
  const close = page.getByRole("button", { name: "Close menu" });
  await expect(close).toBeInViewport();
  await expect(page.getByRole("link", { name: /^Notifications/ }).last()).toBeInViewport();
  await close.click();
});
