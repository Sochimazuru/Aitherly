import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, List, Strong } from "@/components/site/legal";
import { COMPANY, contacts, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Terms of Service", description: "The agreement between you and CLASSY-TEK LTD for using Aitherly: accounts, plans, credits, billing, refunds, AI output, acceptable use and your content." };
export const dynamic = "force-dynamic";

const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="text-white underline underline-offset-4" href={href}>{children}</Link>;

export default function TermsPage() {
  const c = contacts();
  return (
    <LegalPage eyebrow="Legal" title="Terms of Service" updated={EFFECTIVE} version={LEGAL_VERSIONS.terms}
      notice={<>These terms form a contract between you and {COMPANY.name}. Please read the sections on billing and refunds, AI output and liability. Nothing in these terms takes away rights you have under consumer protection law that cannot be excluded.</>}
      sections={[
        { id: "agreement", title: "Who we are and this agreement", body: <>
          <p>Aitherly is provided by <Strong>{COMPANY.identity}</Strong> (“we”, “us”).</p>
          <p>By creating an account, or by using Aitherly, you agree to these terms, our <A href="/legal/privacy">Privacy Policy</A> and, if you use Aitherly for a business that processes other people&apos;s personal data through it, our <A href="/legal/dpa">Data Processing Addendum</A>. If you accept for a company or other organisation, you confirm you are authorised to bind it, and “you” includes it.</p>
        </> },
        { id: "eligibility", title: "Eligibility and accounts", body: <List items={[
          "You must be at least 18 years old and able to enter a binding contract.",
          "Give accurate account details and keep them up to date. Keep your password and sign-in methods secure; you are responsible for activity in your account.",
          "Tell us promptly if you suspect unauthorised access. We may require you to re-authenticate or reset your password to protect the account.",
        ]} /> },
        { id: "workspaces", title: "Workspaces and collaboration", body: <>
          <p>Content lives in workspaces. The workspace owner controls its members and their roles, its plan and its billing. Members can see and change workspace content according to their role. If you leave a workspace or delete your account, content you created there stays with that workspace.</p>
        </> },
        { id: "service", title: "The service", body: <>
          <p>Aitherly helps you validate an idea, design a product, coordinate AI agents and prepare outreach and landing pages. It drafts and suggests; you decide. Actions with outside effects, such as publishing a page, require approval by a person allowed to give it. Aitherly never sends outreach messages on your behalf: you copy and send them yourself.</p>
          <p>We may improve and change features. If we remove a feature that a paid plan materially depends on, we will give reasonable notice, and you may cancel with a pro-rata refund of the unused period.</p>
        </> },
        { id: "ai", title: "AI-generated output", body: <>
          <p>AI output can be inaccurate, incomplete or unsuitable, and similar requests can produce different results. Simulated buyer panels are simulations, not evidence of real demand. Output is labelled as AI generated in the product. You are responsible for reviewing output before you rely on it or publish it, especially numbers and any legal, financial, medical or safety matters, and for making sure your use of it is lawful. See <A href="/legal/ai">AI Use and Output</A>.</p>
        </> },
        { id: "content", title: "Your content and intellectual property", body: <>
          <p>You keep ownership of the content you put into Aitherly and, as between you and us, the output generated for you, to the extent the law allows ownership of it. You give us a limited licence to host, copy, process, transmit and display your content only as needed to provide, secure and support the service for you. We do not use your content to train AI models.</p>
          <p>You confirm you have the rights and permissions needed for the content you upload or publish, including any personal data of other people. Aitherly&apos;s software, design, brand and documentation belong to us or our licensors; these terms do not transfer them to you.</p>
        </> },
        { id: "published", title: "Published pages and the people who sign up", body: <>
          <p>You are responsible for pages you publish with Aitherly and for complying with the law towards the people who visit them or sign up, including telling them how you will use their details and contacting them only as they agreed. We process sign-up data as your processor under the <A href="/legal/dpa">Data Processing Addendum</A>. We may take down a published page that breaks these terms or the law.</p>
        </> },
        { id: "use", title: "Acceptable use", body: <>
          <p>You must not use Aitherly to:</p>
          <List items={[
            "send spam or contact people who have not agreed to hear from you, or collect or use personal data without a lawful basis;",
            "scrape websites or services in breach of their terms or the law;",
            "publish content that is unlawful, deceptive, defamatory, infringing, hateful or harmful, including fake reviews, testimonials, endorsements or statistics presented as real;",
            "generate content that breaks the usage policies of our AI provider, or try to extract or misuse the instructions behind Aitherly's AI features;",
            "access another workspace's data, test or bypass security, credit or rate limits, or disrupt or overload the service;",
            "resell or sublicense the service without our written agreement.",
          ]} />
        </> },
        { id: "billing", title: "Plans, prices, credits and payment", body: <>
          <List items={[
            <><Strong>Prices.</Strong> Plan and top-up prices are shown in the product before you pay. The amount you pay is the amount shown at checkout. We may change prices for future periods with at least 30 days&apos; notice; the change applies from your next renewal and you can cancel before it takes effect.</>,
            <><Strong>Credits.</Strong> AI and other paid steps use credits. Each plan includes a monthly credit allowance; top-ups add credits. A run reserves credits when it starts and is charged only for the work it completes; unused reserved credits are released, and a run that fails because of a provider error is not charged. Calculations from your own inputs are free. When a workspace uses its own AI provider key, AI steps use no Aitherly credits and that provider bills you directly.</>,
            <><Strong>Expiry.</Strong> Monthly plan credits expire at the end of each billing period and do not roll over. Top-up credits expire as stated at purchase, or never if no expiry is stated. Credits have no cash value and cannot be transferred, except as required by law or stated in these terms.</>,
            <><Strong>Payment.</Strong> Payments are processed by our payment provider; card and bank details never reach us. You authorise us and the provider to charge the payment method you choose for the plan or top-up you select.</>,
            <><Strong>Renewal.</Strong> Paid plans renew automatically every month at the then-current price, charged to the same payment method, until you cancel.</>,
            <><Strong>Cancellation.</Strong> You can cancel a plan at any time in Billing. Cancellation stops future renewals; the plan stays active until the end of the period you have paid for, then the workspace moves to the free plan.</>,
            <><Strong>Failed payments.</Strong> If a renewal payment fails, we will tell you and you have a grace period of 3 days to update payment. If it still fails, the workspace moves to the free plan; your content is kept.</>,
          ]} />
        </> },
        { id: "refunds", title: "Refunds and chargebacks", body: <>
          <List items={[
            "Unused top-up credits can be refunded in full if you ask within 14 days of purchase. If some of them have been used, we refund the unused part.",
            "Subscription fees are not refunded for partial periods after you cancel, because the plan stays active until the period ends, except where these terms or the law say otherwise.",
            "If you were charged in error or twice, we refund the incorrect charge in full.",
            "If the service is unavailable or materially defective for a significant part of a period you paid for, and we cannot fix it within a reasonable time, we will refund a fair proportion of that period.",
            "Where consumer law gives you a right to withdraw from a purchase within a set period, you keep that right. By asking for access to start immediately at checkout, you acknowledge that once you have used the credits or service you paid for, you may lose that right for what you have used, as the law allows.",
          ]} />
          <p>To ask for a refund, <ContactLine email={c.billing} topic="billing" />. Approved refunds go back to the original payment method, normally within 10 business days, and the matching credits are removed. Please contact us before starting a chargeback so we can resolve the issue; if a chargeback is raised, we may suspend paid features until it is resolved.</p>
        </> },
        { id: "availability", title: "Availability and support", body: <p>We work to keep Aitherly available and your data safe, but the service may be interrupted for maintenance, updates or reasons beyond our control. We will try to give notice of planned maintenance that affects use. Support is available through the contact channels below.</p> },
        { id: "suspension", title: "Suspension and termination", body: <>
          <p>You can stop using Aitherly and delete your account at any time in Settings. We may suspend or end access if you seriously or repeatedly break these terms, if your use creates a security or legal risk, or if the law requires it. Where reasonable we will warn you first and explain why. If we end your access without cause, we will refund any prepaid amount for the unused period.</p>
          <p>After termination your data is handled as described in the Privacy Policy. Sections that by their nature should continue (including content ownership, payment obligations already due, liability and disputes) survive.</p>
        </> },
        { id: "liability", title: "Warranties and liability", body: <>
          <p>Aitherly is provided with reasonable skill and care. Apart from that, and to the extent the law allows, it is provided “as is”, and we do not promise that it will be uninterrupted, error-free or that AI output will be accurate or fit a particular purpose.</p>
          <p>To the extent the law allows, we are not liable for indirect or consequential loss, or for loss of profits, revenue, business or data that results from your use of AI output or from decisions you make with it, and our total liability arising out of these terms in any 12-month period is limited to the greater of the amount you paid us in that period and USD 100.</p>
          <p>Nothing in these terms limits or excludes liability for death or personal injury caused by negligence, for fraud, or any other liability or consumer right that cannot be limited or excluded by law.</p>
          <p>If you use Aitherly for a business, you will compensate us for third-party claims arising from content you publish or from your breach of these terms.</p>
        </> },
        { id: "law", title: "Governing law and disputes", body: <>
          <p>These terms are governed by the laws of the Federal Republic of Nigeria. Please contact us first: we will try to resolve any complaint within 30 days. If we cannot, the courts of Nigeria have jurisdiction. If you are a consumer living elsewhere, you also keep the protection of the mandatory laws of your country and may bring proceedings in its courts.</p>
        </> },
        { id: "changes", title: "Changes to these terms", body: <p>We may update these terms. We will publish the new version here with a new effective date and version and, for material changes, tell you in the product or by email at least 30 days before they apply. If you do not agree, you can cancel before the change takes effect; continuing to use Aitherly after that means you accept the new terms.</p> },
        { id: "contact", title: "Contact and notices", body: <p>Support: <ContactLine email={c.support} topic="support" />. Billing: <ContactLine email={c.billing} topic="billing" />. Formal notices to {COMPANY.name} go to the support channel above. We send notices to you at your account email address.</p> },
      ]} />
  );
}
