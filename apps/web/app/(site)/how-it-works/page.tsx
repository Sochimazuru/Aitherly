import type { Metadata } from "next";
import { Band, Boundaries, ClosingCta, FeatureList, PageIntro, PrimaryCta, SecondaryCta, SiteHeader, Steps } from "@/components/site/marketing";

export const metadata: Metadata = {
  title: "How it works",
  description: "How a venture moves through Aitherly: brief, validation, numbers, screens, agents, approvals and a first waitlist.",
};

export default function HowItWorksPage() {
  return (
    <>
      <SiteHeader />
      <PageIntro eyebrow="How it works" title="From a rough idea to people asking to hear more."
        body="A venture moves through five stages. You can jump between them at any time, and each one picks up what the others already know."
        actions={<><PrimaryCta href="/login?mode=new">Start building</PrimaryCta><SecondaryCta href="/pricing">See pricing</SecondaryCta></>} />

      <Band eyebrow="The path" title="Five stages, one record." body="Every stage writes to the same venture. Skipping ahead is fine; the workspace shows what is still unproven.">
        <Steps items={[
          { title: "Write the brief", body: "Describe the problem, who has it, your first guess at a solution, the market and how you would make money. Guided onboarding helps if you are starting from a sentence." },
          { title: "Validate the idea", body: "Turn beliefs into tracked assumptions, map the market and run a panel of simulated buyers. Their objections show you what to test with real people next, never stand in for them." },
          { title: "Run the numbers", body: "Price, cost to serve, acquisition cost and churn go into deterministic calculators. Payback and margin are computed from your inputs, not guessed by a model." },
          { title: "Design the product", body: "Generate screens from the brief, then edit layout and copy in a visual editor. Every save is a version you can compare or restore." },
          { title: "Delegate and launch", body: "Ask agents for a launch plan or research, approve anything consequential, publish a landing page and open a waitlist with clear consent." },
        ]} />
      </Band>

      <Band tone="raised" eyebrow="Under the hood" title="Runs you can follow, pause and trust.">
        <FeatureList items={[
          { title: "Live progress", body: "A run streams each step as it happens. Leave the page and come back; the history is kept." },
          { title: "Resumable work", body: "Completed steps are recorded, so a resumed run replays them instead of paying for them twice." },
          { title: "Approvals in the loop", body: "Consequential tools wait for a person. Declining stops that step, not your whole venture." },
          { title: "Honest costs", body: "Credits are reserved before a run, settled for the work done, and released or refunded when it fails." },
        ]} />
      </Band>

      <Band eyebrow="Boundaries" title="What Aitherly deliberately leaves to you.">
        <Boundaries items={[
          "It does not scrape contact lists or buy business data.",
          "It does not send cold email or social messages on your behalf. Outreach is drafted for you to review and send yourself.",
          "It does not present simulated buyers as customers or model drafts as facts.",
          "It does not add anyone to a waitlist without their explicit consent.",
        ]} />
      </Band>

      <ClosingCta />
    </>
  );
}
