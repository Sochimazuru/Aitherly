import { route } from "@/lib/server/api";
import { CheckoutBody } from "@aitherly/contracts";
import { AppError, MockPaymentProvider, payments } from "@aitherly/core";
import { mockPaymentsEnabled } from "@aitherly/config";

/**
 * Starts a checkout. With a real provider configured (PAYMENTS_PROVIDER=paystack|flutterwave)
 * this returns the provider's hosted checkout URL; nothing is granted until the payment is
 * verified server-side. Without one, the local confirmation page is used and nothing is charged.
 */
export const POST = route({ action: "billing.manage", body: CheckoutBody }, async ({ principal, params, body, user }) => {
  if (payments.activeGateway()) return payments.startCheckout(principal, { email: user.email }, body as { plan?: string; topup?: string });
  if (!mockPaymentsEnabled()) throw new AppError("conflict", "Online payments are not enabled in this environment.");
  return new MockPaymentProvider().createCheckout({ workspaceSlug: params.ws, workspaceId: principal.workspaceId, item: body as any });
});
