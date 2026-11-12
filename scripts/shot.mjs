// Visual QA helper: sign in as a demo user and capture screenshots of app pages.
// Usage: node scripts/shot.mjs <outDir> <userKey> <path>[@mobile] ...
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [out, who, ...paths] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.WEB_URL || "http://localhost:3000";
const browser = await chromium.launch();
async function ctx(mobile) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  if (who !== "none") {
    await p.goto(`${base}/login`, { timeout: 400000 });
    await p.waitForLoadState("networkidle", { timeout: 400000 }).catch(() => {});
    await p.click(`[data-testid="demo-user-${who}"]`, { timeout: 400000 });
    await p.waitForURL(/\/w\//, { timeout: 400000 });
  }
  return { c, p };
}
let desk, mob;
for (const raw of paths) {
  const mobile = raw.endsWith("@mobile");
  const path = raw.replace("@mobile", "");
  const s = mobile ? (mob ??= await ctx(true)) : (desk ??= await ctx(false));
  const url = path.startsWith("/w/") || path === "/login" || path.startsWith("http") ? path : null;
  let target = url ?? path;
  if (!url) { const m = s.p.url().match(/\/w\/[^/]+/); target = m[0] + path; }
  const t0 = Date.now();
  await s.p.goto(target.startsWith("http") ? target : base + target, { timeout: 240000, waitUntil: "load" }).catch((e) => console.log("nav", e.message));
  await s.p.waitForTimeout(2500);
  const name = `${out}/${path.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "root"}${mobile ? "_mobile" : ""}.png`;
  await s.p.screenshot({ path: name, fullPage: true });
  const errs = await s.p.locator("text=Something went wrong").count();
  console.log(`${name} ${Date.now() - t0}ms${errs ? " ERROR-STATE" : ""}`);
}
await browser.close();
