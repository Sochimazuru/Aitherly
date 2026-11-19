/**
 * Payments service: the only path from a payment provider to entitlements and credits.
 *
 * Rules (owner brief, ADR-014 update):
 *  - A browser redirect is never proof of payment. Entitlements and credits are granted only
 *    after `gateway.verify(reference)` returns success for the exact amount and currency.
 *  - Webhooks are signature-verified on the raw body, de-duplicated by event id, and still
 *    re-verified with the provider API before anything is granted.
 *  - Grants are idempotent on the payment reference (credit_grant source_ref unique index).
 *  - One database holds one payment mode (test or live): billing.payment_environment.
 */
import { randomUUID } from "node:crypto";
import { env } from "@aitherly/config";
import { withTx, type Tx } from "@aitherly/db";
import { AppError } from "../errors";
import { recordAudit } from "../audit";
import { notify } from "../notify";
import { grantCredits, type Plan } from "../billing";
import type { Principal } from "../authz";
import { PaystackGateway } from "./paystack";
import { FlutterwaveGateway } from "./flutterwave";
import { GatewayError, type NormalizedEvent, type PaymentGateway, type VerifiedPayment } from "./types";
import { assertPaymentsReady } from "./readiness";
import { PRICE_CURRENCY, convertUsdCents, currentRate, fxSource, lockedRate } from "./fx";

export const GRACE_DAYS = 3;
const g = globalThis as unknown as { __aitherlyGateway?: PaymentGateway | null; __aitherlyGatewayOverride?: PaymentGateway | null };

/** The configured real gateway, or null when PAYMENTS_PROVIDER=mock. */
export function activeGateway(): PaymentGateway | null {
  if (g.__aitherlyGatewayOverride !== undefined) return g.__aitherlyGatewayOverride;
  if (g.__aitherlyGateway !== undefined) return g.__aitherlyGateway;
  const e = env();
  if (e.PAYMENTS_PROVIDER === "paystack") {
    // Each mode uses only its own pair of keys: test → PAYSTACK_TEST_*, live → PAYSTACK_*. No fallback.
    const live = e.PAYSTACK_MODE === "live";
    const secretKey = live ? e.PAYSTACK_SECRET_KEY : e.PAYSTACK_TEST_SECRET_KEY;
    const publicKey = live ? e.PAYSTACK_PUBLIC_KEY : e.PAYSTACK_TEST_PUBLIC_KEY;
    if (!secretKey) throw new GatewayError("paystack", `${live ? "PAYSTACK_SECRET_KEY" : "PAYSTACK_TEST_SECRET_KEY"} is not configured for PAYSTACK_MODE=${e.PAYSTACK_MODE}`);
    g.__aitherlyGateway = new PaystackGateway({ mode: e.PAYSTACK_MODE, secretKey, publicKey, webhookSecret: e.PAYSTACK_WEBHOOK_SECRET, apiBase: e.PAYSTACK_API_BASE });
  } else if (e.PAYMENTS_PROVIDER === "flutterwave") {
    g.__aitherlyGateway = new FlutterwaveGateway({ mode: e.FLUTTERWAVE_MODE, secretKey: e.FLUTTERWAVE_SECRET_KEY!, publicKey: e.FLUTTERWAVE_PUBLIC_KEY, webhookHash: e.FLUTTERWAVE_WEBHOOK_HASH!, apiBase: e.FLUTTERWAVE_API_BASE });
  } else g.__aitherlyGateway = null;
  return g.__aitherlyGateway;
}
/** Tests only: inject a gateway (e.g. pointed at a local contract server). */
export function setGatewayForTests(gw: PaymentGateway | null | undefined) { g.__aitherlyGatewayOverride = gw; }

export function paymentCurrency(gw: PaymentGateway) {
  return gw.id === "paystack" ? env().PAYSTACK_CURRENCY : "NGN";
}

/**
 * Live money on the staging review deployment is limited to named reviewer accounts (PAYMENTS_LIVE_REVIEWERS).
 * Unset means nobody, so a review deployment never exposes a public live checkout. Production is governed by the
 * normal live gate (PAYMENTS_LIVE_APPROVED); local builds cannot run live at all (live needs a public https WEB_URL).
 */
