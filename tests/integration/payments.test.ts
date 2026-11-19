/**
 * Paystack payment lifecycle against a local contract server: checkout, server-side
 * verification, webhooks (signature, duplicates, replays), subscriptions, renewal, failed
 * renewal with grace period, cancellation, refunds and mode separation.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer, type Server } from "node:http";
import { billing, payments, fx, PaystackGateway, AppError } from "@aitherly/core";
import { paymentConfigIssues, resetEnvForTests } from "@aitherly/config";
import { boot, newTenant, owner, as, type Tenant } from "./helpers";
import { PaystackFake } from "./paystack-fake";

let fake: PaystackFake;
let T: Tenant;
const email = "founder@test.example";
const balance = (t: Tenant) => as(t, "app_billing", (tx) => billing.balance(tx));
const sub = (t: Tenant) => owner(async (c) => (await c.query("SELECT * FROM billing.subscription WHERE workspace_id = $1", [t.workspaceId])).rows[0]);
const payment = (ref: string) => owner(async (c) => (await c.query("SELECT * FROM billing.payment WHERE reference = $1", [ref])).rows[0]);

// Loopback stand-in for the exchange-rate source (ExchangeRate-API open access format). 1 USD = ₦1,250 keeps
// the catalogue's round numbers: Builder $24.00 → ₦30,000 (3,000,000 kobo), 250 credits $12.00 → ₦15,000.
let fxRate = 1250, fxUp = true, fxCalls = 0, fxSrv: Server;
/** Prices are shown in USD and collected in NGN: checkout goes through a quote, exactly like the UI. */
const checkout = async (t: Tenant, item: { plan?: string; topup?: string }, mail = email) => {
  const q = await payments.quoteCheckout(t.p, item);
  return payments.startCheckout(t.p, { email: mail }, item, q.fx?.rateId);
};

beforeAll(async () => {
  await boot();
  fxSrv = createServer((req, res) => {
    fxCalls++;
    if (!fxUp) return res.writeHead(503).end();
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ result: "success", base_code: "USD", time_last_update_unix: Math.floor(Date.now() / 1000) - 3600, rates: { USD: 1, NGN: fxRate } }));
  });
  await new Promise<void>((r) => fxSrv.listen(0, "127.0.0.1", r));
  Object.assign(process.env, { FX_API_BASE: `http://127.0.0.1:${(fxSrv.address() as { port: number }).port}`, PAYSTACK_CURRENCY: "NGN" });
  resetEnvForTests();
  fake = await new PaystackFake().start();
  payments.setGatewayForTests(new PaystackGateway({ mode: "test", secretKey: fake.secret, apiBase: fake.url }));
  await owner(async (c) => { await c.query("DELETE FROM billing.payment_environment"); await c.query("DELETE FROM billing.fx_rate"); });
  // The USD catalogue was retired for new purchases by 0026 (Blueprint is naira-native); reactivate it here so the
  // USD → NGN conversion path keeps its full coverage.
  await owner((c) => c.query("UPDATE billing.plan SET active = true WHERE key IN ('builder','studio'); UPDATE billing.topup SET active = true WHERE key IN ('credits_250','credits_1000')"));
  T = await newTenant("starter");
});
afterAll(async () => {
  await owner((c) => c.query("UPDATE billing.plan SET active = false WHERE key IN ('builder','studio'); UPDATE billing.topup SET active = false WHERE key IN ('credits_250','credits_1000')"));
  payments.setGatewayForTests(undefined); await fake.stop();
  delete process.env.FX_API_BASE; delete process.env.PAYSTACK_CURRENCY; resetEnvForTests();
  await new Promise((r) => fxSrv.close(r));
});

