import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { withTx } from "@aitherly/db";

const body = z.object({ subject: z.string().min(3).max(300), email: z.string().email().max(200), reason: z.string().min(10).max(4000), website: z.string().max(0).optional() });
const recent = new Map<string, number[]>();

/** Public copyright/abuse report (takedown queue). Honeypot field + 5 reports per hour per address. */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now(); const hits = (recent.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (hits.length >= 5) return NextResponse.json({ error: { code: "rate_limited", message: "Too many reports. Email us instead." } }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: { code: "validation_failed", message: "Add the link or item, your email and what is wrong (at least 10 characters)." } }, { status: 422 });
  recent.set(ip, [...hits, now]);
  const id = await withTx({ role: "app_core" }, (tx) => tx.one<{ report_abuse: string }>("SELECT blueprint.report_abuse($1, $2, $3)", [parsed.data.subject, parsed.data.email, parsed.data.reason]));
  return NextResponse.json({ id: id.report_abuse });
}
