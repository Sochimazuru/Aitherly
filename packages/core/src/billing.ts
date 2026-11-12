/**
 * Billing (Core): credit ledger with grant buckets, reservations, quotas, plans and the
 * mock payment adapter. Accepted ADR-010 policy:
 *  - reserve before billable execution (row lock on billing.credit_balance serialises T1s);
 *  - settle actual completed billable work, release the unused remainder;
 *  - fully release platform-failed runs that produced no usable output;
 *  - fan-out children take sub-reservations carved from the parent hold (no balance lock).
 * Every function takes the caller's Tx so it composes into one atomic transaction.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "@aitherly/config";
import type { Tx } from "@aitherly/db";
import { AppError } from "./errors";

export interface Reservation {
  id: string; workspace_id: string; parent_reservation_id: string | null; action: string;
  amount_held: number; amount_settled: number; status: "held" | "settled" | "released";
}

export async function balance(tx: Tx) {
  return tx.as("app_billing", async () => {
    const b = await tx.maybe<{ remaining: number; held: number; available: number }>(
      "SELECT remaining, held, available FROM billing.v_balance");
    return b ?? { remaining: 0, held: 0, available: 0 };
  });
}

export async function ensureBalanceRow(tx: Tx) {
  await tx.as("app_billing", () =>
    tx.query(`INSERT INTO billing.credit_balance(workspace_id) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid)
              ON CONFLICT (workspace_id) DO NOTHING`));
}

export async function grantCredits(tx: Tx, g: { bucket: "monthly" | "topup" | "promo" | "legacy"; amount: number; expiresAt?: Date | null; source: string; sourceRef?: string; memo?: string }) {
  return tx.as("app_billing", async () => {
    const row = await tx.maybe<{ id: string }>(
      `INSERT INTO billing.credit_grant(workspace_id, bucket, amount, remaining, expires_at, source, source_ref)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $2, $3, $4, $5)
       ON CONFLICT (workspace_id, source, source_ref) WHERE source_ref IS NOT NULL DO NOTHING RETURNING id`,
      [g.bucket, g.amount, g.expiresAt ?? null, g.source, g.sourceRef ?? null]);
    if (!row) return null; // idempotent: already granted for this source_ref
    await tx.query(`INSERT INTO billing.ledger_entry(workspace_id, kind, amount, grant_id, memo)
                    VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, 'grant', $1, $2, $3)`,
      [g.amount, row.id, g.memo ?? `${g.bucket} credits`]);
    return row.id;
  });
}

/** T1 step: hold credits. Throws insufficient_credits. Sub-reservations carve from the parent. */
export async function reserve(tx: Tx, r: { action: string; amount: number; idempotencyKey?: string | null; parentReservationId?: string | null; runId?: string | null }): Promise<Reservation> {
  if (!Number.isInteger(r.amount) || r.amount < 0) throw new AppError("validation_failed", "Invalid reservation amount");
  return tx.as("app_billing", async () => {
    if (r.parentReservationId) {
      const parent = await tx.maybe<Reservation>("SELECT * FROM billing.reservation WHERE id = $1 FOR UPDATE", [r.parentReservationId]);
      if (!parent || parent.status !== "held") throw new AppError("conflict", "Parent reservation is not held");
      const { carved } = await tx.one<{ carved: number }>(
        `SELECT coalesce(sum(CASE WHEN status = 'held' THEN amount_held ELSE amount_settled END), 0)::int AS carved
         FROM billing.reservation WHERE parent_reservation_id = $1`, [parent.id]);
      if (carved + r.amount > parent.amount_held) throw new AppError("insufficient_credits", "The parent run's budget is exhausted");
      return tx.one<Reservation>(
        `INSERT INTO billing.reservation(workspace_id, parent_reservation_id, action, amount_held, idempotency_key, run_id)
         VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5) RETURNING *`,
        [parent.id, r.action, r.amount, r.idempotencyKey ?? null, r.runId ?? null]);
    }
    await tx.query(`INSERT INTO billing.credit_balance(workspace_id) VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid)
                    ON CONFLICT (workspace_id) DO NOTHING`);
    await tx.one("SELECT held FROM billing.credit_balance FOR UPDATE");
    const { available } = await tx.one<{ available: number }>("SELECT available FROM billing.v_balance");
    if (available < r.amount) {
      throw new AppError("insufficient_credits", `This needs up to ${r.amount} credits and ${available} are available.`, { needed: r.amount, available });
    }
    const res = await tx.one<Reservation>(
      `INSERT INTO billing.reservation(workspace_id, action, amount_held, idempotency_key, run_id)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4) RETURNING *`,
      [r.action, r.amount, r.idempotencyKey ?? null, r.runId ?? null]);
    await tx.query("UPDATE billing.credit_balance SET held = held + $1, updated_at = now()", [r.amount]);
    return res;
  });
}

