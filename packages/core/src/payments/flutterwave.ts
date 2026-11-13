/**
 * Flutterwave adapter (v3 API, https://api.flutterwave.com/v3), prepared for activation once
 * the owner's Flutterwave account is ready. Same PaymentGateway contract as Paystack.
 *   POST /payment-plans, POST /payments (hosted checkout), GET /transactions/verify_by_reference,
 *   PUT /subscriptions/{id}/cancel, POST /transactions/{id}/refund.
 * Flutterwave amounts are in major units; the adapter converts from/to minor units.
 * Webhooks carry `verif-hash`, compared in constant time with FLUTTERWAVE_WEBHOOK_HASH.
 *
 * Status: unit-tested against a local contract server only. It must be re-verified against
 * Flutterwave's current documentation and test environment before activation (LEGAL/API docs).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { requestJson } from "./http";
import { GatewayError, type InitializeRequest, type NormalizedEvent, type PaymentGateway, type PaymentMode, type VerifiedPayment } from "./types";

const DEFAULT_BASE = "https://api.flutterwave.com/v3";
const ZERO_DECIMAL = new Set(["UGX", "RWF", "XAF", "XOF"]);
const toMajor = (minor: number, cur: string) => (ZERO_DECIMAL.has(cur) ? minor : minor / 100);
const toMinor = (major: number, cur: string) => Math.round(ZERO_DECIMAL.has(cur) ? major : major * 100);

export interface FlutterwaveConfig { mode: PaymentMode; secretKey: string; publicKey?: string | null; webhookHash: string; apiBase?: string | null }

export class FlutterwaveGateway implements PaymentGateway {
  readonly id = "flutterwave" as const;
  readonly mode: PaymentMode;
  readonly publicKey: string | null;
  readonly #secret: string;
  readonly #hash: string;
  readonly #base: string;

  constructor(c: FlutterwaveConfig) {
    if ((c.mode === "test") !== c.secretKey.includes("_TEST-")) throw new GatewayError("flutterwave", `secret key does not match mode ${c.mode}`);
    this.mode = c.mode;
    this.publicKey = c.publicKey ?? null;
    this.#secret = c.secretKey;
    this.#hash = c.webhookHash;
    this.#base = (c.apiBase || DEFAULT_BASE).replace(/\/$/, "");
  }

  async #call<T>(method: "GET" | "POST" | "PUT", path: string, body?: unknown, idempotent = false): Promise<T> {
    const r = await requestJson<{ status: string; message: string; data: T }>("flutterwave", this.#base + path, { method, auth: `Bearer ${this.#secret}`, body, idempotent });
    if (r?.status !== "success") throw new GatewayError("flutterwave", r?.message ?? "request was not successful");
    return r.data;
  }

  async ensurePlan(p: { planKey: string; name: string; amountMinor: number; currency: string; interval: "monthly" | "annually" }) {
    const d = await this.#call<{ id: number }>("POST", "/payment-plans", { name: `Aitherly ${p.name}`, amount: toMajor(p.amountMinor, p.currency), interval: p.interval, currency: p.currency });
    return String(d.id);
  }

  async initialize(r: InitializeRequest) {
    const d = await this.#call<{ link: string }>("POST", "/payments", {
      tx_ref: r.reference, amount: toMajor(r.amountMinor, r.currency), currency: r.currency, redirect_url: r.callbackUrl,
      customer: { email: r.email }, meta: r.metadata, ...(r.planCode ? { payment_plan: r.planCode } : {}),
      customizations: { title: "Aitherly" },
    });
    return { checkoutUrl: d.link };
  }

  async verify(reference: string): Promise<VerifiedPayment> {
    const d = await this.#call<any>("GET", `/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`);
    const cur = String(d.currency);
    const status = d.status === "successful" ? "success" : d.status === "failed" ? "failed" : "pending";
    return {
      reference: String(d.tx_ref), status, amountMinor: toMinor(Number(d.amount), cur), currency: cur, paidAt: d.created_at ?? null,
      providerTxnId: d.id != null ? String(d.id) : null, channel: d.payment_type ?? null,
      feesMinor: d.app_fee != null ? toMinor(Number(d.app_fee), cur) : null, customerCode: d.customer?.id != null ? String(d.customer.id) : null,
      customerEmail: d.customer?.email ?? null, planCode: d.payment_plan != null ? String(d.payment_plan) : null,
      metadata: d.meta ?? {}, gatewayResponse: d.processor_response ?? null,
    };
  }

  async cancelSubscription(code: string) { await this.#call("PUT", `/subscriptions/${encodeURIComponent(code)}/cancel`, {}, true); }
  async manageLink() { return null; }

  async refund(reference: string, amountMinor?: number) {
    const v = await this.verify(reference);
    if (!v.providerTxnId) throw new GatewayError("flutterwave", "transaction id unknown");
    const d = await this.#call<any>("POST", `/transactions/${v.providerTxnId}/refund`, amountMinor ? { amount: toMajor(amountMinor, v.currency) } : {});
    return { refundId: String(d?.id ?? ""), status: String(d?.status ?? "pending") };
  }

  verifyWebhook(_raw: string, headers: Headers) {
    const h = headers.get("verif-hash");
    if (!h || !this.#hash) return false;
    const a = Buffer.from(h), b = Buffer.from(this.#hash);
    return a.length === b.length && timingSafeEqual(a, b);
  }

  parseWebhook(rawBody: string): NormalizedEvent {
    const body = JSON.parse(rawBody) as { event?: string; "event.type"?: string; data: any };
    const d = body.data ?? {};
    const ev = body.event ?? body["event.type"] ?? "unknown";
    const id = createHash("sha256").update([ev, d.id ?? "", d.tx_ref ?? "", d.status ?? ""].join("|")).digest("hex");
    if (ev === "charge.completed") return { id, providerType: ev, type: d.status === "successful" ? "payment.succeeded" : "payment.failed", reference: d.tx_ref, customerCode: d.customer?.id != null ? String(d.customer.id) : undefined };
    if (ev === "subscription.cancelled") return { id, providerType: ev, type: "subscription.disabled", subscriptionCode: d.id != null ? String(d.id) : undefined };
    return { id, providerType: ev, type: "ignored" };
  }
}
