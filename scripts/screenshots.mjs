// Captures the review set in docs/screenshots/ from a running server (default: the production test build).
// Usage: WEB_URL=http://localhost:3100 node scripts/screenshots.mjs
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { root } from "./env.mjs";

const base = process.env.WEB_URL || "http://localhost:3100";
const out = join(root, "docs/screenshots");
mkdirSync(out, { recursive: true });

const PUBLIC = [["01-homepage", "/"], ["02-product", "/product"], ["03-how-it-works", "/how-it-works"], ["04-pricing", "/pricing"],
  ["05-solution-founder-intelligence", "/solutions/founder-intelligence"], ["06-solution-growth", "/solutions/growth"], ["07-contact", "/contact"], ["08-login-new", "/login?mode=new"]];
const APP = [["10-dashboard", "/app"], ["11-projects", "/app/projects"], ["12-founder-intelligence", "/app/founder"], ["13-design-studio", "/app/design"],
  ["14-agents", "/app/agents"], ["15-approvals", "/app/approvals"], ["16-growth", "/app/growth"], ["17-growth-waitlist", "/app/growth/waitlist"],
  ["18-notifications", "/app/notifications"], ["19-settings", "/app/settings"], ["20-billing", "/app/billing"]];

const browser = await chromium.launch();
const shot = async (page, name, path, full = true) => {
  await page.goto(base + path, { waitUntil: "load", timeout: 240_000 });
  await page.waitForTimeout(2500); // fonts, hero video frame, entrance motion
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: full });
  console.log(name);
};

// Desktop public pages.
const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let p = await desk.newPage();
for (const [n, path] of PUBLIC) await shot(p, n, path, n !== "01-homepage");
await shot(p, "01-homepage-full", "/");

// Desktop app as the seeded owner.
await p.goto(`${base}/login`);
await p.getByTestId("demo-user-maya").click();
await p.waitForURL(/\/app/);
for (const [n, path] of APP) await shot(p, n, path);

// Mobile: homepage, open site menu, app dashboard and open app menu.
const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
p = await mob.newPage();
await shot(p, "30-mobile-homepage", "/", false);
await p.getByRole("button", { name: "Open menu" }).click();
await p.waitForTimeout(900);
await p.screenshot({ path: join(out, "31-mobile-site-menu.png") }); console.log("31-mobile-site-menu");
await p.goto(`${base}/login`);
await p.getByTestId("demo-user-maya").click();
await p.waitForURL(/\/app/);
await shot(p, "32-mobile-dashboard", "/app", false);
await p.getByRole("button", { name: "Open menu" }).click();
await p.waitForTimeout(700);
await p.screenshot({ path: join(out, "33-mobile-app-navigation.png") }); console.log("33-mobile-app-navigation");
await shot(p, "34-mobile-notifications", "/app/notifications", false);
await browser.close();
