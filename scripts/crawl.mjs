// Route health crawl: visits every public and app route at desktop and phone width and reports
// console errors and warnings, uncaught page errors, failed requests, HTTP >= 400 and horizontal
// overflow. Run on the isolated stack: node scripts/e2e.mjs --crawl  (exit code 1 on findings).
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./env.mjs";

const base = process.env.WEB_URL || "http://localhost:3100";
const PUBLIC = ["/", "/product", "/how-it-works", "/solutions/founder-intelligence", "/solutions/design-studio", "/solutions/ai-agents", "/solutions/growth",
  "/pricing", "/about", "/contact", "/login", "/login?mode=new", "/legal", "/legal/terms", "/legal/privacy", "/legal/cookies", "/legal/acceptable-use", "/legal/ai", "/legal/billing", "/legal/subprocessors", "/help"];
const APP = ["/app", "/app/projects", "/app/founder", "/app/design", "/app/agents", "/app/approvals", "/app/growth", "/app/growth/sites", "/app/growth/waitlist",
  "/app/growth/outreach", "/app/notifications", "/app/settings", "/app/settings/security", "/app/billing", "/app/profile", "/app/runs", "/app/onboarding"];
// Expected noise: the hero video is aborted when the page navigates away mid-download.
const IGNORE = [/cloudfront\.net\/.*\.mp4 net::ERR_ABORTED/, /_rsc=.* net::ERR_ABORTED/];
const findings = [];
const b = await chromium.launch();
for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const ctx = await b.newContext({ viewport: vp });
  const p = await ctx.newPage();
  let cur = "";
  const add = (l) => { if (!IGNORE.some((r) => r.test(l))) findings.push(`${vp.width}px ${cur} ${l}`); };
  p.on("console", (m) => { if (["error", "warning"].includes(m.type())) add(`console.${m.type()}: ${m.text().slice(0, 300)}`); });
  p.on("pageerror", (e) => add(`pageerror: ${e.message.slice(0, 300)}`));
  p.on("response", (r) => { if (r.status() >= 400) add(`HTTP ${r.status()} ${r.url()}`); });
  p.on("requestfailed", (r) => add(`requestfailed ${r.url()} ${r.failure()?.errorText}`));
  const visit = async (path) => {
    cur = path;
    try {
      const res = await p.goto(base + path, { waitUntil: "load", timeout: 90_000 });
      if (res && res.status() >= 400) add(`document HTTP ${res.status()}`);
      await p.waitForTimeout(1200);
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (ov > 0) add(`horizontal overflow ${ov}px`);
    } catch (e) { add(`navigation failed: ${e.message.split("\n")[0]}`); }
  };
  for (const r of PUBLIC) await visit(r);
  await p.goto(`${base}/login`);
  await p.getByTestId("demo-user-maya").click();
  await p.waitForURL(/\/app/, { timeout: 90_000 });
  for (const r of APP) await visit(r);
  await ctx.close();
}
await b.close();
const out = join(root, "test-results", "crawl.txt");
writeFileSync(out, findings.join("\n") + "\n");
console.log(findings.length ? findings.join("\n") : "crawl: no findings");
console.log(`crawl: ${findings.length} finding(s) → ${out}`);
process.exitCode = findings.length ? 1 : 0;
