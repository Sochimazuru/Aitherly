import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, Container } from "@/components/site/marketing";
import { FAQ_ITEMS } from "@/lib/blueprint-faq";

// Copy: docs/New_version/03-WEBSITE-COPY.md §6 (verbatim), as an accordion.
export const metadata: Metadata = { title: { absolute: "FAQ · Aitherly Blueprint" }, description: "Answers about Aitherly Blueprint: what you receive, legality, pricing in naira, links, privacy and refunds." };


export default function FaqPage() {
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ_ITEMS.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })) };
  return (
    <>
      <SiteHeader />
      <Container className="flex flex-col gap-10 pb-24 pt-14 sm:pt-20">
        <h1 className="font-heading font-semibold text-[2.4rem] leading-[1.06] tracking-tight sm:text-6xl">FAQ</h1>
        <div className="flex max-w-3xl flex-col divide-y divide-white/10 rounded-2xl border" data-testid="faq">
          {FAQ_ITEMS.map((i, n) => (
            <details key={i.q} className="group px-5" id={`faq-${n + 1}`}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left font-medium text-white outline-none focus-visible:ring-2 focus-visible:ring-spruce/50 [&::-webkit-details-marker]:hidden">
                {i.q}<span aria-hidden="true" className="text-white/40 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="pb-5 text-[15px] leading-relaxed text-muted">{i.a}</p>
            </details>
          ))}
        </div>
        <p className="text-sm text-muted">Still unsure? <Link href="/contact" className="text-white underline underline-offset-4">Contact us</Link> or read the <Link href="/legal" className="text-white underline underline-offset-4">legal pages</Link>.</p>
      </Container>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </>
  );
}
