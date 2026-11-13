import type { Metadata } from "next";
import { Band, Boundaries, ClosingCta, FeatureList, PageIntro, SiteHeader } from "@/components/site/marketing";
import { SocialList } from "@/components/site/social-links";

export const metadata: Metadata = { title: "About", description: "Why Aitherly exists and the principles it is built on." };

export default function AboutPage() {
  return (
    <>
      <SiteHeader />
      <PageIntro eyebrow="About" title="Building a company should not start with ten disconnected tools."
        body="Aitherly exists to give founders one place to move from an idea to their first customers, with AI doing real work and every result showing where it came from." />

      <Band eyebrow="Why" title="The first stretch is where most ideas get lost."
        body="Early on, the idea lives in a notes app, the numbers in a spreadsheet, the screens in a design tool and the waitlist somewhere else. Each tool knows a slice; none of them know the venture. Aitherly is built around the venture itself.">
        <FeatureList columns={1} items={[
          { title: "Evidence over enthusiasm", body: "We label what is verified, what is assumed, what is simulated and what a model drafted, so founders can tell confidence from proof." },
          { title: "People decide, software does the work", body: "Agents prepare, draft and research. Consequential actions wait for a person who is allowed to approve them." },
          { title: "Permission first", body: "Growth tools only reach people who chose to hear from you. Nothing is scraped and nothing is sent automatically." },
          { title: "Costs you can follow", body: "Credits are reserved, settled and refunded by clear rules that anyone can read." },
        ]} />
      </Band>

      <Band tone="raised" eyebrow="Status" title="Where the product is today.">
        <Boundaries title="This is an early local build" items={[
          "It runs on your own machine for evaluation. It is not deployed publicly.",
          "AI responses come from simulated providers so every module can be explored without an API key.",
          "Payments, email and external sign-in are simulated. Nothing is charged and no email is sent.",
          "Pricing shown on this site is provisional.",
        ]} />
      </Band>

      <Band eyebrow="Follow" title="Follow Aitherly as it is built.">
        <div data-testid="about-social"><SocialList /></div>
      </Band>

      <ClosingCta title="Questions, ideas or feedback?" body="We read every message. The contact form stores your note locally in this build." />
    </>
  );
}
