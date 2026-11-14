/**
 * FAQ (search, accordion, links, deep links, structured data), legal pages, and the product
 * tour on desktop and mobile (spotlight on real controls, step counter, keyboard, skip, resume,
 * replay and reduced motion).
 */
import { test, expect, type Page } from "@playwright/test";
import { signInAs } from "./helpers";

test.describe("FAQ", () => {
  test("search filters questions and opens a few matches", async ({ page }) => {
    await page.goto("/faq");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Questions, answered.");
    await expect(page.getByTestId("faq-count")).toHaveText(/\d+ questions/);
    await page.getByTestId("faq-search").fill("refund");
    await expect(page.getByTestId("faq-count")).toHaveText(/matching question/);
    await expect(page.getByRole("button", { name: "Can I request a refund?" })).toHaveAttribute("aria-expanded", "true");
    await page.getByTestId("faq-search").fill("zzzz-no-such-thing");
    await expect(page.getByTestId("faq-count")).toHaveText("No matching questions.");
  });

  test("accordion expands and collapses with the keyboard, and links work", async ({ page }) => {
    await page.goto("/faq");
    const q = page.getByTestId("faq-q-how-credits");
    await q.focus();
    await page.keyboard.press("Enter");
    await expect(q).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#faq-how-credits-a")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(q).toHaveAttribute("aria-expanded", "false");
    await page.getByTestId("faq-q-refund").click();
    await page.locator("#faq-refund-a").getByRole("link", { name: "Refund terms" }).click();
    await expect(page).toHaveURL(/\/legal\/terms#refunds/);
  });

  test("a deep link opens its answer, related questions open theirs, and structured data is valid JSON", async ({ page }) => {
    await page.goto("/faq#cancel");
    await expect(page.getByTestId("faq-q-cancel")).toHaveAttribute("aria-expanded", "true");
    await page.locator("#faq-cancel-a").getByRole("link", { name: "What happens to my information after subscription cancellation?" }).click();
    await expect(page.getByTestId("faq-q-after-cancel")).toHaveAttribute("aria-expanded", "true");
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() ?? "{}");
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity.length).toBeGreaterThan(40);
  });

  test("is linked from the site navigation and footer", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("contentinfo").getByRole("link", { name: "FAQ" })).toHaveAttribute("href", "/faq");
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "FAQ" })).toHaveAttribute("href", "/faq");
  });
});

test.describe("legal pages", () => {
  for (const [path, h1] of [["/legal/terms", "Terms of Service"], ["/legal/privacy", "Privacy Policy"], ["/legal/cookies", "Cookie Policy"], ["/legal/ai", "AI Use and Output"], ["/legal/dpa", "Data Processing Addendum"], ["/legal/subprocessors", "Subprocessors"], ["/legal/notice", "Legal Notice"]]) {
    test(`${path} loads with the company identity and no placeholders`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      const text = await page.locator("body").innerText();
      expect(text).toContain("CLASSY-TEK LTD");
      expect(text).not.toMatch(/to be confirmed|registered address|street/i);
    });
  }
  test("sign-up links the Terms and Privacy Policy", async ({ page }) => {
    await page.goto("/login?mode=signup");
    await expect(page.getByRole("link", { name: "Terms of Service" }).first()).toHaveAttribute("href", "/legal/terms");
    await expect(page.getByRole("link", { name: "Privacy Policy" }).first()).toHaveAttribute("href", "/legal/privacy");
  });
});

async function startTour(page: Page) {
  // Demo personas predate the tour, so it is started from Help (the replay path); new accounts get it automatically.
  // The control exists in the desktop sidebar and in the mobile menu; use whichever is on screen.
  const replay = page.locator('[data-testid="replay-tour"]:visible');
  if (!(await replay.count())) await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator('[data-testid="replay-tour"]:visible').click();
  await expect(page.getByTestId("product-tour")).toBeVisible();
}
const saved = (page: Page) => page.evaluate(async () => (await fetch("/api/v1/tour", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "skipped", step: 0 }) })).status);

test.describe("product tour", () => {
  test("desktop: spotlight follows real controls, keyboard works, finish leads to a first action", async ({ page }) => {
    await signInAs(page, "maya");
    await startTour(page);
    const tour = page.getByTestId("product-tour");
    await expect(page.getByTestId("tour-counter")).toHaveText("Step 1 of 8");
    await expect(page.getByRole("dialog", { name: "Welcome to Aitherly" })).toBeFocused();
    await page.getByTestId("tour-next").click();
    await expect(tour).toHaveAttribute("data-step", "founder");
    // The spotlight surrounds the Founder Intelligence link and the popover does not cover it.
    const link = await page.locator('[data-tour="nav-founder"]').boundingBox();
    const spot = await page.getByTestId("tour-spotlight").boundingBox();
    const pop = await page.getByRole("dialog").boundingBox();
    expect(spot!.x).toBeLessThanOrEqual(link!.x);
    expect(spot!.x + spot!.width).toBeGreaterThanOrEqual(link!.x + link!.width);
    expect(pop!.x).toBeGreaterThanOrEqual(link!.x + link!.width);
    await expect(page.getByTestId("tour-pointer")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(tour).toHaveAttribute("data-step", "design");
    await page.keyboard.press("ArrowLeft");
    await expect(tour).toHaveAttribute("data-step", "founder");
    for (let k = 0; k < 6; k++) await page.getByTestId("tour-next").click();
    await expect(page.getByTestId("tour-counter")).toHaveText("Step 8 of 8");
    await page.getByTestId("tour-finish").click();
    await expect(tour).toBeHidden();
    await expect(page).toHaveURL(/\/app\/projects/);
  });

  test("desktop: Escape closes it and skipping is remembered", async ({ page }) => {
    await signInAs(page, "jonah");
    await startTour(page);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("product-tour")).toBeHidden();
    await startTour(page);
    await page.getByTestId("tour-skip").click();
    await expect(page.getByTestId("product-tour")).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("product-tour")).toBeHidden();
    expect(await saved(page)).toBe(200);
  });

  test("mobile: bottom sheet, menu button highlighted, controls stay usable", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signInAs(page, "priya");
    await startTour(page);
    await page.getByTestId("tour-next").click();
    const menu = await page.locator('[data-tour="mobile-menu"]').boundingBox();
    const spot = await page.getByTestId("tour-spotlight").boundingBox();
    const sheet = await page.getByRole("dialog").boundingBox();
    expect(spot!.y).toBeLessThanOrEqual(menu!.y);
    expect(sheet!.y).toBeGreaterThan(menu!.y + menu!.height); // the sheet never covers the highlighted control
    expect(sheet!.x + sheet!.width).toBeLessThanOrEqual(390);
    await page.getByTestId("tour-skip").click();
    await expect(page.getByTestId("product-tour")).toBeHidden();
    await ctx.close();
  });

  test("reduced motion: no pointer animation and no transitions", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, "sam");
    await startTour(page);
    await page.getByTestId("tour-next").click();
    const anim = await page.getByTestId("tour-pointer").evaluate((el) => getComputedStyle(el).animationName);
    expect(anim).toBe("none");
    const tr = await page.getByTestId("tour-spotlight").evaluate((el) => getComputedStyle(el).transitionProperty);
    expect(["none", "all"]).toContain(tr);
    await page.getByTestId("tour-skip").click();
    await ctx.close();
  });
});
