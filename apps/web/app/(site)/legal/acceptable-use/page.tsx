import type { Metadata } from "next";
import { ContactLine, LegalPage, Strong } from "@/components/site/legal";
import { AbuseReportForm } from "@/components/site/abuse-report";
import { contacts, EFFECTIVE } from "@/lib/server/site-facts";

// Text: docs/New_version/04-LEGAL-POLICIES.md §C.
export const metadata: Metadata = { title: "Acceptable Use & Copyright Policy — Aitherly Blueprint" };
export const dynamic = "force-dynamic";

export default function AcceptableUse() {
  const c = contacts();
  return (
    <LegalPage eyebrow="Legal" title="Acceptable Use & Copyright Policy" updated={EFFECTIVE}
      notice={<><Strong>Our line:</Strong> we study <em>how videos are made</em> — structure, pacing, technique — like a film-school breakdown. We do not copy <em>what they contain</em>.</>}
      sections={[
        { id: "must-not", title: "You must NOT", body: <ol className="flex list-decimal flex-col gap-2 pl-5">
          <li>Upload or link content you don&apos;t own or have rights to analyze.</li>
          <li>Use outputs to reproduce a third party&apos;s video, script, narration, music, characters, or likeness.</li>
          <li>Re-upload, re-host, or publicly share the raw files of others obtained via the service.</li>
          <li>Misuse link mode: attestation is a legal declaration; false attestation is grounds for immediate termination.</li>
          <li>Circumvent caps, credits, rate limits, or attempt to extract the analysis pipeline or prompt templates.</li></ol> },
        { id: "commitments", title: "Our commitments", body: <ul className="flex list-disc flex-col gap-2 pl-5">
          <li>Link-mode sources are deleted immediately after analysis and never re-hosted.</li>
          <li>We respond to copyright takedown notices (<ContactLine email={c.privacy} topic="privacy" />) within 48 hours: content under dispute is disabled pending resolution; repeat infringers lose accounts.</li>
          <li>Counter-notice procedure: reply with your attestation and basis of rights; we restore unless the claimant files court action within 10 business days.</li></ul> },
        { id: "report", title: "Report content", body: <AbuseReportForm /> },
      ]} />
  );
}
