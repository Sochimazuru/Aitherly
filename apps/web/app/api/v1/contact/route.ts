import type { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, legal, trackEvent } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { ensurePlatform } from "@aitherly/platform";
import { errorResponse, json, originOk } from "@/lib/server/api";

const TOPICS = ["general", "demo", "pricing", "partnership", "support", "press", "privacy", "billing"] as const;
const Body = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  company: z.string().trim().max(160).optional().default(""),
  topic: z.enum(TOPICS),
  message: z.string().trim().min(10).max(4000),
  consent: z.literal(true),
  website: z.string().max(0).optional(), // honeypot: must stay empty
});

// Per-process burst limiter by client address; the database enforces the durable per-email and global limits.
const hits = new Map<string, number[]>();
function burstLimited(key: string) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 5;
}

/** Public contact form. Stores the message and routes a copy to the business inbox for its topic when one is configured. */
export async function POST(req: NextRequest) {
  try {
    await ensurePlatform();
    if (!originOk(req)) throw new AppError("bad_origin", "Cross-site request refused");
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (burstLimited(ip)) return json({ error: { code: "rate_limited", message: "Too many messages. Try again in a few minutes." } }, 429);
    const b = Body.parse(await req.json());
    // Stored, and (when a business inbox is configured) a notification is queued in the same transaction.
    const out = await withTx({ role: "app_core" }, async (tx) => {
      const r = await tx.one<{ r: string }>("SELECT core.submit_contact($1,$2,$3,$4,$5,$6) AS r", [b.name, b.email, b.company, b.topic, b.message, b.consent]);
      if (r.r === "ok") await trackEvent(tx, { name: "contact_submitted", props: { topic: b.topic } });
      return { r: r.r, routed: r.r === "ok" ? await legal.routeContactMessage(tx, b) : false };
    });
    if (out.r === "rate_limited") return json({ error: { code: "rate_limited", message: "Too many messages from this address. Try again later." } }, 429);
    if (out.r !== "ok") return json({ error: { code: "validation_failed", message: "Some fields are invalid" } }, 422);
    return json({ ok: true, stored: true, routed: out.routed }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