export function liveCheckoutAllowed(mode: "test" | "live", stage: string, reviewers: string | undefined, email: string): boolean {
  if (mode !== "live" || stage !== "staging") return true;
  const allowed = (reviewers ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}
export function assertLiveCheckoutAllowed(gw: PaymentGateway, email: string) {
  const e = env();
  if (!liveCheckoutAllowed(gw.mode, e.AITHERLY_ENV, e.PAYMENTS_LIVE_REVIEWERS, email)) {
    throw new AppError("forbidden", "Live checkout on this review environment is limited to approved reviewer accounts.");
  }
}

/** Fail closed when this database already holds payment data from the other mode. */
export async function assertPaymentMode(gw: PaymentGateway) {
  await withTx({ role: "app_billing" }, async (tx) => {
    const row = await tx.maybe<{ mode: string }>("SELECT mode FROM billing.payment_environment");
    if (!row) { await tx.query("INSERT INTO billing.payment_environment(mode) VALUES ($1) ON CONFLICT DO NOTHING", [gw.mode]); return; }
    if (row.mode !== gw.mode) {
      throw new AppError("internal", `This database holds ${row.mode} payment data but payments are configured for ${gw.mode} mode. Use a separate database for each mode.`);
    }
  });
}

interface PriceRow { amount_minor: string; currency: string; status: string; price_version: string }

/**
 * The catalogue price. Items priced in the collection currency (the naira Blueprint catalogue) are charged as listed,
 * with no conversion; USD-priced items are converted at the shown rate. Inactive or retired items cannot be bought.
 */
async function priceFor(tx: Tx, gw: PaymentGateway, item: { plan?: string; topup?: string }) {
  const collect = paymentCurrency(gw);
  const row = await tx.as("app_billing", async () => {
    const active = item.plan
      ? await tx.maybe<{ active: boolean; currency: string }>("SELECT active, currency FROM billing.plan WHERE key = $1", [item.plan])
      : await tx.maybe<{ active: boolean; currency: string }>("SELECT active, currency FROM billing.topup WHERE key = $1", [item.topup]);
    if (!active || !active.active) return null;
    const q = (cur: string) => item.plan
      ? tx.maybe<PriceRow>("SELECT amount_minor, currency, status, price_version FROM billing.plan_price WHERE plan_key = $1 AND currency = $2 AND interval = 'monthly'", [item.plan, cur])
      : tx.maybe<PriceRow>("SELECT amount_minor, currency, status, price_version FROM billing.topup_price WHERE topup_key = $1 AND currency = $2", [item.topup, cur]);
    return (active.currency === collect ? await q(collect) : null) ?? await q(PRICE_CURRENCY);
  });
  if (!row || row.status === "retired") throw new AppError("conflict", "This option is not available for purchase yet.");
  if (gw.mode === "live" && row.status !== "approved") throw new AppError("conflict", "This price has not been approved for live payments.");
  const amount = Number(row.amount_minor);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new AppError("conflict", "This plan has no paid price.");
  return { amountMinor: amount, currency: row.currency, priceVersion: row.price_version };
}

async function providerPlanCode(tx: Tx, gw: PaymentGateway, plan: Plan, amountMinor: number, currency: string) {
  const existing = await tx.as("app_billing", () => tx.maybe<{ provider_code: string }>(
    `SELECT provider_code FROM billing.provider_plan WHERE provider = $1 AND mode = $2 AND plan_key = $3 AND currency = $4 AND interval = 'monthly' AND amount_minor = $5`,
    [gw.id, gw.mode, plan.key, currency, amountMinor]));
  if (existing) return existing.provider_code;
  const code = await gw.ensurePlan({ planKey: plan.key, name: plan.name, amountMinor, currency, interval: "monthly" });
  await tx.as("app_billing", () => tx.query(
    `INSERT INTO billing.provider_plan(provider, mode, plan_key, currency, interval, amount_minor, provider_code) VALUES ($1,$2,$3,$4,'monthly',$5,$6) ON CONFLICT DO NOTHING`,
    [gw.id, gw.mode, plan.key, currency, amountMinor, code]));
  return code;
}

/** What the buyer will pay: the USD price and, when collected in another currency, the converted amount and rate. */
export interface CheckoutQuote {
  priceAmountMinor: number; priceCurrency: string; amountMinor: number; currency: string;
  fx: { rateId: string; rate: string; source: string; sourceUrl: string; fetchedAt: string; sourceUpdatedAt: string | null } | null;
}

/** A quote for the checkout dialog. Prices come from the USD catalogue; conversion uses the shared cached rate. */
export async function quoteCheckout(principal: Principal, item: { plan?: string; topup?: string }): Promise<CheckoutQuote> {
  const gw = activeGateway();
  if (!gw) throw new AppError("conflict", "Online payments are not enabled in this environment.");
  if (!!item.plan === !!item.topup) throw new AppError("validation_failed", "Choose a plan or a credit pack.");
  await assertPaymentsReady({ workspaceId: principal.workspaceId, userId: principal.userId });
  const price = await withTx({ role: "app_billing", workspaceId: principal.workspaceId, userId: principal.userId }, (tx) => priceFor(tx, gw, item));
  const currency = paymentCurrency(gw);
  if (currency === price.currency) return { priceAmountMinor: price.amountMinor, priceCurrency: price.currency, amountMinor: price.amountMinor, currency, fx: null };
  const rate = await currentRate(currency);
  return { priceAmountMinor: price.amountMinor, priceCurrency: PRICE_CURRENCY, amountMinor: convertUsdCents(price.amountMinor, rate.rate), currency,
    fx: { rateId: rate.id, rate: rate.rate, source: fxSource().label, sourceUrl: fxSource().attribution, fetchedAt: rate.fetchedAt, sourceUpdatedAt: rate.sourceUpdatedAt } };
}

/**
 * Create a payment attempt and return the provider's hosted checkout URL. When collection differs from the
 * pricing currency, `fxRateId` must be the rate the buyer was shown (quoteCheckout); the amount is recomputed
 * from exactly that rate, so what was shown is what is charged, and it is recorded on the payment.
 */
export async function startCheckout(principal: Principal, user: { email: string }, item: { plan?: string; topup?: string }, fxRateId?: string | null): Promise<{ url: string; reference: string; mode: string; amountMinor: number; currency: string }> {
  const gw = activeGateway();
  if (!gw) throw new AppError("conflict", "Online payments are not enabled in this environment.");
  assertLiveCheckoutAllowed(gw, user.email);
  if (!!item.plan === !!item.topup) throw new AppError("validation_failed", "Choose a plan or a credit pack.");
  await assertPaymentsReady({ workspaceId: principal.workspaceId, userId: principal.userId });
  await assertPaymentMode(gw);
  const reference = `ait-${gw.mode === "test" ? "t" : "l"}-${randomUUID().replace(/-/g, "")}`;
  const currency = paymentCurrency(gw);
  const { checkoutUrl, amountMinor } = await withTx({ role: "app_billing", workspaceId: principal.workspaceId, userId: principal.userId }, async (tx) => {
    const price = await priceFor(tx, gw, item);
    let fx: Awaited<ReturnType<typeof lockedRate>> | null = null;
    if (currency !== price.currency) {
      if (!fxRateId) throw new AppError("conflict", "Please review the amount in your currency before paying.");
      fx = await lockedRate(tx, fxRateId, currency);
    }
    const amountMinor = fx ? convertUsdCents(price.amountMinor, fx.rate) : price.amountMinor;
    let planCode: string | undefined;
    if (item.plan) {
      const plan = await tx.as("app_billing", () => tx.maybe<Plan>("SELECT * FROM billing.plan WHERE key = $1", [item.plan]));
      if (!plan) throw new AppError("not_found", "Plan not found");
      planCode = await providerPlanCode(tx, gw, plan, amountMinor, currency);
    }
    await tx.as("app_billing", () => tx.query(
      `INSERT INTO billing.payment(workspace_id, provider, mode, reference, kind, plan_key, topup_key, amount_minor, currency, customer_email, created_by,
         price_currency, price_amount_minor, fx_rate, fx_provider, fx_fetched_at, fx_source_updated_at)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::numeric, $14, $15, $16)`,
      [gw.id, gw.mode, reference, item.plan ? "subscription" : "topup", item.plan ?? null, item.topup ?? null, amountMinor, currency, user.email, principal.userId,
       price.currency, price.amountMinor, fx?.rate ?? null, fx?.provider ?? null, fx?.fetchedAt ?? null, fx?.sourceUpdatedAt ?? null]));
    await recordAudit(tx, { action: "billing.checkout_started", actorKind: "user", actorId: principal.userId, targetKind: "payment", targetId: reference,
      data: { provider: gw.id, mode: gw.mode, plan: item.plan ?? null, topup: item.topup ?? null, amount_minor: amountMinor, currency, price_amount_minor: price.amountMinor,
        price_currency: price.currency, fx_rate: fx?.rate ?? null, fx_rate_id: fx?.id ?? null, price_version: price.priceVersion } });
    const init = await gw.initialize({
      reference, email: user.email, amountMinor, currency, planCode,
      callbackUrl: `${env().WEB_URL.replace(/\/$/, "")}/dashboard/billing/return?reference=${encodeURIComponent(reference)}`,
      metadata: { workspace_id: principal.workspaceId, kind: item.plan ? "subscription" : "topup", item: item.plan ?? item.topup ?? "", mode: gw.mode,
        price: `${(price.amountMinor / 100).toFixed(2)} ${price.currency}`, ...(fx ? { fx_rate: fx.rate } : {}) },
    });
    return { checkoutUrl: init.checkoutUrl, amountMinor };
  });
  return { url: checkoutUrl, reference, mode: gw.mode, amountMinor, currency };
}

type PaymentRow = { id: string; workspace_id: string; status: string; kind: string; plan_key: string | null; topup_key: string | null; amount_minor: string; currency: string; provider: string; mode: string };

/**
 * Verify a payment with the provider and, if it succeeded for the expected amount, apply
 * entitlements and credits exactly once. Safe to call from the return page and webhooks.
 */
export async function confirmPayment(reference: string, via: "return" | "webhook" | "reconcile"): Promise<{ status: string; applied: boolean }> {
  const gw = activeGateway();
  if (!gw) throw new AppError("conflict", "Online payments are not enabled in this environment.");
  const ws = await withTx({ role: "app_billing" }, (tx) => tx.maybe<{ payment_workspace: string | null }>("SELECT billing.payment_workspace($1)", [reference]));
  const workspaceId = ws?.payment_workspace;
  if (!workspaceId) throw new AppError("not_found", "Payment not found");
  const v = await gw.verify(reference);
  return withTx({ role: "app_billing", workspaceId }, async (tx) => {
    const p = await tx.maybe<PaymentRow>("SELECT * FROM billing.payment WHERE reference = $1 FOR UPDATE", [reference]);
    if (!p) throw new AppError("not_found", "Payment not found");
    if (p.provider !== gw.id || p.mode !== gw.mode) throw new AppError("conflict", "Payment belongs to a different provider configuration.");
    if (p.status === "success" || p.status === "refunded" || p.status === "partially_refunded") return { status: p.status, applied: false };
    if (v.status !== "success") {
      if (v.status === "failed" || v.status === "abandoned") {
        await tx.query("UPDATE billing.payment SET status = $2, failure_reason = $3, verified_at = now() WHERE id = $1", [p.id, v.status, v.gatewayResponse?.slice(0, 200) ?? null]);
      }
      return { status: v.status === "pending" ? "pending" : v.status, applied: false };
    }
    const mismatch = mismatchReason(p, v, workspaceId);
    if (mismatch) {
      await tx.query("UPDATE billing.payment SET status = 'failed', failure_reason = $2, verified_at = now() WHERE id = $1", [p.id, mismatch]);
      await recordAudit(tx, { action: "billing.payment_rejected", actorKind: "system", targetKind: "payment", targetId: reference, data: { reason: mismatch, via } });
      return { status: "failed", applied: false };
    }
    await tx.query(`UPDATE billing.payment SET status = 'success', verified_at = now(), paid_at = coalesce($2::timestamptz, now()), provider_txn_id = $3, channel = $4, fees_minor = $5 WHERE id = $1`,
      [p.id, v.paidAt, v.providerTxnId, v.channel, v.feesMinor]);
    await applyEntitlement(tx, gw, p, v, reference);
    await recordAudit(tx, { action: "billing.payment_verified", actorKind: "system", targetKind: "payment", targetId: reference,
      data: { via, provider: gw.id, mode: gw.mode, amount_minor: v.amountMinor, currency: v.currency, kind: p.kind } });
    return { status: "success", applied: true };
  });
}

function mismatchReason(p: PaymentRow, v: VerifiedPayment, workspaceId: string): string | null {
  if (v.reference !== String((p as any).reference ?? v.reference)) return "reference mismatch";
  if (v.currency !== p.currency) return `currency ${v.currency} does not match ${p.currency}`;
  if (v.amountMinor < Number(p.amount_minor)) return `amount ${v.amountMinor} is less than ${p.amount_minor}`;
  const metaWs = v.metadata?.workspace_id;
  if (metaWs && metaWs !== workspaceId) return "workspace mismatch";
  return null;
}

async function applyEntitlement(tx: Tx, gw: PaymentGateway, p: PaymentRow, v: VerifiedPayment, reference: string) {
  const testTag = gw.mode === "test" ? " (test payment)" : "";
  if (p.kind === "topup" && p.topup_key) {
    const t = await tx.one<{ credits: number; expires_days: number | null; name: string; kind: string }>("SELECT * FROM billing.topup WHERE key = $1", [p.topup_key]);
    if (t.kind === "blueprint_credits") {
      // Blueprint credits are their own ledger (never mixed with AI credits), idempotent on the payment reference.
      await tx.query(`INSERT INTO blueprint.credit_ledger(workspace_id, delta, reason, ref)
        VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, 'purchase', $2) ON CONFLICT DO NOTHING`, [t.credits, `payment:${reference}`]);
      await notify(tx, { kind: "billing.payment_succeeded", title: `Payment received: ${t.name}`, body: `${t.credits} blueprint credit${t.credits === 1 ? " was" : "s were"} added. They never expire${testTag}.`, link: "/dashboard/billing" }, "app_billing");
      return;
    }
    await grantCredits(tx, { bucket: "topup", amount: t.credits, expiresAt: t.expires_days ? new Date(Date.now() + t.expires_days * 864e5) : null,
      source: `${gw.id}:payment`, sourceRef: reference, memo: `Credit pack: ${t.name}${testTag}` });
    await notify(tx, { kind: "billing.payment_succeeded", title: `Payment received: ${t.name}`, body: `${t.credits} credits were added${testTag}.`, link: "/billing" }, "app_billing");
    return;
  }
  if (p.plan_key) {
    const plan = await tx.one<Plan>("SELECT * FROM billing.plan WHERE key = $1", [p.plan_key]);
    const start = new Date();
    const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);
    await tx.query(`UPDATE billing.subscription SET plan_key = $1, status = 'active', provider = $2, mode = $3, provider_ref = $4,
                      provider_customer_code = coalesce($5, provider_customer_code), period_start = $6::date, period_end = $7::date,
                      grace_until = NULL, cancelled_at = NULL, updated_at = now()`,
      [plan.key, gw.id, gw.mode, reference, v.customerCode, start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)]);
    await tx.as("app_core", () => tx.query("UPDATE core.workspace SET plan_key = $1", [plan.key]));
    if (plan.monthly_credits > 0) await grantCredits(tx, { bucket: "monthly", amount: plan.monthly_credits, expiresAt: new Date(end.getTime() + 864e5),
      source: `${gw.id}:payment`, sourceRef: reference, memo: `${plan.name} plan allowance${testTag}` });
    const bp = Number((plan as Plan & { blueprint_monthly?: number }).blueprint_monthly ?? 0);
    await notify(tx, { kind: "billing.payment_succeeded", title: p.kind === "renewal" ? `${plan.name} plan renewed` : `You are on the ${plan.name} plan`,
      body: bp > 0 ? `${bp} blueprints a month are included until ${end.toISOString().slice(0, 10)}${testTag}.` : `${plan.monthly_credits} credits were added for this billing period${testTag}.`,
      link: bp > 0 ? "/dashboard/billing" : "/billing" }, "app_billing");
  }
}

