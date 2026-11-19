import type { Metadata } from "next";
import Link from "next/link";
import { CheckIcon } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { SiteHeader } from "@/components/site/marketing";
import { PlaneCta } from "@/components/plane-cta";
import { paymentsBadge } from "@/lib/server/site-facts";

// Copy: docs/New_version/03-WEBSITE-COPY.md §5 (verbatim). Amounts match the approved naira catalogue (migration 0026).
export const metadata: Metadata = { title: { absolute: "Pricing — Aitherly Blueprint" }, description: "One blueprint costs less than one botched regeneration. Pay in naira with Paystack." };
export const dynamic = "force-dynamic";

const STUDENT = [
  { name: "Breakdown", price: "Free", includes: "2 video breakdowns/month — shot-by-shot report, no AI blueprint. No card required.", href: "/login?mode=new", cta: "Start free" },
  { name: "Single Blueprint", price: "₦2,500", includes: "One full blueprint. No subscription.", href: "/dashboard/billing", cta: "Buy one" },
  { name: "Credits", price: "₦7,500 / ₦27,000 / ₦65,000", includes: "5 / 20 / 50 credits. Never expire.", href: "/dashboard/billing", cta: "Buy credits" },
  { name: "Student Pro", price: "₦13,500/month", includes: "10 blueprints/month + full library access + WhatsApp delivery. Best value — 10 blueprints for the price of 5.4.", href: "/dashboard/billing", cta: "Get Student Pro", featured: true },
];
const ACADEMY = [
  { name: "Academy Seats", price: "₦7,500/seat/month (min 20 seats)", includes: "5 blueprints/seat/month, cohort dashboard, curriculum collections, instructor seats, onboarding call." },
  { name: "Bulk Credits", price: "From ₦1,300/credit (1,000+)", includes: "Pooled credits for the whole academy. Talk to us." },
];

export default async function PricingPage() {
  const signedIn = !!(await getUser());
  const go = (href: string) => (signedIn ? href : `/login?mode=new&next=${encodeURIComponent(href)}`);
  return (
    <>
      <SiteHeader />
      <section className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pt-14 sm:px-8 sm:pt-20">
        <h1 className="max-w-3xl font-heading font-semibold text-[2.4rem] leading-[1.06] tracking-tight sm:text-6xl">One blueprint costs less than one botched regeneration.</h1>
        <p className="inline-flex w-max items-center gap-2 rounded-full border border-spruce/30 bg-spruce/10 px-3 py-1 text-[13px] text-spruce-ink" data-testid="currency-toggle">Pay in ₦ (default) <span className="text-white/50">— USD coming when we expand.</span></p>
        {paymentsBadge() && <p role="note" className="text-[13px] text-muted-foreground">{paymentsBadge()}</p>}
      </section>

      <section className="mx-auto max-w-6xl px-5 py-12 sm:px-8" aria-labelledby="student">
        <h2 id="student" className="mb-5 font-heading font-semibold text-2xl tracking-tight">Student plans</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STUDENT.map((p) => (
            <div key={p.name} className={`flex flex-col gap-4 rounded-2xl border p-6 ${p.featured ? "border-spruce/50 bg-spruce/[0.06]" : "bg-card"}`} data-testid={`plan-${p.name}`}>
              <div className="flex items-center justify-between"><h3 className="font-heading font-semibold text-lg">{p.name}</h3>{p.featured && <span className="rounded-full bg-spruce/15 px-2 py-0.5 text-[11px] text-spruce-ink">Best value</span>}</div>
              <p className="text-2xl font-semibold tracking-tight">{p.price}</p>
              <p className="flex gap-2 text-sm text-muted-foreground"><CheckIcon className="mt-0.5 size-4 shrink-0 text-spruce" aria-hidden />{p.includes}</p>
              <div className="mt-auto pt-2">{p.featured ? <PlaneCta href={go(p.href)} label={p.cta} hoverLabel="Let's make it happen." />
                : <Link href={go(p.href)} className="inline-flex h-10 items-center rounded-full border px-5 text-sm font-medium transition-colors hover:bg-secondary">{p.cta}</Link>}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="academy" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-12 sm:px-8" aria-labelledby="academy-h">
        <h2 id="academy-h" className="mb-5 font-heading font-semibold text-2xl tracking-tight">Academy plans</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {ACADEMY.map((p) => (
            <div key={p.name} className="flex flex-col gap-3 rounded-2xl border bg-card p-6">
              <h3 className="font-heading font-semibold text-lg">{p.name}</h3>
              <p className="text-xl font-semibold tracking-tight">{p.price}</p>
              <p className="text-sm text-muted-foreground">{p.includes}</p>
              <Link href="/contact?topic=academy" className="mt-auto inline-flex h-10 w-max items-center rounded-full border px-5 text-sm font-medium transition-colors hover:bg-secondary">Talk to us</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto flex max-w-6xl flex-col gap-6 px-5 pb-24 sm:px-8">
        <div className="rounded-2xl border bg-card p-6 text-sm leading-relaxed text-muted-foreground" data-testid="pricing-faq">
          <strong className="text-foreground">What counts as one blueprint?</strong> One reference video → one complete production package, whatever its length up to 20 minutes. Cached videos already in the library often cost half a credit.
        </div>
        <div className="flex flex-col items-start gap-2"><PlaneCta href={signedIn ? "/dashboard" : "/login?mode=new"} label="Start free" hoverLabel="Let's make it happen." size="lg" /></div>
      </section>
    </>
  );
}
