/**
 * apps/worker: claims jobs from the Postgres queue (SKIP LOCKED), executes runs through
 * the Infrastructure engine, dispatches the outbox and runs recovery sweepers.
 */
import { hostname } from "node:os";
import { env } from "@aitherly/config";
import { closePools, withTx } from "@aitherly/db";
import { billing, deliverOutbox, payments, legal } from "@aitherly/core";
import { claimJobs, executeRunJob, sweep, dispatchOutbox } from "@aitherly/infra";
import { ensurePlatform } from "@aitherly/platform";

const e = env();
const workerId = `${hostname()}:${process.pid}`;
const concurrency = e.WORKER_CONCURRENCY;
let active = 0;
let stopping = false;
let inflight = 0;

async function pump() {
  if (stopping || active >= concurrency) return;
  const jobs = await claimJobs(workerId, concurrency - active);
  for (const job of jobs) {
    active++;
    executeRunJob(job)
      .catch((err) => console.error(`[worker] job ${job.id} crashed:`, err?.message ?? err))
      .finally(() => { active--; setImmediate(() => pump().catch(() => {})); });
  }
}

async function sweepers() {
  const s = await sweep();
  if (s.requeued || s.failed || s.reclaimedJobs || s.orphans || s.woken) console.log("[worker] recovery", s);
  const wss = await withTx({ role: "app_billing" }, (tx) => tx.many<{ workspace_id: string }>("SELECT * FROM billing.workspaces_with_expired_grants(50)"));
  for (const w of wss) await withTx({ role: "app_billing", workspaceId: w.workspace_id }, (tx) => billing.expireGrants(tx));
  // Paid periods that ended without renewal, and failed renewals past their grace period.
  const ended = await payments.sweepSubscriptions();
  if (ended) console.log(`[worker] ${ended} subscription(s) moved to Starter`);
  // Account email (no-op unless EMAIL_PROVIDER=resend) and rate-limit housekeeping.
  const sent = await deliverOutbox((fn) => withTx({ role: "app_auth" }, fn));
  if (sent) console.log(`[worker] ${sent} account email(s) sent`);
  await withTx({ role: "app_auth" }, (tx) => tx.query("SELECT core.prune_auth_attempts()"));
  // Account deletion requests older than the grace period are completed (data erased or anonymised).
  const purged = await withTx({ role: "app_auth" }, (tx) => legal.purgeDeletedAccounts(tx));
  if (purged) console.log(`[worker] ${purged} account deletion(s) completed`);
  // Analytics retention: raw product events older than 13 months.
  await withTx({ role: "app_core" }, (tx) => tx.query("SELECT infra.prune_product_events()"));
  // Monthly AI ceiling: reservations left open by a crashed process count as spent (conservative).
  const expired = await withTx({ role: "app_runtime" }, (tx) => tx.one<{ n: number }>("SELECT infra.ai_budget_expire(interval '30 minutes') AS n"));
  if (expired.n) console.log(`[worker] ${expired.n} unsettled AI budget reservation(s) counted as spent`);
}

async function main() {
  await ensurePlatform();
  console.log(`[worker] ${workerId} ready (concurrency ${concurrency}, ai: ${e.AITHERLY_PROVIDER_MODE === "live" ? `${e.AI_PROVIDER} (monthly ceiling $${e.AI_PLATFORM_MONTHLY_USD})` : "mock"}, payments: ${e.PAYMENTS_PROVIDER}${e.PAYMENTS_PROVIDER === "paystack" ? ` (${e.PAYSTACK_MODE}, collects ${e.PAYSTACK_CURRENCY})` : ""})`);
  const loop = (fn: () => Promise<unknown>, ms: number, name: string) => {
    const tick = async () => {
      if (stopping) return;
      inflight++;
      try { await fn(); } catch (err) { console.error(`[worker] ${name}:`, (err as Error).message); }
      finally { inflight--; }
      if (!stopping) setTimeout(tick, ms);
    };
    tick();
  };
  loop(pump, 250, "pump");
  loop(() => dispatchOutbox(), 1000, "outbox");
  loop(sweepers, 10_000, "sweep");
}

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    if (stopping) return;
    stopping = true;
    console.log(`[worker] ${sig}: waiting for ${active} job(s)`);
    const t0 = Date.now();
    // Let running jobs and any loop tick already in progress finish before the pools close.
    while ((active > 0 || inflight > 0) && Date.now() - t0 < 10_000) await new Promise((r) => setTimeout(r, 100));
    await closePools();
    process.exit(0);
  });
}

main().catch((err) => { console.error("[worker] failed to start:", err); process.exit(1); });
