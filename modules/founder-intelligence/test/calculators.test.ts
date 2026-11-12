import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyse, sensitivity, toJson } from "../src/calculators/unit-economics";
import { analyse as vw, type Row } from "../src/calculators/van-westendorp";
import { deal, quota, FIRST_NAMES, tally } from "../src/calculators/panel";
import { verdict } from "../src/calculators/verdict";

const fx = (f: string) => JSON.parse(readFileSync(join(__dirname, "fixtures", f), "utf8"));
const golden = fx("golden-values.json");
const spec = fx("numbers.example.json");
const customer = fx("customer.example.json");

describe("unit economics (golden values from the Founder-AI source)", () => {
  it("reproduces analyse(example.json) exactly", () => {
    const a = analyse(spec);
    const g = golden["unit_economics.example"];
    for (const k of Object.keys(g)) expect((a as any)[k], k).toEqual(g[k]);
  });
  it("reproduces sensitivity(example.json) exactly, every month row", () => {
    const rows = sensitivity(spec).map(([name, a]) => [name, toJson(a)]);
    const g = golden["unit_economics.sensitivity"];
    expect(rows.length).toBe(g.length);
    for (let i = 0; i < g.length; i++) {
      expect(rows[i][0]).toBe(g[i][0]);
      const ours = rows[i][1] as any, theirs = g[i][1];
      for (const k of Object.keys(theirs)) {
        if (k.endsWith("_items")) continue;
        expect(ours[k], `${g[i][0]}.${k}`).toEqual(theirs[k]);
      }
    }
  });
  it("flags a loss-making unit and never pays back", () => {
    const a = analyse({ unit: "box", price: 5, variable: [{ cost: 6 }], fixed_monthly: [{ cost: 100 }], startup: [{ cost: 50 }], plan_per_day: 10 });
    expect(a.breakeven_per_day).toBe(Infinity);
    expect(a.flags.join(" ")).toMatch(/loses money/);
    expect(a.payback_month).toBeNull();
  });
  it("rejects missing price and bad ramps", () => {
    expect(() => analyse({ unit: "x", plan_per_day: 1 })).toThrow(/price/);
    expect(() => analyse({ price: 2, ramp_per_day: [1, 2] })).toThrow(/12 numbers/);
  });
});

describe("Van Westendorp (golden values)", () => {
  it("reproduces the 40-row fixture's four price points", () => {
    const rows: Row[] = [];
    const n = 40;
    for (let i = 0; i < n; i++) { const k = i / (n - 1); rows.push([2.5 + k, 4.0 + k, 6.0 + 1.5 * k, 7.5 + 2 * k]); }
    const res = vw(rows);
    const g = golden["van_westendorp.test_rows40"];
    for (const k of ["PMC", "PME", "OPP", "IPP"] as const) expect(res.points[k]).toBeCloseTo(g[k], 9);
  });
  it("needs five answers", () => { expect(() => vw([[1, 2, 3, 4]])).toThrow(/at least 5/); });
});

describe("buyer panel dealing (property tests: PRNG differs from CPython by design)", () => {
  it("allocates exact quotas by share (largest remainder)", () => {
    expect(quota(customer.segments, 100)).toEqual([45, 40, 15]);
    expect(quota(customer.behaviours, 100).reduce((a: number, b: number) => a + b, 0)).toBe(100);
    for (const n of [1, 7, 20, 33, 50, 100]) expect(quota(customer.behaviours, n).reduce((a: number, b: number) => a + b, 0)).toBe(n);
  });
  for (const seed of [1, 7, 42, 2026]) {
    it(`seed ${seed}: quotas hold, names unique, values in range, deterministic`, () => {
      const cards = deal(customer, 100, seed);
      expect(cards).toHaveLength(100);
      const count = (k: "segment" | "behaviour", v: string) => cards.filter((c) => c[k] === v).length;
      const segQ = quota(customer.segments, 100);
      customer.segments.forEach((s: any, i: number) => expect(count("segment", s.name)).toBe(segQ[i]));
      const behQ = quota(customer.behaviours, 100);
      customer.behaviours.forEach((b: any, i: number) => expect(count("behaviour", b.name)).toBe(behQ[i]));
      expect(new Set(cards.map((c) => c.name)).size).toBe(100);
      expect(new Set(cards.map((c) => c.id)).size).toBe(100);
      for (const c of cards) {
        const seg = customer.segments.find((s: any) => s.name === c.segment);
        expect(c.age).toBeGreaterThanOrEqual(customer.age[0]);
        expect(c.age).toBeLessThanOrEqual(customer.age[1]);
        expect(c.income % 1000).toBe(0);
        expect(c.income).toBeGreaterThanOrEqual(Math.floor(seg.income[0] / 1000) * 1000);
        expect(c.income).toBeLessThanOrEqual(Math.ceil(seg.income[1] / 1000) * 1000);
        expect(customer.objections).toContain(c.objection);
        expect(customer.habits).toContain(c.habit);
      }
      expect(deal(customer, 100, seed)).toEqual(cards);
    });
  }
  it("different seeds deal different panels", () => {
    expect(deal(customer, 50, 1)).not.toEqual(deal(customer, 50, 2));
  });
  it("extends names beyond the pool without duplicates", () => {
    const cards = deal(customer, FIRST_NAMES.length + 30, 3);
    expect(new Set(cards.map((c) => c.name)).size).toBe(cards.length);
  });
  it("tally always carries the upper-bound caveat", () => {
    const t = tally([{ buys: true, reason_code: "need", purchases_first_month: 3, segment: "a", income: 1, behaviour: "x" }, { buys: false, reason_code: "price", purchases_first_month: 0, segment: "a", income: 1, behaviour: "x" }]);
    expect(t.buy_rate).toBe(0.5);
    expect(t.caveat).toMatch(/upper bound/);
  });
});

describe("verdict (computed, never written)", () => {
  it("is Incomplete without numbers", () => { expect(verdict(null, null).verdict).toBe("Incomplete"); });
  it("is Profitable for the example with a strong panel", () => {
    expect(verdict(analyse(spec), { buys: 40, answered: 100, buy_rate: 0.4 }).verdict).toBe("Profitable");
  });
  it("is Not yet when the panel is under the bar", () => {
    const v = verdict(analyse(spec), { buys: 10, answered: 100, buy_rate: 0.1 });
    expect(v.verdict).toBe("Not yet");
    expect(v.checks.find((c) => !c.ok)?.text).toMatch(/10 of 100/);
  });
});
