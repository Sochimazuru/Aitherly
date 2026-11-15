/** Real-model task specs for the Agents workspace (used when AITHERLY_PROVIDER_MODE=live). */
import { registerTaskSpec, dataMessage, aiz as z } from "@aitherly/infra";
import { SPECIALISTS, type SpecialistKey } from "./mock";

const ROLE = `You are one specialist in Aitherly's agent team, working for a founder on their own venture. The data holds the founder's request ("text") and their venture brief.`;
/** A handoff always goes to a different specialist. */
const otherThan = (self: SpecialistKey, h: { to: SpecialistKey; reason: string }, fallback: SpecialistKey) => (h.to === self ? { ...h, to: fallback } : h);
const quote = (s: string, n: number) => (s || "").replace(/[.\s]+$/, "").slice(0, n);

export function registerAgentSpecs() {
  // Read inside the function: mock.ts imports this module, so its constants are not ready at load time.
  const KEYS = Object.keys(SPECIALISTS) as SpecialistKey[];
  const handoff = z.object({ to: z.enum(KEYS as [SpecialistKey, ...SpecialistKey[]]), reason: z.string() });
  registerTaskSpec({
    task: "agents.route",
    system: `You route a founder's message to the one specialist best suited to answer it. Specialists: agents.analyst (numbers, pricing, costs, margins, forecasts), agents.copywriter (headlines, emails, posts, any wording), agents.planner (plans, tasks, priorities, schedules, next steps). Choose only from the "enabled" list. If "mention" names an enabled specialist, choose it. Give a one-sentence reason addressed to the founder.`,
    schema: z.object({ agent: z.enum(KEYS as [SpecialistKey, ...SpecialistKey[]]), why: z.string() }),
    postprocess: (d, input: { enabled: SpecialistKey[]; mention?: string | null }) => {
      if (input.mention && input.enabled.includes(input.mention as SpecialistKey)) return { agent: input.mention as SpecialistKey, why: "You mentioned this agent directly." };
      if (input.enabled.includes(d.agent)) return d;
      return { agent: input.enabled.includes("agents.planner") ? "agents.planner" : input.enabled[0], why: "No enabled specialist matched clearly, so the planner takes it first." };
    },
    text: (d) => `Routing to ${SPECIALISTS[d.agent].name}. ${d.why}`,
    maxTokens: 1000, effort: "low",
  });

  registerTaskSpec({
    task: "agents.analyst",
    system: `${ROLE} You are the Analyst. Answer the request using only the saved numbers in "numbers" (unit economics computed by Aitherly: contribution per unit, contribution_pct, margin_at_plan, breakeven_per_day and so on). Give 3 to 5 short points, each one sentence, with the figures. Name the single lever that would move profit most and how to test it. If "numbers" is null, say plainly that there are no saved numbers yet and that the founder should add price, unit costs and fixed costs on the Numbers tab. Suggest a handoff to another specialist who should act next, with a short reason.`,
    schema: z.object({ points: z.array(z.string()), handoff }),
    postprocess: (d) => ({ ...d, points: d.points.slice(0, 6), handoff: otherThan("agents.analyst", d.handoff, "agents.planner") }),
    text: (d, input) => `About "${quote(input.text, 80)}": ${d.points.join(" ")}`,
    maxTokens: 3000,
  });

  registerTaskSpec({
    task: "agents.copywriter",
    system: `${ROLE} You are the Copywriter. Write exactly three distinct options for what the founder asked, in the venture's voice, aimed at the customer described in the brief. Keep each option short enough to use as is. Do not claim results, customers, reviews or numbers that are not in the brief. Pick the option you would lead with (1, 2 or 3) and say why in one sentence. Suggest a handoff to another specialist who should act next, with a short reason.`,
    schema: z.object({ options: z.array(z.string()), recommended: z.number().int(), why: z.string(), handoff }),
    postprocess: (d) => ({ ...d, options: d.options.slice(0, 3), recommended: Math.min(3, Math.max(1, Math.round(d.recommended) || 1)), handoff: otherThan("agents.copywriter", d.handoff, "agents.planner") }),
    text: (d, input) => `Three options for "${quote(input.text, 60)}":\n\n${d.options.map((o, i) => `${i + 1}. ${o}`).join("\n")}\n\nI would lead with option ${d.recommended}: ${d.why.replace(/^./, (c) => c.toLowerCase())}`,
    maxTokens: 3000,
  });

  registerTaskSpec({
    task: "agents.planner",
    system: `${ROLE} You are the Planner. Turn the request into 3 to 6 concrete tasks the founder can do this week, in order. Each task starts with a verb, names who or what it involves, and fits on one line. Prefer cheap tests that produce evidence (customer conversations, a waitlist page, a priced offer) over building. Suggest a handoff to another specialist who should act next, with a short reason.`,
    schema: z.object({ tasks: z.array(z.string()), handoff }),
    postprocess: (d) => ({ ...d, tasks: d.tasks.slice(0, 8), handoff: otherThan("agents.planner", d.handoff, "agents.copywriter") }),
    text: (d, input) => `Plan for "${quote(input.text, 70)}":\n${d.tasks.map((t, i) => `${i + 1}. ${t}`).join("\n")}`,
    maxTokens: 3000,
  });

  registerTaskSpec({
    task: "agents.synthesis",
    // Benchmark finding (2026-11): every sampled reply came back as one paragraph, so the structure
    // and the paragraph separator are spelled out. Output shape is unchanged ({ reply }).
    system: `You combine answers from several Aitherly specialists ("parts", each with an agent name and text) into one reply for the founder. The reply must have exactly this structure, with every paragraph separated from the next by a blank line (the two characters "\\n\\n" inside the JSON string):
1. Overview: one paragraph of one or two sentences giving the overall recommendation.
2. Specialists: one separate paragraph per part, in the order given, each starting with that specialist's name and a colon (for example "Analyst: ...") and giving their key point in one to three sentences.
3. Closing: one final line, on its own, starting with "Next step:" and naming the single next action, taken from the parts.
So a reply combining three parts has five paragraphs. Use only what the parts say: do not add facts, numbers, recommendations or commitments that are not in the parts.`,
    user: (input) => dataMessage(input),
    schema: z.object({ reply: z.string() }),
    text: (d) => d.reply,
    maxTokens: 3000,
  });
}
