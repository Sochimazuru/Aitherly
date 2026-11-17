import type { Metadata } from "next";
import Link from "next/link";
import {
  CompassIcon, PenToolIcon, BotIcon, MegaphoneIcon, SearchCheckIcon, NotebookPenIcon, SheetIcon, LayersIcon, MessagesSquareIcon, FileTextIcon,
  CheckIcon, ArrowRightIcon, SparkleIcon,
} from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { Header } from "@/components/header";
import { PlaneCta } from "@/components/plane-cta";
import { FeatureSection } from "@/components/feature-section";
import { CallToAction } from "@/components/cta";
import { DecorIcon } from "@/components/decor-icon";
import { FullWidthDivider } from "@/components/full-width-divider";
import { ParallaxFrame } from "@/components/site/parallax";
import { DashboardPreview, FounderPreview, DesignPreview } from "@/components/site/product-previews";
import { Reveal } from "@/components/ui/reveal";
import { Logo } from "@/components/ui";

export const metadata: Metadata = {
  title: { absolute: "Aitherly · Your next big idea deserves a place to grow" },
  description: "Explore your opportunity, shape your product and bring the work of building your business together in one intelligent workspace.",
};
export const dynamic = "force-dynamic";

const HEADLINE = "Your next big idea deserves a place to grow.";

const SCATTERED = [
  { icon: NotebookPenIcon, label: "Research notes", x: "4%", y: "10%", r: "-6deg" },
  { icon: SheetIcon, label: "Spreadsheet", x: "50%", y: "4%", r: "5deg" },
  { icon: LayersIcon, label: "Design files", x: "48%", y: "64%", r: "-4deg" },
  { icon: MessagesSquareIcon, label: "Chat threads", x: "0%", y: "66%", r: "4deg" },
  { icon: FileTextIcon, label: "Plan drafts", x: "22%", y: "36%", r: "-2deg" },
];

/** One workspace: the venture at the centre, the work around it. Positions are percentages of the diagram box. */
const ORBIT = [
  { icon: SearchCheckIcon, title: "Business research", body: "Market, competitors and customers", x: 50, y: 6 },
  { icon: CompassIcon, title: "Idea validation", body: "Buyer panel, numbers and a plan", x: 88, y: 40 },
  { icon: PenToolIcon, title: "Product design", body: "Screens from your brief", x: 74, y: 90 },
  { icon: BotIcon, title: "AI-assisted work", body: "Specialists that draft and research", x: 26, y: 90 },
  { icon: MegaphoneIcon, title: "Growth", body: "Landing pages and waitlists", x: 12, y: 40 },
];

