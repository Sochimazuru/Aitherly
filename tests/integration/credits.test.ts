/** Credit ledger: reservations, settlement, concurrency, webhooks, expiry, quotas, reconciliation. */
import { beforeAll, describe, expect, it } from "vitest";
import { withTx } from "@aitherly/db";
import { AppError, billing, MockPaymentProvider } from "@aitherly/core";
import { boot, newTenant, owner, as, type Tenant } from "./helpers";

let T: Tenant;
beforeAll(async () => { await boot(); T = await newTenant("starter"); });

const bal = (t: Tenant) => as(t, "app_billing", (tx) => billing.balance(tx));

describe("reserve, settle, release", () => {
  it("holds credits, settles the used part and releases the rest", async () => {
    const before = await bal(T);
    const r = await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "test", amount: 10 }));
    expect((await bal(T)).available).toBe(before.available - 10);
    expect((await bal(T)).held).toBe(10);
    const s = await as(T, "app_billing", (tx) => billing.settle(tx, r.id, 4, "test"));
    expect(s).toEqual({ settled: 4, released: 6 });
    const after = await bal(T);
    expect(after.available).toBe(before.available - 4);
    expect(after.held).toBe(0);
  });

  it("settlement is re-entrant: a closed reservation is not settled twice", async () => {
    const r = await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "test", amount: 3 }));
    await as(T, "app_billing", (tx) => billing.settle(tx, r.id, 3, "x"));
    const before = await bal(T);
    expect(await as(T, "app_billing", (tx) => billing.settle(tx, r.id, 3, "x"))).toBeNull();
    expect(await bal(T)).toEqual(before);
  });

  it("a release charges nothing", async () => {
    const before = await bal(T);
    const r = await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "test", amount: 7 }));
    await as(T, "app_billing", (tx) => billing.release(tx, r.id, "platform failure"));
    expect(await bal(T)).toEqual(before);
  });

  it("refuses to settle more than the hold", async () => {
    const r = await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "test", amount: 2 }));
    await expect(as(T, "app_billing", (tx) => billing.settle(tx, r.id, 5, "x"))).rejects.toThrow(/exceeds hold/);
    await as(T, "app_billing", (tx) => billing.release(tx, r.id, "cleanup"));
  });

  it("insufficient credits is a typed error and changes nothing", async () => {
    const before = await bal(T);
    const err = await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "test", amount: before.available + 1 })).catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe("insufficient_credits");
    expect(await bal(T)).toEqual(before);
  });

  it("sub-reservations are carved from the parent hold and can never exceed it", async () => {
    const parent = await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "fanout", amount: 5 }));
    const balAfterParent = await bal(T);
    for (let i = 0; i < 5; i++) await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "child", amount: 1, parentReservationId: parent.id }));
    expect(await bal(T)).toEqual(balAfterParent); // children never touch the balance
    const err = await as(T, "app_billing", (tx) => billing.reserve(tx, { action: "child", amount: 1, parentReservationId: parent.id })).catch((e) => e);
    expect(err.code).toBe("insufficient_credits");
    await as(T, "app_billing", (tx) => billing.release(tx, parent.id, "cleanup"));
  });
});

describe("concurrency", () => {
  it("300 concurrent reservations against a fixed balance never overdraw", async () => {
    const t = await newTenant("starter"); // 150 credits
    const start = (await bal(t)).available;
    expect(start).toBe(150);
    const results = await Promise.allSettled(Array.from({ length: 300 }, () => as(t, "app_billing", (tx) => billing.reserve(tx, { action: "race", amount: 1 }))));
    const ok = results.filter((r) => r.status === "fulfilled").length;
    const rejected = results.filter((r) => r.status === "rejected").map((r) => (r as PromiseRejectedResult).reason);
    expect(ok).toBe(150);
    expect(rejected.every((e) => e.code === "insufficient_credits")).toBe(true);
    const b = await bal(t);
    expect(b.available).toBe(0);
    expect(b.held).toBe(150);
    expect(await as(t, "app_billing", (tx) => billing.reconcile(tx))).toEqual([]);
  });

  it("concurrent reservations with the same idempotency key produce exactly one", async () => {
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => as(T, "app_billing", (tx) => billing.reserve(tx, { action: "idem", amount: 1, idempotencyKey: "same-key-1" }))));
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    const n = await owner(async (c) => (await c.query("SELECT count(*)::int AS n FROM billing.reservation WHERE idempotency_key = 'same-key-1'")).rows[0].n);
    expect(n).toBe(1);
  });
});

