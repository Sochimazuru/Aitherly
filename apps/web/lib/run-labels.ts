/**
 * Customer-facing names for what an agent run is doing. Internal identifiers (tool keys, task ids,
 * file paths, prompts) never reach the screen: tool steps map to plain activities, model and compute
 * steps use the human labels the agents give them, and anything that still looks like an internal
 * identifier falls back to a neutral label. Pure and shared, so it is unit-tested.
 */
const TOOLS: Record<string, [active: string, done: string]> = {
  "agents.create_tasks": ["Adding tasks to your team board", "Tasks added to your team board"],
  "agents.suggest_handoff": ["Suggesting the next specialist", "Next specialist suggested"],
  "design.publish_share": ["Publishing the design preview", "Design preview published"],
  "design.save_screen": ["Saving the screen", "Screen saved"],
  "design.save_version": ["Saving the new version", "New version saved"],
  "founder.deal_personas": ["Preparing simulated buyers", "Simulated buyers prepared"],
  "founder.save_analysis": ["Saving the analysis", "Analysis saved"],
  "founder.save_board_review": ["Saving the board review", "Board review saved"],
  "founder.save_competitors": ["Saving the competitor map", "Competitor map saved"],
  "founder.save_panel_answer": ["Recording a simulated answer", "Simulated answer recorded"],
  "founder.save_plan": ["Saving the business plan", "Business plan saved"],
  "founder.save_pricing_study": ["Saving the price study", "Price study saved"],
  "growth.publish_page": ["Publishing the landing page", "Landing page published"],
  "growth.save_drafts": ["Saving your drafts", "Drafts saved"],
};
/** Looks like code rather than words: dotted ids, paths, snake_case, colons. */
const INTERNAL = /[./\\:]|[a-z]_[a-z]|\.(ts|js|md|json)\b/i;

export type StepKind = "model" | "tool" | "compute" | string;

/** Label for a step that has finished. */
export function stepDoneLabel(name: string, kind?: StepKind): string {
  if (name.startsWith("tool:")) return TOOLS[name.slice(5)]?.[1] ?? "Results saved";
  const label = name.startsWith("model:") ? "" : name;
  if (!label || INTERNAL.test(label)) return kind === "model" ? "AI step completed" : "Step completed";
  return label;
}

/** Label for the step in progress. Model steps say honestly that the AI is drafting. */
export function stepActiveLabel(name: string, kind?: StepKind): string {
  if (name.startsWith("tool:")) return `${TOOLS[name.slice(5)]?.[0] ?? "Saving your results"}…`;
  const label = name.startsWith("model:") || INTERNAL.test(name) ? "" : name;
  if (kind === "model") return label ? `${label}: drafting with AI…` : "Drafting with AI…";
  return label ? `${label}…` : "Working…";
}

/** Log lines without technical detail (seeds, ids). */
export function friendlyLog(text: string): string | null {
  const t = text.replace(/\s*\(seed \d+\)/gi, "").trim();
  if (!t || INTERNAL.test(t.replace(/[.!?…]+$/, "").replace(/\b\d+\.\d+\b/g, ""))) return null;
  return t;
}

export type Phase = "preparing" | "working" | "done" | "failed" | "waiting";
/** Lifecycle stages that can be observed for real (no invented intermediate stages). */
export const PHASES: { id: "preparing" | "working" | "done"; label: string }[] = [
  { id: "preparing", label: "Preparing" }, { id: "working", label: "Working" }, { id: "done", label: "Done" },
];

/** The run's lifecycle phase from its real status and step events. */
export function runPhase(status: string | null, startedSteps: number): Phase {
  if (!status || status === "queued") return "preparing";
  if (status === "succeeded") return "done";
  if (status === "failed" || status === "cancelled") return "failed";
  if (status === "waiting_approval" || status === "waiting_input") return "waiting";
  return startedSteps === 0 ? "preparing" : "working";
}
