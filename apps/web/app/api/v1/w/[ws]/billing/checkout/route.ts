import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { CheckoutBody } from "@aitherly/contracts";
import { MockPaymentProvider } from "@aitherly/core";
/** Mock checkout only: returns a local confirmation page. Nothing is charged. */
export const POST = route({ action: "billing.manage", body: CheckoutBody }, async ({ principal, params, body }) =>
  new MockPaymentProvider().createCheckout({ workspaceSlug: params.ws, workspaceId: principal.workspaceId, item: body as any }));
