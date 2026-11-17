/** Deterministic MOCK responses for the Agents workspace specialists. */
import { registerMockResponder } from "@aitherly/infra";
import { registerAgentSpecs } from "./prompts";
import { registerSpecialistTasks } from "./specialist-tasks";

export const SPECIALISTS = {
  "agents.analyst": { name: "Analyst", keywords: /number|price|cost|margin|revenue|profit|metric|data|forecast|unit/ },
  "agents.copywriter": { name: "Copywriter", keywords: /copy|headline|email|post|write|tagline|message|announce/ },
  "agents.planner": { name: "Planner", keywords: /plan|task|todo|week|roadmap|launch|schedule|next step|priorit/ },
} as const;
export type SpecialistKey = keyof typeof SPECIALISTS;

interface Venture { name: string; tagline: string; brief: Record<string, string> }
const sentence = (s: string) => s.replace(/[.\s]+$/, "");
const audience = (s: string) => (s || "").split(/,| who | in | that | aged /)[0].trim();
const clause = (s: string) => (s || "").replace(/[.\s]+$/, "").split(/,|;| and /)[0].trim();

export function registerAgentResponders() {
  registerAgentSpecs();
  registerSpecialistTasks();
  registerMockResponder("agents.route", (input: { text: string; enabled: SpecialistKey[]; mention?: string | null }) => {
    const t = input.text.toLowerCase();
    let pick = (input.mention && input.enabled.includes(input.mention as SpecialistKey) ? input.mention : null) as SpecialistKey | null;
    let why = pick ? "You mentioned this agent directly." : "";
    if (!pick) {
      for (const k of input.enabled) if (SPECIALISTS[k].keywords.test(t)) { pick = k; why = `The request is about ${SPECIALISTS[k].name.toLowerCase()} work.`; break; }
    }
    if (!pick) { pick = input.enabled.includes("agents.planner") ? "agents.planner" : input.enabled[0]; why = "No specialist matched clearly, so the planner takes it first."; }
    return { text: `Routing to ${SPECIALISTS[pick].name}. ${why}`, data: { agent: pick, why } };
  });

  registerMockResponder("agents.analyst", (input: { text: string; venture: Venture; numbers?: any }) => {
    const n = input.numbers;
    const lines = n
      ? [`Each ${n.unit} contributes $${n.contribution.toFixed(2)} before fixed costs, a ${Math.round(n.contribution_pct * 100)}% contribution margin.`,
         `At your planned volume the margin after fixed costs is ${Math.round(n.margin_at_plan * 100)}%.`,
         n.breakeven_per_day == null ? "Break-even is not reachable at the current price." : `Break-even is ${Math.ceil(n.breakeven_per_day)} ${n.unit}s a day.`,
         `The lever that moves profit most is ${n.contribution_pct < 0.5 ? "unit cost" : "volume"}: test it first.`]
      : ["There are no saved numbers for this venture yet, so I cannot calculate margins.", "Add price, unit costs and fixed costs on the Numbers tab and ask again."];
    return { text: `About "${sentence(input.text).slice(0, 80)}": ${lines.join(" ")}`, data: { points: lines, handoff: { to: "agents.planner", reason: "Turn the biggest lever into this week's tasks" } } };
  });

  registerMockResponder("agents.copywriter", (input: { text: string; venture: Venture }) => {
    const v = input.venture;
    const who = audience(v.brief.customer || "your customers").toLowerCase();
    const options = [
      `${v.name}: ${sentence(v.tagline || v.brief.solution || "the simpler way")}.`,
      `Less ${clause(v.brief.problem || "busywork").toLowerCase().split(" ").slice(0, 6).join(" ")}, more of what matters to ${who}.`,
      `Built for ${who}. Ready the day you sign up.`,
    ];
    return { text: `Three options for "${sentence(input.text).slice(0, 60)}":\n\n1. ${options[0]}\n2. ${options[1]}\n3. ${options[2]}\n\nI would lead with option ${1 + (input.text.length % 3)}: it names the outcome first.`, data: { options, handoff: { to: "agents.planner", reason: "Schedule where this copy goes live" } } };
  });

  registerMockResponder("agents.planner", (input: { text: string; venture: Venture }) => {
    const v = input.venture;
    const tasks = [
      `Write down the one outcome ${v.name} must prove this month`,
      `Talk to five ${audience(v.brief.customer || "target customers").toLowerCase()} about ${clause(v.brief.problem || "the problem").toLowerCase().slice(0, 60)}`,
      "Publish the waitlist page and share it in two places your customers already visit",
      "Review sign ups and conversations on Friday and decide the next experiment",
    ];
    return { text: `Plan for "${sentence(input.text).slice(0, 70)}":\n${tasks.map((t, i) => `${i + 1}. ${t}`).join("\n")}`, data: { tasks, handoff: { to: "agents.copywriter", reason: "Draft the waitlist announcement" } } };
  });

  // Same structure the live prompt requires: overview, one paragraph per specialist, closing "Next step:" line.
  registerMockResponder("agents.synthesis", (input: { parts: { agent: string; text: string }[] }) => {
    const first = (s: string) => (s.split("\n")[0].match(/^.*?[.!?](\s|$)/)?.[0] ?? s.split("\n")[0]).trim();
    const last = input.parts[input.parts.length - 1];
    const reply = [
      `Combined view from ${input.parts.length} specialist${input.parts.length === 1 ? "" : "s"}: start small, measure, then decide.`,
      ...input.parts.map((p) => `${p.agent}: ${first(p.text)}`),
      `Next step: ${last ? first(last.text).replace(/^\d+\.\s*/, "") : "pick one small test and run it this week."}`,
    ].join("\n\n");
    return { text: reply, data: { reply } };
  });
}
