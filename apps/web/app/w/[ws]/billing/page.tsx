import type { Metadata } from "next";
import { billing, can } from "@aitherly/core";
import { getAgent, usageSummary } from "@aitherly/infra";
import { Badge, Card, CardHeader, Credits, Disclosure, KeyValue, PageHeader, Section, cx, timeAgo } from "@/components/ui";
import { intro } from "@/lib/sections";
import { requireWorkspace, wsTx } from "@/lib/server/auth";
import { Checkout, CancelPlan } from "./checkout-buttons";
import { paymentsNote } from "@/lib/server/site-facts";
import Link from "next/link";
import { paymentsBadge } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Billing & Usage" };

type PaymentLine = { reference: string; kind: string; plan_key: string | null; topup_key: string | null; status: string; mode: string; amount_minor: number; currency: string;
  refunded_minor: number; price_amount_minor: number | null; price_currency: string | null; fx_rate: number | null; created_at: string };
const money = (minor: number, cur: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: cur === "NGN" ? 0 : 2 }).format(minor / 100);
const PAY_STATUS: Record<string, { label: string; tone: "spruce" | "amber" | "neutral" | "ember" }> = {
  success: { label: "Paid", tone: "spruce" }, initialized: { label: "Pending", tone: "neutral" }, failed: { label: "Failed", tone: "ember" },
  abandoned: { label: "Not completed", tone: "amber" }, refunded: { label: "Refunded", tone: "neutral" }, partially_refunded: { label: "Partly refunded", tone: "neutral" },
};
const usd = (c: number) => (c === 0 ? "Free" : `$${(c / 100).toFixed(0)}`);

