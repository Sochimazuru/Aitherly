import { route } from "@/lib/server/api";
import { CheckoutBody } from "@aitherly/contracts";
import { AppError, MockPaymentProvider, payments, legal, trackEvent } from "@aitherly/core";
import { wsTx } from "@/lib/server/auth";
import { mockPaymentsEnabled } from "@aitherly/config";

/**
 * Starts a checkout. With a real provider configured (PAYMENTS_PROVIDER=paystack|flutterwave)
 * this returns the provider's hosted checkout URL; nothing is granted until the payment is
 * verified server-side. Without one, the local confirmation page is used and nothing is charged.
 */
export const POST = route({ action: "billing.manage", body: CheckoutBody }, async ({ req, principal, params, body, user }) => {
  // The buyer accepted the Terms and billing terms on the checkout control (acceptTerms: true, validated above).
  await wsTx(principal, "app_billing", async (tx) => {
    await legal.recordConsent(tx, { userId: user.user_id, workspaceId: principal.workspaceId, documents: ["terms", "billing"], context: "checkout",
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, userAgent: req.headers.get("user-agent") });
    await trackEvent(tx, { name: "checkout_started", userId: user.user_id, workspaceId: principal.workspaceId, props: "plan" in body ? { plan: body.plan } : { topup: body.topup } });
  });
  if (payments.activeGateway()) return payments.startCheckout(principal, { email: user.email }, "plan" in body ? { plan: body.plan } : { topup: body.topup }, body.fxRateId ?? null);
  if (!mockPaymentsEnabled()) throw new AppError("conflict", "Online payments are not enabled in this environment.");
  return new MockPaymentProvider().createCheckout({ workspaceSlug: params.ws, workspaceId: principal.workspaceId, item: ("plan" in body ? { plan: body.plan } : { topup: body.topup }) as any });
});
