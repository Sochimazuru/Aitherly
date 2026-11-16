import type { Metadata } from "next";
import Link from "next/link";
import { billing } from "@aitherly/core";
import { withTx } from "@aitherly/db";
import { CompassIcon, PenToolIcon, BotIcon, StampIcon, NotebookPenIcon, SheetIcon, LayersIcon, MessagesSquareIcon, FileTextIcon, ListChecksIcon, CheckIcon, ArrowRightIcon } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { Header } from "@/components/header";
import { PlaneCta } from "@/components/plane-cta";
import { FeatureSection } from "@/components/feature-section";
import { PricingSection } from "@/components/pricing-section";
import { FaqsSection } from "@/components/faqs-page";
import { CallToAction } from "@/components/cta";
import { DecorIcon } from "@/components/decor-icon";
import { FullWidthDivider } from "@/components/full-width-divider";
import { HeroVideo } from "@/components/site/hero";
import { ParallaxFrame } from "@/components/site/parallax";
import { Reveal } from "@/components/ui/reveal";

export const metadata: Metadata = {
  title: { absolute: "Aitherly · Your next big idea deserves a place to grow" },
  description: "Explore your opportunity, shape your product and bring the work of building your business together in one intelligent workspace.",
};
export const dynamic = "force-dynamic";

const HEADLINE = "Your next big idea deserves a place to grow.";

const SCATTERED = [
  { icon: NotebookPenIcon, label: "Notes app", x: "6%", y: "12%", r: "-6deg" },
  { icon: SheetIcon, label: "Spreadsheet", x: "64%", y: "6%", r: "5deg" },
  { icon: LayersIcon, label: "Design files", x: "70%", y: "62%", r: "-4deg" },
  { icon: MessagesSquareIcon, label: "Chat threads", x: "2%", y: "66%", r: "4deg" },
  { icon: FileTextIcon, label: "Plan drafts", x: "36%", y: "38%", r: "-2deg" },
];

const STAGES = [
  { n: "01", icon: CompassIcon, title: "Explore and validate", body: "Write the brief, map the market and competitors, test a price with a buyer panel and check the numbers." },
  { n: "02", icon: PenToolIcon, title: "Design the product", body: "Generate screens from your brief and refine them in a visual editor, with every version kept." },
  { n: "03", icon: BotIcon, title: "Put AI to work", body: "Hand research, drafting and planning to agents that already know your venture." },
  { n: "04", icon: StampIcon, title: "Stay in control", body: "Important actions wait for your approval, and every run is recorded so you can see what happened." },
];

const DEEP = [
  { eyebrow: "Founder Intelligence", title: "Understand the opportunity before you build.", href: "/solutions/founder-intelligence", icon: CompassIcon,
    points: ["A structured brief and the assumptions it rests on", "Market, competitors and customer segments", "A buyer panel to pressure-test your price", "Unit economics, strategy and a business plan"],
    tabs: ["Overview", "Validation", "Buyer panel", "Advisory board", "Numbers", "Strategy", "Business plan"] },
  { eyebrow: "Design Studio", title: "See the product while it is still an idea.", href: "/solutions/design-studio", icon: PenToolIcon,
    points: ["Screens generated from what you already wrote", "A visual editor for copy, layout and style", "Versions you can compare and restore", "Exports when you are ready to build"],
    tabs: ["Spaces", "Generate", "Editor", "Versions", "Export"] },
  { eyebrow: "AI Agents", title: "Delegate the work. Keep the decisions.", href: "/solutions/ai-agents", icon: BotIcon,
    points: ["Agents with the context of your venture", "Live progress for every run", "Approvals before anything consequential happens", "A full history of runs and handoffs"],
    tabs: ["Agents", "Threads", "Runs", "Approvals"] },
];

