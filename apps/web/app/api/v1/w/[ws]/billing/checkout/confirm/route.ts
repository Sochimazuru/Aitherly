import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { z } from "zod";
import { MockPaymentProvider } from "@aitherly/core";
import { env } from "@aitherly/config";
/**
 * Demo stand-in for the provider's hosted checkout: it signs a mock "checkout.completed"
 * event and delivers it to the webhook endpoint exactly as a provider would.
 */
export const POST = route({ action: "billing.manage", body: z.object({ session: z.string().regex(/^mock_cs_[a-z0-9]{20}$/), plan: z.string().optional(), topup: z.string().optional() }) },
  async ({ principal, body }) => {
    const mp = new MockPaymentProvider();
    const payload = JSON.stringify({ provider: "mock", eventId: `evt_${body.session}`, type: "checkout.completed", workspaceId: principal.workspaceId, plan: body.plan, topup: body.topup });
    const res = await fetch(`${env().WEB_URL}/api/v1/billing/webhooks/mock`, { method: "POST", headers: { "Content-Type": "application/json", "X-Mock-Signature": mp.sign(payload) }, body: payload });
    return res.ok ? await res.json() : { status: "failed" };
  });
