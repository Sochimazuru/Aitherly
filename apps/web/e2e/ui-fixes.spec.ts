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
  await page.getByTestId("replay-tour").click();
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
  await page.goto("/app");
  await page.waitForTimeout(800);
  await expect(page.getByTestId("product-tour")).toHaveCount(0);
  await page.getByTestId("replay-tour").click();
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

test.describe("dashboard redesign", () => {
  test("sidebar groups, icons, nested AI Agents, active state and remembered collapse", async ({ page }) => {
    await signInAs(page, "maya");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/app/agents/tasks");
    const nav = page.getByRole("navigation", { name: "Workspace" }).first();
    for (const g of ["Workspace", "Build a business", "Your account"]) await expect(nav.getByRole("button", { name: g, exact: true })).toBeVisible();
    for (const l of ["Agent Workspace", "Workflows", "Specialists", "Tasks", "Activity"]) await expect(nav.getByRole("link", { name: l, exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Tasks", exact: true })).toHaveAttribute("aria-current", "page");
    for (const l of ["Overview", "Projects", "Design Studio", "Growth", "Profile", "Billing & Usage", "Settings"]) await expect(nav.getByRole("link", { name: l, exact: true }).first()).toBeVisible();
    // Every navigation link carries an icon.
    const missing = await nav.locator("a").evaluateAll((as) => as.filter((a) => !a.querySelector("svg") && !a.textContent?.includes("Current project") && !a.textContent?.includes("Create your first")).map((a) => a.textContent));
    expect(missing).toEqual([]);
    // Collapse "Your account" and keep it collapsed after a reload.
    await nav.getByRole("button", { name: "Your account", exact: true }).click();
    await expect(nav.getByRole("link", { name: "Billing & Usage", exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("navigation", { name: "Workspace" }).first().getByRole("link", { name: "Billing & Usage", exact: true })).toHaveCount(0);
    await page.getByRole("navigation", { name: "Workspace" }).first().getByRole("button", { name: "Your account", exact: true }).click();
  });

  test("every section opens with a breadcrumb, a title, an icon and one specific sentence", async ({ page }) => {
    await signInAs(page, "maya");
    const seen = new Set<string>();
    for (const path of ["/app/projects", "/app/founder", "/app/design", "/app/agents", "/app/agents/workflows", "/app/agents/specialists", "/app/agents/tasks", "/app/runs", "/app/growth", "/app/approvals", "/app/billing", "/app/profile", "/app/notifications", "/app/settings"]) {
      await page.goto(path);
      const h = page.getByTestId("page-header").first();
      await expect(h.getByRole("navigation", { name: "Breadcrumb" }), path).toBeVisible();
      await expect(h.getByRole("heading", { level: 1 }), path).toBeVisible();
      const sentence = (await h.locator("p").first().innerText()).trim();
      expect(sentence.length, path).toBeGreaterThan(20);
      expect(seen.has(sentence), `${path} repeats another page's description`).toBe(false);
      seen.add(sentence);
    }
  });

  test("secondary billing detail is folded; amounts and the plan stay visible", async ({ page }) => {
    await signInAs(page, "maya");
    await page.goto("/app/billing");
    await expect(page.getByTestId("billing-summary")).toBeVisible();
    await expect(page.getByText("Plans and credit top-ups")).toBeVisible();
    const ledger = page.getByTestId("disclosure").filter({ hasText: "Credit ledger" });
    await expect(ledger.locator("table")).toBeHidden();
    await ledger.locator("summary").click();
    await expect(ledger.locator("table")).toBeVisible();
  });

  test("primary CTA: hover phrase and flying plane without layout shift; reduced motion keeps the plane still", async ({ page }) => {
    await signInAs(page, "maya");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/app/agents/workflows");
    const cta = page.getByTestId("start-workflow");
    await expect(cta).toBeVisible();
    const name = await cta.evaluate((b) => b.getAttribute("aria-label") ?? b.textContent);
    const before = await cta.boundingBox();
    await cta.hover();
    await expect(cta.locator("[aria-hidden=true]", { hasText: "Let's make it happen!" })).toHaveCSS("opacity", "1");
    expect(await cta.locator(".plane-icon").evaluate((el) => getComputedStyle(el).animationName)).toBe("plane-takeoff");
    const after = await cta.boundingBox();
    expect(Math.abs(after!.width - before!.width)).toBeLessThan(1);
    expect(await cta.getAttribute("aria-label")).toBe(null);
    expect(name).toContain("Start");
    await page.mouse.move(0, 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await cta.hover();
    expect(await cta.locator(".plane-icon").evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});
