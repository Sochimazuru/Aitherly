import type { Metadata } from "next";
import { billing } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { PricingSection } from "@/components/pricing-section";
import { CheckIcon, MinusIcon } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { Band, ClosingCta, FeatureList, PageIntro, SiteHeader } from "@/components/site/marketing";
import { paymentsBadge } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Pricing", description: "Aitherly plans and credits: every plan includes all four modules and a monthly credit allowance. Runs only charge for the work they complete." };
export const dynamic = "force-dynamic";


const FEATURE_ROWS: [string, string][] = [["founder", "Founder Intelligence"], ["design", "Design Studio"], ["agents", "AI Agents"], ["growth", "Growth tools"], ["exports", "Exports"], ["team", "Team roles and permissions"], ["byok", "Bring your own AI provider key"]];
const QUOTA_ROWS: [string, string][] = [["published_pages", "Published pages"], ["design_spaces", "Design spaces"], ["panel_size_max", "Largest buyer panel"], ["members", "Team members"], ["ventures", "Ventures"]];

interface CatalogRow { action: string; credits: number; description: string }

export default async function PricingPage() {
  const signedIn = !!(await getUser());
  const { list, catalog } = await withTx({ role: "app_billing" }, async (tx) => ({
    list: await billing.plans(tx),
    catalog: await tx.many<CatalogRow>("SELECT action, credits, description FROM billing.price_catalog ORDER BY credits DESC, action"),
  }));
  return (
    <>
      <SiteHeader />
      <PageIntro eyebrow="Pricing" title="Simple plans. Credits you can see."
        body="Every plan includes the four modules and a monthly credit allowance. Runs reserve credits up front and only charge for the work they complete." />

      <section>
        <div className="mx-auto w-full max-w-[1320px] py-16 lg:py-20">
          {paymentsBadge() && <div role="note" className="mx-5 mb-8 flex sm:mx-8 lg:mx-auto lg:max-w-5xl flex-col gap-1 rounded-2xl border border-[#c9a46a]/25 bg-[#c9a46a]/[0.06] px-5 py-4 text-sm sm:flex-row sm:items-center sm:gap-3">
            <span className="font-semibold text-[#e3c48f]">Pre-launch pricing</span>
            <span className="text-white/70">{paymentsBadge()}. Prices may change before launch.</span>
          </div>}
          <PricingSection plans={list} signedIn={signedIn} heading={false} />
        </div>
      </section>

      <section aria-labelledby="compare" className="mx-auto w-full max-w-5xl px-5 pb-20 sm:px-8">
        <h2 id="compare" className="mb-6 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">Compare plans</h2>
        <div className="overflow-x-auto rounded-2xl border">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Plan comparison</caption>
            <thead className="bg-secondary/40 text-[12px] uppercase tracking-[0.08em] text-muted-foreground">
              <tr><th scope="col" className="px-5 py-3 font-medium">What you get</th>{list.map((p) => <th key={p.key} scope="col" className="px-5 py-3 text-center font-medium text-foreground">{p.name}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              <tr><th scope="row" className="px-5 py-3.5 font-normal text-foreground/85">Price</th>{list.map((p) => <td key={p.key} className="px-5 py-3.5 text-center">{p.price_cents ? `$${(p.price_cents / 100).toFixed(p.price_cents % 100 ? 2 : 0)} / month` : "Free"}</td>)}</tr>
              <tr><th scope="row" className="px-5 py-3.5 font-normal text-foreground/85">Credits every month</th>{list.map((p) => <td key={p.key} className="mono px-5 py-3.5 text-center">{p.monthly_credits.toLocaleString("en-US")}</td>)}</tr>
              {FEATURE_ROWS.filter(([k]) => list.some((p) => p.features.includes(k))).map(([k, label]) => (
                <tr key={k}><th scope="row" className="px-5 py-3.5 font-normal text-foreground/85">{label}</th>{list.map((p) => <td key={p.key} className="px-5 py-3.5 text-center">{p.features.includes(k) ? <CheckIcon aria-label="Included" className="mx-auto size-4 text-spruce" /> : <MinusIcon aria-label="Not included" className="mx-auto size-4 text-muted-foreground/50" />}</td>)}</tr>
              ))}
              {QUOTA_ROWS.filter(([k]) => list.some((p) => p.quotas[k] != null)).map(([k, label]) => (
                <tr key={k}><th scope="row" className="px-5 py-3.5 font-normal text-foreground/85">{label}</th>{list.map((p) => <td key={p.key} className="mono px-5 py-3.5 text-center">{p.quotas[k] ?? "–"}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Band tone="raised" eyebrow="Credits" title="What a credit buys." body="Credit prices depend on the kind of step, not on how long you wait. Calculations from your own inputs are free.">
        <div className="overflow-hidden rounded-2xl border border-white/[0.08]">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Credit cost per action</caption>
            <thead className="bg-white/[0.03] text-[12px] uppercase tracking-[0.08em] text-faint"><tr><th scope="col" className="px-5 py-3 font-medium">Action</th><th scope="col" className="px-5 py-3 text-right font-medium">Credits</th></tr></thead>
            <tbody className="divide-y divide-white/[0.06]">
              {catalog.map((c) => (
                <tr key={c.action}><td className="px-5 py-3.5 text-white/80">{c.description}</td><td className="metric px-5 py-3.5 text-right text-white">{c.credits}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Band>

      <Band eyebrow="Billing" title="How billing works.">
        <FeatureList items={[
          { title: "Billed monthly", body: "Paid plans renew every month from the day you subscribe. Your monthly credits arrive with each renewal." },
          { title: "Prices shown before you pay", body: "Prices are set in US dollars. If your card is charged in another currency, checkout shows the converted amount and the rate before you confirm." },
          { title: "Change or cancel any time", body: "Upgrade from Billing and usage in your workspace. Cancel to stop renewal: your plan stays active until the end of the period you paid for, then the workspace moves to Starter." },
          { title: "Secure checkout", body: "Payments run through Paystack's hosted checkout. Aitherly never sees or stores your card details." },
        ]} />
      </Band>

      <Band eyebrow="Fair use" title="You pay for work, not for failures.">
        <FeatureList items={[
          { title: "Reserved, then settled", body: "A run holds an estimate when it starts, charges for the steps completed and releases the rest when it ends." },
          { title: "Platform failures refunded", body: "If a run fails on our side without producing usable output, every credit it held is returned." },
          { title: "Your own key", body: "On plans with bring-your-own-key, steps on your key cost no credits. If your key fails, the run stops; it never switches to ours." },
          { title: "Top-ups", body: "Need more in a busy month? Add a credit pack from the billing page without changing plan." },
        ]} />
      </Band>

      <ClosingCta title="Try every module before you pick a plan." />
    </>
  );
}

