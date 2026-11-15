import { route } from "@/lib/server/api";
import { AppError, payments } from "@aitherly/core";

/**
 * The amount the buyer will pay for a plan or credit pack: the USD price and, when the provider
 * collects in another currency, the converted amount and the exact rate used (server-side only).
 * Nothing is created; checkout then locks this rate by its id.
 */
export const GET = route({ action: "billing.manage" }, async ({ req, principal }) => {
  const u = new URL(req.url);
  const plan = u.searchParams.get("plan"), topup = u.searchParams.get("topup");
  const ok = (v: string | null) => v === null || /^[a-z0-9_]{2,40}$/.test(v);
  if (!ok(plan) || !ok(topup) || !!plan === !!topup) throw new AppError("validation_failed", "Choose a plan or a credit pack.");
  if (!payments.activeGateway()) return { priceAmountMinor: null, fx: null, mock: true };
  return payments.quoteCheckout(principal, plan ? { plan } : { topup: topup! });
});
