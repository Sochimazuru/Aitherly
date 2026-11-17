import type { Metadata } from "next";
import Link from "next/link";
import { ContactLine, LegalPage, List, Strong } from "@/components/site/legal";
import { COMPANY, contacts, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "Privacy Policy", description: "How CLASSY-TEK LTD collects, uses, shares and protects personal data in Aitherly, and how to exercise your rights." };
export const dynamic = "force-dynamic";

const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="text-white underline underline-offset-4" href={href}>{children}</Link>;

export default function PrivacyPage() {
  const c = contacts();
  return (
    <LegalPage eyebrow="Legal" title="Privacy Policy" updated={EFFECTIVE} version={LEGAL_VERSIONS.privacy}
      notice={<>This policy explains how {COMPANY.name} handles personal data in Aitherly. The short version: we use your data to run the service you signed up for, we do not sell it, we do not use your content to train AI models, and you can access, export or delete it.</>}
      sections={[
        { id: "controller", title: "Who is responsible", body: <>
          <p>Aitherly is a product of <Strong>{COMPANY.identity}</Strong>. In this policy, “we”, “us” and “Aitherly” mean {COMPANY.name}.</p>
          <p>We are the data controller for the personal data described here, except for data that our customers collect through Aitherly about their own contacts (for example people who sign up on a customer&apos;s landing page). For that data the customer is the controller and we act as their processor under our <A href="/legal/dpa">Data Processing Addendum</A>.</p>
          <p>For any privacy question or request, <ContactLine email={c.privacy} topic="privacy" />.</p>
        </> },
        { id: "collect", title: "Personal data we collect", body: <>
          <List items={[
            <><Strong>Account and sign-in:</Strong> name, email address, a password stored only as an Argon2id hash if you set one, and, if you sign in with Google or GitHub, the account identifier, name and email address that provider shares with us.</>,
            <><Strong>Security records:</Strong> sign-in sessions with your browser&apos;s user agent and a one-way hash of your IP address, sign-in attempts used for rate limiting, and account security events (for example a password change).</>,
            <><Strong>Workspace content:</Strong> what you and your team put into Aitherly, such as venture briefs, assumptions, numbers, designs, agent conversations, drafts, landing pages and uploaded text, and the results produced from it.</>,
            <><Strong>AI interactions:</Strong> the instructions you give an AI task, the workspace content the task uses, and the output. We record which task ran, the model, the number of tokens, the cost and the credits charged, but not the full prompt in our logs.</>,
            <><Strong>Billing:</Strong> your plan, credit balance and ledger, payment references, amounts, status and the billing email. Card and bank details are entered with our payment provider and never reach us.</>,
            <><Strong>Support and feedback:</Strong> what you send through the contact form or by email (name, email, company if given, topic and message) and our replies.</>,
            <><Strong>Consent records:</Strong> which version of these documents you accepted, when, and in what context (sign-up or checkout), with a hash of your IP address and your user agent.</>,
            <><Strong>Contacts collected on your landing pages:</Strong> the details visitors submit to your published pages, with a record of their consent. We process this for you as your processor.</>,
          ]} />
          <p>We do not use advertising cookies, third-party analytics or tracking pixels. See the <A href="/legal/cookies">Cookie Policy</A>.</p>
        </> },
        { id: "use", title: "How we use it and our legal bases", body: <>
          <List items={[
            <><Strong>To provide Aitherly</Strong> (your account, workspaces, AI tasks, published pages, billing): necessary to perform our contract with you.</>,
            <><Strong>To keep the service secure</Strong> (authentication, rate limiting, abuse and fraud prevention, audit records): our legitimate interest in protecting users and the service, and to meet legal obligations.</>,
            <><Strong>To process payments and keep accounting records:</Strong> contract performance and legal obligations (tax and accounting law).</>,
            <><Strong>To answer messages and support requests:</Strong> your request, and our legitimate interest in responding.</>,
            <><Strong>To send account emails</Strong> (verification, password reset, security notices): contract performance and security. These are not marketing emails.</>,
            <><Strong>To understand and improve the product</Strong> using aggregated usage records (for example which features are used and what AI tasks cost): our legitimate interest. We do not build advertising profiles.</>,
            <><Strong>Marketing emails:</Strong> only with your consent, which you can withdraw at any time. We do not currently send marketing emails.</>,
          ]} />
          <p>We do not sell personal data. We do not use your workspace content or AI interactions to train AI models, and we do not make decisions about you based solely on automated processing that have legal or similarly significant effects.</p>
        </> },
        { id: "ai", title: "AI processing", body: <>
          <p>When you start an AI task, the content that task needs is sent through OpenRouter, our AI routing provider, to the company hosting the model, which today is Google (Vertex AI), to generate the result. We restrict every request to endpoints that OpenRouter lists under its zero-data-retention policy and to providers that do not collect data for their own purposes; a task that cannot meet this policy is not sent. OpenRouter does not keep prompts or responses unless a customer opts in, and we have not. Requests may be screened automatically for child sexual abuse material as OpenRouter&apos;s policy describes. Processing may take place in the United States and other countries where these providers operate. If your workspace uses its own OpenRouter key, the task is sent with your key under your own agreement with OpenRouter.</p>
          <p>More detail, including the limits of AI output, is in <A href="/legal/ai">AI Use and Output</A>.</p>
        </> },
        { id: "web-research", title: "Public web research", body: <>
          <p>Only two specialists can use public web research, each within fixed limits set in our code: the Idea Validator (market and competitor research, up to four searches per run) and the Business Plan Advisor (official statistics and regulation for the target market, up to two searches per run, limited to government and international institution sources). No other specialist has internet access. When web research is enabled, Aitherly sends Tavily short search queries derived only from the venture&apos;s customer-group and target-market or geography fields. We do not send the venture name, tagline, exact problem or solution statement, differentiation, assumptions, financial numbers, contact details, the full venture brief or AI model prompts. Search results are public-page metadata and short excerpts: titles, URLs, domains, snippets and publication dates. We save those source details and the access date in the venture&apos;s research record so you can check where cited claims came from. The Idea Validator may also read the text of up to two public pages its own search returned; that request goes from our servers directly to the public website and contains no workspace data. Page text is treated as untrusted evidence, never as instructions.</p>
          <p>Tavily&apos;s privacy policy says it may use certain portions of query data to improve its responses and may share query data with third-party search index providers in limited cases where its own index cannot retrieve the requested content. Its infrastructure is primarily in the United States; an EU data region may be available to Enterprise customers. Aitherly only enables this integration after obtaining the Tavily GDPR Data Processing Agreement and completing the 30-day prior subprocessor notice required by our customer DPA. Tavily search is separate from OpenRouter and is not covered by OpenRouter&apos;s zero-data-retention routing. We do not describe Tavily search queries as zero-data-retention. See <A href="https://www.tavily.com/privacy">Tavily&apos;s Privacy Policy</A>.</p>
          <p>If web research is not enabled in the deployment, no search query is sent and the analysis uses the founder&apos;s saved information, calculations and clearly labelled hypotheses instead.</p>
        </> },
        { id: "sharing", title: "Who we share it with", body: <>
          <p>We share personal data only with service providers that process it on our behalf to run Aitherly (hosting, database, AI processing, email, payments and sign-in), under contracts that limit their use of it. The current list, with each provider&apos;s purpose, location and status, is on the <A href="/legal/subprocessors">Subprocessors</A> page.</p>
          <p>We may also disclose data where the law requires it, to protect rights, safety or property, or as part of a merger or sale of the business, in which case this policy continues to apply. Within a workspace, members can see the content of that workspace according to their role.</p>
        </> },
        { id: "transfers", title: "International transfers", body: <>
          <p>We are based in Nigeria. Our database is hosted in the European Union (Ireland) and our application servers in the European Union (Ireland and Germany). AI processing, Tavily web-search processing when enabled, and some email delivery take place in the United States. When personal data leaves Nigeria or the European Economic Area, we rely on the transfer bases the applicable law allows, including standard contractual clauses where they are included in the provider&apos;s signed data-protection terms, and we assess each provider&apos;s protections before enabling it.</p>
        </> },
        { id: "retention", title: "How long we keep it", body: <>
          <List items={[
            "Account and workspace data: while your account is active.",
            "When you delete your account: you are signed out immediately and your account is locked. After 30 days (time to undo a mistake) we erase your sign-in methods, sessions, tokens and notifications, delete workspaces where you are the only member with all their content, anonymise your user record, and erase your contact messages and account emails. Content you created in workspaces shared with others stays with that workspace, shown as from a “Deleted user”.",
            "Sign-in sessions: expire after 14 days. Verification and password-reset links work once and expire within 24 hours.",
            "Sign-in attempt records used for rate limiting: deleted automatically after a short period.",
            "Billing and payment records, and consent records: kept for as long as tax, accounting and limitation laws require, typically six years, even after an account is deleted.",
            "We make encrypted database backups ourselves and delete each backup within 90 days; deleted data disappears from backups as they expire.",
          ]} />
        </> },
        { id: "security", title: "How we protect it", body: <>
          <p>All connections use TLS, and connections to our database verify the server&apos;s certificate. Each workspace&apos;s data is separated in the database by row-level security. Passwords are hashed with Argon2id, single-use links and session tokens are stored only as hashes, session cookies are HttpOnly, and AI provider keys you add are encrypted before storage. Access to production systems is limited to people who need it.</p>
          <p>No system is perfectly secure. If a personal data breach is likely to put your rights at risk, we will notify the Nigeria Data Protection Commission within 72 hours of becoming aware of it, and any other authority the law requires, and we will tell affected users without undue delay where the risk is high, with what happened and what to do.</p>
        </> },
        { id: "rights", title: "Your rights", body: <>
          <p>Depending on the law that applies to you, including the Nigeria Data Protection Act 2023 and, where it applies, the EU or UK General Data Protection Regulation, you have the right to:</p>
          <List items={[
            "be informed about how your data is used (this policy);",
            "access your data and get a copy;",
            "have inaccurate data corrected;",
            "have your data deleted;",
            "receive your data in a structured, machine-readable format and have it sent to another provider (portability);",
            "object to processing based on our legitimate interests, and to restrict processing in certain cases;",
            "withdraw consent at any time where we rely on it, without affecting earlier processing;",
            "not be subject to decisions based solely on automated processing with legal or similar effects.",
          ]} />
          <p>You can change your name, email, password and sign-in methods, sign out other sessions and delete your account yourself in Settings. For anything else, <ContactLine email={c.privacy} topic="privacy" />. We will verify your identity, then respond within 30 days (we will tell you if we need longer, as the law allows). Requests are free unless they are clearly unfounded or excessive.</p>
          <p>If you are not satisfied, you can complain to the Nigeria Data Protection Commission (ndpc.gov.ng) or to the data protection authority where you live or work.</p>
        </> },
        { id: "children", title: "Children", body: <p>Aitherly is for people aged 18 and over who are building a business. We do not knowingly collect data from children. If you believe a child has given us personal data, contact us and we will delete it.</p> },
        { id: "changes", title: "Changes to this policy", body: <p>When we change this policy we publish the new version here with a new effective date and version. If a change materially affects how we use your data, we will tell signed-in users in the product or by email before it takes effect.</p> },
      ]} />
  );
}