/** Renewal charges are created by the provider with their own references. */
async function recordRenewal(gw: PaymentGateway, ev: NormalizedEvent): Promise<string> {
  if (!ev.reference || !ev.customerCode) return "ignored: renewal without reference or customer";
  const ws = await withTx({ role: "app_billing" }, (tx) => tx.maybe<{ customer_workspace: string | null }>("SELECT billing.customer_workspace($1, $2)", [gw.id, ev.customerCode]));
  if (!ws?.customer_workspace) return "ignored: unknown customer";
  const v = await gw.verify(ev.reference);
  if (v.status !== "success") return `ignored: verification status ${v.status}`;
  const workspaceId = ws.customer_workspace;
  const sub = await withTx({ role: "app_billing", workspaceId }, (tx) => tx.maybe<{ plan_key: string }>("SELECT plan_key FROM billing.subscription"));
  if (!sub) return "ignored: no subscription";
  await withTx({ role: "app_billing", workspaceId }, (tx) => tx.query(
    `INSERT INTO billing.payment(workspace_id, provider, mode, reference, kind, plan_key, amount_minor, currency, status)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, 'renewal', $4, $5, $6, 'initialized') ON CONFLICT (reference) DO NOTHING`,
    [gw.id, gw.mode, ev.reference, sub.plan_key, v.amountMinor, v.currency]));
  const r = await confirmPayment(ev.reference, "webhook");
  return `renewal ${r.status}${r.applied ? " applied" : ""}`;
}

