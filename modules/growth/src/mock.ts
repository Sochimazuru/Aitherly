/** Deterministic MOCK responses for Growth drafting tasks. */
import { registerMockResponder } from "@aitherly/infra";
import { registerGrowthSpecs } from "./prompts";

export function registerGrowthResponders() {
  registerGrowthSpecs();
  registerMockResponder("growth.outreach", (input: { name: string; tagline: string; customer: string; problem: string; audience: string; channel: string; count: number; pageUrl?: string | null }, { seed }) => {
    const openers = [
      `I am building ${input.name} for ${input.audience.toLowerCase()}`,
      `Quick question from a founder working on ${input.name}`,
      `I am writing to a few ${input.audience.toLowerCase()} about ${input.name}`,
      `I would value ten minutes of your view on something I am building`,
      `I am looking for a few ${input.audience.toLowerCase()} to shape ${input.name}`,
    ];
    const asks = [
      "Would you be open to a 15 minute call next week? I am asking for advice, not selling anything.",
      "If this sounds familiar, could I ask you three short questions by reply?",
      "Would you try an early version and tell me honestly what is missing?",
    ];
    const problem = (input.problem || "the problem you described").replace(/[.\s]+$/, "").split(/,|;| and /)[0].toLowerCase();
    const drafts = Array.from({ length: input.count }, (_, i) => {
      const open = openers[(seed + i) % openers.length];
      const subject = input.channel === "email" ? [`${input.name}: a quick question`, `Your take on ${problem.slice(0, 40)}`, `10 minutes of advice?`][(seed + i) % 3] : "";
      const body = `Hi {{first name}},\n\n${open}. The problem I am working on: ${problem}.\n\n${input.tagline ? `${input.name} is ${input.tagline.charAt(0).toLowerCase()}${input.tagline.slice(1).replace(/[.\s]+$/, "")}.` : ""}\n\n${asks[(seed + i) % asks.length]}${input.pageUrl ? `\n\nIf you would rather read first, the waitlist page is here: ${input.pageUrl}` : ""}\n\nThanks,\n{{your name}}`;
      return { subject, body: body.replace(/\n{3,}/g, "\n\n") };
    });
    return { text: `Drafted ${drafts.length} ${input.channel} message${drafts.length === 1 ? "" : "s"} for ${input.audience}. You send them yourself.`, data: { drafts } };
  });

  registerMockResponder("growth.landing_copy", (input: { name: string; customer: string; problem: string; solution: string; proof?: string | null }) => {
    const who = (input.customer || "people like you").split(/,| who | in | that | aged /)[0].trim();
    return {
      text: "Drafted landing page copy from your brief.",
      data: {
        headline: (input.solution || `${input.name} for ${who.toLowerCase()}`).replace(/[.\s]+$/, "").slice(0, 110),
        subheadline: `Built for ${who.toLowerCase()} who want ${input.problem ? `an end to ${input.problem.replace(/[.\s]+$/, "").split(/,|;| and /)[0].toLowerCase().slice(0, 90)}` : "a simpler way"}.`.slice(0, 290),
        cta: "Join the waitlist",
        // Only proof the founder supplied; none means no proof line (same rule as the live prompt).
        proof: (input.proof ?? "").trim().slice(0, 140),
      },
    };
  });
}
