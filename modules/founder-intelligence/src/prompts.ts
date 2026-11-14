/**
 * Real-model task specs for Founder Intelligence (used when AITHERLY_PROVIDER_MODE=live).
 * The model has no web access here: it works from the founder's brief and Aitherly's own
 * calculations only. Any figure that is not the founder's own must be a labelled assumption.
 * Output shapes match the mock responders exactly, so saved analyses render the same way.
 */
import { registerTaskSpec, aiz as z } from "@aitherly/infra";
import { LENSES, type LensKey } from "./mock/responders";

const ROLE = `You are a rigorous startup analyst inside Aitherly, working for a founder on their own venture. The data holds the venture's name, tagline, brief (problem, customer, solution, market, business model, differentiation), price and unit when known, and the founder's recorded assumptions. You have no internet access and no market database: say so where it matters rather than guessing.`;
const level = z.enum(["low", "medium", "high"]);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
const normalise = <T extends { share: number }>(xs: T[]): T[] => {
  const sum = xs.reduce((a, x) => a + Math.max(0, x.share), 0) || 1;
  return xs.map((x) => ({ ...x, share: Math.round((Math.max(0, x.share) / sum) * 100) / 100 }));
};
const r2 = (x: number) => Math.round(x * 100) / 100;
const REASONS = ["need", "quality", "convenience", "price", "habit", "trust", "timing"] as const;
const SECTION_TITLES: Record<string, string> = {
  value_proposition: "Value proposition", positioning: "Positioning", pricing: "Pricing", offer: "Offer design",
  business_model: "Business model", gtm: "Go to market", launch: "Launch plan", operations: "Operations",
};