export async function attachRun(tx: Tx, reservationId: string, runId: string) {
  await tx.as("app_billing", () => tx.query("UPDATE billing.reservation SET run_id = $2 WHERE id = $1", [reservationId, runId]));
}

/**
 * Close a reservation: debit `consumed` credits from grants (soonest-expiring first) and
 * release the remainder. Re-entrant: a reservation that is no longer held is left alone.
 */
export async function settle(tx: Tx, reservationId: string, consumed: number, reason: string): Promise<{ settled: number; released: number } | null> {
  return tx.as("app_billing", async () => {
    const r = await tx.maybe<Reservation>("SELECT * FROM billing.reservation WHERE id = $1 FOR UPDATE", [reservationId]);
    if (!r || r.status !== "held") return null;
    const amount = Math.max(0, Math.min(Math.round(consumed), r.amount_held));
    if (consumed > r.amount_held) throw new AppError("internal", `Settlement ${consumed} exceeds hold ${r.amount_held}`);
    const status = amount > 0 ? "settled" : "released";
    if (r.parent_reservation_id) {
      // Child: record its share; the parent settles the total against the balance.
      await tx.query(`UPDATE billing.reservation SET status = $2, amount_settled = $3, close_reason = $4, closed_at = now() WHERE id = $1`,
        [r.id, status, amount, reason]);
      return { settled: amount, released: r.amount_held - amount };
    }
    await tx.one("SELECT held FROM billing.credit_balance FOR UPDATE");
    let left = amount;
    if (left > 0) {
      const grants = await tx.many<{ id: string; remaining: number }>(
        `SELECT id, remaining FROM billing.credit_grant WHERE remaining > 0 AND (expires_at IS NULL OR expires_at > now())
         ORDER BY expires_at NULLS LAST, created_at FOR UPDATE`);
      for (const g of grants) {
        if (left === 0) break;
        const take = Math.min(left, g.remaining);
        await tx.query("UPDATE billing.credit_grant SET remaining = remaining - $2 WHERE id = $1", [g.id, take]);
        await tx.query(`INSERT INTO billing.ledger_entry(workspace_id, kind, amount, grant_id, reservation_id, memo)
                        VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, 'debit', $1, $2, $3, $4)`,
          [-take, g.id, r.id, `${r.action}: ${reason}`]);
        left -= take;
      }
      if (left > 0) throw new AppError("internal", "Grant balance changed under a held reservation");
    }
    await tx.query("UPDATE billing.credit_balance SET held = held - $1, updated_at = now()", [r.amount_held]);
    await tx.query(`UPDATE billing.reservation SET status = $2, amount_settled = $3, close_reason = $4, closed_at = now() WHERE id = $1`,
      [r.id, status, amount, reason]);
    return { settled: amount, released: r.amount_held - amount };
  });
}

export const release = (tx: Tx, reservationId: string, reason: string) => settle(tx, reservationId, 0, reason);

/** Sum settled by the children of a parent reservation (fan-out). */
export async function childSettled(tx: Tx, parentId: string) {
  return tx.as("app_billing", async () =>
    (await tx.one<{ s: number }>(`SELECT coalesce(sum(amount_settled), 0)::int AS s FROM billing.reservation WHERE parent_reservation_id = $1`, [parentId])).s);
}

