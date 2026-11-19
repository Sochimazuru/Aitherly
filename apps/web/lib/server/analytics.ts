import "server-only";
import { createHash } from "node:crypto";
import { env } from "@aitherly/config";

/**
 * Product funnel events (PostHog: visit → signup → upload_submitted → blueprint_delivered → pdf_downloaded), server-side.
 * Off unless POSTHOG_KEY is set. The user id is hashed; no content, file names or emails are sent. Never blocks a request.
 */
export function track(userId: string, event: string, props: Record<string, string | number | boolean> = {}) {
  const e = env();
  if (!e.POSTHOG_KEY) return;
  const distinct_id = createHash("sha256").update(`aitherly:${userId}`).digest("hex").slice(0, 32);
  void fetch(`${e.POSTHOG_HOST.replace(/\/$/, "")}/capture/`, { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(3000),
    body: JSON.stringify({ api_key: e.POSTHOG_KEY, event, distinct_id, properties: { ...props, environment: e.AITHERLY_ENV } }) }).catch(() => {});
}
