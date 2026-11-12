import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, PenNib, Robot, Megaphone, ShieldCheck, Stamp, Calculator, Bell } from "@/components/icons";
import { Band, ClosingCta, FeatureList, PageIntro, PrimaryCta, SecondaryCta, SiteHeader } from "@/components/site/marketing";

export const metadata: Metadata = {
  title: "Product",
  description: "Aitherly brings founder intelligence, a design studio, AI agents and growth tools into one workspace that remembers every step.",
};

const MODULES = [
  { icon: Compass, name: "Founder Intelligence", href: "/solutions/founder-intelligence", body: "Write the brief, map the market, hear simulated buyers' objections and compute unit economics from your own inputs." },
  { icon: PenNib, name: "Design Studio", href: "/solutions/design-studio", body: "Generate screens from the brief, then refine them in a visual editor with versions you can always go back to." },
  { icon: Robot, name: "AI Agents", href: "/solutions/ai-agents", body: "Hand structured work to agents. Watch each step, see what it costs and approve anything consequential before it happens." },
  { icon: Megaphone, name: "Growth", href: "/solutions/growth", body: "Publish a landing page with a consented waitlist and prepare first outreach that you review and send yourself." },
];

export default function ProductPage() {
  return (
    <>
      <SiteHeader />
      <PageIntro eyebrow="Product" title="One workspace for the whole first stretch of a company."
        body="Most founders juggle a chat window, a spreadsheet, a design tool and a landing page builder that know nothing about each other. Aitherly keeps the idea, the evidence, the screens and the people who opted in on one connected record."
        actions={<><PrimaryCta href="/login?mode=new">Start building</PrimaryCta><SecondaryCta href="/how-it-works">How it works</SecondaryCta></>} />

      <section>
        <div className="mx-auto grid w-full max-w-[1320px] gap-px px-5 py-20 sm:px-8 lg:px-12 lg:py-24">
          <ul className="grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.08] md:grid-cols-2">
            {MODULES.map((m) => (
              <li key={m.name} className="bg-paper">
                <Link href={m.href} className="group flex h-full flex-col gap-4 p-7 transition-colors hover:bg-white/[0.03] sm:p-9">
                  <m.icon size={22} className="text-white/70" />
                  <span className="text-xl font-semibold text-white">{m.name}</span>
                  <span className="max-w-md text-[15px] leading-relaxed text-muted">{m.body}</span>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-medium text-white/80 group-hover:text-white">Learn more<ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <Band tone="raised" eyebrow="Connected" title="Each module reads the work of the last."
        body="The brief you write in Founder Intelligence is what the Design Studio generates screens from, what agents plan against and what the landing page is drafted from. Nothing gets retyped.">
        <FeatureList items={[
          { title: "A venture is the unit", body: "Brief, assumptions, numbers, screens, runs and pages all hang off one venture, so context is never lost between tools." },
          { title: "Versions, not overwrites", body: "Briefs, screens and plans keep their history, so you can see what changed and go back." },
          { title: "Labelled sources", body: "Every claim says whether it is verified, an assumption, simulated, AI generated or calculated from your inputs." },
          { title: "Shared with your team", body: "Owners, admins, members and viewers each see and do what their role allows, enforced in the database." },
        ]} />
      </Band>

      <Band eyebrow="In control" title="Automation where it helps. Your decision where it matters.">
        <FeatureList items={[
          { icon: Stamp, title: "Approvals", body: "Agents pause before consequential steps such as publishing a page. You approve or decline with the full context in front of you." },
          { icon: Calculator, title: "Clear credit use", body: "Each run reserves credits up front, charges only the work done and releases the rest. Platform failures are refunded in full." },
          { icon: Bell, title: "Notifications", body: "Finished runs, approvals waiting, new waitlist sign-ups and low credit balances arrive in one inbox you can filter." },
          { icon: ShieldCheck, title: "Isolated workspaces", body: "Row-level security separates every workspace. Published pages run on their own origin, away from your account." },
        ]} />
      </Band>

      <ClosingCta />
    </>
  );
}
