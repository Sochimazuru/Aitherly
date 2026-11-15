import type { Metadata } from "next";
import Link from "next/link";
import { billing, type Plan } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { CheckCircle } from "@/components/icons";
import { cx } from "@/components/ui";
import { Band, ClosingCta, FeatureList, PageIntro, SiteHeader } from "@/components/site/marketing";
import { paymentsBadge } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Pricing", description: "Aitherly plans and credits: every plan includes all four modules and a monthly credit allowance. Runs only charge for the work they complete." };
export const dynamic = "force-dynamic";

const FEATURE_LABEL: Record<string, string> = {
  founder: "Founder Intelligence", design: "Design Studio", agents: "AI Agents", growth: "Growth",
  byok: "Bring your own provider key", exports: "Exports", team: "Team roles and permissions",
};
const SUMMARY: Record<string, string> = {
  starter: "Explore every module on one idea.",
  builder: "For a founder actively validating and launching.",
  studio: "For small teams running several ventures.",
};

interface CatalogRow { action: string; credits: number; description: string }

export default async function PricingPage() {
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
        <div className="mx-auto w-full max-w-[1320px] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
          {paymentsBadge() && <div role="note" className="mb-8 flex flex-col gap-1 rounded-2xl border border-[#c9a46a]/25 bg-[#c9a46a]/[0.06] px-5 py-4 text-sm sm:flex-row sm:items-center sm:gap-3">
            <span className="font-semibold text-[#e3c48f]">Pre-launch pricing</span>
            <span className="text-white/70">{paymentsBadge()}. Prices may change before launch.</span>
          </div>}
          <ul className="grid gap-4 lg:grid-cols-3">
            {list.map((p) => <PlanCard key={p.key} p={p} featured={p.key === "builder"} />)}
          </ul>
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

function PlanCard({ p, featured }: { p: Plan; featured: boolean }) {
  const price = p.price_cents === 0 ? "Free" : `$${(p.price_cents / 100).toFixed(0)}`;
  return (
    <li className={cx("flex flex-col rounded-2xl border p-7", featured ? "border-white/25 bg-white/[0.04]" : "border-white/[0.08]")}>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">{p.name}</h2>
        {featured && <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-black">Recommended</span>}
      </div>
      <p className="mt-2 text-sm text-muted">{SUMMARY[p.key] ?? ""}</p>
      <div className="mt-6 flex items-baseline gap-1.5">
        <span className="text-4xl font-semibold tracking-tight text-white">{price}</span>
        {p.price_cents > 0 && <span className="text-sm text-muted">per month</span>}
      </div>
      <p className="mt-1 text-sm text-white/70"><span className="metric text-white">{p.monthly_credits.toLocaleString("en-US")}</span> credits each month</p>
      <Link href="/login?mode=new" className={cx("mt-7 rounded-full py-3 text-center text-sm font-medium transition-opacity hover:opacity-90", featured ? "bg-white text-black" : "border border-white/15 text-white hover:bg-white/[0.06]")}>Start with {p.name}</Link>
      <ul className="mt-7 flex flex-col gap-3 border-t border-white/[0.06] pt-6 text-sm">
        {p.features.map((f) => <li key={f} className="flex items-center gap-2.5 text-white/80"><CheckCircle size={16} className="shrink-0 text-white/50" />{FEATURE_LABEL[f] ?? f}</li>)}
        <li className="flex items-center gap-2.5 text-white/80"><CheckCircle size={16} className="shrink-0 text-white/50" />{p.quotas.published_pages} published {p.quotas.published_pages === 1 ? "page" : "pages"}</li>
        <li className="flex items-center gap-2.5 text-white/80"><CheckCircle size={16} className="shrink-0 text-white/50" />{p.quotas.design_spaces} design spaces</li>
        <li className="flex items-center gap-2.5 text-white/80"><CheckCircle size={16} className="shrink-0 text-white/50" />Buyer panels up to {p.quotas.panel_size_max}</li>
      </ul>
    </li>
  );
}
