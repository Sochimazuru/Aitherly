/**
 * Paystack adapter (https://api.paystack.co), written against Paystack's official OpenAPI
 * description (PaystackOSS/openapi, dist/paystack.yaml):
 *   POST /plan, POST /transaction/initialize, GET /transaction/verify/{reference},
 *   POST /subscription/disable, GET /subscription/{code}/manage/link, POST /refund.
 * Amounts are integers in the currency's smallest unit (kobo for NGN).
 *
 * Webhooks: Paystack sends `x-paystack-signature`, the HMAC-SHA512 hex digest of the raw
 * request body keyed with the account secret key. PAYSTACK_WEBHOOK_SECRET overrides the
 * signing key only if Paystack issues a separate one. The secret never leaves the server.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { requestJson } from "./http";
import { GatewayError, type InitializeRequest, type NormalizedEvent, type PaymentGateway, type PaymentMode, type VerifiedPayment } from "./types";

const DEFAULT_BASE = "https://api.paystack.co";
interface PaystackEnvelope<T> { status: boolean; message: string; data: T }

export interface PaystackConfig { mode: PaymentMode; secretKey: string; publicKey?: string | null; webhookSecret?: string | null; apiBase?: string | null }

export class PaystackGateway implements PaymentGateway {
  readonly id = "paystack" as const;
  readonly mode: PaymentMode;
  readonly publicKey: string | null;
  readonly #secret: string;
  readonly #signingKey: string;
  readonly #base: string;

  constructor(c: PaystackConfig) {
    if (!c.secretKey.startsWith(`sk_${c.mode}_`)) throw new GatewayError("paystack", `secret key does not match mode ${c.mode}`);
    if (c.publicKey && !c.publicKey.startsWith(`pk_${c.mode}_`)) throw new GatewayError("paystack", `public key does not match mode ${c.mode}`);
    this.mode = c.mode;
    this.publicKey = c.publicKey ?? null;
    this.#secret = c.secretKey;
    this.#signingKey = c.webhookSecret || c.secretKey;
    this.#base = (c.apiBase || DEFAULT_BASE).replace(/\/$/, "");
  }

  async #call<T>(method: "GET" | "POST", path: string, body?: unknown, idempotent = false): Promise<T> {
    const env = await requestJson<PaystackEnvelope<T>>("paystack", this.#base + path, { method, auth: `Bearer ${this.#secret}`, body, idempotent });
    if (!env?.status) throw new GatewayError("paystack", env?.message ?? "request was not successful");
    return env.data;
  }

  async ensurePlan(p: { planKey: string; name: string; amountMinor: number; currency: string; interval: "monthly" | "annually" }) {
    const data = await this.#call<{ plan_code: string }>("POST", "/plan", {
      name: `Aitherly ${p.name}`, amount: p.amountMinor, interval: p.interval, currency: p.currency,
      description: `Aitherly ${p.name} plan (${p.planKey})`, send_invoices: true, send_sms: false,
    });
    return data.plan_code;
  }

  async initialize(r: InitializeRequest) {
    if (!/^[A-Za-z0-9.=-]{6,100}$/.test(r.reference)) throw new GatewayError("paystack", "invalid reference");
    const data = await this.#call<{ authorization_url: string; reference: string }>("POST", "/transaction/initialize", {
      email: r.email, amount: r.amountMinor, currency: r.currency, reference: r.reference, callback_url: r.callbackUrl,
      ...(r.planCode ? { plan: r.planCode } : {}), metadata: { ...r.metadata, cancel_action: r.callbackUrl },
    });
    if (data.reference !== r.reference) throw new GatewayError("paystack", "reference mismatch on initialize");
    const url = new URL(data.authorization_url);
    if (url.protocol !== "https:" && !this.#base.startsWith("http://127.0.0.1") && !this.#base.startsWith("http://localhost")) throw new GatewayError("paystack", "unexpected checkout URL");
    return { checkoutUrl: data.authorization_url };
  }

  async verify(reference: string): Promise<VerifiedPayment> {
    const d = await this.#call<any>("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
    const status = d.status === "success" ? "success" : d.status === "failed" ? "failed" : d.status === "abandoned" ? "abandoned" : "pending";
    const meta = typeof d.metadata === "string" ? safeJson(d.metadata) : (d.metadata ?? {});
    return {
      reference: String(d.reference), status, amountMinor: Number(d.amount), currency: String(d.currency),
      paidAt: d.paid_at ?? d.paidAt ?? null, providerTxnId: d.id != null ? String(d.id) : null, channel: d.channel ?? null,
      feesMinor: d.fees != null ? Number(d.fees) : null, customerCode: d.customer?.customer_code ?? null,
      customerEmail: d.customer?.email ?? null, planCode: d.plan_object?.plan_code ?? (typeof d.plan === "string" ? d.plan : null),
      metadata: meta && typeof meta === "object" ? meta : {}, gatewayResponse: d.gateway_response ?? null,
    };
  }

  async cancelSubscription(code: string, emailToken: string) {
    await this.#call("POST", "/subscription/disable", { code, token: emailToken }, true);
  }

  async manageLink(code: string) {
    const d = await this.#call<{ link: string }>("GET", `/subscription/${encodeURIComponent(code)}/manage/link`);
    return d?.link ?? null;
  }

  async refund(reference: string, amountMinor?: number, note?: string) {
    const d = await this.#call<any>("POST", "/refund", { transaction: reference, ...(amountMinor ? { amount: amountMinor } : {}), ...(note ? { merchant_note: note.slice(0, 200) } : {}) });
    return { refundId: String(d?.id ?? ""), status: String(d?.status ?? "pending") };
  }

  /** Constant-time HMAC-SHA512 check over the exact raw body. */
  verifyWebhook(rawBody: string, headers: Headers) {
    // Documented header: x-paystack-signature. "Paystack-Signature" is accepted as an alias; the
    // HMAC check is identical, so accepting it does not weaken verification.
    const sig = headers.get("x-paystack-signature") ?? headers.get("paystack-signature");
    if (!sig || !/^[a-f0-9]{128}$/i.test(sig)) return false;
    const expected = createHmac("sha512", this.#signingKey).update(rawBody, "utf8").digest();
    const given = Buffer.from(sig, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  parseWebhook(rawBody: string): NormalizedEvent {
    const body = JSON.parse(rawBody) as { event: string; data: any };
    const d = body.data ?? {};
    const id = createHash("sha256").update([body.event, d.id ?? "", d.reference ?? "", d.subscription_code ?? d.subscription?.subscription_code ?? "", d.status ?? ""].join("|")).digest("hex");
    const base = { id, providerType: body.event };
    switch (body.event) {
      case "charge.success":
        return { ...base, type: "payment.succeeded", reference: d.reference, customerCode: d.customer?.customer_code, planCode: d.plan?.plan_code ?? undefined, amountMinor: d.amount };
      case "charge.failed":
        return { ...base, type: "payment.failed", reference: d.reference };
      case "subscription.create":
        return { ...base, type: "subscription.created", subscriptionCode: d.subscription_code, emailToken: d.email_token, customerCode: d.customer?.customer_code, planCode: d.plan?.plan_code, nextPaymentAt: d.next_payment_date ?? null };
      case "subscription.disable":
        return { ...base, type: "subscription.disabled", subscriptionCode: d.subscription_code, customerCode: d.customer?.customer_code };
      case "subscription.not_renew":
        return { ...base, type: "subscription.not_renewing", subscriptionCode: d.subscription_code, customerCode: d.customer?.customer_code, nextPaymentAt: d.next_payment_date ?? null };
      case "invoice.payment_failed":
        return { ...base, type: "invoice.payment_failed", subscriptionCode: d.subscription?.subscription_code, customerCode: d.customer?.customer_code };
      case "refund.processed": case "refund.failed": case "refund.pending":
        return { ...base, type: body.event as NormalizedEvent["type"], reference: d.transaction_reference ?? d.transaction?.reference, refundId: d.id != null ? String(d.id) : d.refund_reference, amountMinor: d.amount };
      default:
        return { ...base, type: "ignored" };
    }
  }
}

function safeJson(s: string) { try { return JSON.parse(s); } catch { return {}; } }
