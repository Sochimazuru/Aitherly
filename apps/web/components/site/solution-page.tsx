import type { ReactNode } from "react";
import Link from "next/link";
import { Band, Boundaries, ClosingCta, FeatureList, PageIntro, PrimaryCta, SecondaryCta, SiteHeader, Steps } from "./marketing";
import { SOLUTIONS } from "./nav-data";

export interface Solution {
  key: string;
  eyebrow: string;
  title: string;
  body: string;
  aside?: ReactNode;
  features: { title: string; body: string }[];
  steps: { title: string; body: string }[];
  stepsTitle: string;
  boundaries: string[];
}

/** One template for every solution page so the four read as a set. */
export function SolutionPage({ s }: { s: Solution }) {
  const others = SOLUTIONS.filter((o) => !o.href.endsWith(s.key));
  return (
    <>
      <SiteHeader />
      <PageIntro eyebrow={s.eyebrow} title={s.title} body={s.body} aside={s.aside}
        actions={<><PrimaryCta href="/login?mode=new">Start building</PrimaryCta><SecondaryCta href="/how-it-works">How it works</SecondaryCta></>} />
      <Band eyebrow="What you get" title="Built for the decisions you actually face.">
        <FeatureList items={s.features} />
      </Band>
      <Band tone="raised" eyebrow="In practice" title={s.stepsTitle}>
        <Steps items={s.steps} />
      </Band>
      <Band eyebrow="Boundaries" title="Clear about its limits.">
        <Boundaries items={s.boundaries} />
      </Band>
      <section className="border-t border-white/[0.06]">
        <div className="mx-auto grid w-full max-w-[1320px] gap-px px-5 py-16 sm:px-8 lg:px-12">
          <span className="mb-5 text-[12px] font-medium uppercase tracking-[0.12em] text-faint">Works with</span>
          <ul className="grid gap-3 sm:grid-cols-3">
            {others.map((o) => (
              <li key={o.href}><Link href={o.href} className="flex h-full flex-col gap-1 rounded-2xl border border-white/[0.08] p-5 transition-colors hover:bg-white/[0.03]">
                <span className="text-[15px] font-semibold text-white">{o.label}</span><span className="text-sm text-muted">{o.body}</span></Link></li>
            ))}
          </ul>
        </div>
      </section>
      <ClosingCta />
    </>
  );
}

/** A quiet product-surface illustration for the intro aside: labelled, never presented as customer data. */
export function SurfaceCard({ title, rows, note = "Illustrative example" }: { title: string; rows: { label: string; value: ReactNode; tone?: "on" | "live" | "off" }[]; note?: string }) {
  return (
    <div className="glass w-full max-w-md justify-self-end rounded-2xl p-6">
      <div className="mb-4 flex items-center justify-between"><span className="text-sm font-semibold text-white">{title}</span><span className="text-[11px] text-white/45">{note}</span></div>
      <ul className="flex flex-col divide-y divide-white/[0.06]">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4 py-3 text-sm">
            <span className="flex items-center gap-2.5 text-white/75">
              <span className={`h-1.5 w-1.5 rounded-full ${r.tone === "live" ? "live-dot bg-[#6fb59a]" : r.tone === "off" ? "bg-white/25" : "bg-white"}`} />{r.label}
            </span>
            <span className="text-white">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
