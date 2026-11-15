/**
 * End-to-end product journeys A–F in a real browser against the local stack.
 * Model providers are mocks; everything else (API, database, worker, SSE, site host) is real.
 */
import { test, expect } from "@playwright/test";
import { signInAs, waitForRun, apiCall } from "./helpers";

const SITE = process.env.SITE_HOST_URL ?? "http://localhost:4100";

test.describe.configure({ mode: "serial" });

test("Journey A · founder: register, venture, validation, assumptions, business plan", async ({ page }) => {
  const email = `founder-${Date.now()}@example.com`;
  await page.goto("/login");
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.getByRole("button", { name: "Create a new demo account" }).click();
  await page.getByLabel("Your name").fill("Rowan Avery");
  await page.getByLabel("Demo email").fill(email);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/onboarding/);
  await page.getByTestId("onb-workspace").fill("Rowan's studio");
  await page.getByTestId("onb-next").click();
  await page.getByTestId("onb-name").fill("Harbour Street Bakery");
  await page.getByTestId("onb-tagline").fill("Sourdough subscriptions delivered before 8am");
  await page.getByTestId("onb-problem").fill("Good bread sells out by 9am, so early shift workers never get any");
  await page.getByTestId("onb-customer").fill("Households near the high street who work early shifts");
  await page.getByTestId("onb-next").click();
  await page.getByTestId("onb-finish").click();
  await page.waitForURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Harbour Street Bakery" })).toBeVisible();
  const venture = new URL(page.url()).pathname;

  // Edit the brief and add an assumption.
  await page.getByLabel("Market").fill("Leith, Edinburgh");
  await page.getByTestId("save-brief").click();
  await expect(page.getByText(/Brief saved as version 2/)).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Statement").fill("Forty households will subscribe in the first month");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden(); // the form's text is still in the DOM while the dialog animates out
  await expect(page.getByText("Forty households will subscribe in the first month")).toBeVisible();

  // Run validation and inspect the results.
  await page.goto(`${venture}/validation`);
  await page.getByRole("button", { name: "Run validation" }).click();
  await waitForRun(page, "succeeded");
  await page.reload();
  await expect(page.getByText("Market analysis", { exact: true })).toBeVisible();
  await expect(page.getByText("Opportunity score", { exact: true })).toBeVisible();
  await expect(page.getByText("The status quo", { exact: true })).toBeVisible();

  // Numbers (deterministic, 0 credits), then compile the plan.
  await page.goto(`${venture}/numbers`);
  await page.getByLabel("Unit you sell").fill("loaf");
  await page.getByLabel("Price per unit ($)").fill("6");
  await page.getByTestId("save-numbers").click();
  await expect(page.getByText(/Numbers saved as version 1/)).toBeVisible();
  await page.goto(`${venture}/plan`);
  await page.getByRole("button", { name: "Compile business plan" }).click();
  await waitForRun(page, "succeeded");
  await page.reload();
  await expect(page.getByText("Computed verdict", { exact: true })).toBeVisible();
  await expect(page.getByText(/Business plan · version 1/)).toBeVisible();

  // Edit a section: a new version with history.
  await page.getByTestId("edit-plan").click();
  await page.getByLabel("Executive summary").fill("We bake at 4am and deliver before the first shift starts.");
  await page.getByTestId("save-plan").click();
  await expect(page.getByText(/Saved as version 2/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Version 2/ })).toBeVisible();
  await expect(page.getByText("We bake at 4am and deliver before the first shift starts.")).toBeVisible();
});

