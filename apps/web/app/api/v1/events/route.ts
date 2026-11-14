import type { NextRequest } from "next/server";
import { z } from "zod";
import { trackEvent } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { ensurePlatform } from "@aitherly/platform";
import { json, originOk } from "@/lib/server/api";

/**
 * First-party, cookieless analytics beacon. Accepts only anonymous page views and FAQ search
 * result counts: no user id, IP address, cookie or device identifier is stored, and the
 * referrer is reduced to its hostname. Same-origin only, burst-limited per client.
 */
const Body = z.discriminatedUnion("name", [
  z.object({ name: z.literal("page_view"), path: z.string().max(200).regex(/^\/[^?#]*$/), referrer: z.string().max(500).optional() }),
  z.object({ name: z.literal("faq_search"), path: z.literal("/faq"), results: z.number().int().min(0).max(500) }),
]);
const hits = new Map<string, number[]>();
const limited = (k: string) => {
  const now = Date.now();
  const r = (hits.get(k) ?? []).filter((t) => now - t < 60_000);
  r.push(now); hits.set(k, r);
  if (hits.size > 10_000) hits.clear();
  return r.length > 60;
};
const host = (u?: string) => { try { return u ? new URL(u).hostname.slice(0, 120) : null; } catch { return null; } };

export async function POST(req: NextRequest) {
  if (!originOk(req)) return json({ ok: false }, 403);
  if (limited(req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local")) return json({ ok: false }, 429);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false }, 422);
  const b = parsed.data;
  await ensurePlatform();
  const own = host(req.nextUrl.origin);
  const ref = b.name === "page_view" ? host(b.referrer) : null;
  // Paths inside a workspace are reduced to their shape so ids and slugs are never stored.
  const path = b.path.replace(/^\/(w\/[^/]+|app)(?=\/|$)/, "/app").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ":id");
  await withTx({ role: "app_core" }, (tx) => trackEvent(tx, { name: b.name, path, referrer: ref && ref !== own ? ref : null, props: b.name === "faq_search" ? { results: b.results } : {} }));
  return json({ ok: true }, 202);
}
