import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, PenNib, Robot, Megaphone } from "@/components/icons";
import { Provenance } from "@/components/ui";
import { SiteNav } from "@/components/site/site-nav";
import { HeroVideo, StartCapsule } from "@/components/site/hero";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = {
  title: { absolute: "Aitherly · From your first idea to your first customers" },
  description: "Validate your business, design your product and put AI workers to work. One connected workspace for building what comes next.",
};

const CAPABILITIES = [
  { icon: Compass, name: "Founder Intelligence", line: "Test the idea and the numbers", href: "/solutions/founder-intelligence" },
  { icon: PenNib, name: "Design Studio", line: "Turn it into real screens", href: "/solutions/design-studio" },
  { icon: Robot, name: "AI Agents", line: "Delegate work, approve what matters", href: "/solutions/ai-agents" },
  { icon: Megaphone, name: "Growth", line: "Waitlist and first outreach", href: "/solutions/growth" },
];
const STAGES = [
  { label: "Idea validated", detail: "Opportunity 67/100", done: true },
  { label: "Screens designed", detail: "3 screens, v4", done: true },
  { label: "Agents at work", detail: "Launch plan running", done: false, live: true },
  { label: "First customers", detail: "Waitlist open", done: false },
];

export default async function Home() {
  const signedIn = !!(await getUser());
  return (
    <>
      {/* First viewport: brand, one headline, one CTA, two glass cards over the full-bleed video. */}
      <section className="relative min-h-[100svh] w-full overflow-hidden bg-paper lg:h-screen lg:min-h-[680px]" aria-label="Aitherly">
        <HeroVideo />
        <div className="relative z-10 flex min-h-[100svh] flex-col lg:h-full lg:min-h-0">
          <SiteNav signedIn={signedIn} overlay />
          <div className="mx-auto mt-auto flex w-full max-w-[1440px] flex-col gap-6 px-5 pb-8 sm:gap-8 sm:px-8 sm:pb-12 lg:flex-row lg:items-end lg:justify-between lg:px-12 lg:pb-16">
            <div className="max-w-xl">
              <h1 className="text-3xl font-semibold leading-[1.1] tracking-tight text-[#010101] [text-wrap:balance] sm:text-4xl lg:text-[3.5rem] lg:text-white">
                From your first idea to your first customers.
              </h1>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#010101]/75 sm:text-base lg:text-white/75">
                Validate your business, design your product and put AI workers to work. One connected workspace for building what comes next.
              </p>
              <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:gap-6">
              <StartCapsule signedIn={signedIn} />
              <Link href="/product" className="inline-flex self-start sm:mb-3.5 sm:self-auto items-center gap-1.5 text-sm font-medium text-[#010101]/80 underline-offset-4 transition-colors hover:underline lg:text-white/80 lg:hover:text-white">
                Explore Aitherly<ArrowRight size={14} />
              </Link>
              </div>
            </div>

            <div className="flex w-full flex-col gap-4 sm:flex-row lg:w-auto lg:gap-5">
              <div className="flex flex-col justify-between rounded-2xl bg-white/10 p-5 backdrop-blur-lg sm:w-64 sm:p-6">
                <div>
                  <div className="text-3xl font-normal tracking-tight text-[#010101] sm:text-4xl lg:text-white" style={{ fontFamily: "'Silkscreen', cursive" }}>4 in 1</div>
                  <p className="mt-3 text-sm leading-relaxed text-[#010101]/70 sm:mt-4 lg:text-white/70">Four capabilities. One workspace.</p>
                </div>
                <ul className="mt-4 flex flex-col gap-2 sm:mt-5">
                  {CAPABILITIES.map((c) => (
                    <li key={c.name}>
                      <Link href={c.href} className="group flex items-center gap-2 text-sm text-[#010101]/80 transition-colors lg:text-white/80 lg:hover:text-white">
                        <c.icon size={15} className="shrink-0" /><span className="font-medium">{c.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl bg-white/10 p-5 backdrop-blur-lg sm:w-64 sm:p-6">
                <p className="mb-3 text-sm font-semibold text-[#010101] sm:mb-4 lg:text-white">Your venture, in motion.</p>
                <ol className="flex flex-col gap-2.5">
                  {STAGES.map((s) => (
                    <li key={s.label} className="flex items-start gap-2.5">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.done ? "bg-[#010101] lg:bg-white" : s.live ? "live-dot bg-[#2f6b57] lg:bg-[#6fb59a]" : "bg-[#010101]/25 lg:bg-white/30"}`} />
                      <span className="flex flex-col">
                        <span className="text-sm font-semibold leading-5 text-[#010101] lg:text-white">{s.label}</span>
                        <span className="text-xs text-[#010101]/60 lg:text-white/60">{s.detail}</span>
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-xs text-[#010101]/60 sm:mt-5 lg:text-white/50">Illustrative example, not customer data</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product introduction */}
      <section className="mx-auto max-w-[1320px] px-5 py-24 sm:px-8 lg:py-32">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
          <div className="flex flex-col gap-5">
            <span className="text-[12px] font-medium uppercase tracking-[0.12em] text-faint">Why Aitherly</span>
            <h2 className="text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl">Your idea deserves more than a chatbot.</h2>
            <p className="max-w-md text-base leading-relaxed text-muted">A chat window gives you an answer and forgets it. Aitherly keeps the work: the brief, the assumptions you tested, the numbers, the screens, the agent runs and the people who opted in. Each step builds on the last.</p>
            <Link href="/how-it-works" className="inline-flex items-center gap-1.5 text-sm font-medium text-white underline-offset-4 hover:underline">See how a venture moves through Aitherly<ArrowRight size={14} /></Link>
          </div>
          <ol className="grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2">
            {[
              ["01", "Bring an idea", "Write the problem, the customer and your first guess at a solution."],
              ["02", "Validate it", "Map the market, hear simulated buyers' objections, compute the unit economics."],
              ["03", "Design the product", "Generate screens from your brief and refine them in a visual editor."],
              ["04", "Delegate and launch", "Hand structured work to agents, approve what matters, open a waitlist."],
            ].map(([n, t, b]) => (
              <li key={n} className="flex flex-col gap-3 bg-paper p-6 sm:p-7">
                <span className="text-[13px] text-faint" style={{ fontFamily: "'Silkscreen', cursive" }}>{n}</span>
                <span className="text-lg font-semibold text-white">{t}</span>
                <span className="text-sm leading-relaxed text-muted">{b}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y border-white/[0.06] bg-surface">
        <div className="mx-auto grid max-w-[1320px] gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-20 lg:py-24">
          <div className="flex flex-col gap-5">
            <span className="text-[12px] font-medium uppercase tracking-[0.12em] text-faint">Honest by design</span>
            <h2 className="text-3xl font-semibold leading-[1.15] tracking-tight text-white">You always know where an answer came from.</h2>
            <p className="max-w-md text-base leading-relaxed text-muted">A simulated buyer is not a customer, and a model&apos;s draft is not a fact. Every claim in Aitherly carries its source, so you can tell what is proven from what still needs testing.</p>
          </div>
          <ul className="flex flex-col gap-3">
            {([["verified", "Backed by evidence you recorded"], ["assumption", "Your belief, still to test"], ["simulated", "Simulated buyers: an upper bound, never evidence"], ["ai_generated", "Drafted by a model: review it"], ["calculated", "Computed from your own inputs"]] as const).map(([k, t]) => (
              <li key={k} className="flex items-center gap-4 rounded-xl border border-white/[0.06] bg-paper px-4 py-3"><Provenance kind={k} /><span className="text-sm text-ink-2">{t}</span></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto flex max-w-[1320px] flex-col items-start gap-6 px-5 py-24 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:py-28">
        <div className="flex max-w-xl flex-col gap-4">
          <h2 className="text-3xl font-semibold leading-[1.15] tracking-tight text-white sm:text-4xl">Start with the idea you already have.</h2>
          <p className="text-base leading-relaxed text-muted">Create your venture workspace and move from idea to validated plan, product design and first customers, with every result labelled by where it came from.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href={signedIn ? "/app" : "/login?mode=new"} className="rounded-full bg-white px-6 py-3 text-sm font-medium text-black transition-opacity hover:opacity-90">{signedIn ? "Open your workspace" : "Start building"}</Link>
          <Link href="/product" className="rounded-full border border-white/15 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-white/[0.06]">Explore Aitherly</Link>
        </div>
      </section>
    </>
  );
}