/** Process a provider webhook. Returns an HTTP status for the provider. */
export async function handleWebhook(provider: "paystack" | "flutterwave", rawBody: string, headers: Headers): Promise<{ status: number; outcome: string }> {
  const gw = activeGateway();
  if (!gw || gw.id !== provider) return { status: 404, outcome: "provider not enabled" };
  if (rawBody.length > 512 * 1024) return { status: 413, outcome: "too large" };
  if (!gw.verifyWebhook(rawBody, headers)) return { status: 401, outcome: "invalid signature" };
  let ev: NormalizedEvent;
  try { ev = gw.parseWebhook(rawBody); } catch { return { status: 400, outcome: "malformed" }; }
  const fresh = await withTx({ role: "app_billing" }, (tx) => tx.one<{ record_provider_event: boolean }>(
    "SELECT billing.record_provider_event($1, $2, $3, $4, $5::jsonb)", [gw.id, ev.id, ev.providerType, gw.mode, JSON.stringify({ type: ev.type, reference: ev.reference ?? null, subscription: ev.subscriptionCode ?? null })]));
  if (!fresh.record_provider_event) return { status: 200, outcome: "duplicate" };
  try {
    const { outcome, workspaceId } = await dispatch(gw, ev);
    await withTx({ role: "app_billing" }, (tx) => tx.query("SELECT billing.finish_provider_event($1, $2, $3, $4)", [gw.id, ev.id, workspaceId, outcome.slice(0, 200)]));
    return { status: 200, outcome };
  } catch (e) {
    // Release the event so the provider's retry is processed; report failure without details.
    await withTx({ role: "app_billing" }, (tx) => tx.query("SELECT billing.forget_provider_event($1, $2)", [gw.id, ev.id]));
    console.error(`[payments] ${gw.id} webhook ${ev.providerType} failed: ${e instanceof GatewayError || e instanceof AppError ? e.message : (e as Error).name}`);
    return { status: 500, outcome: "error" };
  }
}

