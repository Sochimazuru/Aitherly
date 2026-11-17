/**
 * Design pipeline v2: product understanding, UX architecture, visual direction and quality review.
 * Deterministic so it works without a model (mock mode, tests) and as a safety net around model output:
 * the review heuristics run on every screen, whichever produced it.
 */
import type { DesignTokens } from "@aitherly/contracts";

export type Archetype = "saas" | "marketplace" | "food" | "health" | "education" | "finance" | "commerce" | "services" | "community" | "consumer";
export type ScreenKindV2 = "landing" | "pricing" | "signup" | "dashboard" | "features" | "mobile-home" | "mobile-detail" | "mobile-signup";

export interface DesignBrief {
  name: string; tagline: string; customer: string; problem: string; solution: string; differentiation: string;
  market?: string; businessModel?: string; spaceBrief?: string; competitors?: string[]; price: number | null; unit: string | null; platform: "web" | "mobile";
}

export interface Discovery {
  archetype: Archetype;
  industry: string;
  audience: string;
  personality: { tone: string; density: "airy" | "balanced" | "dense"; hero: "split" | "center" | "ink" };
  conversionGoal: string;
  primaryAction: string;
  secondaryAction: string;
  nav: string[];
  interactions: string[];
}

export interface ScreenPlan { kind: ScreenKindV2; purpose: string; sections: string[]; primaryAction: string; secondaryAction: string; responsive: string }

const RULES: [Archetype, RegExp][] = [
  ["food", /\b(restaurant|caf[eé]|bakery|food|meal|menu|kitchen|catering|chef|dining|takeaway|grocer)/i],
  ["education", /\b(course|student|learn|tutor|school|training|teacher|lesson|exam|bootcamp|academy|education)/i],
  ["health", /\b(clinic|patient|health|care home|therapy|therapist|doctor|medical|wellbeing|dental|pharmac|nurse)/i],
  ["finance", /\b(financ|invoice|budget|accounting|bookkeep|payroll|bank|loan|invest|expense|cash ?flow|fintech|insurance)/i],
  ["marketplace", /\b(marketplace|buyers and sellers|listing|rent(al)?s?\b|book(ing)? (a|local)|hosts?|vendors|freelancers? (and|&) clients)/i],
  ["commerce", /\b(shop|store|e-?commerce|retail|fashion|apparel|products? online|d2c|subscription box|handmade)/i],
  ["services", /\b(agency|consult|freelance|studio|services? for|coaching|legal services|cleaning|repair)/i],
  ["community", /\b(community|members|club|network|meetups?|forum|association|alumni)/i],
  ["consumer", /\b(habit|fitness|personal|lifestyle|dating|travel|parents?|family|hobby|wellness app)/i],
  ["saas", /\b(saas|software|platform|dashboard|teams?|workflow|automation|api|b2b|crm|analytics)/i],
];

