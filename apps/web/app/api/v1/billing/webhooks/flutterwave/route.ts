import type { NextRequest } from "next/server";
import { payments } from "@aitherly/core";

export const dynamic = "force-dynamic";

/**
 * flutterwave webhook. The signature is checked against the exact raw body before parsing; events are
 * de-duplicated by id and every payment is re-verified with the provider API before any grant.
 * Configure in the provider dashboard as: <WEB_URL>/api/v1/billing/webhooks/flutterwave
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const r = await payments.handleWebhook("flutterwave", raw, req.headers);
  return new Response(JSON.stringify({ ok: r.status === 200 }), { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