export default async function Home() {
  const signedIn = !!(await getUser());
  return (
    <>
      <div className="sticky top-0 z-50 px-3 pt-3 md:pt-4"><Header signedIn={signedIn} /></div>

      {/* 1. Hero */}
      <section className="relative -mt-[76px] overflow-hidden pt-[76px]" aria-label="Aitherly">
        <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="hero-orb hero-orb-a" style={{ width: 720, height: 720, left: "-12%", top: "-28%" }} />
        <div aria-hidden="true" className="hero-orb hero-orb-b" style={{ width: 620, height: 620, right: "-14%", top: "8%" }} />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center px-5 pt-16 pb-10 text-center sm:px-8 md:pt-24">
          <span className="word-in mb-6 inline-flex items-center gap-2 rounded-full border border-spruce/30 bg-spruce/10 px-3.5 py-1.5 text-spruce-ink text-xs">
            <span className="live-dot size-1.5 rounded-full bg-spruce" />One workspace for founders
          </span>
          <h1 className="max-w-4xl font-heading font-semibold text-[2.6rem] leading-[1.04] tracking-[-0.035em] sm:text-6xl lg:text-[4.75rem]">
            {HEADLINE.split(" ").map((w, i) => <span key={i}><span className="word-in" style={{ animationDelay: `${60 + i * 45}ms` }}>{w}</span>{i < HEADLINE.split(" ").length - 1 ? " " : ""}</span>)}
          </h1>
          <p className="word-in mt-6 max-w-2xl text-balance text-base text-muted-foreground leading-relaxed sm:text-lg" style={{ animationDelay: "420ms" }}>
            Explore your opportunity, shape your product and bring the work of building your business together in one intelligent workspace.
          </p>
          <div className="word-in mt-9 flex flex-col items-center gap-3 sm:flex-row" style={{ animationDelay: "520ms" }}>
            <PlaneCta href={signedIn ? "/app" : "/login?mode=new"} label={signedIn ? "Open your workspace" : "Start building"} size="lg" />
            <Link href="#workspace" className="inline-flex h-12 items-center gap-2 rounded-full border px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary">Explore Aitherly</Link>
          </div>
        </div>
        <ParallaxFrame className="relative mx-auto max-w-6xl px-3 pb-20 sm:px-8 md:pb-28">
          <div className="relative">
            <DecorIcon position="top-left" className="size-4" /><DecorIcon position="top-right" className="size-4" />
            <DashboardPreview />
            <DecorIcon position="bottom-left" className="size-4" /><DecorIcon position="bottom-right" className="size-4" />
          </div>
        </ParallaxFrame>
      </section>

      {/* 2. The problem */}
      <section className="relative mx-auto max-w-6xl border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <div className="grid items-center gap-14 lg:grid-cols-2">
          <Reveal className="flex flex-col gap-5">
            <span className="text-spruce text-xs uppercase tracking-[0.18em]">The problem</span>
            <h2 className="font-heading font-semibold text-3xl tracking-tight md:text-5xl">Your business is scattered across too many tools.</h2>
            <p className="max-w-md text-muted-foreground leading-relaxed">Research in one place, numbers in another, designs and plans somewhere else. Nothing connects, so every decision starts from scratch.</p>
          </Reveal>
          <Reveal delay={120} className="relative h-80 overflow-hidden sm:h-80 sm:overflow-visible">
            {SCATTERED.map((c, i) => (
              <div key={c.label} className="float-chip absolute flex items-center gap-2.5 rounded-xl border bg-card px-4 py-3 text-sm shadow-[0_20px_40px_-20px_rgb(0_0_0/0.9)]"
                style={{ left: c.x, top: c.y, ["--r" as string]: c.r, animationDelay: `${i * 0.7}s` }}>
                <c.icon className="size-4 text-muted-foreground" />{c.label}
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* 3. One workspace */}
      <section id="workspace" className="relative mx-auto max-w-6xl scroll-mt-24 border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <Reveal className="mx-auto max-w-2xl text-center">
          <span className="text-spruce text-xs uppercase tracking-[0.18em]">One workspace</span>
          <h2 className="mt-3 font-heading font-semibold text-3xl tracking-tight md:text-5xl">Everything about your venture, connected.</h2>
          <p className="mt-4 text-muted-foreground leading-relaxed">What you learn in research shapes how you validate, what you design and the work your AI specialists take on next.</p>
        </Reveal>
        {/* Desktop: the venture at the centre with its five areas around it */}
        <Reveal delay={100} className="relative mx-auto mt-16 hidden aspect-[16/9] max-w-4xl md:block">
          <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {ORBIT.map((o) => <line key={o.title} x1="50" y1="50" x2={o.x} y2={o.y} stroke="rgb(111 181 154 / 0.35)" strokeWidth="0.25" strokeDasharray="1 1.4" vectorEffect="non-scaling-stroke" className="orbit-line" />)}
          </svg>
          <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 rounded-2xl border border-spruce/40 bg-card px-6 py-5 shadow-[0_0_80px_-10px_rgb(111_181_154/0.5)]">
            <span className="text-foreground"><Logo size={22} withWord={false} /></span>
            <span className="text-sm font-semibold">Your venture</span>
            <span className="text-[12px] text-muted-foreground">One brief, one workspace</span>
          </div>
          {ORBIT.map((o) => (
            <div key={o.title} className="absolute flex w-44 -translate-x-1/2 lg:w-52 -translate-y-1/2 items-start gap-3 rounded-xl border bg-background/90 p-3 backdrop-blur-sm transition-colors hover:border-spruce/40" style={{ left: `${o.x}%`, top: `${o.y}%` }}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-secondary/50"><o.icon className="size-4 text-spruce" /></span>
              <span className="flex flex-col"><span className="text-[13.5px] font-medium">{o.title}</span><span className="text-[12px] text-muted-foreground">{o.body}</span></span>
            </div>
          ))}
        </Reveal>
        {/* Mobile and small tablets: a vertical chain instead of a squeezed diagram */}
        <ol className="mx-auto mt-12 flex max-w-sm flex-col gap-2 md:hidden">
          {ORBIT.map((o, i) => (
            <Reveal as="li" key={o.title} delay={i * 60} className="flex items-start gap-3 rounded-xl border bg-card/60 p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-secondary/50"><o.icon className="size-4 text-spruce" /></span>
              <span className="flex flex-col"><span className="text-[14px] font-medium">{o.title}</span><span className="text-[12.5px] text-muted-foreground">{o.body}</span></span>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* 4. Capabilities (AI Agents included here) */}
      <div className="relative mx-auto max-w-6xl border-x"><FullWidthDivider position="top" /><FeatureSection id="capabilities" /></div>

      {/* 5. Founder Intelligence */}
      <section className="relative mx-auto max-w-6xl border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
          <Reveal>
            <span className="text-spruce text-xs uppercase tracking-[0.18em]">Founder Intelligence</span>
            <h2 className="mt-3 font-heading font-semibold text-3xl tracking-tight md:text-4xl">Understand the opportunity before you build.</h2>
            <p className="mt-4 max-w-md text-muted-foreground leading-relaxed">Work through your idea in the order that matters, with every step feeding the next.</p>
            <ul className="mt-6 flex flex-col gap-3">
              {["Explore the market and the opportunity", "See the competitors your customers already use", "Hear customer objections with a buyer panel", "Test a price and shape the offer", "Turn it all into a business plan"].map((p) => (
                <li key={p} className="flex items-start gap-3 text-foreground/85"><CheckIcon className="mt-0.5 size-4 shrink-0 text-spruce" />{p}</li>
              ))}
            </ul>
            <Link href="/solutions/founder-intelligence" className="group mt-7 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">Explore Founder Intelligence<ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
          </Reveal>
          <Reveal delay={120}><FounderPreview /></Reveal>
        </div>
      </section>

      {/* 6. Design Studio */}
      <section className="relative mx-auto max-w-6xl overflow-hidden border-x px-5 py-24 sm:px-8 lg:py-32">
        <FullWidthDivider position="top" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_80%_40%,rgb(111_181_154/0.12),transparent)]" />
        <div className="relative grid items-center gap-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
          <Reveal delay={120} className="lg:order-1"><DesignPreview /></Reveal>
          <Reveal className="lg:order-2">
            <span className="inline-flex items-center gap-1.5 text-spruce text-xs uppercase tracking-[0.18em]"><SparkleIcon className="size-3.5" />Design Studio</span>
            <h2 className="mt-3 font-heading font-semibold text-3xl tracking-tight md:text-4xl">See your product while it is still an idea.</h2>
            <p className="mt-4 max-w-md text-muted-foreground leading-relaxed">Generate real web and mobile screens from your brief, then refine them visually until they feel right.</p>
            <ul className="mt-6 flex flex-col gap-3">
              {["Screens generated from what you already wrote", "A visual editor for copy, layout and style", "Versions you can compare and restore", "Share a preview or export when you are ready"].map((p) => (
                <li key={p} className="flex items-start gap-3 text-foreground/85"><CheckIcon className="mt-0.5 size-4 shrink-0 text-spruce" />{p}</li>
              ))}
            </ul>
            <Link href="/solutions/design-studio" className="group mt-7 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">Explore Design Studio<ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" /></Link>
          </Reveal>
        </div>
      </section>

      {/* 7. Final CTA */}
      <div className="relative mx-auto max-w-6xl border-x"><FullWidthDivider position="top" /><CallToAction signedIn={signedIn} /></div>
    </>
  );
}
