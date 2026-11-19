import type { Metadata } from "next";
import Link from "next/link";
import { billing, can } from "@aitherly/core";
import { blueprint } from "@aitherly/module-blueprint";
import { Badge, Card, Disclosure, KeyValue, PageHeader, Section, timeAgo } from "@/components/ui";
import { Checkout, CancelPlan } from "../../billing/checkout-buttons";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { paymentsBadge } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Credits & Billing" };
export const dynamic = "force-dynamic";

const naira = (kobo: number) => `₦${(kobo / 100).toLocaleString("en-NG")}`;
const REASON: Record<string, string> = { purchase: "Credits bought", consumption: "Blueprint", refund: "Refund (automatic)", admin_grant: "Added by Aitherly", library_unlock: "Library unlock", reversal: "Correction" };

export default async function BlueprintBilling({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const [e, ledger] = await wsTx(principal, "app_blueprint", async (tx) => [await blueprint.entitlements(tx, principal), await blueprint.ledger(tx, 50)] as const);
  const d = await wsTx(principal, "app_billing", async (tx) => ({
    plans: await tx.as("app_billing", () => tx.many<{ key: string; name: string; price_cents: number; currency: string; blueprint_monthly: number; features: string[] }>("SELECT key, name, price_cents, currency, blueprint_monthly, features FROM billing.plan WHERE active AND currency = 'NGN' ORDER BY position")),
    topups: await tx.as("app_billing", () => tx.many<{ key: string; name: string; credits: number; price_cents: number }>("SELECT key, name, credits, price_cents FROM billing.topup WHERE active AND kind = 'blueprint_credits' ORDER BY price_cents")),
    sub: await tx.as("app_billing", () => tx.maybe<{ status: string; period_end: string | null; plan_key: string }>("SELECT status, plan_key, to_char(period_end, 'DD Mon YYYY') AS period_end FROM billing.subscription")),
    current: await billing.currentPlan(tx),
  }));
  const canManage = can(principal, "billing.manage");
  const onPro = d.current.key === "bp_pro";
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("bpBilling")} actions={paymentsBadge() ? <Badge tone="ember">{paymentsBadge()}</Badge> : undefined} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="bp-billing-summary">
        <Card className="p-4"><KeyValue label="Plan" value={onPro ? "Student Pro" : d.current.key === "starter" ? "Breakdown (free)" : d.current.name}
          hint={onPro && d.sub?.period_end ? `${d.sub.status === "non_renewing" ? "Ends" : "Renews"} ${d.sub.period_end}` : "2 free breakdowns a month"} /></Card>
        <Card className="p-4"><KeyValue label="Blueprint credits" value={<span className="metric text-2xl">{e.credits}</span>} hint="Never expire" /></Card>
        <Card className="p-4"><KeyValue label="This month" value={e.plan.blueprintMonthly ? `${e.allowanceLeft} of ${e.plan.blueprintMonthly} left` : `${e.breakdownsLeft} of 2 breakdowns left`}
          hint={e.seat ? `Academy seat: ${e.seat.left} of ${e.seat.cap} left` : e.plan.blueprintMonthly ? "Student Pro blueprints reset monthly" : "Free breakdowns reset monthly"} /></Card>
      </div>
      <Section title="Buy credits" description="Pay in naira with Paystack. No dollar card needed. Credits never expire; unused credits are refundable within 7 days.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {d.topups.map((t) => (
            <Card key={t.key} className="flex flex-col gap-3 p-4" data-testid={`topup-${t.key}`}>
              <div className="flex flex-col"><span className="title-card">{t.name}</span><span className="caption">{t.credits === 1 ? "One full blueprint. No subscription." : `${naira(Math.round(t.price_cents / t.credits))} per blueprint`}</span></div>
              <span className="text-2xl font-semibold">{naira(t.price_cents)}</span>
              {canManage ? <Checkout ws={ws} item={{ topup: t.key }} label="Buy" /> : <span className="caption">Only owners can buy credits.</span>}
            </Card>
          ))}
        </div>
      </Section>
      <Section title="Student Pro" description="10 blueprints a month and the full library. Best value — 10 blueprints for the price of 5.4.">
        {d.plans.map((p) => (
          <Card key={p.key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1"><span className="title-card">{p.name} · {naira(p.price_cents)}/month</span>
              <ul className="flex flex-wrap gap-x-4 text-[13px] text-ink-2">{(p.features ?? []).map((f) => <li key={f}>{f}</li>)}</ul></div>
            {onPro ? (d.sub?.status === "non_renewing" ? <span className="caption">Ends on {d.sub.period_end}; it will not renew.</span> : canManage && d.sub?.period_end ? <CancelPlan ws={ws} endsOn={d.sub.period_end} /> : <Badge tone="spruce">Current plan</Badge>)
              : canManage ? <Checkout ws={ws} item={{ plan: p.key }} label="Get Student Pro" /> : null}
          </Card>
        ))}
      </Section>
      <Section title="Academies" description="Seats at ₦7,500/seat/month (min 20 seats) with a cohort dashboard, or pooled credits from ₦1,300/credit (1,000+).">
        <p className="text-[13px] text-ink-2">Academy plans are set up with you directly. <Link href="/contact?topic=academy" className="text-spruce underline underline-offset-4">Talk to us</Link> for pilot terms.</p>
      </Section>
      <Disclosure title="Credit history" summary="Every purchase, blueprint, unlock and automatic refund">
        {ledger.length ? <ul className="-my-3 divide-y divide-line">{ledger.map((l, i) => (
          <li key={i} className="flex items-center gap-3 py-2 text-[13px]"><span className="flex-1 text-ink-2">{REASON[l.reason] ?? l.reason}</span><span className="caption">{timeAgo(l.created_at)}</span>
            <span className={`mono w-14 text-right ${Number(l.delta) > 0 ? "text-spruce" : "text-ink"}`}>{Number(l.delta) > 0 ? "+" : ""}{Number(l.delta)}</span></li>))}</ul>
          : <p className="caption">No credit activity yet.</p>}
      </Disclosure>
      <p className="caption">Payments are governed by the <Link className="underline underline-offset-4" href="/legal/terms">Terms</Link> and the <Link className="underline underline-offset-4" href="/legal/refund">Refund Policy</Link>.</p>
    </div>
  );
}
