import type { NextRequest } from "next/server";
import { z } from "zod";
import { billing, MockPaymentProvider, AppError } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { mockPaymentsEnabled } from "@aitherly/config";
import { errorResponse, json } from "@/lib/server/api";

const Event = z.object({ provider: z.literal("mock"), eventId: z.string().max(80), type: z.literal("checkout.completed"), workspaceId: z.string().uuid(), plan: z.string().max(40).optional(), topup: z.string().max(40).optional() });

/** Signature-verified, idempotent on the provider event id (no session). */
export async function POST(req: NextRequest) {
  try {
    if (!mockPaymentsEnabled()) throw new AppError("not_found", "Not found");
    const raw = await req.text();
    if (!new MockPaymentProvider().verifyWebhook(raw, req.headers.get("x-mock-signature"))) throw new AppError("forbidden", "Invalid signature");
    const ev = Event.parse(JSON.parse(raw));
    const result = await withTx({ role: "app_billing", workspaceId: ev.workspaceId }, (tx) => billing.applyProviderEvent(tx, ev));
    return json({ status: result });
  } catch (e) { return errorResponse(e); }
}
