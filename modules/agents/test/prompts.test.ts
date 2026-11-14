/**
 * Regression tests for agents.synthesis after the 2026-11 model benchmark: every sampled reply
 * (both models, all samples) came back as a single paragraph instead of overview, one paragraph
 * per specialist and a closing line. The prompt now spells out the structure and separator.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { getTaskSpec, type TaskSpec } from "@aitherly/infra";
import { registerAgentResponders } from "../src/mock";

type Responder = (input: any, meta: { seed: number; tier: string; provider: string }) => { text: string; data?: any };
const responder = (task: string) => (globalThis as any).__aitherlyResponders.get(task) as Responder;

const PARTS = [
  { agent: "Analyst", text: "At $19 a month each subscription contributes $15.90 (84%). Break-even is about 2.5 new subscriptions a day." },
  { agent: "Copywriter", text: "1. Know what every bake costs before market day. 2. Stop guessing which bakes lose money." },
  { agent: "Planner", text: "1. Talk to 8 stallholders at Saturday's market. 2. Put up a waitlist page with the $19 price." },
];

/** The required structure: overview, one paragraph per part (in order, named), closing "Next step:" line. */
function structureProblems(reply: string, parts: { agent: string }[]): string[] {
  const paras = reply.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const problems: string[] = [];
  if (paras.length !== parts.length + 2) problems.push(`expected ${parts.length + 2} paragraphs, got ${paras.length}`);
  parts.forEach((p, i) => { if (!paras[i + 1]?.startsWith(`${p.agent}:`)) problems.push(`paragraph ${i + 2} should start with "${p.agent}:"`); });
  const last = paras[paras.length - 1] ?? "";
  if (!/^Next step:/.test(last) || last.includes("\n")) problems.push("last paragraph should be one line starting with \"Next step:\"");
  return problems;
}

let spec: TaskSpec;
beforeAll(() => { registerAgentResponders(); spec = getTaskSpec("agents.synthesis")!; });

describe("agents.synthesis", () => {
  it("prompt spells out the overview, per-specialist paragraphs, closing line and the paragraph separator", () => {
    expect(spec.system).toContain("Overview: one paragraph");
    expect(spec.system).toContain("one separate paragraph per part, in the order given, each starting with that specialist's name and a colon");
    expect(spec.system).toContain('starting with "Next step:"');
    expect(spec.system).toContain('"\\n\\n" inside the JSON string');
    expect(spec.system).toContain("do not add facts, numbers, recommendations or commitments that are not in the parts");
  });

  it("the structure check rejects the single-paragraph replies seen in the benchmark and accepts the required shape", () => {
    // A Phase 2 reply (one paragraph).
    const seen = "Validate the $19 subscription with real stallholders before building more, starting with the cheapest test: talk to them and collect waitlist signups. The Analyst notes each subscription contributes $15.90. The Copywriter would lead with the outcome. The Planner wants 8 conversations first.";
    expect(structureProblems(seen, PARTS)).not.toEqual([]);
    const good = "Test demand before building: talk to bakers and price at $19.\n\nAnalyst: Each subscription contributes $15.90 (84%); break-even is about 2.5 a day.\n\nCopywriter: Lead with \"Know what every bake costs before market day\".\n\nPlanner: Talk to 8 stallholders on Saturday and put up a $19 waitlist page.\n\nNext step: talk to 8 stallholders at Saturday's market.";
    expect(structureProblems(good, PARTS)).toEqual([]);
  });

  it("keeps the output schema ({ reply }) and returns the reply unchanged as text", () => {
    expect(spec.schema.safeParse({ reply: "x" }).success).toBe(true);
    expect(spec.schema.safeParse({}).success).toBe(false);
    expect(spec.text({ reply: "a\n\nb" }, { parts: PARTS })).toBe("a\n\nb");
  });

  it("mock reply follows the same structure and fills data.reply", () => {
    const r = responder("agents.synthesis")({ parts: PARTS }, { seed: 1, tier: "fast", provider: "mock" });
    expect(structureProblems(r.text, PARTS)).toEqual([]);
    expect(r.data.reply).toBe(r.text);
    expect(spec.schema.safeParse(r.data).success).toBe(true);
    expect(r.text).toMatch(/^Combined view from 3 specialists/); // orchestration test relies on this opening
  });
});
