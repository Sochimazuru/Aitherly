/**
 * Van Westendorp price sensitivity: TypeScript port of founder-pricing/van_westendorp.py
 * (`curves`, `cross`, `analyse`), Founder-AI repository, MIT licence, Copyright (c) 2026
 * Jake Schincariol. Answers come from SIMULATED buyers: the range is what to test next.
 */
export class PricingError extends Error {}
export type Row = [number, number, number, number]; // too_cheap, cheap, expensive, too_expensive
export const KEYS = ["too_cheap", "cheap", "expensive", "too_expensive"] as const;

/** Python's round(x, n) on the exact binary value (ties are not representable in practice). */
export function pyRound(x: number, n: number) { return Number(x.toFixed(n)); }

export function cleanRows(raw: (number | null | undefined)[][]): { rows: Row[]; dropped: number } {
  const rows: Row[] = [];
  let dropped = 0;
  for (const r of raw) {
    const v = r.map((x) => (typeof x === "number" && x > 0 ? x : null));
    if (v.length !== 4 || v.some((x) => x === null) || !(v[0]! <= v[1]! && v[1]! <= v[2]! && v[2]! <= v[3]!)) { dropped++; continue; }
    rows.push(v as Row);
  }
  return { rows, dropped };
}

function curves(rows: Row[], grid: number[]) {
  const n = rows.length;
  const frac = (f: (r: Row) => boolean) => rows.filter(f).length / n;
  return {
    tc: grid.map((p) => frac((r) => r[0] >= p)),
    ch: grid.map((p) => frac((r) => r[1] >= p)),
    ex: grid.map((p) => frac((r) => r[2] <= p)),
    te: grid.map((p) => frac((r) => r[3] <= p)),
  };
}

function cross(grid: number[], falling: number[], rising: number[]): number | null {
  for (let i = 1; i < grid.length; i++) {
    const d0 = rising[i - 1] - falling[i - 1];
    const d1 = rising[i] - falling[i];
    if (d0 <= 0 && 0 <= d1 && d1 !== d0) {
      const t = -d0 / (d1 - d0);
      return grid[i - 1] + t * (grid[i] - grid[i - 1]);
    }
    if (d0 === 0) return grid[i - 1];
  }
  return null;
}

export interface PricingResult {
  n: number;
  points: { PMC: number | null; PME: number | null; OPP: number | null; IPP: number | null };
  range: [number | null, number | null];
  median: Record<(typeof KEYS)[number], number>;
}

export function analyse(rows: Row[], step?: number): PricingResult {
  if (rows.length < 5) throw new PricingError(`need at least 5 complete answers (got ${rows.length})`);
  const lo = Math.min(...rows.map((r) => r[0]));
  const hi = Math.max(...rows.map((r) => r[3]));
  const st = step || Math.max(0.01, pyRound((hi - lo) / 400, 2));
  const grid: number[] = [];
  let p = lo;
  while (p <= hi + 1e-9) { grid.push(pyRound(p, 4)); p += st; }
  const { tc, ch, ex, te } = curves(rows, grid);
  const notCheap = ch.map((v) => 1 - v);
  const notExp = ex.map((v) => 1 - v);
  const points = { PMC: cross(grid, tc, notCheap), PME: cross(grid, notExp, te), OPP: cross(grid, tc, te), IPP: cross(grid, ch, ex) };
  const median = Object.fromEntries(KEYS.map((k, i) => [k, rows.map((r) => r[i]).sort((a, b) => a - b)[Math.floor(rows.length / 2)]])) as PricingResult["median"];
  return { n: rows.length, points, range: [points.PMC, points.PME], median };
}
