/**
 * Specialist recommendation: the smallest useful set for a request. Deterministic (no model call), so
 * routing costs nothing and behaves the same offline. Intents map common founder goals to the right
 * specialists and, where the job is bigger than one answer, to a workflow preset. Otherwise specialists
 * are scored on name, capability and description matches; technical and niche specialists need a
 * strong match, so a pricing question never pulls in a security engineer.
 */
import { SPECIALIST_CATALOGUE, getSpecialist, specialistCredits, type Specialist } from "./index";

const INTENTS: { re: RegExp; ids: string[]; preset?: string; why: string }[] = [
  { re: /\b(first (paying )?customers?|first sale|get (my )?first|launch plan|go to market|gtm)\b/i, ids: ["growth_strategist", "lead_generation_specialist"], preset: "first_customer_launch", why: "Getting the first customers is a multi-step job; the First Customer Launch workflow covers it end to end." },
  { re: /\b(unit economics|margins?|break[- ]?even|cash ?flow|forecast|profit|which number)\b/i, ids: ["financial_analyst"], why: "This needs the saved numbers and unit economics." },
  { re: /\b(pric(e|es|ing)|charg(e|ing)|how much|willingness to pay|discount|subscription fee)\b/i, ids: ["pricing_strategist"], why: "This is a pricing decision." },
  { re: /\b(interview|talk to (customers|users)|discovery call|customer research)\b/i, ids: ["customer_interview_coach"], why: "This is about learning from customers directly." },
  { re: /\b(competitor|alternatives?|competition)\b/i, ids: ["competitor_intelligence_specialist"], why: "This is about the alternatives your customers use." },
  { re: /\b(validate|validation|is (this|my) idea|demand|market size)\b/i, ids: ["business_feasibility_specialist", "market_research_specialist"], preset: "market_research", why: "This is about whether the idea is worth pursuing." },
  { re: /\b(landing page|homepage|website|conversion rate|sign ?ups?)\b/i, ids: ["landing_page_conversion_specialist"], preset: "website_launch", why: "This is about turning visitors into sign-ups." },
  { re: /\b(brand|logo|tone of voice|positioning)\b/i, ids: ["brand_strategist"], why: "This is a brand and positioning question." },
  { re: /\b(outreach|cold email|prospect|lead list|leads)\b/i, ids: ["lead_generation_specialist", "sales_outreach_specialist"], preset: "sales_outreach", why: "This is about finding and contacting prospects." },
  { re: /\b(seo|search engine|rank(ing)?|keywords?)\b/i, ids: ["seo_specialist"], why: "This is a search visibility question." },
  { re: /\b(content|blog|newsletter|social media|linkedin|posts?)\b/i, ids: ["content_strategist"], why: "This is about content and channels." },
  { re: /\b(headline|copy|tagline|email (subject|copy)|announcement|wording)\b/i, ids: ["copywriting_specialist"], why: "This is a copywriting task." },
  { re: /\b(plan|roadmap|tasks?|priorit|this week|next steps?)\b/i, ids: ["project_planner"], why: "This needs a concrete plan and tasks." },
  { re: /\b(business plan|investors?|pitch deck|funding)\b/i, ids: ["business_model_specialist", "executive_summary_writer"], preset: "business_plan", why: "This is about presenting the business to others." },
  { re: /\b(design|ux|user experience|screens?|wireframe|ui)\b/i, ids: ["ux_architecture_specialist"], preset: "product_development", why: "This is a product design question." },
  { re: /\b(accessib|a11y|wcag|screen reader)\b/i, ids: ["accessibility_specialist"], why: "This is an accessibility question." },
  { re: /\b(security|privacy|gdpr|compliance)\b/i, ids: ["data_privacy_advisor"], why: "This is a privacy or compliance question." },
  { re: /\b(support|help ?desk|customer service|refund request)\b/i, ids: ["customer_service_specialist"], preset: "customer_support", why: "This is about supporting customers." },
];

const STOP = new Set("a an the and or for to of in on with my our your i we is are be how what should can do does it this that me us from by at as about want need help".split(" "));
const words = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

export interface Recommendation { ids: string[]; names: string[]; credits: number; why: string; preset: string | null; scored: { id: string; score: number }[] }

/** Recommends 1–2 specialists (never more than `max`) from the enabled set, plus a preset when the job is bigger. */
export function recommendSpecialists(text: string, opts: { enabled?: Set<string>; max?: number } = {}): Recommendation {
  const max = opts.max ?? 2;
  const ok = (s: Specialist) => !opts.enabled || opts.enabled.has(s.id);
  for (const i of INTENTS) {
    if (!i.re.test(text)) continue;
    const ids = i.ids.filter((id) => { const s = getSpecialist(id); return s && ok(s); }).slice(0, max);
    if (ids.length) return finish(ids, i.why, i.preset ?? null, []);
  }
  const q = words(text);
  const scored = SPECIALIST_CATALOGUE.filter(ok).map((s) => {
    const name = words(s.name), caps = words(s.capabilities.join(" ")), desc = words(s.description);
    let score = 0;
    for (const w of q) {
      if (name.some((x) => x.startsWith(w) || w.startsWith(x))) score += 3;
      if (caps.some((x) => x.startsWith(w))) score += 2;
      if (desc.includes(w)) score += 1;
    }
    if (s.relevance === "core") score *= 1.25;
    if (s.relevance === "technical" || s.relevance === "niche") score = score >= 6 ? score : 0;
    return { id: s.id, score: Math.round(score * 10) / 10 };
  }).filter((x) => x.score > 0).sort((x, y) => y.score - x.score);
  if (!scored.length) {
    const fallback = ["project_planner"].filter((id) => !opts.enabled || opts.enabled.has(id));
    return finish(fallback.length ? fallback : [], "No specialist matched clearly, so the Project Planner turns it into next steps.", null, []);
  }
  const top = scored[0];
  const ids = [top.id, ...scored.slice(1, max).filter((x) => x.score >= top.score * 0.85).map((x) => x.id)].slice(0, max);
  return finish(ids, `Matched on what you asked about (${q.slice(0, 4).join(", ")}).`, null, scored.slice(0, 5));
}

function finish(ids: string[], why: string, preset: string | null, scored: { id: string; score: number }[]): Recommendation {
  const list = ids.map((id) => getSpecialist(id)!).filter(Boolean);
  return { ids: list.map((s) => s.id), names: list.map((s) => s.name), credits: list.reduce((n, s) => n + specialistCredits(s), 0), why, preset, scored };
}