// ── Quotas ─────────────────────────────────────────────────────────────────────
export function periodStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

export async function quotaReserve(tx: Tx, key: string, n: number, limit: number, runId?: string | null) {
  return tx.as("app_billing", async () => {
    const ps = periodStart();
    await tx.query(`INSERT INTO billing.quota_usage(workspace_id, quota_key, period_start, limit_value)
                    VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3)
                    ON CONFLICT (workspace_id, quota_key, period_start) DO UPDATE SET limit_value = EXCLUDED.limit_value`, [key, ps, limit]);
    const ok = await tx.maybe(`UPDATE billing.quota_usage SET reserved = reserved + $3
                               WHERE quota_key = $1 AND period_start = $2 AND used + reserved + $3 <= limit_value RETURNING used`, [key, ps, n]);
    if (!ok) throw new AppError("quota_exceeded", `Your plan allows ${limit} ${key.replace(/_/g, " ")} this month.`, { key, limit });
    return tx.one<{ id: string }>(`INSERT INTO billing.quota_reservation(workspace_id, quota_key, period_start, amount, run_id)
                                   VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4) RETURNING id`, [key, ps, n, runId ?? null]);
  });
}

export async function quotaClose(tx: Tx, runId: string, used: boolean) {
  await tx.as("app_billing", async () => {
    const rows = await tx.many<{ id: string; quota_key: string; period_start: string; amount: number }>(
      "SELECT id, quota_key, period_start, amount FROM billing.quota_reservation WHERE run_id = $1 AND status = 'held' FOR UPDATE", [runId]);
    for (const q of rows) {
      await tx.query(`UPDATE billing.quota_usage SET reserved = reserved - $3, used = used + $4 WHERE quota_key = $1 AND period_start = $2`,
        [q.quota_key, q.period_start, q.amount, used ? q.amount : 0]);
      await tx.query("UPDATE billing.quota_reservation SET status = $2, closed_at = now() WHERE id = $1", [q.id, used ? "settled" : "released"]);
    }
  });
}

// ── Plans, subscriptions and the mock payment adapter ──────────────────────────
export interface Plan { key: string; name: string; monthly_credits: number; price_cents: number; byok: boolean; features: string[]; quotas: Record<string, number>; position: number }

export async function plans(tx: Tx): Promise<Plan[]> {
  return tx.as("app_billing", () => tx.many("SELECT * FROM billing.plan ORDER BY position"));
}
export async function topups(tx: Tx) {
  return tx.as("app_billing", () => tx.many("SELECT * FROM billing.topup ORDER BY credits"));
}
export async function currentPlan(tx: Tx): Promise<Plan> {
  return tx.as("app_billing", () => tx.one(`SELECT p.* FROM billing.subscription s JOIN billing.plan p ON p.key = s.plan_key`));
}

/** Payment provider port. Only the mock adapter exists locally: it never charges anything. */
export interface PaymentProvider {
  readonly id: string;
  createCheckout(i: { workspaceSlug: string; workspaceId: string; item: { plan?: string; topup?: string } }): Promise<{ url: string; sessionId: string }>;
  verifyWebhook(body: string, signature: string | null): boolean;
}

function webhookSecret() {
  return createHmac("sha256", Buffer.from(env().AITHERLY_LOCAL_KEK, "base64")).update("mock-payments-webhook").digest();
}

