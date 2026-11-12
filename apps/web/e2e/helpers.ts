import { expect, type Page } from "@playwright/test";

export async function signInAs(page: Page, who: "maya" | "jonah" | "priya" | "sam" | "leo") {
  await page.goto("/login");
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.getByTestId(`demo-user-${who}`).click();
  await page.waitForURL(/\/w\/[^/]+/);
  return page.url().match(/\/w\/([^/?]+)/)![1];
}

/** Waits for a live run panel to reach a status (SSE-driven). */
export async function waitForRun(page: Page, status: string | RegExp, scope = page.getByTestId("run-live").last()) {
  await expect(scope).toHaveAttribute("data-status", status, { timeout: 180_000 });
}

/** Same-origin API call from the signed-in page (cookie auth, Origin header set by the browser). */
export async function apiCall(page: Page, path: string, init: { method?: string; body?: unknown; idempotent?: boolean } = {}) {
  return page.evaluate(async ({ path, init }) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (init.idempotent) headers["Idempotency-Key"] = crypto.randomUUID();
    const r = await fetch(path, { method: init.method ?? (init.body ? "POST" : "GET"), headers, body: init.body ? JSON.stringify(init.body) : undefined });
    const text = await r.text();
    return { status: r.status, body: text ? JSON.parse(text) : null };
  }, { path, init });
}