export function registerFounderSpecs() {
  registerTaskSpec({
    task: "founder.market_analysis",
    system: `${ROLE} Write a market analysis: a 2 to 4 sentence summary of the opportunity and the condition it depends on; exactly 3 trends phrased as hypotheses about customer behaviour to verify (no statistics); 3 demand signals, each with how to measure it cheaply in the next 30 days; a bottom-up sizing method (approach, formula, a worked example that uses the founder's price if given and otherwise says to add it, and a note stating that any counts in the example are placeholders and that no market data was looked up); and one sentence on timing.`,
    schema: z.object({
      summary: z.string(), trends: z.array(z.string()),
      demand_signals: z.array(z.object({ signal: z.string(), how: z.string() })),
      sizing: z.object({ approach: z.string(), formula: z.string(), example: z.string(), note: z.string() }),
      timing: z.string(),
    }),
    postprocess: (d) => ({ ...d, trends: d.trends.slice(0, 3), demand_signals: d.demand_signals.slice(0, 4) }),
    text: (d) => `${d.summary}\n\nWhat is changing: ${d.trends.map((t) => t.replace(/\.$/, "")).join("; ")}.\n\nHow to size it: ${d.sizing.formula}. ${d.sizing.note}`,
    maxTokens: 5000,
  });

  registerTaskSpec({
    task: "founder.competitors",
    system: `${ROLE} Map the alternatives competing for the customer's decision as 4 archetypes, not named companies (you cannot research real ones): always include the status quo, plus direct and substitute alternatives that fit this venture. For each: a descriptive archetype name, category, positioning in one sentence, a price note without invented figures, 2 strengths, 2 weaknesses and a threat level from 1 (low) to 5 (high). Add a one-paragraph overview naming the strongest alternative and why, and a note telling the founder to replace each archetype with real competitors they have checked.`,
    schema: z.object({
      overview: z.string(), note: z.string(),
      items: z.array(z.object({ name: z.string(), category: z.string(), positioning: z.string(), price_note: z.string(), strengths: z.array(z.string()), weaknesses: z.array(z.string()), threat: z.number() })),
    }),
    postprocess: (d) => ({ ...d, items: d.items.slice(0, 6).map((i) => ({ ...i, threat: Math.round(clamp(i.threat, 1, 5)) })) }),
    text: (d) => d.overview,
    maxTokens: 5000,
  });

  registerTaskSpec({
    task: "founder.segments",
    system: `${ROLE} Describe the customer for a simulated buyer panel. These are working assumptions, not measured data, and the overview must say so. Give: the target customer in a few words; 3 segments (name, share of buyers as a fraction, yearly household income range in US dollars as min and max, one-sentence description), most likely first buyers first; 5 buying behaviours (name, share, how they decide); 5 objections in the customer's own words; 4 habits phrased to complete "you ..." (for example "you check reviews before trying anything new"); an age range; and a 1 to 2 sentence overview of who to start with.`,
    schema: z.object({
      overview: z.string(), target: z.string(),
      segments: z.array(z.object({ name: z.string(), share: z.number(), income_min: z.number(), income_max: z.number(), description: z.string() })),
      behaviours: z.array(z.object({ name: z.string(), share: z.number(), how: z.string() })),
      objections: z.array(z.string()), habits: z.array(z.string()),
      age_min: z.number(), age_max: z.number(),
    }),
    // Stored in the mock's shape (income and age as [min, max]) so the panel code reads it unchanged.
    postprocess: (d) => segmentsToStored(d),
    text: (d) => d.overview,
    maxTokens: 5000,
  });

  registerTaskSpec({
    task: "founder.risks",
    system: `${ROLE} Build a risk register of 4 to 6 risks specific to this venture, most important first. Each has likelihood and impact (low, medium or high) and a cheap test or mitigation the founder can run soon. Add a 1 to 2 sentence overview naming the biggest risk.`,
    schema: z.object({ overview: z.string(), risks: z.array(z.object({ risk: z.string(), likelihood: level, impact: level, mitigation: z.string() })) }),
    postprocess: (d) => ({ ...d, risks: d.risks.slice(0, 8) }),
    text: (d) => d.overview,
    maxTokens: 4000,
  });

  registerTaskSpec({
    task: "founder.board_lens",
    system: `${ROLE} You are one member of an advisory board reviewing the venture through a single lens, given as "lens". The lenses: ${Object.entries(LENSES).map(([k, l]) => `${k} (${l.name}: ${l.focus})`).join("; ")}. "numbers" holds Aitherly's computed unit economics when the founder has saved them (use those figures exactly; if null and the lens is economics, say numbers are needed first). "panel" holds the simulated buyer panel summary when run (a simulation, never proof of demand). Decide a stance: back, conditional or pass. Give a one-sentence summary that starts with the lens name, then 3 or 4 specific points.`,
    schema: z.object({ stance: z.enum(["back", "conditional", "pass"]), summary: z.string(), points: z.array(z.string()) }),
    postprocess: (d, input: { lens: LensKey }) => ({ ...d, points: d.points.slice(0, 5), lens: input.lens, lens_name: LENSES[input.lens]?.name ?? input.lens }) as any,
    text: (d) => `${d.summary} ${d.points.join(" ")}`,
    maxTokens: 3000,
  });

  registerTaskSpec({
    task: "founder.buyer",
    system: `You play one simulated buyer in a founder's research panel. "persona" describes you (segment, income, age, behaviour, habits, main objection); "pitch" is the offer and "price" its price in US dollars. Stay in character and decide honestly whether you would buy in the first month, as this person would, including saying no. Give: buys (true or false), purchases in the first month (0 if not buying), a reason code (need, quality or convenience for yes; price, habit, trust or timing for no), the reason in one first-person sentence, what would change your mind (empty if buying), and four price points in US dollars for this offer: too cheap to trust, a bargain, getting expensive, too expensive to consider.`,
    user: (input) => `<workspace_data>\n${JSON.stringify({ persona: input.persona, pitch: input.pitch, price: input.price }, null, 1)}\n</workspace_data>`,
    schema: z.object({
      buys: z.boolean(), purchases_first_month: z.number(), reason_code: z.enum(REASONS), reason: z.string(), would_change_my_mind: z.string(),
      price_too_cheap: z.number(), price_cheap: z.number(), price_expensive: z.number(), price_too_expensive: z.number(),
    }),
    postprocess: (d, input: { persona: { objection: string } }) => {
      const [a, b, c, e] = [d.price_too_cheap, d.price_cheap, d.price_expensive, d.price_too_expensive].map((x) => r2(Math.max(0, x))).sort((x, y) => x - y);
      return { ...d, purchases_first_month: d.buys ? Math.round(clamp(d.purchases_first_month, 1, 10)) : 0, would_change_my_mind: d.buys ? "" : d.would_change_my_mind,
        objection: input.persona?.objection ?? "", price_too_cheap: a, price_cheap: b, price_expensive: c, price_too_expensive: e } as any;
    },
    text: (d) => d.reason,
    maxTokens: 1500, effort: "low",
  });

  registerTaskSpec({
    task: "founder.strategy",
    system: `${ROLE} Write one section of the venture's strategy, named in "section" (value_proposition, positioning, pricing, offer, business_model, gtm, launch or operations). Give a body of 2 to 4 sentences specific to this venture and 3 practical bullets. For pricing, use "pricing" (an acceptable range from the simulated panel, when present) and the founder's price; say it is simulated and needs testing with real buyers. For business_model, use "numbers" figures exactly when present.`,
    schema: z.object({ body: z.string(), bullets: z.array(z.string()) }),
    postprocess: (d, input: { section: string }) => ({ title: SECTION_TITLES[input.section] ?? "Strategy", body: d.body, bullets: d.bullets.slice(0, 5) }) as any,
    text: (d: any) => `${d.title}. ${d.body} ${d.bullets.join(" ")}`,
    maxTokens: 3000,
  });

  registerTaskSpec({
    task: "founder.plan_summary",
    system: `${ROLE} Write a short executive summary (3 to 5 sentences) of the venture plan: what it does for whom, then the verdict exactly as given in "verdict" (it is computed by Aitherly: never change or recompute it), then the failing checks from "checks" if any, and the single next step. Do not add figures that are not in the data.`,
    schema: z.object({ summary: z.string() }),
    text: (d) => d.summary,
    maxTokens: 2000,
  });
}

/** Converts a live founder.segments reply to the stored shape (income and age as [min, max]). */
function segmentsToStored(d: any): any {
  const lo = Math.round(clamp(Math.min(d.age_min, d.age_max), 16, 90)), hi = Math.round(clamp(Math.max(d.age_min, d.age_max), 16, 95));
  return {
    overview: d.overview, target: d.target,
    segments: normalise(d.segments.slice(0, 4).map((s: any) => ({ name: s.name, share: s.share, income: [Math.round(Math.min(s.income_min, s.income_max)), Math.round(Math.max(s.income_min, s.income_max))], description: s.description }))),
    behaviours: normalise(d.behaviours.slice(0, 6)), objections: d.objections.slice(0, 6), habits: d.habits.slice(0, 6), age: [lo, hi],
  };
}
