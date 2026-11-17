/**
 * Real-model task specs for Design (used when AITHERLY_PROVIDER_MODE=live). Screen HTML still
 * passes through render.sanitize before it is stored or shown, exactly like mock output.
 */
import { registerTaskSpec, aiz as z } from "@aitherly/infra";
import { ICONS } from "@aitherly/infra/render";
import { SCREEN_KINDS, planScreens, type ScreenKind } from "./mock";
import { discover, reviewScreen, uxArchitecture, type Archetype, type DesignBrief, type ScreenKindV2 } from "./archetypes";

const ARCHETYPES = ["saas", "marketplace", "food", "health", "education", "finance", "commerce", "services", "community", "consumer"] as const;

const CLASSES = "screen nav nav-links brand app-bar tab-bar hero hero-center section section-alt section-tight section-ink section-accent container split stack stack-lg row grid-2 grid-3 grid-4 grid-auto bento span-2 span-3 span-4 span-6 card card-flat card-raised card-feature window window-bar app-shell sidebar sidebar-link active main toolbar kpi kpi-value trend-up trend-down chart bar bar-muted progress progress-fill steps step step-num tier tier-featured check quote placeholder-note logo-strip faq-item cta-band chip listing meta menu-item timeline alert form-grid empty table-wrap status status-ok status-wait status-off media media-wide eyebrow display kicker h1 h2 h3 lead body small muted btn btn-primary btn-secondary btn-ghost icon icon-sm list pill badge price avatar field input stat stat-label stat-value table footer";

