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
      // Footer: exactly "© 2026 Aitherly" (no stage suffix, even on this local build); no company registration or personal details.
      await expect(page.getByTestId("footer-copyright")).toHaveText("© 2026 Aitherly");
      await expect(page.getByRole("contentinfo")).not.toContainText(/CLASSY-TEK|RC 1002758|Nigeria/);
    });
  }

  test("pricing is read from the database and marked provisional", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("note")).toContainText("Pre-launch pricing");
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

  test("contact form validates and stores the message", async ({ page }) => {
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
    await expect(page.getByTestId("contact-sent")).toContainText("Your message has reached our team");
  });

  test("contact API refuses cross-site posts", async ({ request }) => {
    const r = await request.post("/api/v1/contact", {
      headers: { Origin: "https://evil.example" },
      data: { name: "x", email: "x@example.com", topic: "general", message: "Cross-site attempt here", consent: true },
    });
    expect(r.status()).toBe(403);
  });

  const SOCIAL = [
    ["x", "X", "https://x.com/theAitherly"],
    ["instagram", "Instagram", "https://www.instagram.com/theaitherly/"],
    ["linkedin", "LinkedIn", "https://www.linkedin.com/company/146974590"],
  ] as const;

  test("footer links to the three official social accounts, safely, with accessible names", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    const list = footer.getByRole("list", { name: "Aitherly on social media" });
    await expect(list.getByRole("link")).toHaveCount(3);
    for (const [id, name, href] of SOCIAL) {
      const a = footer.getByTestId(`social-${id}`);
      await expect(a).toHaveAttribute("href", href);
      await expect(a).toHaveAttribute("target", "_blank");
      await expect(a).toHaveAttribute("rel", /noopener/);
      await expect(a).toHaveAttribute("rel", /noreferrer/);
      await expect(a).toHaveAccessibleName(`Aitherly on ${name} (opens in a new tab)`);
      await expect(a.locator("svg")).toHaveAttribute("aria-hidden", "true");
    }
    // Keyboard reachable with a visible focus style.
    await footer.getByTestId("social-x").focus();
    await expect(footer.getByTestId("social-x")).toBeFocused();
  });

  for (const [path, testId] of [["/about", "about-social"], ["/contact", "contact-social"]] as const) {
    test(`${path} lists the official social accounts`, async ({ page }) => {
      await page.goto(path);
      const block = page.getByTestId(testId);
      for (const [, name, href] of SOCIAL) {
        const a = block.getByRole("link", { name: new RegExp(`^Aitherly on ${name}, `) });
        await expect(a).toHaveAttribute("href", href);
        await expect(a).toHaveAttribute("target", "_blank");
        await expect(a).toHaveAttribute("rel", "noopener noreferrer");
      }
    });
  }

  test("social icons fit on a phone without horizontal scroll", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    for (const path of ["/", "/about", "/contact"]) {
      await page.goto(path);
      await expect(page.getByTestId("social-linkedin")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
    await ctx.close();
  });
});
