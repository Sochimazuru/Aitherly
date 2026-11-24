/**
 * Aitherly Blueprint end to end (local storage, no worker in this stack): public copy, legacy redirects, upload →
 * job, link attestation gate, cap and credit messages, naira billing, FAQ accordion, admin access, forbidden language.
 */
import { test, expect } from "@playwright/test";
import { apiCall, signInAs } from "./helpers";

const FORBIDDEN = [/clone any YouTube video/i, /download any YouTube video/i, /regenerate 90% identical/i];

test("home uses the Blueprint copy, CTA leads to sign-up, and no forbidden language appears", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Every great video has a plan. Now you can see it.");
  await expect(page.getByTestId("trust-bar")).toHaveText("Built for Nigerian creators · Pay in naira · No dollar card needed · Works with the tools you already use");
  await expect(page.getByRole("heading", { name: "Your credits are burning on guesswork." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "From reference video to finished video, in four moves." })).toBeVisible();
  await expect(page.getByTestId("comparison")).toContainText("Yes: retention anatomy");
  // The demo video downloads only once it scrolls into view (mobile page speed).
  const video = page.getByTestId("demo-video");
  await expect(video).toHaveAttribute("preload", "none");
  expect(await video.getAttribute("src")).toBeNull();
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveAttribute("src", "/media/blueprint-demo.mp4");
  // The remake split screen sits just under the hero and loads early, so it is ready when it scrolls in.
  // (Playback itself is checked in real Chrome: the test browser has no H.264 decoder.)
  const remake = page.getByTestId("remake-video");
  await remake.scrollIntoViewIfNeeded();
  await expect(remake).toHaveAttribute("src", "/media/spring-remake.mp4");
  const text = await page.locator("body").innerText();
  for (const f of FORBIDDEN) expect(text).not.toMatch(f);
  await page.getByRole("link", { name: "Start blueprinting" }).first().click();
  await expect(page).toHaveURL(/\/login\?mode=new/);
});

test("old product URLs redirect permanently to Blueprint pages", async ({ request }) => {
  for (const [from, to] of [["/product", "/#how-it-works"], ["/solutions/growth", "/"], ["/about", "/"], ["/legal/ai", "/legal/privacy"], ["/app", "/dashboard"], ["/app/agents", "/dashboard"]]) {
    const r = await request.get(from, { maxRedirects: 0 });
    expect(r.status(), from).toBe(308);
    expect(new URL(r.headers().location, "http://x").pathname + (r.headers().location.includes("#") ? `#${r.headers().location.split("#")[1]}` : ""), from).toBe(to);
  }
});

test("pricing shows the naira plans verbatim and the FAQ is an accordion", async ({ page }) => {
  await page.goto("/pricing");
  for (const t of ["₦2,500", "₦7,500 / ₦27,000 / ₦65,000", "₦13,500/month", "₦7,500/seat/month (min 20 seats)", "From ₦1,300/credit (1,000+)"]) await expect(page.getByText(t, { exact: true })).toBeVisible();
  await expect(page.getByTestId("pricing-faq")).toContainText("Cached videos already in the library often cost half a credit.");
  await page.goto("/faq");
  const items = page.getByTestId("faq").locator("details");
  await expect(items).toHaveCount(14);
  await expect(items.first().locator("p")).toBeHidden();
  await items.first().locator("summary").click();
  await expect(items.first().locator("p")).toContainText("We study a video's structure");
});

test("upload goes to signed storage, creates a breakdown job, and the progress page polls it", async ({ page }) => {
  const ws = await signInAs(page, "maya");
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New blueprint");
  await expect(page.getByTestId("upload-box")).toContainText("Drop the video you admire. Leave with the plan behind it.");
  await expect(page.getByTestId("mode-card-blueprint")).toContainText("Step-by-step guide to make it");
  await expect(page.getByTestId("mode-card-breakdown")).toContainText("A frame from each shot");
  // Without credits the box starts on the free breakdown; choosing a full blueprint shows the cap message and disables start.
  await page.getByTestId("mode-blueprint").check({ force: true });
  await expect(page.getByTestId("cap-reached")).toContainText("Grab credits — they never expire.");
  await expect(page.getByTestId("start-blueprint")).toBeDisabled();
  await page.getByTestId("mode-breakdown").check({ force: true });
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(4096)]);
  await page.getByTestId("file-input").setInputFiles({ name: "folktale.mp4", mimeType: "video/mp4", buffer: mp4 });
  await page.getByTestId("start-blueprint").click();
  await page.waitForURL(/\/dashboard\/jobs\//);
  await expect(page.getByTestId("job-progress")).toBeVisible();
  await expect(page.getByTestId("job-label")).toContainText(/Waiting for a worker/);
  const jobs = await apiCall(page, `/api/v1/w/${ws}/blueprint/jobs`);
  expect(jobs.body[0]).toMatchObject({ mode: "breakdown", status: "queued", charge_source: "free" });
});