describe("ledger, buckets and reconciliation", () => {
  it("debits the soonest-expiring bucket first and keeps ledger = remaining", async () => {
    const t = await newTenant("starter");
    await as(t, "app_billing", (tx) => billing.grantCredits(tx, { bucket: "topup", amount: 20, expiresAt: new Date(Date.now() + 864e5), source: "test", sourceRef: "soon" }));
    const r = await as(t, "app_billing", (tx) => billing.reserve(tx, { action: "x", amount: 15 }));
    await as(t, "app_billing", (tx) => billing.settle(tx, r.id, 15, "x"));
    const grants = await owner(async (c) => (await c.query("SELECT bucket, remaining FROM billing.credit_grant WHERE workspace_id = $1 ORDER BY bucket", [t.workspaceId])).rows);
    expect(grants.find((g: any) => g.bucket === "topup").remaining).toBe(5);
    expect(grants.find((g: any) => g.bucket === "monthly").remaining).toBe(150);
    expect(await as(t, "app_billing", (tx) => billing.reconcile(tx))).toEqual([]);
  });

  it("expired buckets stop counting and are written off in the ledger", async () => {
    const t = await newTenant("starter");
    await as(t, "app_billing", (tx) => billing.grantCredits(tx, { bucket: "promo", amount: 30, expiresAt: new Date(Date.now() + 2000), source: "test", sourceRef: "short" }));
    expect((await bal(t)).available).toBe(180);
    await owner((c) => c.query("UPDATE billing.credit_grant SET expires_at = now() - interval '1 second' WHERE workspace_id = $1 AND bucket = 'promo'", [t.workspaceId]));
    expect((await bal(t)).available).toBe(150);
    await as(t, "app_billing", (tx) => billing.expireGrants(tx));
    const e = await owner(async (c) => (await c.query("SELECT amount FROM billing.ledger_entry WHERE workspace_id = $1 AND kind = 'expire'", [t.workspaceId])).rows);
    expect(e).toEqual([{ amount: -30 }]);
    expect(await as(t, "app_billing", (tx) => billing.reconcile(tx))).toEqual([]);
  });

  it("reconciliation detects a deliberately corrupted balance", async () => {
    const t = await newTenant("starter");
    await owner((c) => c.query("UPDATE billing.credit_grant SET remaining = remaining - 1 WHERE workspace_id = $1", [t.workspaceId]));
    const v = await as(t, "app_billing", (tx) => billing.reconcile(tx));
    expect(v.join(" ")).toMatch(/ledger sum/);
  });
});

describe("webhooks and quotas", () => {
  it("a duplicated mock webhook grants credits once", async () => {
    const t = await newTenant("starter");
    const ev = { provider: "mock", eventId: "evt_dup_1", type: "checkout.completed" as const, workspaceId: t.workspaceId, topup: "credits_250" };
    expect(await withTx({ role: "app_billing", workspaceId: t.workspaceId }, (tx) => billing.applyProviderEvent(tx, ev))).toBe("applied");
    expect(await withTx({ role: "app_billing", workspaceId: t.workspaceId }, (tx) => billing.applyProviderEvent(tx, ev))).toBe("duplicate");
    expect((await bal(t)).available).toBe(400);
  });
  it("the webhook signature check rejects tampered bodies", () => {
    const mp = new MockPaymentProvider();
    const body = JSON.stringify({ a: 1 });
    expect(mp.verifyWebhook(body, mp.sign(body))).toBe(true);
    expect(mp.verifyWebhook(body + " ", mp.sign(body))).toBe(false);
    expect(mp.verifyWebhook(body, null)).toBe(false);
  });
  it("quota reservations cannot pass the limit, even concurrently", async () => {
    const t = await newTenant("starter");
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => as(t, "app_billing", (tx) => billing.quotaReserve(tx, "published_pages", 1, 2))));
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(2);
  });
});