const PROFILE: Record<Archetype, Omit<Discovery, "archetype" | "audience" | "industry">> = {
  saas: { personality: { tone: "precise and confident", density: "balanced", hero: "split" }, conversionGoal: "start a free trial", primaryAction: "Start free trial", secondaryAction: "See it in action", nav: ["Product", "Solutions", "Pricing", "Customers"], interactions: ["product tour", "trial sign-up", "plan comparison"] },
  marketplace: { personality: { tone: "trustworthy and lively", density: "dense", hero: "center" }, conversionGoal: "make a first search or listing", primaryAction: "Browse listings", secondaryAction: "List with us", nav: ["Browse", "How it works", "For sellers", "Help"], interactions: ["search and filters", "listing cards", "saved items"] },
  food: { personality: { tone: "warm and appetising", density: "airy", hero: "split" }, conversionGoal: "place an order or book a table", primaryAction: "Order now", secondaryAction: "View the menu", nav: ["Menu", "Order", "Catering", "Visit"], interactions: ["menu browsing", "order basket", "pickup or delivery choice"] },
  health: { personality: { tone: "calm, reassuring and clear", density: "airy", hero: "center" }, conversionGoal: "book an appointment", primaryAction: "Book an appointment", secondaryAction: "Talk to us", nav: ["Services", "How it works", "Pricing", "Help"], interactions: ["appointment booking", "eligibility questions", "secure messaging"] },
  education: { personality: { tone: "encouraging and structured", density: "balanced", hero: "split" }, conversionGoal: "enrol in a course", primaryAction: "Start learning", secondaryAction: "See the syllabus", nav: ["Courses", "How it works", "Pricing", "For teams"], interactions: ["course catalogue", "progress tracking", "lesson player"] },
  finance: { personality: { tone: "sober, exact and secure", density: "dense", hero: "ink" }, conversionGoal: "open an account", primaryAction: "Open an account", secondaryAction: "Book a demo", nav: ["Product", "Security", "Pricing", "Resources"], interactions: ["account overview", "transactions table", "approvals"] },
  commerce: { personality: { tone: "editorial and tactile", density: "balanced", hero: "center" }, conversionGoal: "add a first product to the basket", primaryAction: "Shop the collection", secondaryAction: "Our story", nav: ["Shop", "Collections", "About", "Help"], interactions: ["product grid", "filters", "basket"] },
  services: { personality: { tone: "expert and personal", density: "airy", hero: "ink" }, conversionGoal: "book a discovery call", primaryAction: "Book a call", secondaryAction: "See our work", nav: ["Services", "Approach", "Work", "Contact"], interactions: ["service packages", "case studies", "call booking"] },
  community: { personality: { tone: "friendly and inclusive", density: "balanced", hero: "center" }, conversionGoal: "join the community", primaryAction: "Join now", secondaryAction: "Upcoming events", nav: ["About", "Events", "Members", "Join"], interactions: ["event list", "member directory", "membership sign-up"] },
  consumer: { personality: { tone: "upbeat and simple", density: "airy", hero: "center" }, conversionGoal: "download or sign up", primaryAction: "Get started", secondaryAction: "How it works", nav: ["Features", "How it works", "Pricing", "FAQ"], interactions: ["onboarding", "daily home", "progress"] },
};

export function discover(b: DesignBrief, prompt = ""): Discovery {
  const text = [b.spaceBrief, prompt, b.solution, b.problem, b.customer, b.market, b.businessModel, b.tagline].filter(Boolean).join(" ");
  const archetype = RULES.find(([, re]) => re.test(text))?.[0] ?? "saas";
  const audience = (b.customer || "your customers").split(/,| who | that | across | in /)[0].trim().replace(/[.\s]+$/, "").slice(0, 60);
  const industry = { saas: "Software", marketplace: "Marketplace", food: "Food and hospitality", health: "Health and care", education: "Education", finance: "Finance", commerce: "Retail and e-commerce", services: "Professional services", community: "Community", consumer: "Consumer app" }[archetype];
  return { archetype, industry, audience, ...PROFILE[archetype] };
}