test("link mode requires the rights attestation; unsupported links and bad files are refused", async ({ page }) => {
  const ws = await signInAs(page, "jonah");
  const noAttest = await apiCall(page, `/api/v1/w/${ws}/blueprint/jobs`, { body: { mode: "breakdown", link: "https://www.tiktok.com/@aitherly/video/7400000000000000001", attestation: false } });
  expect(noAttest.status).toBe(422);
  expect(JSON.stringify(noAttest.body)).toContain("right to analyze");
  const yt = await apiCall(page, `/api/v1/w/${ws}/blueprint/jobs`, { body: { mode: "breakdown", link: "https://www.youtube.com/watch?v=abcdefgh", attestation: true } });
  expect(yt.status).toBe(422);
  expect(JSON.stringify(yt.body)).toContain("YouTube links aren't available yet");
  const other = await apiCall(page, `/api/v1/w/${ws}/blueprint/jobs`, { body: { mode: "breakdown", link: "https://example.com/video.mp4", attestation: true } });
  expect(other.status).toBe(422);
  const bad = await apiCall(page, `/api/v1/w/${ws}/blueprint/uploads`, { body: { filename: "notes.pdf", size: 1000 } });
  expect(bad.status).toBe(422);
  const big = await apiCall(page, `/api/v1/w/${ws}/blueprint/uploads`, { body: { filename: "long.mp4", size: 600 * 1024 * 1024 } });
  expect(big.status).toBe(422);
  await page.goto("/dashboard");
  await page.getByRole("tab", { name: "Paste a link" }).click();
  await page.getByTestId("mode-breakdown").check({ force: true });
  await expect(page.getByTestId("youtube-note")).toBeVisible();
  await page.getByTestId("link-input").fill("https://www.tiktok.com/@aitherly/video/7400000000000000001");
  await expect(page.getByTestId("start-blueprint")).toBeDisabled();
  await page.getByTestId("attestation").check();
  await expect(page.getByTestId("start-blueprint")).toBeEnabled();
});

test("credits & billing lists the naira catalogue; blueprint credits are separate from AI credits", async ({ page }) => {
  const ws = await signInAs(page, "priya");
  await page.goto("/dashboard/billing");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Credits & Billing");
  for (const t of ["topup-bp_single", "topup-bp_5", "topup-bp_20", "topup-bp_50"]) await expect(page.getByTestId(t)).toBeVisible();
  await expect(page.getByTestId("topup-bp_5")).toContainText("₦7,500");
  const e = await apiCall(page, `/api/v1/w/${ws}/blueprint`);
  expect(e.body).toMatchObject({ credits: 0, canBlueprint: false });
  expect(e.body.breakdownsLeft).toBeLessThanOrEqual(2); // per workspace; earlier tests in this workspace may have used one
});

test("signed-in navigation is the Blueprint menu", async ({ page }) => {
  await signInAs(page, "maya");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard/history");
  const nav = page.getByRole("navigation", { name: "Workspace" }).first();
  for (const l of ["New blueprint", "History", "Library", "Credits & Billing", "Profile", "Settings"]) await expect(nav.getByRole("link", { name: l, exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "History", exact: true })).toHaveAttribute("aria-current", "page");
  for (const old of ["Founder Intelligence", "Design Studio", "AI Agents", "Approvals"]) await expect(nav.getByText(old, { exact: true })).toHaveCount(0);
});

test("admin Blueprint operations are hidden from non-admins", async ({ page }) => {
  await signInAs(page, "jonah");
  const r = await page.goto("/admin/blueprint");
  expect(r?.status()).toBe(404);
});

test("sample blueprint: Guide me first, then the full view with timeline, shot cards, tool switch, How to use last", async ({ page }) => {
  await page.goto("/sample");
  // First visit opens Guide me: the plan, then step 1 (characters, or first frames when there are none), one item at a time.
  await expect(page.getByTestId("view-guide")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("plan-line")).toContainText("You'll make 24 shots");
  const step = page.getByTestId("guide-step");
  await expect(step).toContainText("Step 1");
  await expect(page.getByTestId("guide-counter")).toHaveText("frame 1 of 24");
  await page.getByTestId("guide-done").click();
  await expect(page.getByTestId("guide-counter")).toHaveText("frame 2 of 24");
  await page.reload();
  await expect(page.getByTestId("guide-counter")).toHaveText("frame 2 of 24");
  expect(await page.locator("body").innerText()).not.toMatch(/[→←]/);
  // The full blueprint is one switch away.
  await page.getByTestId("view-full").click();
  const glance = page.getByTestId("at-a-glance");
  await expect(glance).toContainText("24 scenes");
  await expect(page.getByTestId("risk-summary")).toContainText("may need a retry");
  await expect(glance.getByRole("listitem")).toHaveCount(24);
  const tabs = await page.getByRole("tab").allInnerTexts();
  expect(tabs).toEqual(["Overview", "Shots", "Characters", "Story & pacing", "Voice & edit", "All prompts", "How to use"]);
  // The tab row scrolls sideways (phones) without showing a scrollbar.
  const row = page.getByRole("tablist", { name: "Blueprint sections" });
  await expect(row).toHaveCSS("scrollbar-width", "none");
  await expect(row).toHaveCSS("overflow-x", "auto");
  // A timeline block opens that scene's card in Shots, with its prompt for the chosen tool beside it.
  await glance.getByRole("listitem").nth(2).click();
  await expect(page.getByTestId("tab-shots")).toHaveAttribute("aria-selected", "true");
  const cards = page.getByTestId("shot-card");
  await expect(cards).toHaveCount(24);
  await expect(cards.nth(2)).toContainText("Motion for Kling");
  await page.getByTestId("tool-hailuo").click();
  await expect(cards.nth(2)).toContainText("Motion for Hailuo");
  await page.reload();
  await expect(page.getByTestId("tool-hailuo")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("tab-howto").click();
  await expect(page.getByTestId("how-to-use").locator("li")).toHaveCount(6);
  await expect(page.getByTestId("how-to-use")).toContainText("Cut it together in CapCut using the edit notes.");
});
