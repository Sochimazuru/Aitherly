/**
 * Deterministic MOCK model responses for Founder Intelligence tasks. They are built from
 * the venture's own brief and inputs, never from invented market facts: any number that
 * is not the founder's own is presented as a labelled assumption to verify.
 * Registered with the model gateway at boot; used only while providers are mocked.
 */
import { registerMockResponder } from "@aitherly/infra";
import { registerFounderSpecs } from "../prompts";

export interface BriefLike { problem?: string; customer?: string; solution?: string; market?: string; business_model?: string; differentiation?: string }
export interface VentureCtx { name: string; tagline?: string; brief: BriefLike; price?: number | null; unit?: string | null; assumptions?: { category: string; statement: string; provenance: string }[] }


/** A short audience label: the noun phrase before "who", "in", "that" or a comma. */
export const audienceOf = (s: string) => (s || "").split(/,| who | in | that | across | aged /)[0].trim().replace(/[.\s]+$/, "");
/** First clause of a sentence, at most n characters, never cut mid-word. */
export const clauseOf = (s: string, n = 80) => {
  const c = (s || "").trim().replace(/[.\s]+$/, "").split(/,|;| and | so | because /)[0].trim();
  return c.length <= n ? c : c.slice(0, n).replace(/\s+\S*$/, "");
};

const pick = <T,>(seed: number, arr: T[], salt = 0) => arr[(seed + salt * 7919) % arr.length];
const lower = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const clean = (s: string | undefined, fallback: string) => (s && s.trim() ? s.trim().replace(/[.\s]+$/, "") : fallback);
const short = (s: string, n = 90) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);

function ctxBits(v: VentureCtx) {
  return {
    name: v.name,
    customer: audienceOf(clean(v.brief.customer, "your first customers")) || "your first customers",
    problem: clauseOf(clean(v.brief.problem, "the problem you described"), 90),
    solution: clean(v.brief.solution, v.tagline || "your product"),
    market: clean(v.brief.market, "your launch market"),
    model: clean(v.brief.business_model, "a simple paid offer"),
    diff: clean(v.brief.differentiation, "a sharper focus than the alternatives"),
    price: v.price ?? null,
    unit: v.unit ?? "sale",
  };
}

export const LENSES = {
  economics: { name: "Offer economics", focus: "whether each sale makes money and how fast cash comes back" },
  contrarian: { name: "Contrarian market view", focus: "what the crowd is missing, and whether the timing is right" },
  craft: { name: "Product and experience", focus: "whether the product is simple, specific and worth talking about" },
  risk: { name: "Downside and risk", focus: "what breaks first and how much it costs to find out" },
  customer: { name: "Customer voice", focus: "whether the people described will change a habit for this" },
} as const;
export type LensKey = keyof typeof LENSES;