async function wsForSubscription(gw: PaymentGateway, ev: NormalizedEvent): Promise<string | null> {
  return withTx({ role: "app_billing" }, async (tx) => {
    if (ev.subscriptionCode) {
      const r = await tx.maybe<{ subscription_workspace: string | null }>("SELECT billing.subscription_workspace($1, $2)", [gw.id, ev.subscriptionCode]);
      if (r?.subscription_workspace) return r.subscription_workspace;
    }
    if (ev.customerCode) {
      const r = await tx.maybe<{ customer_workspace: string | null }>("SELECT billing.customer_workspace($1, $2)", [gw.id, ev.customerCode]);
      if (r?.customer_workspace) return r.customer_workspace;
    }
    return null;
  });
}

async function dispatch(gw: PaymentGateway, ev: NormalizedEvent): Promise<{ outcome: string; workspaceId: string | null }> {
  switch (ev.type) {
    case "payment.succeeded": {
      if (!ev.reference) return { outcome: "ignored: no reference", workspaceId: null };
      const known = await withTx({ role: "app_billing" }, (tx) => tx.maybe<{ payment_workspace: string | null }>("SELECT billing.payment_workspace($1)", [ev.reference]));
      if (known?.payment_workspace) {
        const r = await confirmPayment(ev.reference, "webhook");
        return { outcome: `payment ${r.status}${r.applied ? " applied" : ""}`, workspaceId: known.payment_workspace };
      }
      const outcome = await recordRenewal(gw, ev);
      return { outcome, workspaceId: await wsForSubscription(gw, ev) };
    }
    case "payment.failed": {
      if (ev.reference) await confirmPayment(ev.reference, "webhook").catch(() => null);
      return { outcome: "payment failed recorded", workspaceId: null };
    }
    case "subscription.created": {
      const workspaceId = await wsForSubscription(gw, ev);
      if (!workspaceId) return { outcome: "ignored: unknown customer", workspaceId: null };
      await withTx({ role: "app_billing", workspaceId }, (tx) => tx.query(
        `UPDATE billing.subscription SET provider_subscription_code = $1, provider_email_token = $2, next_payment_at = $3, updated_at = now()
         WHERE provider = $4`, [ev.subscriptionCode, ev.emailToken ?? null, ev.nextPaymentAt ?? null, gw.id]));
      return { outcome: "subscription linked", workspaceId };
    }
    case "subscription.not_renewing":
    case "subscription.disabled": {
      const workspaceId = await wsForSubscription(gw, ev);
      if (!workspaceId) return { outcome: "ignored: unknown subscription", workspaceId: null };
      await withTx({ role: "app_billing", workspaceId }, async (tx) => {
        await tx.query(`UPDATE billing.subscription SET status = CASE WHEN status = 'cancelled' THEN status ELSE 'non_renewing' END,
                          cancelled_at = coalesce(cancelled_at, now()), updated_at = now()`);
        await notify(tx, { kind: "billing.subscription_ending", title: "Your subscription will not renew", body: "Your plan stays active until the end of the current billing period, then moves to Starter.", link: "/billing" }, "app_billing");
        await recordAudit(tx, { action: "billing.subscription_disabled", actorKind: "system", data: { provider: gw.id, event: ev.providerType } });
      });
      return { outcome: "subscription set to end at period end", workspaceId };
    }
    case "invoice.payment_failed": {
      const workspaceId = await wsForSubscription(gw, ev);
      if (!workspaceId) return { outcome: "ignored: unknown subscription", workspaceId: null };
      await withTx({ role: "app_billing", workspaceId }, async (tx) => {
        await tx.query(`UPDATE billing.subscription SET status = 'past_due', grace_until = coalesce(grace_until, now() + make_interval(days => $1)), updated_at = now()`, [GRACE_DAYS]);
        await notify(tx, { kind: "billing.payment_failed", title: "We could not renew your plan", body: `The renewal payment failed. Update your payment method within ${GRACE_DAYS} days to keep your plan.`, link: "/billing" }, "app_billing");
      });
      return { outcome: "subscription past due (grace period started)", workspaceId };
    }
    case "refund.processed": case "refund.failed": case "refund.pending": {
      if (!ev.reference) return { outcome: "ignored: refund without reference", workspaceId: null };
      const known = await withTx({ role: "app_billing" }, (tx) => tx.maybe<{ payment_workspace: string | null }>("SELECT billing.payment_workspace($1)", [ev.reference]));
      const workspaceId = known?.payment_workspace ?? null;
      if (!workspaceId) return { outcome: "ignored: unknown payment", workspaceId: null };
      const outcome = await applyRefundEvent(workspaceId, gw, ev);
      return { outcome, workspaceId };
    }
    default:
      return { outcome: `ignored ${ev.providerType}`, workspaceId: null };
  }
}

