"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Dialog, useAction } from "@/components/ui/client";
import { api } from "@/lib/client/api";

/**
 * Checkout with an explicit acceptance step: the buyer sees what renews and how to cancel, and
 * ticks the Terms (including billing and refund terms) before anything is started. The server
 * refuses a checkout without acceptTerms and records the accepted versions.
 */
type Quote = { priceAmountMinor: number | null; priceCurrency?: string; amountMinor?: number; currency?: string; mock?: boolean;
  fx: { rateId: string; rate: string; source: string; sourceUrl: string; fetchedAt: string; sourceUpdatedAt: string | null } | null };
const money = (minor: number, currency: string) => new Intl.NumberFormat(currency === "NGN" ? "en-NG" : "en-US", { style: "currency", currency, minimumFractionDigits: currency === "NGN" ? 0 : 2, maximumFractionDigits: currency === "NGN" ? 0 : 2 }).format(minor / 100);

export function Checkout({ ws, item, label, small, summary }: { ws: string; item: { plan?: string; topup?: string }; label: string; small?: boolean; summary?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const query = item.plan ? `plan=${encodeURIComponent(item.plan)}` : `topup=${encodeURIComponent(item.topup ?? "")}`;
  const loadQuote = () => {
    setQuote(null); setQuoteError(null);
    api<Quote>(`/api/v1/w/${ws}/billing/quote?${query}`).then(setQuote, (e: Error) => setQuoteError(e.message));
  };
  const [go, busy] = useAction(() => api<{ url: string }>(`/api/v1/w/${ws}/billing/checkout`, { body: { ...item, acceptTerms: true, ...(quote?.fx ? { fxRateId: quote.fx.rateId } : {}) } }), {
    // Provider checkout is a full-page navigation to the provider's hosted page.
    onDone: (r) => (/^https?:\/\//.test(r.url) ? window.location.assign(r.url) : router.push(r.url)),
    // The rate behind the shown amount expired: show the updated amount before anything is paid.
    onError: () => loadQuote(),
  });
  const isPlan = !!item.plan;
  const ready = !!quote && (quote.mock || quote.priceAmountMinor !== null);
  return (
    <>
      <Button size={small ? "sm" : "md"} variant="secondary" onClick={() => { setAccepted(false); setOpen(true); loadQuote(); }} data-testid={`checkout-${item.plan ?? item.topup}`}>{label}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={isPlan ? "Change plan" : "Buy credits"} description={summary}>
        <div className="flex flex-col gap-4 text-[13px] leading-6 text-ink-2">
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {isPlan ? <>
              <li>The plan renews every month at the price shown until you cancel.</li>
              <li>You can cancel at any time in Billing; the plan stays active until the end of the month you paid for (not pro-rated).</li>
              <li>Monthly blueprints reset each month; unused blueprints don't roll over.</li>
            </> : <>
              <li>Credits are added once the payment is confirmed. They never expire.</li>
              <li>Unused credits are refundable within 7 days of purchase; used blueprints aren't.</li>
            </>}
          </ul>
          {quote && !quote.mock && quote.priceAmountMinor !== null && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3" data-testid="checkout-summary">
              <dt className="text-muted">{isPlan ? "Plan price" : "Price"}</dt><dd className="text-right text-white" data-testid="checkout-price">{money(quote.priceAmountMinor, quote.priceCurrency ?? "USD")}{isPlan ? " / month" : ""}</dd>
              {quote.fx && <>
                <dt className="text-muted">Exchange rate</dt><dd className="text-right" data-testid="checkout-rate">1 USD = {money(Math.round(Number(quote.fx.rate) * 100), quote.currency!)}</dd>
                <dt className="font-medium text-white">Amount payable</dt><dd className="text-right font-medium text-white" data-testid="checkout-payable">{money(quote.amountMinor!, quote.currency!)}</dd>
              </>}
            </dl>
          )}
          {quote?.fx && (
            <p className="text-[12px] leading-5 text-muted" data-testid="checkout-fx-note">
              Your {isPlan ? "subscription is" : "credits are"} priced in USD. Your payment will be processed in Nigerian Naira using the current exchange rate
              ({quote.fx.source}, updated {new Date(quote.fx.sourceUpdatedAt ?? quote.fx.fetchedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC).
              {isPlan ? " Monthly renewals are charged at the same Naira amount." : ""} Your bank may apply its own conversion or card fees.
            </p>
          )}
          {!quote && !quoteError && <p className="text-[12px] text-muted" data-testid="checkout-quote-loading">Calculating the amount payable…</p>}
          {quoteError && <p className="text-[13px] text-danger" role="alert" data-testid="checkout-quote-error">{quoteError} <button type="button" className="underline underline-offset-4" onClick={loadQuote}>Try again</button></p>}
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} data-testid="checkout-accept" />
            <span>I agree to the <Link className="underline underline-offset-4" href="/legal/terms" target="_blank">Terms of Service</Link>, including the billing, cancellation and refund terms, and I ask for access to start now.</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" celebrate="Almost there!" disabled={!accepted || !ready} loading={busy} onClick={() => go()} data-testid="checkout-continue">{quote?.fx && quote.amountMinor ? `Pay ${money(quote.amountMinor, quote.currency!)}` : quote && !quote.mock && quote.priceAmountMinor ? `Pay ${money(quote.priceAmountMinor, quote.priceCurrency ?? "NGN")}` : "Continue to payment"}</Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

/** Cancels renewal of the current paid plan. It stays active until the end of the paid period. */
export function CancelPlan({ ws, endsOn }: { ws: string; endsOn: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cancel, busy] = useAction(() => api<{ status: string; endsOn: string }>(`/api/v1/w/${ws}/billing/subscription/cancel`, { body: {} }), {
    success: (r) => `Your plan will not renew. It stays active until ${r.endsOn}.`,
    onDone: () => { setOpen(false); router.refresh(); },
  });
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} data-testid="cancel-plan">Cancel plan</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Cancel your plan?" description={`Your plan stays active until ${endsOn}. After that the workspace moves to the free Starter plan. Your content is kept.`}>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>Keep plan</Button>
          <Button variant="primary" loading={busy} onClick={() => cancel()} data-testid="cancel-plan-confirm">Cancel renewal</Button>
        </div>
      </Dialog>
    </>
  );
}
