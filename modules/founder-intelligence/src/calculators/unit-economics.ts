/**
 * Unit economics: a TypeScript port of founder-cfo/unit_economics.py (`analyse` and
 * `sensitivity`) from the Founder-AI repository, MIT licence, Copyright (c) 2026 Jake
 * Schincariol. See THIRD_PARTY_NOTICES.md. Arithmetic order matches the source so the
 * golden values from the source tests reproduce exactly (IEEE-754 doubles in both).
 */
export class NumbersError extends Error {}

export interface CostItem { label?: string; cost: number | string }
export interface NumbersInput {
  business?: string; unit?: string; price?: number;
  variable?: CostItem[]; fixed_monthly?: CostItem[]; startup?: CostItem[];
  days_per_month?: number; capacity_per_day?: number | null; plan_per_day?: number; ramp_per_day?: number[];
}
export interface MonthRow { month: number; per_day: number; units: number; revenue: number; variable: number; fixed: number; profit: number; cumulative: number }
export interface Analysis {
  business: string; unit: string; price: number; variable_per_unit: number; contribution: number; contribution_pct: number;
  fixed_monthly: number; startup: number; plan_per_day: number; margin_at_plan: number; breakeven_per_day: number;
  capacity_per_day: number | null; year1_revenue: number; year1_profit: number; year1_after_startup: number;
  payback_month: number | null; cash_needed: number; months: MonthRow[]; flags: string[];
}

function sumItems(items: CostItem[] | undefined, field: string): number {
  let total = 0.0;
  (items ?? []).forEach((it, i) => {
    if (!it || typeof it !== "object" || !("cost" in it)) throw new NumbersError(`${field}[${i}] needs a 'cost'`);
    const v = typeof it.cost === "number" ? it.cost : Number(String(it.cost).trim());
    if (it.cost === "" || it.cost === null || Number.isNaN(v)) throw new NumbersError(`${field}[${i}].cost is not a number: ${JSON.stringify(it.cost)}`);
    total += v;
  });
  return total;
}

function fmtWhole(v: number) {
  const sign = v < 0 ? "-" : "";
  return `${sign}$${Math.round(Math.abs(v)).toLocaleString("en-US")}`;
}

export function analyse(spec: NumbersInput, price?: number | null, volume = 1.0): Analysis {
  if (spec.price === undefined && price == null) throw new NumbersError("'price' is missing");
  const p = Number(price != null ? price : spec.price);
  if (!(p > 0)) throw new NumbersError("price must be above zero");
  const days = Number(spec.days_per_month ?? 30);
  const v = sumItems(spec.variable, "variable");
  const fixed = sumItems(spec.fixed_monthly, "fixed_monthly");
  const startup = sumItems(spec.startup, "startup");

  if (spec.plan_per_day === undefined && spec.ramp_per_day === undefined) throw new NumbersError("give 'plan_per_day' or 'ramp_per_day' (12 numbers)");
  let plan = Number(spec.plan_per_day ?? 0) * volume;
  let ramp: number[];
  if (spec.ramp_per_day === undefined || spec.ramp_per_day === null) ramp = Array(12).fill(plan);
  else {
    if (spec.ramp_per_day.length !== 12) throw new NumbersError(`'ramp_per_day' needs 12 numbers, one per month (got ${spec.ramp_per_day.length})`);
    ramp = spec.ramp_per_day.map((x) => Number(x) * volume);
  }
  if (!plan) plan = ramp[ramp.length - 1];

  const contribution = p - v;
  const contribution_pct = contribution / p;
  const breakeven_day = contribution <= 0 ? Infinity : fixed / (contribution * days);
  const plan_units_month = plan * days;
  const margin_at_plan = (contribution - (plan_units_month ? fixed / plan_units_month : Infinity)) / p;

  const months: MonthRow[] = [];
  let cumulative = -startup;
  let payback_month: number | null = null;
  ramp.forEach((per_day, i) => {
    const m = i + 1;
    const units = per_day * days;
    const revenue = units * p;
    const variable_cost = units * v;
    const profit = revenue - variable_cost - fixed;
    cumulative += profit;
    if (payback_month === null && cumulative >= 0) payback_month = m;
    months.push({ month: m, per_day, units, revenue, variable: variable_cost, fixed, profit, cumulative });
  });
  let year_profit = 0; for (const m of months) year_profit += m.profit;
  let year_revenue = 0; for (const m of months) year_revenue += m.revenue;
  const lowest = Math.min(-startup, ...months.map((m) => m.cumulative));
  const cash_needed = -lowest;

  const capacity = spec.capacity_per_day ?? null;
  const unit = spec.unit ?? "unit";
  const flags: string[] = [];
  if (contribution <= 0) flags.push("Each unit loses money before rent and salaries: the price is below the variable cost.");
  if (capacity !== null && breakeven_day > Number(capacity)) flags.push(`Break-even needs ${Math.round(breakeven_day)} ${unit}s a day but capacity is ${capacity}.`);
  if (capacity !== null && plan > Number(capacity)) flags.push(`The plan (${Math.round(plan)} a day) is above capacity (${capacity}).`);
  if (year_profit < 0) flags.push(`Year 1 loses money on operations (${fmtWhole(year_profit)}).`);
  if (payback_month === null) flags.push("The startup spend is not earned back within year 1.");

  return {
    business: spec.business ?? "", unit, price: p, variable_per_unit: v, contribution, contribution_pct,
    fixed_monthly: fixed, startup, plan_per_day: plan, margin_at_plan, breakeven_per_day: breakeven_day,
    capacity_per_day: capacity, year1_revenue: year_revenue, year1_profit: year_profit, year1_after_startup: year_profit - startup,
    payback_month, cash_needed, months, flags,
  };
}

/** The three what-ifs every plan should survive. */
export function sensitivity(spec: NumbersInput): [string, Analysis][] {
  const base = analyse(spec);
  const rows: [string, Analysis][] = [["Base plan", base]];
  rows.push(["Price -10%", analyse(spec, base.price * 0.9)]);
  rows.push(["Volume -20%", analyse(spec, null, 0.8)]);
  const worse: NumbersInput = JSON.parse(JSON.stringify(spec));
  for (const it of worse.variable ?? []) it.cost = Number(it.cost) * 1.15;
  rows.push(["Unit costs +15%", analyse(worse)]);
  return rows;
}

/** JSON-safe form (Infinity → null), matching the source's --json output. */
export function toJson(a: Analysis) {
  return { ...a, breakeven_per_day: Number.isFinite(a.breakeven_per_day) ? a.breakeven_per_day : null };
}
