import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, List } from "@/components/site/legal";
import { COMPANY, contacts, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Data Processing Addendum", description: "The terms under which CLASSY-TEK LTD processes personal data on behalf of Aitherly customers." };
export const dynamic = "force-dynamic";

const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="text-white underline underline-offset-4" href={href}>{children}</Link>;

export default function DpaPage() {
  const c = contacts();
  return (
    <LegalPage eyebrow="Legal" title="Data Processing Addendum" updated={EFFECTIVE} version={LEGAL_VERSIONS.dpa}
      notice={<>This addendum forms part of the <A href="/legal/terms">Terms of Service</A> between {COMPANY.name} and each customer that uses Aitherly to process personal data of other people. It applies automatically; no signature is needed.</>}
      sections={[
        { id: "roles", title: "Roles and scope", body: <>
          <p>For personal data that you (the customer) put into Aitherly or collect through it about other people, such as people who sign up on your published landing pages and people named in your workspace content (“Customer Personal Data”), you are the controller and {COMPANY.name} is your processor. This addendum covers that processing. Data about you as our customer is covered by our <A href="/legal/privacy">Privacy Policy</A>.</p>
          <p>It applies to processing subject to the Nigeria Data Protection Act 2023 and, where they apply, the EU or UK General Data Protection Regulation (together, “Data Protection Law”).</p>
        </> },
        { id: "details", title: "Details of the processing", body: <List items={[
          "Subject matter and duration: providing Aitherly to you, for as long as your account exists and until deletion under section 9.",
          "Nature and purpose: hosting, storage, display, AI processing you start, optional public web research for Idea Validator and Business Plan Advisor using generalized customer-segment and market/location search terms, publishing pages you approve and collecting sign-ups on them.",
          "Categories of data subjects: visitors who sign up on your pages; your contacts, customers and prospects named in your content; your workspace members.",
          "Categories of data: names, email addresses and other details your forms ask for, consent records, any personal data in content you provide, and (only when web research is enabled) generalized customer-segment and target-market search terms plus public source titles, URLs, short excerpts and publication dates. You should not put special categories of personal data into Aitherly.",
        ]} /> },
        { id: "instructions", title: "Our obligations", body: <List items={[
          "We process Customer Personal Data only on your documented instructions, which are these terms and your use of the product's features, unless the law requires otherwise (in which case we will tell you unless the law forbids it).",
          "Everyone we authorise to process it is bound by confidentiality.",
          "We do not sell it, and we do not use it to train AI models or for our own purposes.",
          "We tell you if we believe an instruction breaks Data Protection Law.",
        ]} /> },
        { id: "security", title: "Security measures", body: <List items={[
          "Encryption in transit (TLS), with certificate-verified database connections.",
          "Tenant isolation in the database with forced row-level security, separate least-privilege database roles for each service component.",
          "Hashed passwords (Argon2id), hashed session and single-use tokens, HttpOnly cookies, encryption of stored provider keys.",
          "Rate limiting, audit logging of security events and approvals for actions with outside effects.",
          "Access to production limited to personnel who need it.",
        ]} /> },
        { id: "subprocessors", title: "Subprocessors", body: <p>You authorise us to use the subprocessors listed on the <A href="/legal/subprocessors">Subprocessors</A> page. We bind each to data-protection obligations at least as protective as this addendum and remain responsible for them. We will update that page at least 30 days before adding or replacing a subprocessor; if you object on reasonable data-protection grounds and we cannot address the objection, you may terminate the affected service and receive a refund of prepaid fees for the unused period.</p> },
        { id: "transfers", title: "International transfers", body: <p>Customer Personal Data may be processed in the European Union and the United States, as shown on the Subprocessors page. We make transfers only on a basis Data Protection Law allows, including the contractual safeguards in our subprocessors&apos; data processing terms (with standard contractual clauses where applicable).</p> },
        { id: "assistance", title: "Assistance", body: <List items={[
          "Requests from data subjects: if we receive one about your data, we pass it to you and do not answer it ourselves unless you ask us to. The product lets you view, export (as CSV) and erase sign-ups, and delete content; we help with anything it cannot do.",
          "We assist you, as reasonably needed, with data protection impact assessments and consultations with authorities about our processing.",
        ]} /> },
        { id: "breach", title: "Personal data breaches", body: <p>We notify you without undue delay, and in any case within 48 hours, after becoming aware of a breach affecting Customer Personal Data, with the information we have about its nature, likely consequences and the measures taken, and we update you as we learn more, so you can meet your own notification duties (for example 72 hours to the Nigeria Data Protection Commission).</p> },
        { id: "deletion", title: "Return and deletion", body: <p>You can delete Customer Personal Data in the product at any time. When your account or workspace is deleted, we delete Customer Personal Data as described in the Privacy Policy (within 30 days of an account deletion request, then from backups as they expire), unless the law requires us to keep it.</p> },
        { id: "audit", title: "Information and audits", body: <p>On request we provide the information reasonably needed to show compliance with this addendum. If that is not enough, you may audit our compliance, at your cost, once a year with 30 days&apos; notice, in a way that protects other customers&apos; data and our confidentiality.</p> },
        { id: "general", title: "General", body: <p>This addendum is subject to the liability terms and governing law of the Terms of Service. If it conflicts with the Terms on data protection, this addendum prevails. Questions: <ContactLine email={c.privacy} topic="privacy" />.</p> },
      ]} />
  );
}
