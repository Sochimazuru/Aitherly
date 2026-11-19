// Vercel deployment capacity for the release preflight. Pure functions (unit-tested in scripts/test/).
//
// Only the per-plan "deployments created per day" limit is modelled here: 100 on Hobby, 6,000 on Pro, counted over a
// rolling 24 hours across the team. The weekly CLI deployment limit and the REST API rate limits are separate Vercel
// limits; they are not folded into this number (the release deploys by git push, and API errors such as 429 are
// reported by the caller as a failed check, never retried).
export const DAILY_DEPLOYMENT_LIMITS = Object.freeze({ hobby: 100, pro: 6000 });

/** The daily deployment limit for a team plan, or null for a plan this script does not know (callers fail closed). */
export function dailyLimitFor(plan) {
  const key = String(plan ?? "").trim().toLowerCase();
  return Object.hasOwn(DAILY_DEPLOYMENT_LIMITS, key) ? DAILY_DEPLOYMENT_LIMITS[key] : null;
}

/**
 * Capacity from the creation times (ms) of the team's deployments in the last 24 hours.
 * nextSlot: when enough of them age out of the rolling window to allow one more (null while capacity remains).
 */
export function capacityFrom(createdMs, limit) {
  if (!Number.isInteger(limit) || limit <= 0) throw new Error("capacityFrom needs a positive integer limit");
  const sorted = [...createdMs].sort((a, b) => a - b);
  const used = sorted.length, free = limit - used;
  const nextSlot = free > 0 ? null : sorted[used - limit] + 24 * 3600_000;
  return { used, limit, free, nextSlot };
}
