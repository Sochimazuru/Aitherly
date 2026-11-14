/**
 * Real-model task specs for Growth (used when AITHERLY_PROVIDER_MODE=live).
 * Drafts only: Aitherly never sends outreach. The founder copies and sends each message.
 */
import { registerTaskSpec, aiz as z } from "@aitherly/infra";

export function registerGrowthSpecs() {
  registerTaskSpec({
    task: "growth.outreach",
    system: `You draft short, honest outreach messages a founder will personally send to people they choose. Aitherly never sends them. Write exactly "count" drafts for the given "channel" and "audience", each different in opening and ask. Rules: open with who the founder is and why this person; mention the problem in the brief in plain words; ask for advice or a short conversation, not a sale; under 120 words; use the placeholders {{first name}} and {{your name}} exactly; include the waitlist link only if "pageUrl" is given. Never claim results, customers, partnerships or numbers that are not in the data, and no pressure tactics or false urgency. For email, give a short subject line; for any other channel, the subject is an empty string.`,
    schema: z.object({ drafts: z.array(z.object({ subject: z.string(), body: z.string() })) }),
    postprocess: (d, input: { channel: string; count: number }) => ({
      drafts: d.drafts.slice(0, Math.max(1, input.count)).map((x) => ({ subject: input.channel === "email" ? x.subject.slice(0, 120) : "", body: x.body.replace(/\n{3,}/g, "\n\n").slice(0, 2000) })),
    }),
    text: (d, input) => `Drafted ${d.drafts.length} ${input.channel} message${d.drafts.length === 1 ? "" : "s"} for ${input.audience}. You send them yourself.`,
    maxTokens: 6000,
  });

  registerTaskSpec({
    task: "growth.landing_copy",
    system: `You write the hero section of a waitlist landing page from a founder's brief. Give: a headline (at most 110 characters) that states the outcome for the customer; a subheadline (at most 290 characters) naming who it is for and the problem it removes; a call to action of 2 to 4 words; and a one-line "proof" that is strictly true for a product not launched yet (for example how invites are handled). Never invent testimonials, user counts, ratings, press or results.`,
    schema: z.object({ headline: z.string(), subheadline: z.string(), cta: z.string(), proof: z.string() }),
    postprocess: (d) => ({ headline: d.headline.slice(0, 110), subheadline: d.subheadline.slice(0, 290), cta: d.cta.slice(0, 40), proof: d.proof.slice(0, 140) }),
    text: () => "Drafted landing page copy from your brief.",
    maxTokens: 2000,
  });
}