async function applyRefundEvent(workspaceId: string, gw: PaymentGateway, ev: NormalizedEvent): Promise<string> {
  return withTx({ role: "app_billing", workspaceId }, async (tx) => {
    const p = await tx.one<PaymentRow & { refunded_minor: string }>("SELECT * FROM billing.payment WHERE reference = $1 FOR UPDATE", [ev.reference]);
    const status = ev.type === "refund.processed" ? "processed" : ev.type === "refund.failed" ? "failed" : "pending";
    const amount = Math.min(Number(ev.amountMinor ?? p.amount_minor), Number(p.amount_minor) - Number(p.refunded_minor));
    const existing = ev.refundId ? await tx.maybe<{ id: string; status: string }>("SELECT id, status FROM billing.refund WHERE provider_refund_id = $1", [ev.refundId]) : null;
    if (existing?.status === "processed") return "refund already processed";
    const refundId = existing?.id ?? (await tx.one<{ id: string }>(
      `INSERT INTO billing.refund(workspace_id, payment_id, provider_refund_id, amount_minor, status)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, 'pending') RETURNING id`, [p.id, ev.refundId ?? null, Math.max(1, amount)])).id;
    if (status !== "processed") {
      await tx.query("UPDATE billing.refund SET status = $2 WHERE id = $1", [refundId, status]);
      return `refund ${status}`;
    }
    // Reverse unspent credits from this payment's grant in proportion to the refunded share.
    const grant = await tx.maybe<{ id: string; amount: number }>("SELECT id, amount FROM billing.credit_grant WHERE source_ref = $1", [ev.reference]);
    let reversed = 0;
    if (grant && amount > 0) {
      const share = Math.ceil(grant.amount * (amount / Number(p.amount_minor)));
      reversed = (await tx.one<{ reverse_grant: number }>("SELECT billing.reverse_grant($1, $2, $3)", [grant.id, share, `Refund ${ev.refundId ?? ""}`.trim()])).reverse_grant;
    }
    const refundedTotal = Number(p.refunded_minor) + amount;
    await tx.query("UPDATE billing.refund SET status = 'processed', processed_at = now(), credits_reversed = $2 WHERE id = $1", [refundId, reversed]);
    await tx.query("UPDATE billing.payment SET refunded_minor = $2, status = $3 WHERE id = $1",
      [p.id, refundedTotal, refundedTotal >= Number(p.amount_minor) ? "refunded" : "partially_refunded"]);
    if (p.kind !== "topup" && refundedTotal >= Number(p.amount_minor)) {
      await tx.query("UPDATE billing.subscription SET status = 'cancelled', cancelled_at = coalesce(cancelled_at, now()), updated_at = now() WHERE provider_ref = $1", [ev.reference]);
    }
    await notify(tx, { kind: "billing.refund_processed", title: "Refund processed", body: `${formatMinor(amount, p.currency)} was refunded. ${reversed} unused credits were removed.`, link: "/billing" }, "app_billing");
    await recordAudit(tx, { action: "billing.refund_processed", actorKind: "system", targetKind: "payment", targetId: ev.reference, data: { amount_minor: amount, credits_reversed: reversed } });
    return `refund processed (${reversed} credits reversed)`;
  });
}

