/**
 * Paystack payment lifecycle against a local contract server: checkout, server-side
 * verification, webhooks (signature, duplicates, replays), subscriptions, renewal, failed
 * renewal with grace period, cancellation, refunds and mode separation.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { billing, payments, PaystackGateway, AppError } from "@aitherly/core";
import { paymentConfigIssues } from "@aitherly/config";
import { boot, newTenant, owner, as, type Tenant } from "./helpers";
import { PaystackFake } from "./paystack-fake";

let fake: PaystackFake;
let T: Tenant;
const email = "founder@test.example";
const balance = (t: Tenant) => as(t, "app_billing", (tx) => billing.balance(tx));
const sub = (t: Tenant) => owner(async (c) => (await c.query("SELECT * FROM billing.subscription WHERE workspace_id = $1", [t.workspaceId])).rows[0]);
const payment = (ref: string) => owner(async (c) => (await c.query("SELECT * FROM billing.payment WHERE reference = $1", [ref])).rows[0]);

beforeAll(async () => {
  await boot();
  fake = await new PaystackFake().start();
  payments.setGatewayForTests(new PaystackGateway({ mode: "test", secretKey: fake.secret, apiBase: fake.url }));
  await owner(async (c) => {
    await c.query("DELETE FROM billing.payment_environment");
    await c.query(`INSERT INTO billing.plan_price(plan_key, currency, amount_minor, status, price_version) VALUES ('builder','NGN',3000000,'draft','test'),('studio','NGN',9000000,'draft','test') ON CONFLICT DO NOTHING`);
    await c.query(`INSERT INTO billing.topup_price(topup_key, currency, amount_minor, status, price_version) VALUES ('credits_250','NGN',1500000,'draft','test') ON CONFLICT DO NOTHING`);
  });
  T = await newTenant("starter");
});
afterAll(async () => { payments.setGatewayForTests(undefined); await fake.stop(); });

describe("configuration", () => {
  const base = { NODE_ENV: "development", WEB_URL: "http://localhost:3000", PAYMENTS_PROVIDER: "paystack", PAYMENTS_LIVE_APPROVED: false, FLUTTERWAVE_MODE: "test" as const };
  it("accepts matching test keys", () => {
    expect(paymentConfigIssues({ ...base, PAYSTACK_MODE: "test", PAYSTACK_SECRET_KEY: "sk_test_x", PAYSTACK_PUBLIC_KEY: "pk_test_x" })).toEqual([]);
  });
  it("rejects a live key in test mode and a test key in live mode", () => {
    expect(paymentConfigIssues({ ...base, PAYSTACK_MODE: "test", PAYSTACK_SECRET_KEY: "sk_live_x" }).map((i) => i.key)).toContain("PAYSTACK_SECRET_KEY");
    expect(paymentConfigIssues({ ...base, PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_test_x", PAYMENTS_LIVE_APPROVED: true, WEB_URL: "https://app.example.com" }).map((i) => i.key)).toContain("PAYSTACK_SECRET_KEY");
  });
  it("live mode needs owner approval and a public https URL", () => {
    const keys = paymentConfigIssues({ ...base, PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_live_x" }).map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(["PAYMENTS_LIVE_APPROVED", "WEB_URL"]));
  });
  it("never echoes key values in messages", () => {
    const msgs = paymentConfigIssues({ ...base, PAYSTACK_MODE: "test", PAYSTACK_SECRET_KEY: "sk_live_SECRETVALUE" }).map((i) => i.message).join(" ");
    expect(msgs).not.toContain("SECRETVALUE");
  });
  it("the adapter refuses keys from the other mode", () => {
    expect(() => new PaystackGateway({ mode: "live", secretKey: "sk_test_abc" })).toThrow(/does not match/);
  });
});

describe("checkout and verification", () => {
  let ref: string;
  it("creates a payment and a Paystack plan, and returns the hosted checkout URL", async () => {
    const r = await payments.startCheckout(T.p, { email }, { plan: "builder" });
    ref = r.reference;
    expect(r.url).toMatch(/^https:\/\/checkout\.paystack\.com\//);
    expect(fake.calls).toEqual(expect.arrayContaining(["POST /plan", "POST /transaction/initialize"]));
    const p = await payment(ref);
    expect(p).toMatchObject({ status: "initialized", amount_minor: 3000000, currency: "NGN", mode: "test", kind: "subscription" });
    // The plan code is cached: a second checkout does not create another Paystack plan.
    await payments.startCheckout(T.p, { email }, { plan: "builder" });
    expect(fake.calls.filter((c) => c === "POST /plan")).toHaveLength(1);
  });

  it("a return visit before payment grants nothing", async () => {
    const before = await balance(T);
    const r = await payments.confirmPayment(ref, "return");
    expect(r).toEqual({ status: "abandoned", applied: false });
    expect(await balance(T)).toEqual(before);
    expect((await sub(T)).plan_key).toBe("starter");
  });

  it("a verified payment upgrades the plan and grants the allowance exactly once", async () => {
    await owner((c) => c.query("UPDATE billing.payment SET status = 'initialized' WHERE reference = $1", [ref]));
    fake.settle(ref);
    const before = await balance(T);
    expect(await payments.confirmPayment(ref, "return")).toEqual({ status: "success", applied: true });
    expect(await payments.confirmPayment(ref, "return")).toEqual({ status: "success", applied: false });
    const after = await balance(T);
    expect(after.available - before.available).toBe(600);
    const s = await sub(T);
    expect(s).toMatchObject({ plan_key: "builder", status: "active", provider: "paystack", mode: "test", provider_customer_code: "CUS_founder" });
    const p = await payment(ref);
    expect(p).toMatchObject({ status: "success", channel: "card" });
    expect(Number(p.fees_minor)).toBeGreaterThan(0);
  });

  it("the charge.success webhook for an applied payment does not grant again, and a duplicate delivery is ignored", async () => {
    const before = await balance(T);
    const ev = fake.chargeSuccess(ref);
    expect(await payments.handleWebhook("paystack", ev.raw, ev.headers)).toMatchObject({ status: 200 });
    expect(await payments.handleWebhook("paystack", ev.raw, ev.headers)).toEqual({ status: 200, outcome: "duplicate" });
    expect(await balance(T)).toEqual(before);
  });

  it("rejects webhooks with a missing, wrong or tampered signature", async () => {
    const ev = fake.chargeSuccess(ref);
    expect((await payments.handleWebhook("paystack", ev.raw, new Headers())).status).toBe(401);
    expect((await payments.handleWebhook("paystack", ev.raw, new Headers({ "x-paystack-signature": fake.sign(ev.raw, "sk_test_wrong") }))).status).toBe(401);
    // The alias header is verified the same way: a valid signature passes, a forged one does not.
    expect((await payments.handleWebhook("paystack", ev.raw, new Headers({ "Paystack-Signature": fake.sign(ev.raw) }))).status).toBe(200);
    expect((await payments.handleWebhook("paystack", ev.raw, new Headers({ "Paystack-Signature": fake.sign(ev.raw, "sk_test_wrong") }))).status).toBe(401);
    const tampered = ev.raw.replace('"amount":3000000', '"amount":1');
    expect((await payments.handleWebhook("paystack", tampered, ev.headers)).status).toBe(401);
  });

  it("a top-up paid by webhook alone (customer never returned) is granted after API verification", async () => {
    const r = await payments.startCheckout(T.p, { email }, { topup: "credits_250" });
    fake.settle(r.reference);
    const before = await balance(T);
    const ev = fake.chargeSuccess(r.reference);
    expect(await payments.handleWebhook("paystack", ev.raw, ev.headers)).toMatchObject({ status: 200, outcome: "payment success applied" });
    expect((await balance(T)).available - before.available).toBe(250);
  });

  it("an underpaid transaction is rejected and grants nothing", async () => {
    const r = await payments.startCheckout(T.p, { email }, { topup: "credits_250" });
    fake.settle(r.reference).amount = 100;
    const before = await balance(T);
    expect(await payments.confirmPayment(r.reference, "return")).toEqual({ status: "failed", applied: false });
    expect(await balance(T)).toEqual(before);
    expect((await payment(r.reference)).failure_reason).toMatch(/less than/);
  });

  it("a failed card payment is recorded as failed", async () => {
    const r = await payments.startCheckout(T.p, { email }, { topup: "credits_250" });
    fake.settle(r.reference, "failed");
    expect(await payments.confirmPayment(r.reference, "return")).toEqual({ status: "failed", applied: false });
  });

  it("a forged webhook for a reference that was never paid grants nothing (API re-verification)", async () => {
    const r = await payments.startCheckout(T.p, { email }, { topup: "credits_250" });
    const before = await balance(T);
    // Signed correctly (attacker with no key cannot do this, but even a replayed/early event is re-verified).
    const ev = fake.event("charge.success", { id: 1, reference: r.reference, amount: 1500000, currency: "NGN", status: "success" });
    await payments.handleWebhook("paystack", ev.raw, ev.headers);
    expect(await balance(T)).toEqual(before);
  });
});

describe("subscription lifecycle", () => {
  it("links the Paystack subscription, renews, handles a failed renewal with a grace period, and cancels", async () => {
    const s0 = await sub(T);
    const created = fake.event("subscription.create", { subscription_code: "SUB_test1", email_token: "tok_1", customer: { customer_code: s0.provider_customer_code }, plan: { plan_code: [...fake.plans.keys()][0] }, next_payment_date: new Date(Date.now() + 30 * 864e5).toISOString() });
    expect(await payments.handleWebhook("paystack", created.raw, created.headers)).toMatchObject({ outcome: "subscription linked" });
    expect((await sub(T)).provider_subscription_code).toBe("SUB_test1");

    // Renewal: Paystack charges the saved authorization with a new reference.
    const before = await balance(T);
    const renewRef = fake.renewal(s0.provider_customer_code, [...fake.plans.keys()][0], 3000000);
    const renew = fake.chargeSuccess(renewRef);
    expect(await payments.handleWebhook("paystack", renew.raw, renew.headers)).toMatchObject({ outcome: "renewal success applied" });
    expect((await balance(T)).available - before.available).toBe(600);
    expect((await payment(renewRef)).kind).toBe("renewal");

    // Failed renewal: past due with a grace period; the plan stays until the grace period ends.
    const failed = fake.event("invoice.payment_failed", { subscription: { subscription_code: "SUB_test1" }, customer: { customer_code: s0.provider_customer_code } });
    await payments.handleWebhook("paystack", failed.raw, failed.headers);
    const s1 = await sub(T);
    expect(s1.status).toBe("past_due");
    expect(new Date(s1.grace_until).getTime()).toBeGreaterThan(Date.now() + 2 * 864e5);
    expect(await payments.sweepSubscriptions()).toBe(0);
    expect((await sub(T)).plan_key).toBe("builder");

    // Owner cancels: Paystack's disable endpoint is called with code and email token.
    await owner((c) => c.query("UPDATE billing.subscription SET status = 'active', grace_until = NULL WHERE workspace_id = $1", [T.workspaceId]));
    expect(await payments.cancelSubscription(T.p)).toMatchObject({ status: "non_renewing" });
    expect(fake.disabled).toContainEqual({ code: "SUB_test1", token: "tok_1" });

    // At period end the workspace moves to Starter; work is kept.
    await owner((c) => c.query("UPDATE billing.subscription SET period_end = current_date - 1 WHERE workspace_id = $1", [T.workspaceId]));
    expect(await payments.sweepSubscriptions()).toBe(1);
    expect(await sub(T)).toMatchObject({ plan_key: "starter", status: "cancelled" });
  });

  it("a grace period that expires downgrades the workspace", async () => {
    const U = await newTenant("starter");
    const r = await payments.startCheckout(U.p, { email: "u2@test.example" }, { plan: "studio" });
    fake.settle(r.reference);
    await payments.confirmPayment(r.reference, "return");
    await owner((c) => c.query("UPDATE billing.subscription SET status = 'past_due', grace_until = now() - interval '1 minute' WHERE workspace_id = $1", [U.workspaceId]));
    expect(await payments.sweepSubscriptions()).toBe(1);
    expect((await sub(U)).plan_key).toBe("starter");
  });
});

describe("refunds", () => {
  it("a processed refund reverses unspent credits without going negative, once", async () => {
    const U = await newTenant("starter");
    const r = await payments.startCheckout(U.p, { email: "u3@test.example" }, { topup: "credits_250" });
    fake.settle(r.reference);
    await payments.confirmPayment(r.reference, "return");
    // Spend part of the pack first.
    const res = await as(U, "app_billing", (tx) => billing.reserve(tx, { action: "test", amount: 100 }));
    await as(U, "app_billing", (tx) => billing.settle(tx, res.id, 100, "used"));
    const queued = await payments.requestRefund(r.reference, undefined, "customer request");
    expect(queued.status).toBe("pending");
    const ev = fake.event("refund.processed", { id: Number(queued.refundId), transaction_reference: r.reference, amount: 1500000, status: "processed" });
    expect(await payments.handleWebhook("paystack", ev.raw, ev.headers)).toMatchObject({ status: 200 });
    const p = await payment(r.reference);
    expect(p.status).toBe("refunded");
    const b = await balance(U);
    expect(b.available).toBeGreaterThanOrEqual(0);
    const replay = fake.event("refund.processed", { id: Number(queued.refundId), transaction_reference: r.reference, amount: 1500000, status: "processed", note: "redelivery" });
    await payments.handleWebhook("paystack", replay.raw, replay.headers);
    expect(await balance(U)).toEqual(b);
    expect(await as(U, "app_billing", (tx) => billing.reconcile(tx))).toEqual([]);
  });
});

describe("mode separation", () => {
  it("refuses to run test payments against a database that holds live payment data", async () => {
    await owner((c) => c.query("UPDATE billing.payment_environment SET mode = 'live'"));
    await expect(payments.startCheckout(T.p, { email }, { topup: "credits_250" })).rejects.toThrow(AppError);
    await owner((c) => c.query("UPDATE billing.payment_environment SET mode = 'test'"));
  });
  it("live mode requires an approved price", async () => {
    const live = new PaystackGateway({ mode: "live", secretKey: "sk_live_" + "0".repeat(20), apiBase: fake.url });
    payments.setGatewayForTests(live);
    await owner((c) => c.query("UPDATE billing.payment_environment SET mode = 'live'"));
    await expect(payments.startCheckout(T.p, { email }, { plan: "builder" })).rejects.toThrow(/not been approved/);
    await owner((c) => c.query("UPDATE billing.payment_environment SET mode = 'test'"));
    payments.setGatewayForTests(new PaystackGateway({ mode: "test", secretKey: fake.secret, apiBase: fake.url }));
  });
});
