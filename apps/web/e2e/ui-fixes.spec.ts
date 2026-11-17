/**
 * Regression tests for the staging review issues: dialog focus and viewport fit, tour completion and
 * replay, the design token editor at narrow widths, plus the specialist directory and workflow builder.
 */
import { expect, test, type Page } from "@playwright/test";
import { apiCall, signInAs } from "./helpers";

async function inViewport(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox();
  const vp = page.viewportSize()!;
  expect(box, testId).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(vp.height + 1);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
}

test.describe("dialog", () => {
  for (const vp of [{ width: 1280, height: 560 }, { width: 390, height: 640 }]) {
    test(`fits the viewport, keeps focus while typing, closes on Escape (${vp.width}x${vp.height})`, async ({ page }) => {
      await page.setViewportSize(vp);
      await signInAs(page, "maya");
      await page.goto("/app/design");
      const trigger = page.getByTestId("new-space");
      await trigger.click();
      await expect(page.getByTestId("dialog-panel")).toBeVisible();
      await page.waitForTimeout(400); // entrance animation
      await inViewport(page, "dialog-panel");
      // The body scrolls inside the panel; header and footer stay visible.
      const scroll = await page.getByTestId("dialog-body").evaluate((el) => getComputedStyle(el).overflowY);
      expect(scroll).toBe("auto");
      const name = page.getByRole("textbox", { name: "Name" });
      await name.click();
      const sentence = "Marketing site for the spring launch with pricing";
      await page.keyboard.type(sentence, { delay: 15 });
      await expect(name).toHaveValue(sentence);
      await expect(name).toBeFocused();
      const brief = page.getByRole("textbox", { name: "What is it for?" });
      await brief.click();
      await page.keyboard.type("Shows the offer and collects sign ups.", { delay: 10 });
      await expect(brief).toBeFocused();
      await expect(brief).toHaveValue("Shows the offer and collects sign ups.");
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("dialog-panel")).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });
  }
});

test("finishing the tour closes every overlay, stays closed on reload, and replay works", async ({ page }) => {
  await signInAs(page, "maya");
  await page.goto("/app");
  await page.evaluate(() => window.dispatchEvent(new Event("aitherly:tour")));
  const tour = page.getByTestId("product-tour");
  await expect(tour).toBeVisible();
  for (let i = 0; i < 12 && (await page.getByTestId("tour-next").count()); i++) await page.getByTestId("tour-next").click();
  await page.getByTestId("tour-finish").click();
  await page.waitForURL(/\/app\/projects\?new=1/);
  await expect(page.getByTestId("product-tour")).toHaveCount(0);
  await expect(page.getByTestId("tour-spotlight")).toHaveCount(0);
  await expect(page.getByTestId("dialog-panel")).toBeVisible();
  await inViewport(page, "dialog-panel");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.waitForTimeout(800);
  await expect(page.getByTestId("product-tour")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("aitherly:tour")));
  await expect(page.getByTestId("product-tour")).toBeVisible();
  await expect(page.getByTestId("tour-counter")).toHaveText(/Step 1 of/);
  await page.getByTestId("tour-skip").click();
  await expect(page.getByTestId("product-tour")).toHaveCount(0);
});

test("design token values stay inside their cards at desktop and phone widths", async ({ page }) => {
  const ws = await signInAs(page, "maya");
  const spaces = await apiCall(page, `/api/v1/w/${ws}/design/spaces`);
  let id = spaces.body?.[0]?.id;
  if (!id) {
    const projects = await apiCall(page, `/api/v1/w/${ws}/projects`);
    id = (await apiCall(page, `/api/v1/w/${ws}/design/spaces`, { body: { projectId: projects.body[0].id, name: "Tokens", platform: "web", brief: "" } })).body.id;
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/app/design/${id}`);
    const grid = page.getByTestId("token-colors");
    await expect(grid).toBeVisible();
    const overflow = await grid.evaluate((g) => [...g.querySelectorAll("input[type=text]")].filter((inp) => {
      const card = inp.parentElement!.getBoundingClientRect(); const r = inp.getBoundingClientRect();
      return r.right > card.right + 0.5 || r.left < card.left - 0.5 || inp.scrollWidth > inp.clientWidth + 1;
    }).length);
    expect(overflow, `${width}px`).toBe(0);
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(pageOverflow).toBeLessThanOrEqual(0);
  }
});

test("specialist directory and workflow builder", async ({ page }) => {
  await signInAs(page, "maya");
  await page.goto("/app/agents/specialists");
  await page.getByTestId("specialist-search").fill("pricing");
  await expect(page.getByTestId("specialist-pricing_strategist")).toBeVisible();
  await page.getByTestId("specialist-pricing_strategist").getByRole("button", { name: "Details" }).click();
  await expect(page.getByTestId("dialog-panel")).toContainText("Pricing Strategist");
  await page.keyboard.press("Escape");

  await page.goto("/app/agents/workflows");
  await expect(page.getByTestId("preset-first_customer_launch")).toHaveAttribute("aria-pressed", "true");
  const estimate = page.getByTestId("workflow-estimate");
  const before = Number((await estimate.locator("dd").nth(3).innerText()).trim());
  expect(before).toBeGreaterThan(10);
  await page.getByRole("checkbox", { name: "Exclude Business Feasibility Specialist" }).click();
  await expect.poll(async () => Number((await estimate.locator("dd").nth(3).innerText()).trim())).toBe(before - 4);
  await expect(page.getByTestId("stage-quality")).toContainText("Quality gate");
});
