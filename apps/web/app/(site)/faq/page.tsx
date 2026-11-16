import type { Metadata } from "next";
import { PageIntro, SiteHeader } from "@/components/site/marketing";
import { Container } from "@/components/site/marketing";
import { FAQ, faqPageGroups } from "@/lib/faq";
import { FaqBrowser } from "./faq-browser";

export const metadata: Metadata = { title: "FAQ", description: "Answers about Aitherly: what it does, its AI, plans and credits, design and publishing, privacy and support." };

export default function FaqPage() {
  // FAQPage structured data: the questions and answers exactly as shown on the page.
  const ld = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: FAQ.flatMap((c) => c.items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a.join(" ") } }))),
  };
  return (
    <>
      <SiteHeader />
      <PageIntro eyebrow="FAQ" title="Questions, answered." body="How Aitherly works, what its AI does, how plans and credits are billed, and how your data is handled. Search or browse by topic." />
      <Container className="pb-24 pt-12 sm:pt-16">
        <FaqBrowser categories={faqPageGroups()} />
      </Container>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </>
  );
}