const SECTIONS: Record<ScreenKindV2, (d: Discovery) => string[]> = {
  landing: (d) => ["navigation", "hero with " + d.primaryAction.toLowerCase(), d.archetype === "food" ? "menu highlights" : d.archetype === "marketplace" ? "category chips and featured listings" : d.archetype === "commerce" ? "featured products" : "product preview", "three benefits", "how it works in steps", "proof placeholder (labelled)", "pricing teaser", "FAQ", "closing call to action", "footer"],
  pricing: () => ["navigation", "pricing header", "plan tiers with one recommended", "plan comparison checklist", "FAQ on billing", "footer"],
  signup: () => ["brand", "short value reminder", "sign-up form with minimal fields", "trust and privacy note"],
  dashboard: (d) => ["sidebar navigation", "page header with primary action", `key figures for ${d.industry.toLowerCase()} (sample data)`, "trend chart (sample data)", "work queue table", "empty or next-step state"],
  features: () => ["navigation", "header", "steps", "feature bento", "closing call to action", "footer"],
  "mobile-home": () => ["app bar", "greeting", "next action card", "key figures (sample data)", "suggestions", "tab bar"],
  "mobile-detail": () => ["app bar", "media", "title and facts", "primary action"],
  "mobile-signup": () => ["brand mark", "promise", "email sign-up", "secondary sign-in"],
};
const PURPOSE: Record<ScreenKindV2, string> = {
  landing: "Explain the promise in seconds and drive the main conversion", pricing: "Make the right plan obvious and remove billing doubts",
  signup: "Get a new user in with as little friction as possible", dashboard: "Show what needs attention now and the next action",
  features: "Show how the product works step by step", "mobile-home": "Give a returning user their next action",
  "mobile-detail": "Help the user decide on one item", "mobile-signup": "Welcome and capture a sign-up",
};

export function uxArchitecture(d: Discovery, kinds: ScreenKindV2[]): ScreenPlan[] {
  return kinds.map((kind) => ({
    kind, purpose: PURPOSE[kind], sections: SECTIONS[kind](d),
    primaryAction: kind === "signup" || kind === "mobile-signup" ? "Create account" : kind === "pricing" ? `Choose a plan` : d.primaryAction,
    secondaryAction: d.secondaryAction,
    responsive: kind.startsWith("mobile") ? "single column, thumb-reachable primary action" : "stacks to one column under 760px; navigation collapses; tables scroll horizontally",
  }));
}

export function chooseKinds(d: Discovery, prompt: string, platform: "web" | "mobile", count: number): ScreenKindV2[] {
  if (platform === "mobile") return (["mobile-home", "mobile-detail", "mobile-signup"] as ScreenKindV2[]).slice(0, count);
  const p = prompt.toLowerCase();
  const out: ScreenKindV2[] = ["landing"];
  if (/pric|plan|subscription|checkout/.test(p)) out.push("pricing");
  if (/dashboard|admin|app|analytics|account|portal/.test(p) || ["finance", "saas"].includes(d.archetype)) out.push("dashboard");
  if (/how it works|feature|about/.test(p)) out.push("features");
  if (/sign ?up|onboard|register|login|waitlist|enrol/.test(p)) out.push("signup");
  for (const k of ["pricing", "signup", "dashboard", "features"] as ScreenKindV2[]) if (out.length < count && !out.includes(k)) out.push(k);
  return [...new Set(out)].slice(0, count);
}