test("Journey B · design: space, generate, edit in the frame, save, reload, export", async ({ page }) => {
  await signInAs(page, "priya");
  await page.goto(`/app/design`);
  await page.getByTestId("new-space").click();
  await page.getByRole("dialog").getByLabel("Name").fill(`Booking app ${Date.now() % 10000}`);
  await page.getByRole("dialog").getByRole("button", { name: "Create space" }).click();
  await page.waitForURL(/\/design\/[0-9a-f-]{36}$/);
  await page.getByLabel("Description").fill("A landing page and a pricing page");
  await page.getByLabel("Screens").selectOption("2");
  await page.getByRole("button", { name: "Generate", exact: true }).click();
  await waitForRun(page, "succeeded");
  await page.reload();
  await expect(page.getByTestId("screen-card")).toHaveCount(2);
  await page.getByTestId("screen-card").first().click();
  await page.waitForURL(/\/screens\//);

  const frame = page.frameLocator('[data-testid="design-frame"]');
  await expect(page.locator('[data-testid="design-frame"][data-ready="true"]')).toBeVisible();
  await frame.locator("h1").first().click();
  const newTitle = `Bake once, sell all morning ${Date.now() % 1000}`;
  await page.getByTestId("inspector-text").fill(newTitle);
  await page.getByTestId("inspector-text").blur();
  await expect(frame.locator("h1").first()).toHaveText(newTitle);
  await expect(page.getByText("1 unsaved")).toBeVisible();
  await page.getByTestId("save-screen").click();
  await expect(page.getByText(/Saved as version 2/)).toBeVisible();

  // Undo is local; reload proves persistence of the saved version.
  await page.reload();
  await expect(page.locator('[data-testid="design-frame"][data-ready="true"]')).toBeVisible();
  await expect(page.frameLocator('[data-testid="design-frame"]').locator("h1").first()).toHaveText(newTitle);

  // Export: design JSON (layer-tree/1) and HTML.
  await page.getByTestId("export-menu").click();
  const [json] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-aitherly-design").click()]);
  expect(json.suggestedFilename()).toMatch(/\.aitherly-design\.json$/);
  const doc = JSON.parse(await (await json.createReadStream()).toArray().then((c) => Buffer.concat(c).toString()));
  expect(doc.schema).toBe("layer-tree/1");
  expect(JSON.stringify(doc.screens[0].tree)).toContain(newTitle);
  await page.getByTestId("export-menu").click();
  const [html] = await Promise.all([page.waitForEvent("download"), page.getByTestId("export-html").click()]);
  expect(html.suggestedFilename()).toMatch(/\.html$/);
});

test("Journey C · agents: start, live progress, result, history, input, stop and retry", async ({ page }) => {
  await signInAs(page, "maya");
  await page.goto(`/app/agents`);
  await page.getByRole("radio", { name: /Team channel/ }).click();
  await page.getByTestId("task-text").fill("Which number should we improve first, price or margin?");
  await page.getByTestId("start-task").click();
  await page.waitForURL(/\/app\/agents\/[0-9a-f-]{36}/);
  await expect(page.locator("ol[aria-label=Messages] li").filter({ hasText: /Analyst|Planner|Copywriter/ }).first()).toBeVisible({ timeout: 180_000 });
  await page.goto(`/app/runs`);
  await expect(page.getByRole("link", { name: "Team channel" }).first()).toBeVisible();

  // A run that asks a question, then gets stopped and retried.
  await page.goto(`/app/agents`);
  await page.getByRole("radio", { name: /Assistant/ }).click();
  await page.getByTestId("task-text").fill("Pricing help");
  await page.getByTestId("start-task").click();
  await page.waitForURL(/\/app\/agents\/[0-9a-f-]{36}/);
  await expect(page.getByText(/What outcome do you want/).first()).toBeVisible({ timeout: 180_000 });
  await page.getByTestId("thread-input").fill("A price that covers clay and firing with a healthy margin");
  await page.getByTestId("thread-input").press("Enter");
  await expect(page.getByText(/Plan for/).first()).toBeVisible({ timeout: 180_000 });

  await page.goto(`/app/agents`);
  await page.getByRole("radio", { name: /Assistant/ }).click();
  await page.getByTestId("task-text").fill("Help");
  await page.getByTestId("start-task").click();
  await page.waitForURL(/\/app\/agents\/[0-9a-f-]{36}/);
  await expect(page.getByText(/What outcome do you want/).first()).toBeVisible({ timeout: 180_000 });
  await page.getByRole("link", { name: "Assistant" }).last().click();
  await page.getByTestId("cancel-run").click();
  await expect(page.getByText("Stopped").first()).toBeVisible();
  await page.getByTestId("retry-run").click();
  await page.waitForURL(/\/runs\/[0-9a-f-]{36}$/);
  await expect(page.getByText(/Needs your reply|Queued|Running/).first()).toBeVisible();
});

test("Journey D · approvals: a pending request is approved, the run resumes, the decision is audited", async ({ page }) => {
  const ws = await signInAs(page, "jonah");
  // Create a fresh consequential request so the journey does not depend on seed state.
  const projects = (await apiCall(page, `/api/v1/w/${ws}/projects`)).body;
  const created = await apiCall(page, `/api/v1/w/${ws}/growth/pages`, { body: { projectId: projects[0].id, title: `Approval check ${Date.now() % 100000}` } });
  expect(created.status).toBe(201);
  const pub = await apiCall(page, `/api/v1/w/${ws}/growth/pages/${created.body.id}/publish`, { method: "POST", idempotent: true });
  expect(pub.status).toBe(202);
  await expect.poll(async () => (await apiCall(page, `/api/v1/w/${ws}/runs/${pub.body.runId}`)).body.run.status, { timeout: 120_000 }).toBe("waiting_approval");
  await page.goto(`/app/approvals`);
  const card = page.getByTestId("approval-card").first();
  await expect(card).toBeVisible();
  await card.getByTestId("approve").click();
  await expect(page.getByText(/Approved\. The agent is resuming/)).toBeVisible();
  await expect.poll(async () => (await apiCall(page, `/api/v1/w/${ws}/approvals?status=approved`)).body.length, { timeout: 60_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await apiCall(page, `/api/v1/w/${ws}/runs/${pub.body.runId}`)).body.run.status, { timeout: 120_000 }).toBe("succeeded");
  await page.goto(`/app/settings`);
  await expect(page.getByText("approval.approved").first()).toBeVisible();
});

test("Journey E · growth: page, edit, publish with approval, opt-in, outreach draft, nothing sent", async ({ page, request }) => {
  const ws = await signInAs(page, "maya");
  await page.goto(`/app/growth/sites`);
  await page.getByTestId("new-page").click();
  await page.getByRole("dialog").getByLabel("Page title").fill(`Early birds ${Date.now() % 10000}`);
  await page.getByRole("dialog").getByRole("button", { name: "Create page" }).click();
  await page.waitForURL(/\/growth\/pages\//);
  const headline = `Wheel time that fits after work ${Date.now() % 1000}`;
  await page.getByTestId("page-headline").fill(headline);
  await page.getByTestId("save-page").click();
  await expect(page.getByText("Saved").first()).toBeVisible();
  await page.getByRole("button", { name: "Publish page" }).click();
  await waitForRun(page, "waiting_approval");

  // An owner approves it in the inbox.
  await page.goto(`/app/approvals`);
  await page.getByTestId("approval-card").filter({ hasText: "landing page" }).first().getByTestId("approve").click();
  await expect(page.getByText(/Approved/)).toBeVisible();
  const pages = await apiCall(page, `/api/v1/w/${ws}/growth/pages`);
  const mine = pages.body.find((p: any) => p.title.startsWith("Early birds"));
  await expect.poll(async () => (await apiCall(page, `/api/v1/w/${ws}/growth/pages/${mine.id}`)).body.status, { timeout: 120_000 }).toBe("published");

  // A visitor opts in on the local site host (no scripts on that page).
  const live = await request.get(`${SITE}/p/${mine.slug}`);
  expect(live.status()).toBe(200);
  expect(await live.text()).toContain(headline);
  expect(live.headers()["content-security-policy"]).toContain("default-src 'none'");
  expect(await live.text()).not.toMatch(/<script/i);
  const noConsent = await request.post(`${SITE}/p/${mine.slug}/join`, { form: { email: "visitor@example.com" }, maxRedirects: 0 });
  expect(noConsent.status()).toBe(400);
  const join = await request.post(`${SITE}/p/${mine.slug}/join`, { form: { email: "visitor@example.com", name: "Sam Visitor", consent: "yes" }, maxRedirects: 0 });
  expect(join.status()).toBe(303);
  await expect.poll(async () => (await apiCall(page, `/api/v1/w/${ws}/growth/pages/${mine.id}/entries`)).body.length, { timeout: 60_000 }).toBe(1);

  // Outreach drafts: generated, editable, marked sent by the founder, never sent by Aitherly.
  await page.goto(`/app/growth/outreach`);
  await page.getByTestId("draft-outreach").click();
  await page.getByRole("dialog").getByLabel("Who are you writing to?").fill("Owners of independent coffee shops");
  await page.getByRole("dialog").getByRole("button", { name: /Draft/ }).click();
  await waitForRun(page, "succeeded");
  await page.reload();
  const card = page.getByTestId("draft-card").first();
  await expect(card).toBeVisible();
  await card.getByTestId("mark-sent").click();
  await expect(page.getByText(/Aitherly did not send anything/)).toBeVisible();
  const drafts = (await apiCall(page, `/api/v1/w/${ws}/growth/drafts`)).body;
  expect(drafts.some((d: any) => d.status === "sent_manually")).toBe(true);
});

test("Journey F · security: no cross-workspace access through URLs or the API", async ({ page, browser }) => {
  // Collect workspace A identifiers as Maya.
  const wsA = await signInAs(page, "maya");
  const projectsA = (await apiCall(page, `/api/v1/w/${wsA}/projects`)).body;
  const runA = (await apiCall(page, `/api/v1/w/${wsA}/runs`)).body[0];
  const spacesA = (await apiCall(page, `/api/v1/w/${wsA}/design/spaces`)).body;

  // Leo belongs only to workspace B.
  const ctxB = await browser.newContext();
  const pB = await ctxB.newPage();
  const wsB = await signInAs(pB, "leo");
  expect(wsB).not.toBe(wsA);
  // Changing the URL to workspace A's slug: not found, existence not disclosed.
  const page404 = await pB.goto(`/w/${wsA}`);
  expect(page404?.status()).toBe(404);
  // Forging the active-workspace cookie does not grant access either: membership is checked on every request.
  const origin = new URL(pB.url()).origin;
  await ctxB.clearCookies({ name: "aitherly_ws" });
  await ctxB.addCookies([{ name: "aitherly_ws", value: wsA, domain: new URL(origin).hostname, path: "/" }]);
  const forged = await pB.goto("/app");
  expect(forged?.status()).toBe(404);
  expect(await pB.getByText("Kiln & Keep").count()).toBe(0);
  // Asking the select endpoint for a workspace you are not a member of changes nothing.
  await pB.goto(`/api/v1/workspaces/select?slug=${wsA}&next=/app`);
  expect(new URL(pB.url()).pathname).toBe("/app");
  expect((await ctxB.cookies()).find((c) => c.name === "aitherly_ws")?.value).toBe(wsA);
  await ctxB.clearCookies({ name: "aitherly_ws" });
  await ctxB.addCookies([{ name: "aitherly_ws", value: wsB, domain: new URL(origin).hostname, path: "/" }]);
  expect((await apiCall(pB, `/api/v1/w/${wsA}/projects`)).status).toBe(404);
  // Using A's record ids inside B's workspace: RLS hides them.
  expect((await apiCall(pB, `/api/v1/w/${wsB}/projects/${projectsA[0].id}`)).status).toBe(404);
  expect((await apiCall(pB, `/api/v1/w/${wsB}/runs/${runA.id}`)).status).toBe(404);
  expect((await apiCall(pB, `/api/v1/w/${wsB}/design/spaces/${spacesA[0].id}`)).status).toBe(404);
  expect((await apiCall(pB, `/api/v1/w/${wsB}/projects/${projectsA[0].id}`, { method: "PATCH", body: { name: "pwned" } })).status).toBe(404);
  expect((await apiCall(pB, `/api/v1/w/${wsB}/runs/${runA.id}/cancel`, { method: "POST" })).status).toBe(404);
  const pageB404 = await pB.goto(`/w/${wsB}/ventures/${projectsA[0].id}`);
  expect(pageB404?.status()).toBe(404);
  // Starting a run against A's venture from B fails without creating anything.
  const r = await apiCall(pB, `/api/v1/w/${wsB}/runs`, { body: { agent: "agents.analyst", projectId: projectsA[0].id, input: { text: "hi" } }, idempotent: true });
  expect(r.status).toBe(404);
  await ctxB.close();

  // Role and request checks.
  const ctxV = await browser.newContext();
  const pV = await ctxV.newPage();
  await signInAs(pV, "sam"); // viewer in A
  const approvals = (await apiCall(page, `/api/v1/w/${wsA}/approvals`)).body;
  if (approvals[0]) expect((await apiCall(pV, `/api/v1/w/${wsA}/approvals/${approvals[0].id}`, { body: { decision: "approve" } })).status).toBe(403);
  expect((await apiCall(pV, `/api/v1/w/${wsA}/projects`, { body: { name: "Viewer venture" } })).status).toBe(403);
  await ctxV.close();
  // ADR-021: module-only agents cannot be started through the generic endpoint.
  expect((await apiCall(page, `/api/v1/w/${wsA}/runs`, { body: { agent: "founder.buyer_panel", input: { size: 10 } }, idempotent: true })).status).toBe(403);
  // Run-starting requests require an Idempotency-Key.
  expect((await apiCall(page, `/api/v1/w/${wsA}/runs`, { body: { agent: "agents.analyst", input: { text: "x" } } })).status).toBe(422);
  // Unauthenticated and cross-site requests are refused.
  const anon = await browser.newContext();
  const pa = await anon.newPage();
  await pa.goto("/login");
  expect((await apiCall(pa, `/api/v1/w/${wsA}/projects`)).status).toBe(401);
  await anon.close();
  const cross = await page.request.post(`/api/v1/w/${wsA}/projects`, { data: { name: "csrf" }, headers: { Origin: "https://evil.example" } });
  expect(cross.status()).toBe(403);
});
