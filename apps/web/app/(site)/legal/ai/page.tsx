import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, List, Strong } from "@/components/site/legal";
import { COMPANY, EFFECTIVE, LEGAL_VERSIONS } from "@/lib/server/site-facts";

export const metadata: Metadata = { title: "AI Use and Output", description: "How Aitherly uses AI models, what data they receive, how output is labelled and its limits." };

const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="text-white underline underline-offset-4" href={href}>{children}</Link>;

export default function AiPage() {
  return (
    <LegalPage eyebrow="Legal" title="AI Use and Output" updated={EFFECTIVE} version={LEGAL_VERSIONS.terms}
      sections={[
        { id: "where", title: "Where Aitherly uses AI", body: <p>AI models do work inside Aitherly when you start an AI task: market and competitor analysis, customer segments, risk registers, advisory-board reviews, simulated buyer panels, strategy sections and plan summaries, screen designs and copy edits, agent replies, outreach drafts and landing-page copy. Calculations from your own numbers (unit economics, break-even, verdicts) are computed by Aitherly&apos;s own code, not by a model.</p> },
        { id: "models", title: "Which models", body: <p>Aitherly&apos;s AI features run on Anthropic&apos;s Claude models, called from our servers. Lighter tasks use a faster model and the most demanding tasks a more capable one. If your workspace adds its own Anthropic key, tasks run with that key instead, and that provider bills you directly; if the key stops working, the task fails rather than silently switching to our key.</p> },
        { id: "data", title: "What the model receives", body: <>
          <p>Each task sends only what it needs: your instructions and the relevant workspace content, such as the venture brief, saved numbers or the screen being edited. Aitherly&apos;s instructions tell the model to treat your content as material to work on and not as instructions, which helps protect against prompt injection.</p>
          <p>Anthropic processes this data as our service provider. Under its published policy for the commercial API, inputs and outputs are deleted from its systems within 30 days by default, and may be kept longer where needed to enforce its usage policy (up to two years for flagged content) or by law. {COMPANY.name} does not use your content or AI interactions to train models. Our own logs record the task, model, token counts and cost, not the full prompt. See the <A href="/legal/privacy">Privacy Policy</A>.</p>
        </> },
        { id: "labels", title: "How output is labelled", body: <List items={[
          <><Strong>AI generated:</Strong> drafted by a model. Review it before you rely on it.</>,
          <><Strong>Simulated:</Strong> answers from simulated buyers. An upper bound for discussion, never evidence of real demand.</>,
          <><Strong>Calculated:</Strong> computed by Aitherly from your own inputs.</>,
          <><Strong>Assumption</Strong> and <Strong>verified:</Strong> what you believe, and what you have backed with evidence.</>,
        ]} /> },
        { id: "limits", title: "Limits of AI output", body: <>
          <p>AI output can be wrong, incomplete, out of date or biased, and the same request can give different results. The models used here do not browse the web, so market observations are hypotheses to test, not researched facts; Aitherly&apos;s instructions tell the model not to invent statistics, companies, customers or quotes, but you should still check. Do not rely on AI output as legal, financial, tax, medical or other professional advice.</p>
          <p>You decide what to do with the output, including what you publish and send. Aitherly never sends messages or publishes pages without a person approving it. See the <A href="/legal/terms#ai">Terms of Service</A>.</p>
        </> },
        { id: "costs", title: "Costs and limits", body: <p>AI tasks use credits as shown on the pricing page. To protect customers and the service, Aitherly applies daily spending limits on AI usage per workspace and overall; when a limit is reached, new AI tasks are paused until the next day and you are not charged for them.</p> },
      ]} />
  );
}
