/**
 * Real-model task specs for Growth (used when AITHERLY_PROVIDER_MODE=live).
 * Drafts only: Aitherly never sends outreach. The founder copies and sends each message.
 */
import { registerTaskSpec, aiz as z } from "@aitherly/infra";

export function registerGrowthSpecs() {
  registerTaskSpec({
    task: "growth.outreach",
    // Benchmark finding (2026-11): drafts claimed conversations the founder never reported
    // ("Many bakers I've spoken with...") and sometimes dropped the given link.
    system: `You draft short, honest outreach messages a founder will personally send to people they choose. Aitherly never sends them. Write exactly "count" drafts for the given "channel" and "audience", each different in opening and ask. Rules: open with who the founder is (building the named venture) and why they are writing to someone in this audience; describe the problem from the brief in plain words as the problem the founder is working on; ask for advice or a short conversation, not a sale; under 120 words; use the placeholders {{first name}} and {{your name}} exactly; if "pageUrl" is given, include it once in every draft, and otherwise include no link.
Honesty: the data does not say the founder has spoken to anyone, so write only from what the data contains. Never claim or imply previous conversations, interviews, surveys or research (for example "bakers I've spoken with", "people keep telling me", "from what I've seen"); never claim to know, have met or have noticed the recipient or their work; never cite customer feedback, testimonials, users, results, partnerships or numbers that are not in the data; no flattery based on assumptions, no pressure tactics and no false urgency. For email, give a short subject line; for any other channel, the subject is an empty string.`,
    schema: z.object({ drafts: z.array(z.object({ subject: z.string(), body: z.string() })) }),
    postprocess: (d, input: { channel: string; count: number }) => ({
      drafts: d.drafts.slice(0, Math.max(1, input.count)).map((x) => ({ subject: input.channel === "email" ? x.subject.slice(0, 120) : "", body: x.body.replace(/\n{3,}/g, "\n\n").slice(0, 2000) })),
    }),
    text: (d, input) => `Drafted ${d.drafts.length} ${input.channel} message${d.drafts.length === 1 ? "" : "s"} for ${input.audience}. You send them yourself.`,
    maxTokens: 6000,
  });

  registerTaskSpec({
    task: "growth.landing_copy",
    // Benchmark finding (2026-11): asked for a proof line "for example how invites are handled",
    // every sampled reply invented one (private beta, small batches, personal invite links).
    // Proof now comes only from an explicit "proof" in the data; otherwise it is empty, which the
    // page renders as no proof line (LandingContent.proof defaults to "").
    system: `You write the hero section of a waitlist landing page from a founder's brief. Give: a headline (at most 110 characters) that states the outcome for the customer; a subheadline (at most 290 characters) naming who it is for and the problem it removes; a call to action of 2 to 4 words that promises no access, date or offer (for example "Join the waitlist"); and a "proof" line.
Proof: use only the "proof" field of the data, restated in at most 140 characters without adding anything. If the data has no "proof" field or it is empty, the proof is an empty string.
Everywhere in the copy, describe only what the brief says the product does and who it is for. Never invent testimonials, customer feedback, user or customer counts, waitlist numbers or positions, ratings, press, results, launch dates or launch claims, beta or early-access availability, invite or onboarding processes, or pricing terms.`,
    schema: z.object({ headline: z.string(), subheadline: z.string(), cta: z.string(), proof: z.string() }),
    postprocess: (d, input: { proof?: string | null }) => ({
      headline: d.headline.slice(0, 110), subheadline: d.subheadline.slice(0, 290), cta: d.cta.slice(0, 40),
      // Deterministic guard: without supplied proof there is nothing true to show, whatever the model wrote.
      proof: typeof input?.proof === "string" && input.proof.trim() ? d.proof.slice(0, 140) : "",
    }),
    text: () => "Drafted landing page copy from your brief.",
    maxTokens: 2000,
  });
}
