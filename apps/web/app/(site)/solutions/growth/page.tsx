import type { Metadata } from "next";
import { SolutionPage, SurfaceCard } from "@/components/site/solution-page";

export const metadata: Metadata = { title: "Growth", description: "Publish a landing page, collect consented waitlist sign-ups and prepare first outreach that you review and send yourself." };

export default function Page() {
  return <SolutionPage s={{
    key: "growth",
    eyebrow: "Growth",
    title: "Find out if people want it, the honest way.",
    body: "Publish a landing page drafted from your brief, open a waitlist with explicit consent and prepare outreach messages that you review and send yourself, one person at a time.",
    aside: <SurfaceCard title="Waitlist" rows={[
      { label: "Landing page", value: "Published" },
      { label: "Sign-ups this week", value: <span className="metric">23</span> },
      { label: "Consent recorded", value: "All" },
      { label: "Outreach drafts", value: "3 to review", tone: "off" },
    ]} />,
    features: [
      { title: "Landing pages from the brief", body: "A first page is drafted from your problem, customer and solution. Edit the copy, then publish." },
      { title: "Isolated hosting", body: "Published pages are served from a separate origin with a strict content policy, apart from your workspace." },
      { title: "Consented waitlists", body: "Sign-ups record the exact consent text they agreed to. Unsubscribe and erase are one click each." },
      { title: "Outreach drafts", body: "Draft messages for people you already know or who asked to hear from you. You copy, send and mark them sent yourself." },
      { title: "New sign-up alerts", body: "Each new waitlist entry appears in your notifications." },
      { title: "Publishing needs approval", body: "When an agent prepares a page, publishing waits for a person to approve it." },
    ],
    stepsTitle: "From draft page to first conversations.",
    steps: [
      { title: "Draft the page", body: "Start from the venture brief and adjust the headline, benefits and call to action." },
      { title: "Publish and share", body: "Publish to a local preview host and share the link with the people you want feedback from." },
      { title: "Collect opt-ins", body: "Visitors join the waitlist with clear consent. You see each entry and can remove it at any time." },
      { title: "Follow up personally", body: "Prepare a message per person, review it, send it from your own email and record that you did." },
    ],
    boundaries: [
      "No lead scraping and no purchased contact lists.",
      "No automated cold email, social messaging or contact enrichment.",
      "Nothing is sent on your behalf. Outreach drafts stay drafts until you send them yourself.",
    ],
  }} />;
}
