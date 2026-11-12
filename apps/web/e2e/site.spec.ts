/** Public website: every page renders, navigation works on desktop and mobile, the contact form stores locally. */
import { test, expect } from "@playwright/test";

const PAGES: [string, RegExp][] = [
  ["/", /From your first idea to your first customers/],
  ["/product", /One workspace for the whole first stretch/],
  ["/how-it-works", /From a rough idea to people asking/],
  ["/solutions/founder-intelligence", /Know what you are betting on/],
  ["/solutions/design-studio", /See the product before you commit/],
  ["/solutions/ai-agents", /Delegate the work. Keep the decisions/],
  ["/solutions/growth", /Find out if people want it/],
  ["/pricing", /Simple plans. Credits you can see/],
  ["/about", /Building a company should not start/],
  ["/contact", /Tell us what you are building/],
];

test.describe("public site", () => {
  for (const [path, h1] of PAGES) {
    test(`renders ${path} with one H1 and the footer`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      expect(await page.getByRole("heading", { level: 1 }).count()).toBe(1);
      await expect(page.getByRole("contentinfo")).toContainText("local demo");
    });
  }

  test("pricing is read from the database and marked provisional", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("note")).toContainText("Provisional demo pricing");
    for (const name of ["Starter", "Builder", "Studio"]) await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
    await expect(page.getByText("$24", { exact: true })).toBeVisible();
  });

  test("growth page never advertises scraping or automatic outreach", async ({ page }) => {
    await page.goto("/solutions/growth");
    await expect(page.getByText("No lead scraping and no purchased contact lists.")).toBeVisible();
    const text = (await page.locator("main").innerText()).toLowerCase();
    expect(text).not.toMatch(/we (scrape|find leads)|automatically (email|message)|auto-send/);
  });

  test("hero email capsule opens account creation with the email prefilled", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Your email").fill("hero@example.com");
    await page.getByRole("button", { name: "Start building" }).click();
    await page.waitForURL(/\/login\?mode=new&email=hero%40example\.com/);
    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue("hero@example.com");
  });

  test("desktop navigation: solutions menu and pricing link", async ({ page }) => {
    await page.goto("/product");
    await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Solutions" }).click();
    await page.getByRole("link", { name: /Design Studio/ }).first().click();
    await page.waitForURL("**/solutions/design-studio");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Pricing" }).click();
    await page.waitForURL("**/pricing");
  });

  test("mobile drawer opens, traps Escape, locks scroll and navigates", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto("/");
    const toggle = page.getByRole("button", { name: "Open menu" });
    await toggle.click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
    await page.getByRole("button", { name: "Open menu" }).click();
    await drawer.getByRole("link", { name: "How it works" }).click();
    await page.waitForURL("**/how-it-works");
    await ctx.close();
  });

  test("contact form validates, stores locally and sends no email", async ({ page }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Enter your name.")).toBeVisible();
    await expect(page.getByText("Please confirm we may use your details to reply.")).toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill("E2E Visitor");
    await page.getByLabel("Email", { exact: true }).fill(`e2e-contact-${Date.now()}@example.com`);
    await page.getByLabel("Topic").selectOption("demo");
    await page.getByLabel("Message", { exact: true }).fill("I would like to see a walkthrough of the agents module.");
    await page.getByLabel(/I agree that Aitherly may store/).check();
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByTestId("contact-sent")).toContainText("no email was sent");
  });

  test("contact API refuses cross-site posts", async ({ request }) => {
    const r = await request.post("/api/v1/contact", {
      headers: { Origin: "https://evil.example" },
      data: { name: "x", email: "x@example.com", topic: "general", message: "Cross-site attempt here", consent: true },
    });
    expect(r.status()).toBe(403);
  });
});
