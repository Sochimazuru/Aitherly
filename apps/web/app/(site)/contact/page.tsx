import type { Metadata } from "next";
import { Container, Eyebrow, SiteHeader } from "@/components/site/marketing";
import { ContactForm } from "./contact-form";
import { SocialList } from "@/components/site/social-links";
import Link from "next/link";
import { contacts, COMPANY } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Contact", description: "Get in touch about Aitherly: questions, a walkthrough, pricing or partnerships." };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  const c = contacts();
  return (
    <>
      <SiteHeader />
      <section>
        <Container className="grid gap-14 py-14 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:py-24">
          <div className="flex flex-col gap-5">
            <Eyebrow>Contact</Eyebrow>
            <h1 className="text-[2.25rem] font-semibold leading-[1.08] tracking-tight text-white [text-wrap:balance] sm:text-5xl">Tell us what you are building.</h1>
            <p className="max-w-md text-base leading-relaxed text-muted sm:text-lg">Questions about the product, a walkthrough, pricing or a partnership. Share a little context and we will come back to you.</p>
            <dl className="mt-6 flex flex-col gap-5 border-t border-white/[0.08] pt-6 text-sm">
              <div><dt className="font-semibold text-white">What happens next</dt><dd className="mt-1 leading-relaxed text-muted">Your message is stored with the topic you choose so it reaches the right person.</dd></div>
              {(c.support || c.privacy || c.billing) && <div><dt className="font-semibold text-white">Email us</dt><dd className="mt-1 flex flex-col gap-1 leading-relaxed text-muted">
                {c.support && <span>Support: <a className="text-white underline underline-offset-4" href={`mailto:${c.support}`}>{c.support}</a></span>}
                {c.billing && c.billing !== c.support && <span>Billing: <a className="text-white underline underline-offset-4" href={`mailto:${c.billing}`}>{c.billing}</a></span>}
                {c.privacy && c.privacy !== c.support && <span>Privacy: <a className="text-white underline underline-offset-4" href={`mailto:${c.privacy}`}>{c.privacy}</a></span>}
              </dd></div>}
              <div><dt className="font-semibold text-white">Privacy and data requests</dt><dd className="mt-1 leading-relaxed text-muted">Choose “Privacy or data request” to access, correct, export or delete your data. See the <Link className="text-white underline underline-offset-4" href="/legal/privacy">Privacy Policy</Link>.</dd></div>
              <div><dt className="font-semibold text-white">Company</dt><dd className="mt-1 leading-relaxed text-muted">Aitherly is operated by {COMPANY.identity}.</dd></div>
            </dl>
            <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-6" data-testid="contact-social">
              <h2 className="text-sm font-semibold text-white">Follow Aitherly</h2>
              <SocialList />
            </div>
          </div>
          <ContactForm initialTopic={topic} />
        </Container>
      </section>
    </>
  );
}