export function registerFounderResponders() {
  registerFounderSpecs();
  registerMockResponder("founder.market_analysis", (input: VentureCtx, { seed }) => {
    const b = ctxBits(input);
    const trends = [
      `More of ${lower(b.customer)} expect to try before committing, which favours a low-friction first purchase.`,
      `Buyers in ${b.market} increasingly compare options on their phone before they decide, so the first impression is the listing or landing page.`,
      `Spending is shifting toward fewer, better choices; ${b.name} has to be the obvious pick for one job rather than a broad menu.`,
      `Switching costs in this category are mostly habit, not contracts, so a clear reason to switch matters more than features.`,
    ];
    const signals = [
      { signal: `Problem frequency: how often ${lower(b.customer)} hit "${short(b.problem, 60)}"`, how: "Ask ten people when it last happened and what they did about it." },
      { signal: "Current spend on workarounds", how: "Find out what they pay today, in money or time, to live with the problem." },
      { signal: "Willingness to pre-commit", how: `Put a priced waitlist in front of ${lower(b.customer)} and count sign-ups per hundred visitors.` },
    ];
    const sizing = b.price
      ? {
          approach: "Bottom-up, from your own price",
          formula: `reachable customers × purchases per year × $${b.price.toFixed(2)} per ${b.unit}`,
          example: `If 2,000 reachable customers buy 12 times a year, that is $${(2000 * 12 * b.price).toLocaleString("en-US", { maximumFractionDigits: 0 })} a year.`,
          note: "The 2,000 and 12 are placeholders to replace with your own counts. No market data was looked up.",
        }
      : { approach: "Bottom-up", formula: "reachable customers × purchases per year × price", example: "Add your price in Numbers to see a worked example.", note: "No market data was looked up." };
    const summary = `${b.name} targets ${lower(b.customer)} in ${b.market}, who struggle with ${lower(short(b.problem, 120))}. ` +
      `The opportunity is real if the problem is frequent and costly enough that people already pay for workarounds. ` +
      `${pick(seed, ["Start narrow", "Win one segment first", "Prove one channel first"])}: the first 50 customers should look alike, so every lesson compounds.`;
    const text = `${summary}\n\nWhat is changing: ${trends.slice(0, 3).map((t) => t.replace(/\.$/, "")).join("; ")}.\n\nHow to size it: ${sizing.formula}. ${sizing.note}`;
    return { text, data: { summary, trends: [trends[seed % 4], trends[(seed + 1) % 4], trends[(seed + 2) % 4]], demand_signals: signals, sizing, timing: `Launch timing depends on ${lower(b.customer)}'s buying cycle. Test in the next 30 days rather than waiting for a perfect moment.` } };
  });

  registerMockResponder("founder.competitors", (input: VentureCtx, { seed }) => {
    const b = ctxBits(input);
    const items = [
      { name: "The status quo", category: "Do nothing", positioning: `${b.customer} keep living with ${lower(short(b.problem, 70))}.`, price_note: "Free, apart from the time it costs", strengths: ["Zero effort", "No risk of a bad purchase"], weaknesses: ["The problem keeps recurring", "Hidden cost in time and stress"], threat: 5 },
      { name: "Established generalist", category: "Direct, broad", positioning: "A well-known option that covers this need among many others.", price_note: "Typically priced for the mass market", strengths: ["Trust and awareness", "Convenient and everywhere"], weaknesses: [`Not built for ${lower(b.customer)} specifically`, "Little reason to love it"], threat: 4 },
      { name: "Specialist newcomer", category: "Direct, focused", positioning: `Another young business aiming at the same people with a similar promise to ${b.name}.`, price_note: "Often premium to fund growth", strengths: ["Modern brand", "Focused offer"], weaknesses: ["Unproven", "Small reach"], threat: 3 },
      { name: "Do it yourself", category: "Substitute", positioning: "Customers assemble their own solution from tools and habits they already have.", price_note: "Low cash cost, high effort", strengths: ["Fully under their control"], weaknesses: ["Inconsistent results", "Hard to keep up"], threat: 3 },
    ];
    const text = `Four kinds of alternative compete for the same decision. The strongest is ${pick(seed, ["the status quo", "habit"])}, not another company: ${b.name} must give ${lower(b.customer)} a reason to change something they already do. These are archetypes to fill in with real names from your own research.`;
    return { text, data: { items, note: "Archetypes, not researched companies. Replace each with real competitors you have checked." } };
  });

  registerMockResponder("founder.segments", (input: VentureCtx, { seed }) => {
    const b = ctxBits(input);
    const p = b.price ?? 25;
    const segments = [
      { name: "Core early adopters", share: 0.45, income: [Math.round(p * 1800 / 1000) * 1000 + 30000, Math.round(p * 3200 / 1000) * 1000 + 60000], description: `${b.customer} who feel the problem weekly and already try workarounds.` },
      { name: "Pragmatic majority", share: 0.4, income: [42000, 98000], description: "Interested once others vouch for it; sensitive to effort and price." },
      { name: "Premium buyers", share: 0.15, income: [110000, 190000], description: "Pay for quality and convenience; expect a polished experience." },
    ] as { name: string; share: number; income: [number, number]; description: string }[];
    const behaviours = [
      { name: "Problem-aware regular", share: 0.3, how: "Feels the problem often and is actively looking for something better." },
      { name: "Cautious comparer", share: 0.25, how: "Reads reviews and compares options before trying anything new." },
      { name: "Deal seeker", share: 0.2, how: "Waits for an offer or a free trial before committing." },
      { name: "Loyal to the current option", share: 0.15, how: "Has a routine and needs a strong reason to switch." },
      { name: "Early tryer", share: 0.1, how: "Likes trying new things and telling friends about them." },
    ];
    const objections = [
      b.price ? `$${b.price.toFixed(2)} feels like a lot for this` : "I am not sure it is worth paying for",
      "What I do now is good enough",
      "I do not know this brand yet",
      `I am not sure it actually solves ${lower(short(b.problem, 50))}`,
      "I would try it once, but not regularly",
    ];
    const habits = ["you are short on time most weekdays", "you check reviews before trying anything new", "you stick to routines that already work", "you ask friends for recommendations"];
    const text = `Three segments, from most to least likely to buy first. Shares are working assumptions for the simulated panel, not measured data. Start with the ${segments[seed % 2 === 0 ? 0 : 0].name.toLowerCase()}.`;
    return { text, data: { target: b.customer, segments, behaviours, objections, habits, age: [24, 52] } };
  });

  registerMockResponder("founder.risks", (input: VentureCtx, { seed }) => {
    const b = ctxBits(input);
    const risks = [
      { risk: "Demand is weaker than the panel suggests", likelihood: "medium", impact: "high", mitigation: "Run a priced waitlist and count real sign-ups before building more." },
      { risk: `${b.customer} keep their current habit`, likelihood: "high", impact: "high", mitigation: "Design the first purchase to be low risk: a trial, a guarantee or a small starter offer." },
      { risk: "Acquisition costs more than a customer is worth", likelihood: "medium", impact: "high", mitigation: "Test one channel with a fixed small budget and measure cost per customer." },
      { risk: "Unit costs rise with real suppliers", likelihood: "medium", impact: "medium", mitigation: "Replace estimates in Numbers with written quotes." },
      { risk: "A larger player copies the offer", likelihood: pick(seed, ["low", "medium"]), impact: "medium", mitigation: `Own the relationship with ${lower(b.customer)}: community, service and speed.` },
    ];
    return { text: `The biggest risk is not competition but inertia: ${lower(b.customer)} already cope somehow. Each risk below has a cheap test.`, data: { risks } };
  });

  registerMockResponder("founder.board_lens", (input: VentureCtx & { lens: LensKey; numbers?: any; panel?: any }, { seed }) => {
    const b = ctxBits(input);
    const lens = LENSES[input.lens];
    const n = input.numbers;
    const margin = n ? Math.round(n.margin_at_plan * 100) : null;
    let stance: "back" | "conditional" | "pass" = "conditional";
    const points: string[] = [];
    if (input.lens === "economics") {
      if (n) {
        stance = n.contribution > 0 && n.year1_profit > 0 ? "back" : n.contribution > 0 ? "conditional" : "pass";
        points.push(`Each ${n.unit} contributes $${n.contribution.toFixed(2)} (${Math.round(n.contribution_pct * 100)}%). ${n.contribution > 0 ? "That is the right sign." : "That is the wrong sign: fix price or costs first."}`);
        points.push(`Margin at your planned volume is ${margin}%. Break-even needs ${Number.isFinite(n.breakeven_per_day) ? Math.ceil(n.breakeven_per_day) : "an impossible number of"} ${n.unit}s a day.`);
        points.push(n.payback_month ? `Startup spend comes back in month ${n.payback_month}. Cash needed first: $${Math.round(n.cash_needed).toLocaleString("en-US")}.` : "The startup spend is not earned back in year 1. Shrink the launch or raise the price.");
      } else {
        points.push("There are no numbers yet. Add price, unit costs and fixed costs in Numbers before anyone backs this.");
        points.push("Decide what one sale is, and what it costs you to deliver it.");
      }
      points.push("Raise the price of the first offer before cutting it: early adopters are the least price sensitive buyers you will have.");
    } else if (input.lens === "contrarian") {
      stance = pick(seed, ["conditional", "back", "conditional"]) as typeof stance;
      points.push(`The crowd treats ${lower(short(b.problem, 60))} as a minor annoyance. If it is actually expensive for ${lower(b.customer)}, that gap is the opportunity.`);
      points.push(`Be specific: "${b.name} for ${lower(b.customer)}" beats a broad promise. Narrow is defensible.`);
      points.push("Ask what you believe that most people in this market would disagree with, and test that belief first.");
    } else if (input.lens === "craft") {
      stance = "back";
      points.push(`The core experience must be explainable in one sentence: ${short(b.solution, 100)}.`);
      points.push("Cut every feature that does not help the first purchase or the second one.");
      points.push(`Make the moment of value visible quickly, ideally inside the first session or the first visit.`);
    } else if (input.lens === "risk") {
      stance = "conditional";
      points.push("List what must be true for this to work, then rank by how cheap it is to check.");
      points.push("Keep fixed costs flexible until demand is proven: rent, hires and inventory are the expensive mistakes.");
      points.push("Set a stop rule now: the signal that would make you pause or pivot.");
    } else {
      const rate = input.panel ? Math.round(input.panel.buy_rate * 100) : null;
      stance = rate === null ? "conditional" : rate >= 25 ? "back" : "pass";
      points.push(rate === null ? "Run the simulated buyer panel to hear the first objections, then talk to real customers." : `${rate}% of simulated buyers said yes. Treat that as a ceiling, not a forecast.`);
      points.push(`Spend time with ${lower(b.customer)} this week. Watch what they do, not only what they say.`);
      points.push("Collect the exact words customers use for the problem and reuse them in your landing page.");
    }
    const summary = `${lens.name}: ${stance === "back" ? "I would back this, with the points below." : stance === "pass" ? "Not yet. The points below are blocking." : "Promising, if the points below are addressed."}`;
    return { text: `${summary} ${points.join(" ")}`, data: { lens: input.lens, lens_name: lens.name, stance, summary, points } };
  });

  registerMockResponder("founder.buyer", (input: { persona: any; pitch: string; price: number }, { seed }) => {
    const p = input.persona;
    const price = input.price || 20;
    const affordability = Math.min(1, p.income / (price * 6000));
    const behaviourBoost: Record<string, number> = { "Problem-aware regular": 0.25, "Early tryer": 0.2, "Cautious comparer": -0.05, "Deal seeker": -0.12, "Loyal to the current option": -0.2 };
    const score = 0.32 * affordability + (behaviourBoost[p.behaviour] ?? 0) + ((seed % 1000) / 1000 - 0.5) * 0.5;
    const buys = score > 0.18;
    const reasonsYes = ["need", "quality", "convenience"];
    const reasonsNo = p.objection.includes("$") || /lot|worth|price/i.test(p.objection) ? ["price", "price", "trust"] : ["habit", "trust", "timing", "price"];
    const reason_code = buys ? pick(seed, reasonsYes) : pick(seed, reasonsNo);
    const yes: Record<string, string> = {
      need: "This solves something I actually deal with, so I would give it a go this month.",
      quality: "It sounds better made than what I use now, and the price is fair for that.",
      convenience: "If it really saves me the hassle, I would pay for it without thinking too hard.",
    };
    const no: Record<string, string> = {
      price: `At $${price.toFixed(2)} I would want to know it works before paying.`,
      habit: "What I do now is fine. I would need a strong reason to change my routine.",
      trust: "I have never heard of them. I would wait for reviews or a friend's recommendation.",
      timing: "Maybe later. Right now is not when I would add something new.",
    };
    const spread = 0.55 + (seed % 37) / 100;
    const anchor = price * (0.75 + affordability * 0.5);
    const r = (x: number) => Math.round(x * 100) / 100;
    return {
      text: buys ? yes[reason_code] : no[reason_code],
      data: {
        buys, purchases_first_month: buys ? 1 + (seed % 4) : 0, reason_code,
        reason: buys ? yes[reason_code] : no[reason_code],
        objection: p.objection,
        would_change_my_mind: buys ? "" : pick(seed, ["A free first try", "Seeing a friend use it", "A lower starter price", "Reviews from people like me"]),
        price_too_cheap: r(anchor * spread * 0.55), price_cheap: r(anchor * spread), price_expensive: r(anchor * (1.1 + spread * 0.3)), price_too_expensive: r(anchor * (1.45 + spread * 0.5)),
      },
    };
  });

  registerMockResponder("founder.strategy", (input: VentureCtx & { section: string; pricing?: any; numbers?: any; panel?: any }, { seed }) => {
    const b = ctxBits(input);
    const s = input.section;
    const range = input.pricing?.points?.PMC && input.pricing?.points?.PME ? `$${input.pricing.points.PMC.toFixed(2)} to $${input.pricing.points.PME.toFixed(2)}` : null;
    const content: Record<string, { title: string; body: string; bullets: string[] }> = {
      value_proposition: { title: "Value proposition", body: `For ${lower(b.customer)} who struggle with ${lower(short(b.problem, 90))}, ${b.name} is ${lower(short(b.solution, 110))}. Unlike the usual options, it offers ${lower(b.diff)}.`, bullets: ["Outcome first: say what changes for the customer, not how it works.", "Use the customer's own words for the problem.", "One promise per page and per ad."] },
      positioning: { title: "Positioning", body: `${b.name} is the ${pick(seed, ["focused", "specialist", "simple"])} choice for ${lower(b.customer)}. It competes against the status quo first and generalists second.`, bullets: [`Category: ${pick(seed, ["a specialist service", "a focused product", "a better default"])} for ${lower(b.customer)}`, "Proof to collect: before and after stories from the first ten customers", "Avoid: competing on being cheapest"] },
      pricing: { title: "Pricing", body: range ? `Simulated buyers found an acceptable range of ${range}. ${b.price ? `Your current price of $${b.price.toFixed(2)} is ${input.pricing.points.PMC <= b.price && b.price <= input.pricing.points.PME ? "inside" : "outside"} that range.` : ""} Test two prices with real buyers before committing.` : "Run the buyer panel to get a price range to test. Until then, price from value: what the problem costs the customer today.", bullets: ["Anchor with a premium option, sell the middle one.", "Offer a small first purchase to lower the risk of trying.", "Revisit price after the first 30 sales, not before."] },
      offer: { title: "Offer design", body: `Lead with one starter offer that gets ${lower(b.customer)} to the first result quickly, then a regular option for repeat buyers.`, bullets: ["Starter: low commitment, fast result", "Regular: the main revenue line", "Guarantee: remove the fear of a bad first purchase"] },
      business_model: { title: "Business model", body: `${b.model}. Revenue grows with repeat purchases from the same customers, so retention matters as much as acquisition.`, bullets: input.numbers ? [`Contribution per ${input.numbers.unit}: $${input.numbers.contribution.toFixed(2)}`, `Break-even: ${Number.isFinite(input.numbers.breakeven_per_day) ? Math.ceil(input.numbers.breakeven_per_day) : "not reachable"} a day`, "Biggest lever: repeat rate"] : ["Add your numbers to see contribution and break-even", "Biggest lever: repeat rate", "Second lever: price"] },
      gtm: { title: "Go to market", body: `Reach ${lower(b.customer)} where they already gather in ${b.market}. One channel at a time, with a fixed budget and a clear target cost per customer.`, bullets: ["Channel 1: direct conversations and referrals from the first customers", "Channel 2: a focused landing page with a waitlist", "Channel 3: partnerships with places your customers already trust"] },
      launch: { title: "Launch plan", body: "Launch in three steps over six weeks: a private waitlist, a small paid pilot, then a public opening with stories from the pilot.", bullets: ["Weeks 1 to 2: waitlist page and 20 customer conversations", "Weeks 3 to 4: pilot with 10 paying customers", "Weeks 5 to 6: public launch using pilot results"] },
      operations: { title: "Operations", body: "Keep operations manual until demand is proven. Write down every repeated task; automate only what you do more than ten times a week.", bullets: ["Weekly: review sales, costs and customer feedback", "Suppliers: get two written quotes for each major cost", "Support: one inbox, answered within a day"] },
    };
    const c = content[s] ?? content.value_proposition;
    return { text: `${c.title}. ${c.body} ${c.bullets.join(" ")}`, data: c };
  });

  registerMockResponder("founder.plan_summary", (input: VentureCtx & { verdict: string; checks: { ok: boolean; text: string }[] }) => {
    const b = ctxBits(input);
    const failing = input.checks.filter((c) => !c.ok);
    const text = `${b.name} helps ${lower(b.customer)} with ${lower(short(b.problem, 100))} by offering ${lower(short(b.solution, 100))}. ` +
      `The computed verdict is "${input.verdict}". ` +
      (input.verdict === "Profitable" ? "Every check with data passes. The next step is to confirm demand with real customers before scaling spend." :
        input.verdict === "Incomplete" ? "There are no numbers yet, so the plan cannot be judged. Add them in Numbers." :
          `${failing.length} check${failing.length === 1 ? "" : "s"} fail${failing.length === 1 ? "s" : ""}: ${failing.map((c) => c.text.replace(/\.$/, "")).join("; ")}. Fix these before spending on growth.`);
    return { text, data: { summary: text } };
  });
}
