import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM helper without type declarations
import { DAILY_DEPLOYMENT_LIMITS, capacityFrom, dailyLimitFor } from "../lib/vercel-capacity.mjs";

const HOUR = 3600_000;
const now = Date.UTC(2026, 10, 19, 12, 0);
/** n deployments spread evenly over the last 23 hours, oldest first. */
const deployments = (n: number) => Array.from({ length: n }, (_, i) => now - 23 * HOUR + Math.floor((i * 23 * HOUR) / Math.max(1, n)));

describe("Vercel daily deployment limit", () => {
  it("is 100 on Hobby and 6,000 on Pro, case-insensitively", () => {
    expect(DAILY_DEPLOYMENT_LIMITS).toEqual({ hobby: 100, pro: 6000 });
    expect(dailyLimitFor("hobby")).toBe(100);
    expect(dailyLimitFor("pro")).toBe(6000);
    expect(dailyLimitFor("Pro")).toBe(6000);
  });
  it("is unknown (fail closed) for other or missing plans", () => {
    for (const p of ["enterprise", "", null, undefined, "toString"]) expect(dailyLimitFor(p)).toBeNull();
  });
});

describe("capacity", () => {
  it("Hobby with 125 deployments has no room and reports when one frees up", () => {
    const ts = deployments(125);
    const c = capacityFrom(ts, dailyLimitFor("hobby"));
    expect(c).toMatchObject({ used: 125, limit: 100, free: -25 });
    // 26 must age out to leave room for one: the 26th oldest + 24 h.
    expect(c.nextSlot).toBe([...ts].sort((a, b) => a - b)[25] + 24 * HOUR);
  });
  it("Pro with 125 deployments has room for 5,875 more", () => {
    expect(capacityFrom(deployments(125), dailyLimitFor("pro"))).toEqual({ used: 125, limit: 6000, free: 5875, nextSlot: null });
  });
  it("boundaries: 99 and 100 on Hobby, 6,000 on Pro", () => {
    expect(capacityFrom(deployments(99), 100)).toMatchObject({ free: 1, nextSlot: null });
    const full = deployments(100);
    expect(capacityFrom(full, 100)).toMatchObject({ free: 0, nextSlot: Math.min(...full) + 24 * HOUR });
    expect(capacityFrom(deployments(6000), 6000).free).toBe(0);
  });
  it("is independent of input order and rejects a missing limit", () => {
    const ts = deployments(130);
    expect(capacityFrom([...ts].reverse(), 100)).toEqual(capacityFrom(ts, 100));
    expect(() => capacityFrom(ts, null)).toThrow();
  });
});