export default async function Billing({ params }: { params: Promise<{ ws: string }> }) {
  const { ws } = await params;
  const { principal } = await requireWorkspace(ws);
  const d = await wsTx(principal, "app_billing", async (tx) => ({
    bal: await billing.balance(tx), plan: await billing.currentPlan(tx), plans: await billing.plans(tx), topups: await billing.topups(tx),
    grants: await tx.as("app_billing", () => tx.many("SELECT * FROM billing.credit_grant ORDER BY created_at DESC")),
    ledger: await tx.as("app_billing", () => tx.many("SELECT l.*, g.bucket FROM billing.ledger_entry l LEFT JOIN billing.credit_grant g ON g.id = l.grant_id ORDER BY l.at DESC, l.id DESC LIMIT 60")),
    quotas: await tx.as("app_billing", () => tx.many("SELECT * FROM billing.quota_usage ORDER BY quota_key")),
    sub: await tx.as("app_billing", () => tx.maybe<{ status: string; period_end: string | null }>("SELECT status, to_char(period_end, 'DD Mon YYYY') AS period_end FROM billing.subscription")),
    holds: await tx.as("app_billing", () => tx.many("SELECT action, amount_held, created_at FROM billing.reservation WHERE status = 'held' AND parent_reservation_id IS NULL ORDER BY created_at DESC")),
    payments: await tx.as("app_billing", () => tx.many<PaymentLine>(
      `SELECT reference, kind, plan_key, topup_key, status, mode, amount_minor, currency, refunded_minor, price_amount_minor, price_currency, fx_rate, created_at
         FROM billing.payment WHERE status <> 'initialized' OR created_at > now() - interval '1 day' ORDER BY created_at DESC LIMIT 25`)),
  }));
  const daily = await wsTx(principal, "app_runtime", (tx) => usageSummary(tx, 30));
  const max = Math.max(1, ...daily.map((x) => x.credits));
  const canManage = can(principal, "billing.manage");
  return (
    <div className="flex flex-col gap-8">
      <PageHeader {...intro("billing")}
        actions={paymentsBadge() ? <Badge tone="ember">{paymentsBadge()}</Badge> : undefined} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="billing-summary">
        <Card className="p-4"><KeyValue label="Current plan" value={d.plan.name} hint={`${d.plan.monthly_credits.toLocaleString("en-US")} credits a month${d.sub?.period_end ? ` · ${d.sub.status === "non_renewing" ? "ends" : "renews"} ${d.sub.period_end}` : ""}`} /></Card>
        <Card className="p-4"><KeyValue label="Available now" value={<Credits value={d.bal.available} />} hint="Unexpired grants minus holds" /></Card>
        <Card className="p-4"><KeyValue label="Held by running work" value={<Credits value={d.bal.held} />} hint={`${d.holds.length} open reservation${d.holds.length === 1 ? "" : "s"}`} /></Card>
        <Card className="p-4"><KeyValue label="Used in 30 days" value={<Credits value={daily.reduce((s, x) => s + x.credits, 0)} />} hint={`${daily.reduce((s, x) => s + x.runs, 0)} runs`} /></Card>
      </div>
      <p className="caption -mt-4">Credits are held when work starts, charged for what it actually used, and the rest is released. Work that fails on our side and produces nothing is refunded in full.</p>
      <Section title="Plans and credit top-ups" description={`Prices are monthly, in US dollars, and billed in Nigerian Naira at the rate shown before you pay. ${paymentsNote()}`}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {d.plans.map((p) => (
            <Card key={p.key} className={cx("flex flex-col gap-3 p-4", p.key === d.plan.key && "border-spruce")}>
              <div className="flex items-center justify-between"><span className="title-card">{p.name}</span>{p.key === d.plan.key && <Badge tone="spruce">Current</Badge>}</div>
              {p.key === d.plan.key && p.price_cents > 0 && d.sub && (d.sub.status === "non_renewing"
                ? <p className="caption" data-testid="plan-ending">Ends on {d.sub.period_end}; it will not renew.</p>
                : d.sub.period_end && <div className="flex items-center justify-between gap-2"><span className="caption">Renews on {d.sub.period_end}</span>{canManage && <CancelPlan ws={ws} endsOn={d.sub.period_end} />}</div>)}
              <div><span className="text-2xl font-semibold">{usd(p.price_cents)}</span>{p.price_cents > 0 && <span className="caption"> a month</span>}</div>
              <ul className="flex flex-col gap-1 text-[13px] text-ink-2"><li>{p.monthly_credits.toLocaleString("en-US")} credits a month</li><li>Panels up to {p.quotas.panel_size_max} personas</li><li>{p.quotas.published_pages} published page{p.quotas.published_pages === 1 ? "" : "s"}</li><li>{p.byok ? "Bring your own model key" : "Platform model only"}</li></ul>
              {canManage && p.key !== d.plan.key && <Checkout ws={ws} item={{ plan: p.key }} label={`Switch to ${p.name}`} />}
            </Card>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          {d.topups.map((t: any) => (
            <Card key={t.key} className="flex items-center gap-4 p-3">
              <div className="flex flex-col"><span className="text-[13px] font-medium">{t.name}</span><span className="caption">{usd(t.price_cents)} · {t.expires_days ? `expires after ${t.expires_days} days` : "never expires"}</span></div>
              {canManage && <Checkout ws={ws} item={{ topup: t.key }} label="Buy" small />}
            </Card>
          ))}
        </div>
        {!canManage && <p className="caption">Only owners can change the plan or buy credits.</p>}
        <p className="caption">Billing is governed by the <Link className="underline underline-offset-4" href="/legal/terms#billing">Terms of Service</Link>. Payment data is handled as described in the <Link className="underline underline-offset-4" href="/legal/privacy">Privacy Policy</Link>. Questions about plans and credits: <Link className="underline underline-offset-4" href="/faq#topic-billing">Billing FAQ</Link>.</p>
      </Section>
      <Card>
        <CardHeader title="Credit usage" meta="Credits charged per day, last 30 days (settled amounts only)" />
        <div className="flex h-36 items-end gap-1 p-4" role="img" aria-label="Daily credits">
          {daily.map((x) => <div key={x.day} title={`${x.day}: ${x.credits} credits`} className={cx("flex-1 rounded-sm", x.credits ? "bg-spruce/80" : "bg-paper-2")} style={{ height: `${Math.max(3, (x.credits / max) * 100)}%` }} />)}
        </div>
      </Card>
      <Section title="Payment history" description="Every payment, its USD price, the exchange rate used and the amount charged.">
        {d.payments.length ? (
          <div className="card overflow-x-auto" data-testid="payment-history">
            <table className="w-full min-w-[680px] text-[13px]">
              <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">When</th><th className="px-2 font-medium">Item</th><th className="px-2 font-medium">Status</th><th className="px-2 text-right font-medium">Price</th><th className="px-2 text-right font-medium">Rate</th><th className="px-4 text-right font-medium">Charged</th></tr></thead>
              <tbody className="divide-y divide-line">{d.payments.map((p) => {
                const st = PAY_STATUS[p.status] ?? { label: p.status, tone: "neutral" as const };
                const item = p.topup_key ? (d.topups.find((t: any) => t.key === p.topup_key)?.name ?? "Credit top-up") : `${d.plans.find((x) => x.key === p.plan_key)?.name ?? "Plan"}${p.kind === "renewal" ? " renewal" : ""}`;
                return (
                  <tr key={p.reference}>
                    <td className="px-4 py-2 text-muted">{timeAgo(p.created_at)}</td>
                    <td className="px-2 text-ink-2">{item}{p.mode === "test" && <span className="caption"> · test</span>}</td>
                    <td className="px-2"><Badge tone={st.tone}>{st.label}</Badge></td>
                    <td className="mono px-2 text-right">{p.price_amount_minor != null && p.price_currency ? money(Number(p.price_amount_minor), p.price_currency) : "—"}</td>
                    <td className="mono px-2 text-right text-muted">{p.fx_rate ? `${Number(p.fx_rate).toLocaleString("en-US", { maximumFractionDigits: 4 })} ${p.currency}/${p.price_currency}` : "—"}</td>
                    <td className="mono px-4 text-right">{money(Number(p.amount_minor), p.currency)}{Number(p.refunded_minor) > 0 && <span className="caption block">refunded {money(Number(p.refunded_minor), p.currency)}</span>}</td>
                  </tr>);
              })}</tbody>
            </table>
          </div>
        ) : <p className="caption">No payments yet.</p>}
      </Section>
      <Disclosure title="Where your credits come from" summary="Credit buckets with their expiry, and this month's plan quotas">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Credit buckets" meta="Soonest-expiring credits are used first" />
          <ul className="divide-y divide-line">{d.grants.map((g: any) => (
            <li key={g.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
              <Badge tone={g.bucket === "topup" ? "slate" : g.bucket === "monthly" ? "spruce" : "neutral"}>{g.bucket}</Badge>
              <span className="flex-1 text-ink-2">{g.source === "allowance" ? "Plan allowance" : g.source.startsWith("mock") ? "Test checkout" : g.source === "seed" ? "Welcome credits" : g.source}</span>
              <span className="mono">{g.remaining}<span className="text-faint">/{g.amount}</span></span>
              <span className="caption w-28 text-right">{g.expires_at ? `expires ${new Date(g.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "no expiry"}</span>
            </li>))}</ul>
        </Card>
        <Card>
          <CardHeader title="Quotas this month" />
          {d.quotas.length ? <ul className="divide-y divide-line">{d.quotas.map((q: any) => (
            <li key={q.quota_key} className="flex flex-col gap-1.5 px-4 py-3 text-[13px]"><div className="flex justify-between"><span>{q.quota_key.replace(/_/g, " ")}</span><span className="mono">{q.used}{q.reserved ? `+${q.reserved}` : ""}/{q.limit_value}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-paper-2"><div className="h-full rounded-full bg-ink" style={{ width: `${((q.used + q.reserved) / q.limit_value) * 100}%` }} /></div></li>))}</ul>
            : <p className="caption p-4">Quotas appear when you first publish a page.</p>}
          <div className="border-t border-line px-4 py-3 text-[12.5px] text-muted">Plan limits: {Object.entries(d.plan.quotas).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(" · ")}</div>
        </Card>
      </div>
      </Disclosure>
      <Disclosure title="Credit ledger" summary="Every grant, charge and expiry. The ledger always adds up to your balance.">
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[620px] text-[13px]">
            <thead><tr className="border-b border-line text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">When</th><th className="px-2 font-medium">Kind</th><th className="px-2 font-medium">Memo</th><th className="px-4 text-right font-medium">Credits</th></tr></thead>
            <tbody className="divide-y divide-line">{d.ledger.map((l: any) => (
              <tr key={l.id}><td className="px-4 py-2 text-muted">{timeAgo(l.at)}</td><td className="px-2"><Badge tone={l.kind === "grant" ? "spruce" : l.kind === "expire" ? "amber" : "neutral"}>{l.kind}</Badge></td><td className="px-2 text-ink-2">{friendlyMemo(l.memo)}</td><td className={cx("mono px-4 text-right", l.amount > 0 ? "text-spruce" : "text-ink")}>{l.amount > 0 ? "+" : ""}{l.amount}</td></tr>))}</tbody>
          </table>
        </div>
      </Disclosure>
    </div>
  );
}

/** Ledger memos keep internal agent keys for the audit trail; show the specialist's name instead. */
function friendlyMemo(memo: string | null) {
  return (memo ?? "").replace(/\b(?:founder|agents|design|growth)\.[a-z_]+\b/g, (k) => getAgent(k)?.displayName ?? "AI task");
}