// ── Visual direction: tokens stay the source of truth; personality adds layout guidance only.
const lum = (hex: string) => {
  const c = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string, b: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return 21;
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
export function visualDirection(t: DesignTokens, d: Discovery) {
  return {
    tokens: "Use only the token colours, fonts, radius and spacing already set for this space.",
    hero: d.personality.hero, density: d.personality.density, tone: d.personality.tone,
    contrastPrimary: Math.round(contrast(t.colors.primary, t.colors.primaryText) * 10) / 10,
    contrastText: Math.round(contrast(t.colors.text, t.colors.background) * 10) / 10,
  };
}

// ── Review: specialist checks run on every screen (model or template output).
export interface Review { score: number; issues: { code: string; message: string }[]; strengths: string[] }
export function reviewScreen(html: string, kind: ScreenKindV2, t: DesignTokens, platform: "web" | "mobile"): Review {
  const issues: Review["issues"] = [];
  const has = (re: RegExp) => re.test(html);
  const count = (re: RegExp) => (html.match(re) ?? []).length;
  if (!has(/class="[^"]*\b(h1|h2|display)\b/)) issues.push({ code: "hierarchy", message: "No main heading: add one clear h1/h2." });
  if (platform === "web" && !kind.startsWith("mobile") && kind !== "signup" && !has(/class="[^"]*\b(nav|sidebar)\b/)) issues.push({ code: "navigation", message: "No navigation: add a top bar or sidebar." });
  if (platform === "mobile" && !kind.endsWith("signup") && !has(/class="[^"]*\b(app-bar)\b/)) issues.push({ code: "navigation", message: "No app bar on a mobile screen." });
  const primaries = count(/\bbtn-primary\b/g);
  if (primaries === 0) issues.push({ code: "action", message: "No primary action on the screen." });
  if (primaries > 4) issues.push({ code: "action", message: "Too many primary buttons compete for attention." });
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1]?.replace(/<[^>]+>/g, "") ?? "";
  if (h1.length > 90) issues.push({ code: "copy", message: "The main heading is too long to scan." });
  const metrics = /class="[^"]*\b(stat-value|kpi-value)\b[^"]*"[^>]*>[^<]*\d/.test(html);
  if (metrics && !/sample data|sample figures|example figures/i.test(html)) issues.push({ code: "honesty", message: "Figures look real but are not labelled as sample data." });
  if (/testimonial|quote/i.test(html) && /class="[^"]*\bquote\b|avatar/.test(html) && !/sample testimonial|replace with a real/i.test(html)) issues.push({ code: "honesty", message: "Testimonial is not labelled as a placeholder." });
  if (contrast(t.colors.primary, t.colors.primaryText) < 4.5) issues.push({ code: "accessibility", message: "Primary button text contrast is below 4.5:1 with the current tokens." });
  if (contrast(t.colors.text, t.colors.background) < 4.5) issues.push({ code: "accessibility", message: "Body text contrast is below 4.5:1 with the current tokens." });
  if (kind === "landing" && !has(/class="[^"]*\bfooter\b/)) issues.push({ code: "completeness", message: "Landing page has no footer." });
  if (count(/<input\b/g) > 0 && count(/class="field"|<label/g) === 0) issues.push({ code: "accessibility", message: "Inputs have no visible labels." });
  const strengths = [
    has(/\b(grid-3|grid-auto|bento|steps|split)\b/) && "Structured, responsive layout",
    primaries >= 1 && primaries <= 4 && "Clear primary action",
    has(/sample data|replace with a real/i) && "Placeholders are labelled honestly",
  ].filter(Boolean) as string[];
  const score = Math.max(0, 100 - issues.reduce((s, i) => s + (i.code === "honesty" || i.code === "accessibility" ? 15 : 10), 0));
  return { score, issues, strengths };
}

/** Deterministic refinement for the issues the review can fix without a model. */
export function refineScreen(html: string, review: Review, kind: ScreenKindV2, name: string): string {
  let out = html;
  for (const i of review.issues) {
    if (i.code === "honesty" && /figures/i.test(i.message) && !/sample data/i.test(out)) {
      const note = `<p class="placeholder-note">Sample data for layout only</p>`;
      const grid = /(<(div|section)[^>]*class="[^"]*\b(grid-4|grid-3|grid-2|bento)\b)/;
      out = grid.test(out) ? out.replace(grid, `${note}$1`) : out.replace(/(<div class="screen">)/, `$1${note}`);
    }
    if (i.code === "honesty" && /Testimonial/.test(i.message)) out = out.replace(/(class="[^"]*\bquote\b[^"]*"[^>]*>)/, `$1<span class="placeholder-note">Sample testimonial, replace with a real one</span>`);
    if (i.code === "copy") out = out.replace(/(<h1[^>]*>)([\s\S]*?)(<\/h1>)/i, (_m, a, t, c) => `${a}${String(t).replace(/<[^>]+>/g, "").split(/[.,:;—-]/)[0].slice(0, 80)}${c}`);
    if (i.code === "completeness" && kind === "landing") out = out.replace(/<\/div>\s*$/, `<footer class="footer"><div class="container row" style="justify-content: space-between"><span>${name}</span><span>Privacy · Terms · Contact</span></div></footer></div>`);
  }
  return out;
}
