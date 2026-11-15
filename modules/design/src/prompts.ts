/**
 * Real-model task specs for Design (used when AITHERLY_PROVIDER_MODE=live). Screen HTML still
 * passes through render.sanitize before it is stored or shown, exactly like mock output.
 */
import { registerTaskSpec, aiz as z } from "@aitherly/infra";
import { ICONS } from "@aitherly/infra/render";
import { SCREEN_KINDS, planScreens, type ScreenKind } from "./mock";

const CLASSES = "screen nav nav-links brand app-bar tab-bar hero section section-alt section-tight container split stack stack-lg row grid-2 grid-3 grid-4 card card-flat media media-wide eyebrow h1 h2 h3 lead body small muted btn btn-primary btn-secondary btn-ghost icon icon-sm list pill badge price avatar field input stat stat-label stat-value table footer";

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
    task: "design.screen",
    system: `You draw one product screen as an HTML fragment for Aitherly's design canvas. Output a single root <div class="screen">…</div>.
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
