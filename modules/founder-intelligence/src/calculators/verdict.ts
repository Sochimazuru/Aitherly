/**
 * Business-plan verdict, adapted from founder-plan/compile.py (`verdict`), Founder-AI
 * repository, MIT licence, Copyright (c) 2026 Jake Schincariol. Computed, never written by hand.
 */
import type { Analysis } from "./unit-economics";

export type Verdict = "Profitable" | "Not yet" | "Incomplete";
export interface Check { ok: boolean; text: string }

const whole = (v: number) => Math.round(v).toLocaleString("en-US");

export function verdict(numbers: Analysis | null, panel: { buys: number; answered: number; buy_rate: number } | null, minBuyRate = 0.25): { verdict: Verdict; checks: Check[] } {
  const checks: Check[] = [];
  if (numbers) {
    const u = numbers.unit, c = numbers.contribution;
    checks.push({ ok: c > 0, text: c > 0 ? `Each ${u} earns $${c.toFixed(2)} before fixed costs (${Math.round(numbers.contribution_pct * 100)}% contribution).` : `Each ${u} LOSES $${(-c).toFixed(2)} before fixed costs.` });
    const y = numbers.year1_profit;
    checks.push({ ok: y > 0, text: y > 0 ? `Year 1 operating profit: $${whole(y)}.` : `Year 1 operating LOSS: $${whole(-y)}.` });
    const be = numbers.breakeven_per_day, cap = numbers.capacity_per_day;
    if (cap !== null && cap !== undefined) {
      const fits = Number.isFinite(be) && be <= Number(cap);
      checks.push({ ok: fits, text: `Break-even is ${Number.isFinite(be) ? whole(Math.ceil(be)) : "never reached"} ${u}s a day against a capacity of ${cap}.` });
    }
  }
  if (panel) {
    checks.push({ ok: panel.buy_rate >= minBuyRate, text: `${panel.buys} of ${panel.answered} simulated buyers buy (${Math.round(panel.buy_rate * 100)}%, the bar is ${Math.round(minBuyRate * 100)}%).` });
  }
  const v: Verdict = numbers === null ? "Incomplete" : checks.every((c) => c.ok) ? "Profitable" : "Not yet";
  return { verdict: v, checks };
}
