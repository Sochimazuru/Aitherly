/**
 * Agent progress shown to customers: real start/done step events from the engine, and a label layer
 * that never exposes internal tool keys, task ids, file paths, prompts or seeds.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { startRun } from "@aitherly/infra";
import { friendlyLog, runPhase, stepActiveLabel, stepDoneLabel } from "../../apps/web/lib/run-labels";
import { boot, drain, newTenant, owner, as, type Tenant } from "./helpers";

const INTERNAL = /[a-z]+\.[a-z_]+|tool:|model:|\/|\\|seed \d|_[a-z]/;

describe("customer-facing step labels", () => {
  it("maps tool steps to plain activities and never shows the tool key", () => {
    expect(stepDoneLabel("tool:founder.save_competitors", "tool")).toBe("Competitor map saved");
    expect(stepActiveLabel("tool:founder.save_competitors", "tool")).toBe("Saving the competitor map…");
    for (const n of ["tool:founder.save_analysis", "tool:growth.publish_page", "tool:some.future_tool"]) {
      expect(stepDoneLabel(n, "tool"), n).not.toMatch(INTERNAL);
      expect(stepActiveLabel(n, "tool"), n).not.toMatch(INTERNAL);
    }
  });
  it("uses the agents' human labels for model and compute steps, honestly marking AI drafting", () => {
    expect(stepDoneLabel("Market analysis", "model")).toBe("Market analysis");
    expect(stepActiveLabel("Market analysis", "model")).toBe("Market analysis: drafting with AI…");
    expect(stepActiveLabel("Opportunity score", "compute")).toBe("Opportunity score…");
  });
  it("falls back to neutral labels for anything that looks like an internal identifier", () => {
    for (const n of ["model:founder.market_analysis", "skills/validate_market.md", "load_customer_segments", "C:\\\\internal\\\\x.ts"]) {
      expect(stepDoneLabel(n, "model"), n).not.toMatch(INTERNAL);
      expect(stepActiveLabel(n, "compute"), n).not.toMatch(INTERNAL);
    }
  });
  it("strips technical detail from log lines", () => {
    expect(friendlyLog("Dealt 20 persona cards (seed 51234)")).toBe("Dealt 20 persona cards");
    expect(friendlyLog("Reading the brief for Kiln")).toBe("Reading the brief for Kiln");
    expect(friendlyLog("loaded modules/founder/skills.ts")).toBeNull();
  });
  it("derives the lifecycle phase from the real run status", () => {
    expect(runPhase(null, 0)).toBe("preparing");
    expect(runPhase("queued", 0)).toBe("preparing");
    expect(runPhase("running", 0)).toBe("preparing");
    expect(runPhase("running", 2)).toBe("working");
    expect(runPhase("waiting_approval", 1)).toBe("waiting");
    expect(runPhase("succeeded", 3)).toBe("done");
    expect(runPhase("failed", 1)).toBe("failed");
  });
});

describe("engine step events", () => {
  let T: Tenant;
  beforeAll(async () => { await boot(); T = await newTenant("studio"); });
  it("emits a start and a done event for every step of a real run", async () => {
    const { runId } = await as(T, "app_runtime", (tx) => startRun(tx, { agentKey: "growth.outreach_writer", input: { audience: "Local makers", channel: "email", count: 2 }, projectId: T.projectId, startedBy: T.userId, via: "module", idempotencyKey: randomUUID() }));
    await drain();
    const ev = await owner(async (c) => (await c.query("SELECT data FROM runtime.run_event WHERE run_id = $1 AND type = 'step' ORDER BY id", [runId])).rows.map((r) => r.data));
    const seqs = [...new Set(ev.map((d) => d.seq))];
    expect(seqs.length).toBeGreaterThan(0);
    for (const seq of seqs) {
      const phases = ev.filter((d) => d.seq === seq).map((d) => d.phase);
      expect(phases, `step ${seq}`).toEqual(["start", "done"]);
    }
    // Every label the customer would see for these steps is free of internal identifiers.
    for (const d of ev) expect(d.phase === "start" ? stepActiveLabel(d.name, d.kind) : stepDoneLabel(d.name, d.kind)).not.toMatch(INTERNAL);
  });
});
