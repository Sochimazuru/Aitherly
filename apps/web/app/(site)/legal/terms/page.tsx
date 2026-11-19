import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Strong } from "@/components/site/legal";
import { COMPANY, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

// Text: docs/New_version/04-LEGAL-POLICIES.md §B (placeholders filled; jurisdiction: Lagos, as the document proposes).
export const metadata: Metadata = { title: "Privacy & Terms — Aitherly Blueprint", description: "Terms & Conditions for Aitherly Blueprint." };
export const dynamic = "force-dynamic";
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="text-white underline underline-offset-4" href={href}>{children}</Link>;

export default function TermsPage() {
  return (
    <LegalPage eyebrow="Legal" title="Terms & Conditions" updated={EFFECTIVE} version={LEGAL_VERSIONS.terms}
      notice={<>Between {COMPANY.name} ({COMPANY.registration}) (&quot;we&quot;) and you (&quot;User&quot;).</>}
      sections={[
        { id: "service", title: "The service", body: <p>Aitherly Blueprint analyzes reference videos you supply and produces a &quot;production package&quot; (the &quot;Blueprint&quot;) consisting of structural analysis, prompts, and planning documents. We are not a video generation service and do not produce, host, or distribute video content.</p> },
        { id: "accounts", title: "Accounts", body: <p>You must be 18+, provide accurate details, and are responsible for activity under your account.</p> },
        { id: "billing", title: "Credits, plans and billing", body: <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>Blueprint consumption is metered in credits; plan caps are listed on the <A href="/pricing">Pricing</A> page.</li>
          <li>Payments are in Nigerian naira via Paystack. Subscription plans renew monthly until cancelled; credits do not expire.</li>
          <li>A job that fails due to our error auto-refunds the consumed credit. A delivered Blueprint is a consumed digital good (see <A href="/legal/refund">Refund Policy</A>).</li></ul> },
        { id: "output", title: "What the Blueprint is (and is not)", body: <p>Outputs are analytical and advisory. Generative AI models are non-deterministic: identical prompts produce different results. We do not warrant that videos you create using a Blueprint will match the reference video, perform on any platform, or earn any revenue. No income claims are made or implied.</p> },
        { id: "use", title: "Acceptable use", body: <p>By uploading or linking content you affirm that: (a) you own it or have the right to analyze it; (b) your use of outputs complies with our <A href="/legal/acceptable-use">Acceptable Use &amp; Copyright Policy</A>; (c) you will not upload content you have no rights to, will not use outputs to reproduce copyrighted material, and will not circumvent caps or rate limits. We may refuse, cancel, or terminate for violations.</p> },
        { id: "ip", title: "Intellectual property", body: <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>You retain all rights to videos you upload.</li><li>You own the Blueprints generated for you and may use them commercially in your own productions.</li>
          <li>The platform, our analysis pipeline, prompt frameworks, and the shared Blueprint Library are ours. Reference videos you upload are never added to the shared Library without your explicit opt-in.</li></ul> },
        { id: "availability", title: "Availability", body: <p>We target 99% monthly uptime but provide the service &quot;as is.&quot; We are not liable for third-party platform changes (generator pricing, models, policies) that affect your results.</p> },
        { id: "liability", title: "Limitation of liability", body: <p>To the maximum extent permitted by Nigerian law, our total liability is capped at the amount you paid us in the 3 months before the claim. We are not liable for indirect or consequential losses (lost revenue, lost content, wasted generator credits).</p> },
        { id: "termination", title: "Termination", body: <p>You may cancel anytime; unused prepaid credits within an active billing period are refundable per the Refund Policy. We may suspend/terminate for breach, with notice where practicable.</p> },
        { id: "law", title: "Governing law & disputes", body: <p>Federal Republic of Nigeria. Disputes go to mediation, then the courts of <Strong>Lagos</Strong>.</p> },
      ]} />
  );
}
