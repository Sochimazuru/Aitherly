/**
 * Payment readiness and the test → live transition: environment/database mismatches are caught before checkout,
 * the customer sees a neutral message, an operational alert is recorded once, and the 0024 transition keeps every
 * test row while ending test subscriptions at their period end.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { paymentReadiness as R, payments, PaystackGateway, AppError } from "@aitherly/core";
import { resetEnvForTests } from "@aitherly/config";
import { boot, newTenant, owner, type Tenant } from "./helpers";

const PROD_DB = "postgresql://app_login.cgavsbzsvwvbpsjdmjef:x@aws-0-eu-west-1.pooler.supabase.com:6543/postgres";
const STAGING_DB = "postgresql://app_login.jbjhkvvuhrxdzegmdeuo:x@aws-0-eu-west-1.pooler.supabase.com:6543/postgres";
const prodLive = {
  AITHERLY_ENV: "production" as const, PAYMENTS_PROVIDER: "paystack" as const, PAYSTACK_MODE: "live" as const, PAYSTACK_SECRET_KEY: "sk_live_abc", PAYSTACK_PUBLIC_KEY: "pk_live_abc",
  PAYSTACK_TEST_SECRET_KEY: undefined, PAYSTACK_TEST_PUBLIC_KEY: undefined, PAYMENTS_LIVE_APPROVED: true, WEB_URL: "https://app.theaitherly.com", DATABASE_URL: PROD_DB, PAYSTACK_CURRENCY: "NGN",
};
const failed = (c: R.ReadinessCheck[]) => c.filter((x) => !x.ok).map((x) => x.id);

describe("configuration readiness (pure)", () => {
  it("production live on the production database and origin is ready", () => {
    expect(failed(R.evaluatePaymentConfig(prodLive))).toEqual([]);
  });
  it("production in test mode is not ready", () => {
    expect(failed(R.evaluatePaymentConfig({ ...prodLive, PAYSTACK_MODE: "test", PAYSTACK_SECRET_KEY: undefined, PAYSTACK_PUBLIC_KEY: undefined, PAYSTACK_TEST_SECRET_KEY: "sk_test_a" }))).toContain("mode");
  });
  it("production pointed at the staging database is not ready", () => {
    expect(failed(R.evaluatePaymentConfig({ ...prodLive, DATABASE_URL: STAGING_DB }))).toEqual(["database"]);
  });
  it("wrong credential prefixes, missing approval, wrong origin and mixed keys are each caught", () => {
    expect(failed(R.evaluatePaymentConfig({ ...prodLive, PAYSTACK_SECRET_KEY: "sk_test_abc" }))).toContain("secret_key");
    expect(failed(R.evaluatePaymentConfig({ ...prodLive, PAYSTACK_PUBLIC_KEY: "pk_test_abc" }))).toContain("public_key");
    expect(failed(R.evaluatePaymentConfig({ ...prodLive, PAYMENTS_LIVE_APPROVED: false }))).toContain("live_approved");
    expect(failed(R.evaluatePaymentConfig({ ...prodLive, WEB_URL: "https://aitherly-web-git-staging-aitherly.vercel.app" }))).toContain("origin");
    expect(failed(R.evaluatePaymentConfig({ ...prodLive, PAYSTACK_TEST_SECRET_KEY: "sk_test_abc" }))).toContain("key_separation");
  });
  it("staging must stay in test mode on the staging database", () => {
    const staging = { ...prodLive, AITHERLY_ENV: "staging" as const, PAYSTACK_MODE: "test" as const, PAYSTACK_SECRET_KEY: undefined, PAYSTACK_PUBLIC_KEY: undefined,
      PAYSTACK_TEST_SECRET_KEY: "sk_test_a", PAYSTACK_TEST_PUBLIC_KEY: "pk_test_a", PAYMENTS_LIVE_APPROVED: false, WEB_URL: "https://aitherly-web-git-staging-aitherly.vercel.app", DATABASE_URL: STAGING_DB };
    expect(failed(R.evaluatePaymentConfig(staging))).toEqual([]);
    expect(failed(R.evaluatePaymentConfig({ ...staging, PAYSTACK_MODE: "live", PAYSTACK_SECRET_KEY: "sk_live_a", PAYMENTS_LIVE_APPROVED: true }))).toContain("mode");
    expect(failed(R.evaluatePaymentConfig({ ...staging, DATABASE_URL: PROD_DB }))).toEqual(["database"]);
    expect(failed(R.evaluatePaymentConfig({ ...staging, PAYSTACK_SECRET_KEY: "sk_live_a" }))).toContain("key_separation");
  });
  it("reads the project ref from pooler logins and direct hosts only", () => {
    expect(R.databaseProjectRef(PROD_DB)).toBe("cgavsbzsvwvbpsjdmjef");
    expect(R.databaseProjectRef("postgresql://postgres:x@db.jbjhkvvuhrxdzegmdeuo.supabase.co:5432/postgres")).toBe("jbjhkvvuhrxdzegmdeuo");
    expect(R.databaseProjectRef("postgresql://app_login:x@127.0.0.1:54329/aitherly")).toBeNull();
    expect(R.databaseProjectRef(undefined)).toBeNull();
  });
});

describe("checkout gate (database)", () => {
  let T: Tenant;
  const saved = { ...process.env };
  beforeAll(async () => {
    await boot();
    T = await newTenant("starter");
    Object.assign(process.env, { PAYMENTS_PROVIDER: "paystack", PAYSTACK_MODE: "test", PAYSTACK_TEST_SECRET_KEY: "sk_test_readiness", PAYSTACK_CURRENCY: "NGN" });
    resetEnvForTests();
    payments.setGatewayForTests(new PaystackGateway({ mode: "test", secretKey: "sk_test_readiness", apiBase: "http://127.0.0.1:9" }));
    await owner((c) => c.query("DELETE FROM billing.payment_environment"));
  });
  afterEach(() => R.resetReadinessCache());
  afterAll(async () => {
    payments.setGatewayForTests(undefined);
    for (const k of ["PAYMENTS_PROVIDER", "PAYSTACK_MODE", "PAYSTACK_TEST_SECRET_KEY", "PAYSTACK_CURRENCY"]) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
    resetEnvForTests();
    await owner((c) => c.query("DELETE FROM billing.payment_environment"));
  });

  it("is ready when the database has no marker or the same mode, with every published price matched", async () => {
    const r = await R.paymentReadiness();
    expect(failed(r.checks)).toEqual([]);
    expect(r.checks.find((c) => c.id === "prices")?.ok).toBe(true);
  });

  it("a database marked live refuses a test-mode checkout with a neutral message and one recorded alert", async () => {
    await owner((c) => c.query("INSERT INTO billing.payment_environment(mode) VALUES ('live')"));
    const r = await R.paymentReadiness();
    expect(failed(r.checks)).toEqual(["db_marker"]);
    for (let i = 0; i < 2; i++) {
      const err = await payments.quoteCheckout(T.p, { topup: "credits_250" }).catch((e) => e);
      expect(err).toBeInstanceOf(AppError);
      expect(err.message).toMatch(/temporarily unavailable.*Nothing has been charged/);
      expect(err.message).not.toMatch(/database|marker|live|test|cgav|supabase/i);
    }
    const alerts = await owner(async (c) => (await c.query("SELECT data FROM audit.events WHERE workspace_id = $1 AND action = 'billing.readiness_failed'", [T.workspaceId])).rows);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].data.failed).toEqual(["db_marker"]);
    expect(await owner(async (c) => Number((await c.query("SELECT count(*) FROM billing.payment WHERE workspace_id = $1", [T.workspaceId])).rows[0].count))).toBe(0);
    await owner((c) => c.query("DELETE FROM billing.payment_environment"));
  });

  it("a published price without a matching price row is caught", async () => {
    await owner((c) => c.query("UPDATE billing.topup_price SET amount_minor = amount_minor + 1 WHERE topup_key = 'credits_250' AND currency = 'USD'"));
    try {
      const r = await R.paymentReadiness();
      expect(r.checks.find((c) => c.id === "prices")).toMatchObject({ ok: false, detail: expect.stringContaining("topup:credits_250") });
    } finally {
      await owner((c) => c.query("UPDATE billing.topup_price SET amount_minor = amount_minor - 1 WHERE topup_key = 'credits_250' AND currency = 'USD'"));
    }
  });
});

describe("0024 billing.transition_payment_mode", () => {
  /** Runs inside one transaction that is rolled back, so other test files never see a live marker. */
  const inTx = (fn: (q: (sql: string, p?: unknown[]) => Promise<any[]>) => Promise<void>) => owner(async (c) => {
    await c.query("BEGIN");
    try { await fn(async (sql, p) => (await c.query(sql, p as any[])).rows); } finally { await c.query("ROLLBACK"); }
  });

  it("moves test → live once, keeps every test row and ends test subscriptions at period end", async () => {
    const T = await newTenant("starter");
    await inTx(async (q) => {
      await q("DELETE FROM billing.payment_environment");
      await q("INSERT INTO billing.payment_environment(mode) VALUES ('test')");
      await q(`INSERT INTO billing.payment(workspace_id, provider, mode, reference, kind, plan_key, amount_minor, currency, status) VALUES ($1,'paystack','test','ait-t-readiness','subscription','builder',3245000,'NGN','success')`, [T.workspaceId]);
      await q(`UPDATE billing.subscription SET plan_key = 'builder', status = 'active', provider = 'paystack', mode = 'test' WHERE workspace_id = $1`, [T.workspaceId]);
      const before = await q("SELECT period_end FROM billing.subscription WHERE workspace_id = $1", [T.workspaceId]);
      await q("SET LOCAL ROLE aitherly_owner");
      const [{ r }] = await q("SELECT billing.transition_payment_mode('live', 'test cutover') AS r");
      expect(r).toMatchObject({ changed: true, from: "test", mode: "live", test_subscriptions_ending: expect.any(Number) });
      expect(r.test_payments).toBeGreaterThanOrEqual(1);
      expect((await q("SELECT mode FROM billing.payment_environment"))[0].mode).toBe("live");
      const s = (await q("SELECT plan_key, status, mode, period_end FROM billing.subscription WHERE workspace_id = $1", [T.workspaceId]))[0];
      expect(s).toMatchObject({ plan_key: "builder", status: "non_renewing", mode: "test" });
      expect(String(s.period_end)).toBe(String(before[0].period_end));
      expect((await q("SELECT mode, status FROM billing.payment WHERE reference = 'ait-t-readiness'"))[0]).toEqual({ mode: "test", status: "success" });
      const t = await q("SELECT from_mode, to_mode, test_subscriptions FROM billing.payment_mode_transition");
      expect(t.at(-1)).toMatchObject({ from_mode: "test", to_mode: "live" });
      const [{ r: again }] = await q("SELECT billing.transition_payment_mode('live', 'again') AS r");
      expect(again).toEqual({ changed: false, mode: "live" });
    });
  });

  it("refuses an inconsistent database and anything but test → live", async () => {
    const T = await newTenant("starter");
    await expect(inTx(async (q) => {
      await q("DELETE FROM billing.payment_environment");
      await q("INSERT INTO billing.payment_environment(mode) VALUES ('test')");
      await q(`INSERT INTO billing.payment(workspace_id, provider, mode, reference, kind, topup_key, amount_minor, currency, status) VALUES ($1,'paystack','live','ait-l-odd','topup','credits_250',1,'NGN','success')`, [T.workspaceId]);
      await q("SET LOCAL ROLE aitherly_owner");
      await q("SELECT billing.transition_payment_mode('live', 'should fail')");
    })).rejects.toThrow(/already holds live payment rows/);
    await expect(inTx(async (q) => { await q("SET LOCAL ROLE aitherly_owner"); await q("SELECT billing.transition_payment_mode('test', 'nope')"); })).rejects.toThrow(/only the test → live/);
  });

  it("application roles cannot call it", async () => {
    await expect(inTx(async (q) => { await q("SET LOCAL ROLE app_billing"); await q("SELECT billing.transition_payment_mode('live', 'nope')"); })).rejects.toThrow(/permission denied/);
  });
});
