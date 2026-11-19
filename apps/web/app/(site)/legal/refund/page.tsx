import type { Metadata } from "next";
import { ContactLine, LegalPage } from "@/components/site/legal";
import { contacts, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

// Text: docs/New_version/04-LEGAL-POLICIES.md §D.
export const metadata: Metadata = { title: "Refund Policy — Aitherly Blueprint" };
export const dynamic = "force-dynamic";

export default function Refund() {
  const c = contacts();
  return (
    <LegalPage eyebrow="Legal" title="Refund Policy" updated={EFFECTIVE} version={LEGAL_VERSIONS.billing}
      sections={[{ id: "policy", title: "Refunds", body: <ol className="flex list-decimal flex-col gap-2 pl-5">
        <li><strong className="text-white">Unused credits:</strong> refundable in full within 7 days of purchase, in naira, to the originating Paystack instrument.</li>
        <li><strong className="text-white">Used blueprints:</strong> non-refundable once delivered (digital good, immediate value).</li>
        <li><strong className="text-white">Failed jobs:</strong> auto-refund of the consumed credit to your balance — no request needed.</li>
        <li><strong className="text-white">Student Pro subscriptions:</strong> cancel anytime; the current month is not pro-rated; renewal stops immediately.</li>
        <li><strong className="text-white">Academy contracts:</strong> per signed agreement.</li>
        <li>Chargebacks filed before contacting support void the refund path for that transaction. Contact: <ContactLine email={c.billing} topic="billing" />.</li></ol> }]} />
  );
}