/** Owner action: stop renewal at the end of the current period. */
export async function cancelSubscription(principal: Principal) {
  const gw = activeGateway();
  return withTx({ role: "app_billing", workspaceId: principal.workspaceId, userId: principal.userId }, async (tx) => {
    const s = await tx.one<{ status: string; provider: string; provider_subscription_code: string | null; provider_email_token: string | null; period_end: string }>("SELECT * FROM billing.subscription FOR UPDATE");
    if (s.status === "cancelled" || s.status === "non_renewing") return { status: s.status, endsOn: s.period_end };
    if (s.provider !== "mock") {
      if (!gw || gw.id !== s.provider) throw new AppError("conflict", "The payment provider for this subscription is not enabled.");
      if (!s.provider_subscription_code || !s.provider_email_token) throw new AppError("conflict", "The subscription is still being set up by the payment provider. Try again in a minute.");
      await gw.cancelSubscription(s.provider_subscription_code, s.provider_email_token);
    }
    await tx.query("UPDATE billing.subscription SET status = 'non_renewing', cancelled_at = now(), updated_at = now()");
    await recordAudit(tx, { action: "billing.subscription_cancelled", actorKind: "user", actorId: principal.userId, data: { provider: s.provider } });
    await notify(tx, { kind: "billing.subscription_ending", title: "Your plan will not renew", body: `It stays active until ${s.period_end}, then moves to Starter.`, link: "/billing" }, "app_billing");
    return { status: "non_renewing", endsOn: s.period_end };
  });
}