export class MockPaymentProvider implements PaymentProvider {
  readonly id = "mock";
  async createCheckout(i: { workspaceSlug: string; workspaceId: string; item: { plan?: string; topup?: string } }) {
    const sessionId = `mock_cs_${randomUUID().replace(/-/g, "").slice(0, 20)}`;
    const q = new URLSearchParams({ session: sessionId, ...(i.item.plan ? { plan: i.item.plan } : {}), ...(i.item.topup ? { topup: i.item.topup } : {}) });
    return { url: `/w/${i.workspaceSlug}/billing/checkout?${q}`, sessionId };
  }
  sign(body: string) { return createHmac("sha256", webhookSecret()).update(body).digest("hex"); }
  verifyWebhook(body: string, signature: string | null) {
    if (!signature) return false;
    const expected = this.sign(body);
    const a = Buffer.from(expected), b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

export interface ProviderEvent { provider: string; eventId: string; type: "checkout.completed"; workspaceId: string; plan?: string; topup?: string }

/** Idempotent webhook ingestion: one grant per provider event id, applied atomically. */
export async function applyProviderEvent(tx: Tx, ev: ProviderEvent): Promise<"applied" | "duplicate"> {
  return tx.as("app_billing", async () => {
    const ins = await tx.maybe(`INSERT INTO billing.provider_event(provider, event_id, workspace_id, type, payload)
                                VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING event_id`,
      [ev.provider, ev.eventId, ev.workspaceId, ev.type, JSON.stringify(ev)]);
    if (!ins) return "duplicate";
    if (ev.topup) {
      const t = await tx.one<{ credits: number; expires_days: number | null; name: string }>("SELECT * FROM billing.topup WHERE key = $1", [ev.topup]);
      await grantCredits(tx, { bucket: "topup", amount: t.credits, expiresAt: t.expires_days ? new Date(Date.now() + t.expires_days * 864e5) : null,
        source: `${ev.provider}:event`, sourceRef: ev.eventId, memo: `Top-up: ${t.name} (demo, not charged)` });
    }
    if (ev.plan) {
      const p = await tx.one<Plan>("SELECT * FROM billing.plan WHERE key = $1", [ev.plan]);
      await tx.query(`UPDATE billing.subscription SET plan_key = $1, provider = $2, provider_ref = $3, updated_at = now()`, [p.key, ev.provider, ev.eventId]);
      await tx.as("app_core", () => tx.query("UPDATE core.workspace SET plan_key = $1", [p.key]));
      await grantCredits(tx, { bucket: "monthly", amount: p.monthly_credits, expiresAt: new Date(Date.now() + 31 * 864e5),
        source: `${ev.provider}:event`, sourceRef: ev.eventId, memo: `${p.name} plan allowance (demo, not charged)` });
    }
    return "applied";
  });
}

/** Expire grants past their expiry (ledger 'expire' entries). Idempotent. */
export async function expireGrants(tx: Tx) {
  await tx.as("app_billing", async () => {
    const rows = await tx.many<{ id: string; remaining: number }>(
      "SELECT id, remaining FROM billing.credit_grant WHERE remaining > 0 AND expires_at <= now() FOR UPDATE");
    for (const g of rows) {
      await tx.query("UPDATE billing.credit_grant SET remaining = 0 WHERE id = $1", [g.id]);
      await tx.query(`INSERT INTO billing.ledger_entry(workspace_id, kind, amount, grant_id, memo)
                      VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, 'expire', $1, $2, 'Bucket expired')`, [-g.remaining, g.id]);
    }
  });
}

/** Reconciliation invariants (transaction review §2.5). Returns violations; never auto-corrects. */
export async function reconcile(tx: Tx): Promise<string[]> {
  return tx.as("app_billing", async () => {
    const out: string[] = [];
    const a = await tx.one<{ ledger: number; remaining: number }>(
      `SELECT (SELECT coalesce(sum(amount),0) FROM billing.ledger_entry)::int AS ledger,
              (SELECT coalesce(sum(remaining),0) FROM billing.credit_grant)::int AS remaining`);
    if (a.ledger !== a.remaining) out.push(`ledger sum ${a.ledger} != grant remaining ${a.remaining}`);
    const b = await tx.one<{ held: number; open: number }>(
      `SELECT coalesce((SELECT held FROM billing.credit_balance),0)::int AS held,
              (SELECT coalesce(sum(amount_held),0) FROM billing.reservation WHERE status = 'held' AND parent_reservation_id IS NULL)::int AS open`);
    if (b.held !== b.open) out.push(`balance.held ${b.held} != open reservations ${b.open}`);
    const neg = await tx.one<{ n: number }>("SELECT count(*)::int AS n FROM billing.v_balance WHERE available < 0");
    if (neg.n) out.push("available balance is negative");
    return out;
  });
}