export default async function Home() {
  const signedIn = !!(await getUser());
  const plans = await withTx({ role: "app_billing" }, (tx) => billing.plans(tx)).catch(() => []);
  return (
    <>
      <div className="sticky top-0 z-50 px-3 pt-3 md:pt-4"><Header signedIn={signedIn} /></div>
      {/* 1. Hero */}
      <section className="relative -mt-[76px] overflow-hidden pt-[76px]" aria-label="Aitherly">
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hero-orb hero-orb-a" style={{ width: 720, height: 720, left: "-12%", top: "-28%" }} />
        <div aria-hidden="true" className="hero-orb hero-orb-b" style={{ width: 620, height: 620, right: "-14%", top: "8%" }} />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center px-5 pt-16 pb-10 text-center sm:px-8 md:pt-24">
          <span className="word-in mb-6 inline-flex items-center gap-2 rounded-full border border-spruce/30 bg-spruce/10 px-3.5 py-1.5 text-spruce-ink text-xs" style={{ animationDelay: "0ms" }}>
            <span className="live-dot size-1.5 rounded-full bg-spruce" />One workspace for founders
          </span>
          <h1 className="max-w-4xl font-heading font-semibold text-[2.6rem] leading-[1.04] tracking-[-0.035em] sm:text-6xl lg:text-[4.75rem]">
            {HEADLINE.split(" ").map((w, i) => (
              <span key={i} className="word-in" style={{ animationDelay: `${60 + i * 45}ms` }}>{w}&nbsp;</span>
            ))}
          </h1>
          <p className="word-in mt-6 max-w-2xl text-balance text-base text-muted-foreground leading-relaxed sm:text-lg" style={{ animationDelay: "420ms" }}>
            Explore your opportunity, shape your product and bring the work of building your business together in one intelligent workspace.
          </p>
          <div className="word-in mt-9 flex flex-col items-center gap-3 sm:flex-row" style={{ animationDelay: "520ms" }}>
            <PlaneCta href={signedIn ? "/app" : "/login?mode=new"} label={signedIn ? "Open your workspace" : "Start building"} size="lg" />
            <Link href="#capabilities" className="inline-flex h-12 items-center gap-2 rounded-full border px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary">Explore Aitherly</Link>
          </div>
        </div>
        <ParallaxFrame className="relative mx-auto max-w-6xl px-3 pb-20 sm:px-8 md:pb-28">
          <div className="relative rounded-2xl border bg-card/60 p-2 shadow-[0_40px_120px_-40px_rgb(111_181_154/0.35)] backdrop-blur-sm">
            <DecorIcon position="top-left" className="size-4" /><DecorIcon position="top-right" className="size-4" />
            <div className="relative aspect-[16/10] overflow-hidden rounded-xl bg-paper-2 sm:aspect-[16/8]"><HeroVideo /></div>
            <DecorIcon position="bottom-left" className="size-4" /><DecorIcon position="bottom-right" className="size-4" />
          </div>
        </ParallaxFrame>
      </section>

      {/* 2. The founder's problem */}
      <section className="relative mx-auto max-w-6xl border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <div className="grid items-center gap-14 lg:grid-cols-2">
          <Reveal className="flex flex-col gap-5">
            <span className="text-spruce text-xs uppercase tracking-[0.18em]">The problem</span>
            <h2 className="font-heading font-semibold text-3xl tracking-tight md:text-5xl">Building something new means juggling everything at once.</h2>
            <p className="max-w-md text-muted-foreground leading-relaxed">The idea lives in a notes app, the numbers in a spreadsheet, the screens in a design file and the plan somewhere else. Each tool knows a slice. None of them know your business.</p>
          </Reveal>
          <Reveal delay={120} className="relative h-72 sm:h-80">
            {SCATTERED.map((c, i) => (
              <div key={c.label} className="float-chip absolute flex items-center gap-2.5 rounded-xl border bg-card px-4 py-3 text-sm shadow-[0_20px_40px_-20px_rgb(0_0_0/0.9)]"
                style={{ left: c.x, top: c.y, ["--r" as string]: c.r, animationDelay: `${i * 0.7}s` }}>
                <c.icon className="size-4 text-muted-foreground" />{c.label}
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 3. The unified workspace and how it fits together */}
      <section className="relative mx-auto max-w-6xl border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <Reveal className="mx-auto max-w-2xl text-center">
          <span className="text-spruce text-xs uppercase tracking-[0.18em]">One workspace</span>
          <h2 className="mt-3 font-heading font-semibold text-3xl tracking-tight md:text-5xl">Everything about your venture, in one place.</h2>
          <p className="mt-4 text-muted-foreground leading-relaxed">Aitherly is built around the venture itself. What you learn while validating shapes the screens you design and the work your agents do next.</p>
        </Reveal>
        <ol className="mt-16 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((s, i) => (
            <Reveal as="li" key={s.n} delay={i * 90} className="group relative flex flex-col gap-4 bg-background p-6 transition-colors duration-300 hover:bg-card sm:p-7">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-lg border bg-secondary/50 transition-colors group-hover:border-spruce/40"><s.icon className="size-5 stroke-[1.5] group-hover:text-spruce" /></span>
                <span className="mono text-muted-foreground text-xs">{s.n}</span>
              </div>
              <h3 className="font-medium text-lg">{s.title}</h3>
              <p className="text-muted-foreground text-sm leading-relaxed">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* 4. Capabilities */}
      <div className="relative mx-auto max-w-6xl border-x"><FullWidthDivider position="top" /><FeatureSection id="capabilities" /></div>

      {/* 5–7. Founder Intelligence, product design, AI agents */}
      <section className="relative mx-auto max-w-6xl border-x px-5 py-10 sm:px-8">
        <FullWidthDivider position="top" />
        <div className="flex flex-col gap-24 py-16 lg:gap-32 lg:py-24">
          {DEEP.map((d, i) => (
            <div key={d.eyebrow} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
              <Reveal className={i % 2 ? "lg:order-2" : ""}>
                <span className="text-spruce text-xs uppercase tracking-[0.18em]">{d.eyebrow}</span>
                <h2 className="mt-3 font-heading font-semibold text-3xl tracking-tight md:text-4xl">{d.title}</h2>
                <ul className="mt-6 flex flex-col gap-3">
                  {d.points.map((p) => <li key={p} className="flex items-start gap-3 text-foreground/85"><CheckIcon className="mt-0.5 size-4 shrink-0 text-spruce" />{p}</li>)}
                </ul>
                <Link href={d.href} className="group mt-7 inline-flex items-center gap-1.5 text-sm font-medium text-foreground underline-offset-4 hover:underline">
                  Learn about {d.eyebrow}<ArrowRightIcon className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </Link>
              </Reveal>
              <Reveal delay={120} className={i % 2 ? "lg:order-1" : ""}>
                <ModulePanel icon={d.icon} name={d.eyebrow} tabs={d.tabs} />
              </Reveal>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Pricing */}
      {plans.length > 0 && (
        <section className="relative mx-auto max-w-6xl border-x py-24 lg:py-32">
          <FullWidthDivider position="top" />
          <PricingSection plans={plans} signedIn={signedIn} />
          <p className="mt-4 text-center text-muted-foreground text-sm"><Link href="/pricing" className="hover:text-foreground hover:underline">See what a credit buys</Link></p>
        </section>
      )}

      {/* 9. FAQs */}
      <section className="relative mx-auto max-w-6xl border-x">
        <FullWidthDivider position="top" />
        <FaqsSection pick={["what-is-aitherly", "who-for", "founder-intelligence", "design-studio", "how-ai-works", "how-credits", "recurring", "cancel", "ai-private"]} />
      </section>

      {/* 10. Final CTA */}
      <div className="relative mx-auto max-w-6xl border-x"><FullWidthDivider position="top" /><CallToAction signedIn={signedIn} /></div>
    </>
  );
}

/** A quiet module surface: the real section names of the module, no invented data. */
function ModulePanel({ icon: Icon, name, tabs }: { icon: typeof CompassIcon; name: string; tabs: string[] }) {
  return (
    <div className="relative rounded-2xl border bg-card p-2 shadow-[0_30px_90px_-40px_rgb(111_181_154/0.35)]">
      <DecorIcon position="top-left" className="size-3.5" /><DecorIcon position="bottom-right" className="size-3.5" />
      <div className="overflow-hidden rounded-xl border bg-background">
        <div className="flex items-center gap-2 border-b px-4 py-3">
          <span className="flex size-7 items-center justify-center rounded-md bg-spruce/15 text-spruce"><Icon className="size-4" /></span>
          <span className="font-medium text-sm">{name}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 border-b px-4 py-3">
          {tabs.map((t, i) => <span key={t} className={i === 0 ? "rounded-md bg-secondary px-2.5 py-1 text-foreground text-xs" : "rounded-md px-2.5 py-1 text-muted-foreground text-xs"}>{t}</span>)}
        </div>
        <div className="flex flex-col gap-3 p-4">
          {[78, 92, 64, 85].map((w, i) => (
            <div key={i} className="flex items-center gap-3">
              <ListChecksIcon className="size-4 shrink-0 text-muted-foreground/60" />
              <div className="h-2.5 rounded-full bg-secondary" style={{ width: `${w}%` }} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