/**
 * Worker sweep: end subscriptions whose period has finished without renewal, and those past
 * their grace period after a failed renewal. Moves the workspace to the free Starter plan.
 */
export async function sweepSubscriptions(): Promise<number> {
  // RLS hides every subscription without a workspace context, so due ids come from a definer function.
  const rows = await withTx({ role: "app_billing" }, (tx) => tx.many<{ workspace_id: string }>("SELECT billing.subscriptions_due() AS workspace_id"));
  for (const r of rows) {
    await withTx({ role: "app_billing", workspaceId: r.workspace_id }, async (tx) => {
      // Re-check under the row lock: a renewal may have landed since the scan.
      const due = await tx.maybe(`SELECT 1 FROM billing.subscription WHERE ((status = 'non_renewing' AND period_end <= current_date) OR (status = 'past_due' AND grace_until <= now())) FOR UPDATE`);
      if (!due) return;
      await tx.query("UPDATE billing.subscription SET status = 'cancelled', plan_key = 'starter', updated_at = now()");
      await tx.as("app_core", () => tx.query("UPDATE core.workspace SET plan_key = 'starter'"));
      await notify(tx, { kind: "billing.plan_ended", title: "Your workspace is now on Starter", body: "Your paid plan ended. Your work is kept; paid features and allowances no longer apply.", link: "/billing" }, "app_billing");
      await recordAudit(tx, { action: "billing.plan_ended", actorKind: "system" });
    });
  }
  return rows.length;
}

/** Operator action (scripts/billing-admin.mjs): request a refund from the provider. */
export async function requestRefund(reference: string, amountMinor?: number, reason = "") {
  const gw = activeGateway();
  if (!gw) throw new AppError("conflict", "Online payments are not enabled.");
  const ws = await withTx({ role: "app_billing" }, (tx) => tx.maybe<{ payment_workspace: string | null }>("SELECT billing.payment_workspace($1)", [reference]));
  if (!ws?.payment_workspace) throw new AppError("not_found", "Payment not found");
  const r = await gw.refund(reference, amountMinor, reason);
  await withTx({ role: "app_billing", workspaceId: ws.payment_workspace }, async (tx) => {
    const p = await tx.one<{ id: string; amount_minor: string }>("SELECT id, amount_minor FROM billing.payment WHERE reference = $1", [reference]);
    await tx.query(`INSERT INTO billing.refund(workspace_id, payment_id, provider_refund_id, amount_minor, status, reason)
                    VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, nullif($2, ''), $3, 'pending', $4) ON CONFLICT DO NOTHING`,
      [p.id, r.refundId, amountMinor ?? Number(p.amount_minor), reason.slice(0, 200)]);
    await recordAudit(tx, { action: "billing.refund_requested", actorKind: "system", targetKind: "payment", targetId: reference, data: { amount_minor: amountMinor ?? null } });
  });
  return r;
}

export async function listPayments(tx: Tx, limit = 50) {
  return tx.as("app_core", () => tx.many<{ id: string; reference: string; provider: string; mode: string; kind: string; plan_key: string | null; topup_key: string | null; amount_minor: string; currency: string; status: string; refunded_minor: string; created_at: string; paid_at: string | null; channel: string | null }>(
    "SELECT id, reference, provider, mode, kind, plan_key, topup_key, amount_minor, currency, status, refunded_minor, created_at, paid_at, channel FROM billing.payment ORDER BY created_at DESC LIMIT $1", [limit]));
}

export function formatMinor(minor: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: 2 }).format(minor / 100);
}
