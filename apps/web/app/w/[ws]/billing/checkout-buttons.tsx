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
export function Checkout({ ws, item, label, small, summary }: { ws: string; item: { plan?: string; topup?: string }; label: string; small?: boolean; summary?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [go, busy] = useAction(() => api<{ url: string }>(`/api/v1/w/${ws}/billing/checkout`, { body: { ...item, acceptTerms: true } }), {
    // Provider checkout is a full-page navigation to the provider's hosted page.
    onDone: (r) => (/^https?:\/\//.test(r.url) ? window.location.assign(r.url) : router.push(r.url)),
  });
  const isPlan = !!item.plan;
  return (
    <>
      <Button size={small ? "sm" : "md"} variant="secondary" onClick={() => { setAccepted(false); setOpen(true); }} data-testid={`checkout-${item.plan ?? item.topup}`}>{label}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={isPlan ? "Change plan" : "Buy credits"} description={summary}>
        <div className="flex flex-col gap-4 text-[13px] leading-6 text-ink-2">
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {isPlan ? <>
              <li>The plan renews every month at the price shown until you cancel.</li>
              <li>You can cancel at any time in Billing; the plan stays active until the end of the period you paid for.</li>
              <li>Monthly credits expire at the end of each billing period.</li>
            </> : <>
              <li>Credits are added once the payment is confirmed.</li>
              <li>Unused top-up credits can be refunded within 14 days of purchase.</li>
            </>}
          </ul>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} data-testid="checkout-accept" />
            <span>I agree to the <Link className="underline underline-offset-4" href="/legal/terms#billing" target="_blank">Terms of Service</Link>, including the billing, cancellation and refund terms, and I ask for access to start now.</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={!accepted} loading={busy} onClick={() => go()} data-testid="checkout-continue">Continue to payment</Button>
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