export function registerDesignSpecs() {
  // Read inside the function: mock.ts imports this module, so its constants are not ready at load time.
  const KINDS = Object.keys(SCREEN_KINDS) as ScreenKind[];
  const WEB = KINDS.filter((k) => !k.startsWith("mobile-"));
  const MOBILE = KINDS.filter((k) => k.startsWith("mobile-"));
  registerTaskSpec({
    task: "design.plan_screens",
    system: `You plan the screens for a founder's product design. Web screen kinds: ${WEB.join(", ")}. Mobile screen kinds: ${MOBILE.join(", ")}. Choose kinds for the given "platform" only, most important first, no repeats, exactly "count" of them when possible, guided by the founder's "prompt". Add one sentence of visual direction.`,
    schema: z.object({ kinds: z.array(z.enum(KINDS as [ScreenKind, ...ScreenKind[]])), direction: z.string() }),
    postprocess: (d, input: { prompt: string; platform: "web" | "mobile"; count?: number }) => {
      const allowed = input.platform === "mobile" ? MOBILE : WEB;
      const n = input.count ?? 3;
      const kinds = [...new Set(d.kinds.filter((k) => allowed.includes(k)))].slice(0, n);
      return { kinds: kinds.length ? kinds : planScreens(input.prompt, input.platform, n), direction: d.direction };
    },
    text: (d) => `Planned ${d.kinds.length} screens: ${d.kinds.map((k) => SCREEN_KINDS[k]).join(", ")}. Visual direction: ${d.direction}`,
    maxTokens: 1500, effort: "low",
  });

  registerTaskSpec({
    task: "design.discovery",
    system: `You are Aitherly's Product Discovery Architect working with its UX Research Specialist. From the venture brief ("brief": name, tagline, problem, customer, solution, market, business model, competitors, price, and the design space's own brief "spaceBrief", which takes priority for this design) and the founder's request ("prompt"), decide: archetype (one of ${ARCHETYPES.join(", ")}), industry, the audience in a few words, a visual personality (tone; density airy, balanced or dense; hero style split, center or ink), the main conversion goal, the primary and secondary action labels, 4 navigation items, and the key interactions the product needs. Do not apply a generic SaaS look to products that are not software.`,
    schema: z.object({ archetype: z.enum(ARCHETYPES), industry: z.string(), audience: z.string(), personality: z.object({ tone: z.string(), density: z.enum(["airy", "balanced", "dense"]), hero: z.enum(["split", "center", "ink"]) }), conversionGoal: z.string(), primaryAction: z.string(), secondaryAction: z.string(), nav: z.array(z.string()), interactions: z.array(z.string()) }),
    postprocess: (d, input: { brief: DesignBrief; prompt: string }) => {
      const fallback = discover(input.brief, input.prompt);
      return { ...fallback, ...d, archetype: (ARCHETYPES as readonly string[]).includes(d.archetype) ? (d.archetype as Archetype) : fallback.archetype, nav: (d.nav.length ? d.nav : fallback.nav).slice(0, 5), primaryAction: d.primaryAction.slice(0, 32) || fallback.primaryAction, secondaryAction: d.secondaryAction.slice(0, 32) || fallback.secondaryAction };
    },
    text: (d) => `${d.industry} product for ${d.audience}: ${d.personality.tone}; main goal is to ${d.conversionGoal}.`,
    maxTokens: 1500, effort: "low",
  });

  registerTaskSpec({
    task: "design.ux_architecture",
    system: `You are Aitherly's UX Architecture Specialist. For each screen kind in "kinds", using the product understanding in "discovery", give: its purpose, the ordered sections (navigation, hero, proof placeholders, pricing, FAQ, forms, tables, empty states as relevant), the primary and secondary actions, and one sentence on responsive behaviour. One primary action per screen. Do not plan sections that would need real testimonials, logos or statistics the founder has not provided; plan clearly labelled placeholders instead.`,
    schema: z.object({ screens: z.array(z.object({ kind: z.string(), purpose: z.string(), sections: z.array(z.string()), primaryAction: z.string(), secondaryAction: z.string(), responsive: z.string() })) }),
    postprocess: (d, input: { discovery: any; kinds: ScreenKindV2[] }) => {
      const base = uxArchitecture(input.discovery, input.kinds);
      return { screens: base.map((b) => { const m = d.screens.find((x) => x.kind === b.kind); return m ? { ...b, ...m, kind: b.kind, sections: m.sections.slice(0, 10) } : b; }) };
    },
    text: (d) => `Planned ${d.screens.length} screens.`,
    maxTokens: 3000, effort: "low",
  });

  registerTaskSpec({
    task: "design.review",
    system: `You are Aitherly's Visual Quality Reviewer, Accessibility Specialist and Brand Consistency Reviewer in one pass. Review one generated screen ("html") against its plan ("plan") and the design tokens ("tokens"). Score 0–100 and list concrete issues with a code (hierarchy, navigation, action, copy, honesty, accessibility, completeness, layout, consistency) and a one-sentence fix. Check: visual hierarchy and one clear primary action; alignment and spacing; responsive structure; labelled form fields; colour contrast; that placeholders (people, reviews, figures) are visibly labelled as samples; consistency with the tokens; and missing states. Name up to three strengths.`,
    schema: z.object({ score: z.number(), issues: z.array(z.object({ code: z.string(), message: z.string() })), strengths: z.array(z.string()) }),
    // The deterministic checks always run as well; the lower score and the union of issues win.
    postprocess: (d, input: { kind: ScreenKindV2; html: string; tokens: any; platform: "web" | "mobile" }) => {
      const h = reviewScreen(input.html, input.kind, input.tokens, input.platform);
      const issues = [...h.issues, ...d.issues.filter((x) => !h.issues.some((y) => y.code === x.code))].slice(0, 8);
      return { score: Math.round(Math.min(Math.max(0, Math.min(100, d.score)), h.score)), issues, strengths: (d.strengths.length ? d.strengths : h.strengths).slice(0, 3) };
    },
    text: (d) => `Scored ${d.score}/100${d.issues.length ? `; ${d.issues.length} issues to fix` : ""}.`,
    maxTokens: 2500,
  });

  registerTaskSpec({
    task: "design.refine",
    system: `You are Aitherly's Design Refinement Specialist. Fix the listed review "issues" in the screen "html" and return the complete improved screen with the same rules as drawing: a single root <div class="screen">, only the allowed classes and icons, no scripts, external URLs or images, placeholders visibly labelled. Change only what the issues require; keep the structure, copy and design system otherwise. Give the expected score after your fixes.`,
    schema: z.object({ html: z.string(), score: z.number() }),
    postprocess: (d) => ({ html: d.html.trim(), score: Math.max(0, Math.min(100, Math.round(d.score))) }),
    text: (d) => `Refined the screen (expected ${d.score}/100).`,
    maxTokens: 12000,
  });

  registerTaskSpec({
    task: "design.screen",
    system: `You are Aitherly's Interface Design Specialist with its Frontend Implementation and Responsive Design Specialists. You draw one product screen as an HTML fragment for Aitherly's design canvas, following the product understanding ("discovery"), this screen's UX plan ("plan": purpose, ordered sections, primary and secondary actions) and the visual direction ("visual": hero style, density, tone; the design tokens are applied by the stylesheet, so never hard-code colours or fonts). Make it look like a professionally designed product for this industry, not a generic template: strong typography (display/h1 for the main promise), deliberate whitespace, consistent alignment, a distinctive hero suited to the archetype, realistic product UI (dashboards with kpi cards, charts made of .bar elements with percentage heights, tables in .table-wrap), and responsive structure (grid-3, grid-auto, bento, steps, split, app-shell). Output a single root <div class="screen">…</div>.
Allowed: semantic HTML elements (nav, section, header, footer, div, span, h1-h3, p, a, ul, li, strong, label, input, table, thead, tbody, tr, th, td), class attributes using only these classes: ${CLASSES}; icons as <i data-icon="NAME"></i> with NAME from: ${Object.keys(ICONS).join(", ")}; small inline styles for alignment only. No scripts, event handlers, external URLs, images, fonts or iframes; links use href="#".
Content: use the venture's own name, audience, problem, solution and price ("ctx"). One clear primary action per screen. Placeholder people or data must look like placeholders (for example a testimonial labelled "Sample testimonial, replace with a real one", a table pill "Sample data"). Never invent real customer names, logos, awards, ratings or statistics presented as real. If there is no price, write {{price}}.`,
    schema: z.object({ html: z.string() }),
    postprocess: (d) => ({ html: d.html.trim() }),
    text: (_d, input: { kind: ScreenKind }) => `Drew the ${SCREEN_KINDS[input.kind].toLowerCase()} screen with one primary action and real copy from your brief.`,
    maxTokens: 12000,
  });

  registerTaskSpec({
    task: "design.edit",
    system: `You rewrite the text of one element on a design screen ("text", whose HTML tag is "tag") following the founder's "instruction". Return only the new text: plain text, no HTML, no quotes around it, at most 300 characters, and roughly the same length unless the instruction asks otherwise. Headings stay short.`,
    schema: z.object({ value: z.string() }),
    postprocess: (d) => ({ value: d.value.replace(/<[^>]*>/g, "").trim().slice(0, 300) }),
    text: (_d, input: { tag: string; instruction: string }) => `Rewrote the ${input.tag} following "${input.instruction}".`,
    maxTokens: 1000, effort: "low",
  });
}
