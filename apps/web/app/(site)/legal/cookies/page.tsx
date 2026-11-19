import type { Metadata } from "next";
import { LegalPage } from "@/components/site/legal";
import { EFFECTIVE } from "@/lib/server/site-facts";

// Text: docs/New_version/04-LEGAL-POLICIES.md §E.
export const metadata: Metadata = { title: "Cookie Notice — Aitherly Blueprint" };

export default function Cookies() {
  return <LegalPage eyebrow="Legal" title="Cookie Notice" updated={EFFECTIVE} sections={[{ id: "cookies", title: "Cookies", body:
    <p>We use strictly necessary cookies (session, auth) and optional analytics cookies (PostHog) to understand feature usage. You can decline analytics cookies; the product works either way.</p> }]} />;
}
