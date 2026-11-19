import type { Metadata } from "next";
import { ContactLine, LegalPage, List, Strong } from "@/components/site/legal";
import { COMPANY, contacts, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

// Text: docs/New_version/04-LEGAL-POLICIES.md §A (placeholders filled from the company record; no address is published).
export const metadata: Metadata = { title: "Privacy & Terms — Aitherly Blueprint", description: "Privacy Policy (Nigeria NDPA 2023) for Aitherly Blueprint." };
export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const c = contacts();
  return (
    <LegalPage eyebrow="Legal" title="Privacy Policy" updated={EFFECTIVE} version={LEGAL_VERSIONS.privacy}
      notice={<><Strong>Data Controller:</Strong> {COMPANY.name} ({COMPANY.registration}), {COMPANY.country}. Contact: <ContactLine email={c.privacy} topic="privacy" />.</>}
      sections={[
        { id: "collect", title: "What we collect", body: <List items={[
          <>Account data: name, email, sign-in provider (Google/GitHub) identifiers.</>,
          <>Content you upload: video files or links you submit for analysis, and the derived outputs (breakdowns, blueprints).</>,
          <>Usage data: job status, pages visited, feature events (via PostHog), error logs (via Sentry).</>,
          <>Payment metadata: Paystack transaction reference, amount, plan. <Strong>We never see or store your card details</Strong> — Paystack processes them.</>,
        ]} /> },
        { id: "why", title: "Why we process it (lawful bases under the Nigeria Data Protection Act 2023)", body: <List items={[
          "To deliver the service you paid for (contract).", "To secure the platform, prevent abuse, and keep records (legitimate interests).",
          "To comply with Nigerian law (legal obligation).", "Product improvement analytics (consent — withdrawable at any time).",
        ]} /> },
        { id: "processors", title: "Who we share it with (processors)", body: <List items={[
          <>Supabase (hosting, database, storage), Vercel (web hosting), Render (analysis worker), OpenRouter and its upstream model providers (your video frames and transcripts are sent for analysis), Paystack (payments), Sentry/PostHog (diagnostics). All process on our instructions; none sell your data.</>,
        ]} /> },
        { id: "video", title: "Video content rules", body: <List items={[
          "Files you upload are stored privately and retained only so you can re-download your package.",
          <>Link-mode sources (YouTube/TikTok links you attest you have rights to) are <Strong>deleted immediately after analysis</Strong> and never re-hosted.</>,
          "You can delete any video or blueprint from your history at any time; deletion removes the content from active systems within 30 days.",
        ]} /> },
        { id: "retention", title: "Retention", body: <List items={[
          "Account data: while your account is active + 12 months.", "Uploaded videos: until you delete them or 90 days after your last login, whichever first.",
          "Analysis outputs and billing records: as required by tax and dispute rules (currently 6 years for payment records).",
        ]} /> },
        { id: "rights", title: "Your rights (NDPA 2023)", body: <p>Access, correction, deletion, restriction, portability, objection, and complaint to the Nigeria Data Protection Commission. Requests: <ContactLine email={c.privacy} topic="privacy" /> — we respond within 14 days.</p> },
        { id: "security", title: "Security", body: <p>Encrypted transport and storage, least-privilege access (row-level security), signed private URLs, audit logs on payment and admin actions.</p> },
        { id: "children", title: "Children", body: <p>The service is not for users under 18.</p> },
        { id: "changes", title: "Changes", body: <p>We&apos;ll notify material changes by email and in-app 14 days before they take effect.</p> },
        { id: "cookies", title: "Cookie notice", body: <p>We use strictly necessary cookies (session, auth) and optional analytics cookies (PostHog) to understand feature usage. You can decline analytics cookies; the product works either way.</p> },
      ]} />
  );
}