describe("configuration", () => {
  const base = { NODE_ENV: "development", WEB_URL: "http://localhost:3000", PAYMENTS_PROVIDER: "paystack", PAYMENTS_LIVE_APPROVED: false, FLUTTERWAVE_MODE: "test" as const };
  const keys = (v: Record<string, unknown>) => paymentConfigIssues({ ...base, ...v } as any).map((i) => i.key);
  it("test mode uses only PAYSTACK_TEST_* keys; live mode only PAYSTACK_* keys", () => {
    expect(paymentConfigIssues({ ...base, PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_test_x", PAYSTACK_TEST_PUBLIC_KEY: "pk_test_x" })).toEqual([]);
    expect(paymentConfigIssues({ ...base, PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_live_x", PAYSTACK_PUBLIC_KEY: "pk_live_x", PAYMENTS_LIVE_APPROVED: true, WEB_URL: "https://app.example.com" })).toEqual([]);
  });
  it("there is no fallback between modes: the selected mode's own secret key is required", () => {
    expect(keys({ PAYSTACK_MODE: "test", PAYSTACK_SECRET_KEY: "sk_live_x" })).toContain("PAYSTACK_TEST_SECRET_KEY");
    expect(keys({ PAYSTACK_MODE: "live", PAYSTACK_TEST_SECRET_KEY: "sk_test_x", PAYMENTS_LIVE_APPROVED: true, WEB_URL: "https://app.example.com" })).toContain("PAYSTACK_SECRET_KEY");
  });
  it("each key name accepts only its own kind of key, whatever the mode (mixing fails closed)", () => {
    expect(keys({ PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_live_x" })).toContain("PAYSTACK_TEST_SECRET_KEY");
    expect(keys({ PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_test_x", PAYSTACK_TEST_PUBLIC_KEY: "pk_live_x" })).toContain("PAYSTACK_TEST_PUBLIC_KEY");
    expect(keys({ PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_test_x", PAYMENTS_LIVE_APPROVED: true, WEB_URL: "https://app.example.com" })).toContain("PAYSTACK_SECRET_KEY");
    expect(keys({ PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_test_x", PAYSTACK_PUBLIC_KEY: "pk_test_x" })).toContain("PAYSTACK_PUBLIC_KEY");
  });
  it("a production service in test mode must not hold live keys at all", () => {
    expect(keys({ AITHERLY_ENV: "production", PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_test_x", PAYSTACK_SECRET_KEY: "sk_live_x" })).toContain("PAYSTACK_SECRET_KEY");
    expect(keys({ AITHERLY_ENV: "production", PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_test_x" })).toEqual([]);
  });
  it("live mode needs owner approval and a public https URL", () => {
    expect(keys({ PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_live_x" })).toEqual(expect.arrayContaining(["PAYMENTS_LIVE_APPROVED", "WEB_URL"]));
  });
  it("never echoes key values in messages", () => {
    const msgs = paymentConfigIssues({ ...base, PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_live_SECRETVALUE" }).map((i) => i.message).join(" ");
    expect(msgs).not.toContain("SECRETVALUE");
  });
  it("the adapter refuses keys from the other mode", () => {
    expect(() => new PaystackGateway({ mode: "live", secretKey: "sk_test_abc" })).toThrow(/does not match/);
  });
});

describe("checkout and verification", () => {
  let ref: string;
  it("creates a payment and a Paystack plan, and returns the hosted checkout URL", async () => {
    const r = await checkout(T, { plan: "builder" });
    ref = r.reference;
    expect(r.url).toMatch(/^https:\/\/checkout\.paystack\.com\//);
    expect(fake.calls).toEqual(expect.arrayContaining(["POST /plan", "POST /transaction/initialize"]));
    const p = await payment(ref);
    expect(p).toMatchObject({ status: "initialized", amount_minor: 3000000, currency: "NGN", mode: "test", kind: "subscription" });
    // The plan code is cached: a second checkout does not create another Paystack plan.
    await checkout(T, { plan: "builder" });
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
    const r = await checkout(T, { topup: "credits_250" });
    fake.settle(r.reference);
    const before = await balance(T);
    const ev = fake.chargeSuccess(r.reference);
    expect(await payments.handleWebhook("paystack", ev.raw, ev.headers)).toMatchObject({ status: 200, outcome: "payment success applied" });
    expect((await balance(T)).available - before.available).toBe(250);
  });

  it("an underpaid transaction is rejected and grants nothing", async () => {
    const r = await checkout(T, { topup: "credits_250" });
    fake.settle(r.reference).amount = 100;
    const before = await balance(T);
    expect(await payments.confirmPayment(r.reference, "return")).toEqual({ status: "failed", applied: false });
    expect(await balance(T)).toEqual(before);
    expect((await payment(r.reference)).failure_reason).toMatch(/less than/);
  });

  it("a failed card payment is recorded as failed", async () => {
    const r = await checkout(T, { topup: "credits_250" });
    fake.settle(r.reference, "failed");
    expect(await payments.confirmPayment(r.reference, "return")).toEqual({ status: "failed", applied: false });
  });

  it("a forged webhook for a reference that was never paid grants nothing (API re-verification)", async () => {
    const r = await checkout(T, { topup: "credits_250" });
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
    const r = await checkout(U, { plan: "studio" }, "u2@test.example");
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
    const r = await checkout(U, { topup: "credits_250" }, "u3@test.example");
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
    await owner(async (c) => { await c.query("UPDATE billing.payment_environment SET mode = 'live'"); await c.query("UPDATE billing.plan_price SET status = 'draft' WHERE plan_key = 'builder' AND currency = 'USD'"); });
    try { await expect(payments.startCheckout(T.p, { email }, { plan: "builder" })).rejects.toThrow(/not been approved/); }
    finally { await owner(async (c) => { await c.query("UPDATE billing.payment_environment SET mode = 'test'"); await c.query("UPDATE billing.plan_price SET status = 'approved' WHERE plan_key = 'builder' AND currency = 'USD'"); }); }
    payments.setGatewayForTests(new PaystackGateway({ mode: "test", secretKey: fake.secret, apiBase: fake.url }));
  });
});

describe("USD prices collected in NGN", () => {
  it("converts USD cents to kobo with integer arithmetic, rounding up to a whole Naira", () => {
    expect(fx.convertUsdCents(2400, "1250.00000000")).toBe(3_000_000);
    expect(fx.convertUsdCents(2400, "1543.21000000")).toBe(3_703_800); // ₦37,037.04 → ₦37,038
    expect(fx.convertUsdCents(1, "1543.21")).toBe(1_600);                 // ₦15.4321 → ₦16
    expect(fx.convertUsdCents(7900, "0.00000001")).toBe(100);              // never below one whole unit when > 0
  });

  it("the quote shows the USD price, the rate and source, and the exact amount checkout then sends to Paystack", async () => {
    await owner((c) => c.query("DELETE FROM billing.fx_rate"));
    fxRate = 1543.21;
    try {
    const q = await payments.quoteCheckout(T.p, { plan: "builder" });
    expect(q).toMatchObject({ priceAmountMinor: 2400, priceCurrency: "USD", amountMinor: 3_703_800, currency: "NGN" });
    expect(q.fx).toMatchObject({ rate: "1543.21000000", source: expect.stringMatching(/ExchangeRate-API/) });
    const before = fake.calls.length;
    const r = await payments.startCheckout(T.p, { email }, { plan: "builder" }, q.fx!.rateId);
    expect(r).toMatchObject({ amountMinor: q.amountMinor, currency: "NGN" });
    expect(fake.calls.slice(before)).toContain("POST /transaction/initialize");
    // Paystack received exactly the quoted amount (Paystack plans fix the amount; the plan was created for it).
    expect(fake.txns.get(r.reference)!.amount).toBe(3_703_800);
    expect(fake.txns.get(r.reference)!.currency).toBe("NGN");
    const p = await payment(r.reference);
    expect(p).toMatchObject({ amount_minor: 3_703_800, currency: "NGN", price_currency: "USD", price_amount_minor: 2400, fx_rate: 1543.21, fx_provider: "open-er-api" });
    expect(p.fx_fetched_at).not.toBeNull();
    } finally { fxRate = 1250; await owner((c) => c.query("DELETE FROM billing.fx_rate")); }
  });

  it("checkout refuses without the shown rate, with a foreign rate row, or with an expired one", async () => {
    await expect(payments.startCheckout(T.p, { email }, { topup: "credits_250" })).rejects.toThrow(/review the amount/);
    await expect(payments.startCheckout(T.p, { email }, { topup: "credits_250" }, "999999999")).rejects.toThrow(/no longer valid/);
    const q = await payments.quoteCheckout(T.p, { topup: "credits_250" });
    await owner((c) => c.query("UPDATE billing.fx_rate SET fetched_at = now() - interval '40 hours' WHERE id = $1", [q.fx!.rateId]));
    await expect(payments.startCheckout(T.p, { email }, { topup: "credits_250" }, q.fx!.rateId)).rejects.toThrow(/expired/);
  });

  it("uses one shared cached rate and does not call the source on every quote", async () => {
    await owner((c) => c.query("DELETE FROM billing.fx_rate"));
    const calls = fxCalls;
    const a = await payments.quoteCheckout(T.p, { plan: "builder" });
    const b = await payments.quoteCheckout(T.p, { topup: "credits_250" });
    expect(fxCalls - calls).toBe(1);
    expect(a.fx!.rateId).toBe(b.fx!.rateId);
  });

  it("source down: uses a cached rate younger than FX_MAX_AGE_HOURS, otherwise refuses checkout with a retry message", async () => {
    await owner((c) => c.query("UPDATE billing.fx_rate SET fetched_at = now() - interval '3 hours'"));
    fxUp = false;
    try {
      const q = await payments.quoteCheckout(T.p, { plan: "builder" });
      expect(q.amountMinor).toBe(3_000_000);
      await owner((c) => c.query("UPDATE billing.fx_rate SET fetched_at = now() - interval '40 hours'"));
      await expect(payments.quoteCheckout(T.p, { plan: "builder" })).rejects.toThrow(/exchange rate could not be confirmed/);
    } finally { fxUp = true; }
  });

  it("rejects an implausible jump from the source instead of charging it", async () => {
    await owner((c) => c.query("UPDATE billing.fx_rate SET fetched_at = now() - interval '2 hours'"));
    fxRate = 99999;
    try {
      const q = await payments.quoteCheckout(T.p, { plan: "builder" });
      expect(q.fx!.rate).toBe("1250.00000000"); // the cached rate, not the bad one
    } finally { fxRate = 1250; await owner((c) => c.query("DELETE FROM billing.fx_rate")); }
  });

  it("verification still requires the exact collected currency and at least the collected amount", async () => {
    const r = await checkout(T, { topup: "credits_250" });
    const t = fake.txns.get(r.reference)!;
    t.currency = "USD"; t.status = "success";
    expect(await payments.confirmPayment(r.reference, "return")).toMatchObject({ applied: false });
    expect((await payment(r.reference)).failure_reason).toMatch(/currency USD does not match NGN/);
  });
});
