import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_DOCS } from "@/components/site/legal";
import { Container, Eyebrow, SiteHeader } from "@/components/site/marketing";
import { COMPANY } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Legal", description: "Aitherly's terms, privacy, cookie and data-processing documents." };

export default function LegalIndex() {
  return (
    <>
      <SiteHeader />
      <Container className="flex flex-col gap-8 pb-24 pt-14 sm:pt-20">
        <div className="flex max-w-2xl flex-col gap-4">
          <Eyebrow>Legal</Eyebrow>
          <h1 className="text-[2.25rem] font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl">Legal documents</h1>
          <p className="text-base leading-relaxed text-muted">Aitherly is operated by {COMPANY.name}, registered in Nigeria ({COMPANY.registration}).</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LEGAL_DOCS.map((d) => <li key={d.href}><Link href={d.href} className="block rounded-2xl border border-white/[0.08] p-5 text-white transition-colors hover:border-white/20 hover:bg-white/[0.03]">{d.title}</Link></li>)}
        </ul>
      </Container>
    </>
  );
}
