import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_DOCS } from "@/components/site/legal";
import { Container, Eyebrow, SiteHeader } from "@/components/site/marketing";
import { COMPANY } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Privacy & Terms — Aitherly Blueprint", description: "Aitherly Blueprint's privacy, terms, acceptable use, refund and cookie policies, and open-source attribution." };

export default function LegalIndex() {
  return (
    <>
      <SiteHeader />
      <Container className="flex flex-col gap-10 pb-24 pt-14 sm:pt-20">
        <div className="flex max-w-2xl flex-col gap-4">
          <Eyebrow>Legal</Eyebrow>
          <h1 className="text-[2.25rem] font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl">Legal documents</h1>
          <p className="text-base leading-relaxed text-muted">Aitherly is operated by {COMPANY.name}, registered in Nigeria ({COMPANY.registration}).</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LEGAL_DOCS.map((d) => <li key={d.href}><Link href={d.href} className="block rounded-2xl border border-white/[0.08] p-5 text-white transition-colors hover:border-white/20 hover:bg-white/[0.03]">{d.title}</Link></li>)}
        </ul>
        <section id="open-source" className="flex max-w-3xl scroll-mt-28 flex-col gap-3 text-[15px] leading-relaxed text-muted">
          <h2 className="text-xl font-semibold tracking-tight text-white">Open-source attribution</h2>
          <p>This product&apos;s analysis engine builds on open-source software:</p>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li><strong className="text-white">rea-video</strong> by JuneYaooo — Apache License 2.0. License text vendored unmodified.</li>
            <li><strong className="text-white">rea-toon</strong> by JuneYaooo — PolyForm Noncommercial 1.0.0, used under written permission dated 19 November 2026 (on file).</li>
            <li>ffmpeg — LGPL/GPL as configured.</li>
          </ul>
          <p>We thank the open-source community. This product is not endorsed by the upstream authors.</p>
        </section>
      </Container>
    </>
  );
}
