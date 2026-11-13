/**
 * Local Paystack contract server for automated tests. It implements the request and response
 * shapes of the endpoints Aitherly uses, as described in Paystack's official OpenAPI file
 * (PaystackOSS/openapi dist/paystack.yaml), and signs webhooks the way Paystack does
 * (HMAC-SHA512 of the raw body with the secret key, header x-paystack-signature).
 *
 * It does not prove Paystack's live behaviour: scripts/paystack-smoke.mjs runs against the real
 * Paystack test API once the owner has put a rotated test key in .env.
 */
import { createServer, type Server } from "node:http";
import { createHmac, randomBytes } from "node:crypto";

export interface FakeTxn { reference: string; amount: number; currency: string; email: string; plan?: string; metadata: any; status: "abandoned" | "success" | "failed"; id: number; customer_code: string; fees: number }

export class PaystackFake {
  readonly secret = `sk_test_${randomBytes(20).toString("hex")}`; // generated per run, not a real key
  readonly txns = new Map<string, FakeTxn>();
  readonly plans = new Map<string, any>();
  readonly disabled: { code: string; token: string }[] = [];
  readonly refunds: any[] = [];
  calls: string[] = [];
  #server!: Server;
  #seq = 1000;
  url = "";

  async start() {
    this.#server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        const send = (status: number, json: unknown) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(json)); };
        if (req.headers.authorization !== `Bearer ${this.secret}`) return send(401, { status: false, message: "Invalid key" });
        const u = new URL(req.url!, "http://x");
        this.calls.push(`${req.method} ${u.pathname}`);
        const b = body ? JSON.parse(body) : {};
        if (req.method === "POST" && u.pathname === "/plan") {
          if (!b.name || !Number.isInteger(b.amount) || !b.interval) return send(400, { status: false, message: "Invalid plan" });
          const plan_code = `PLN_${randomBytes(6).toString("hex")}`;
          this.plans.set(plan_code, b);
          return send(201, { status: true, message: "Plan created", data: { plan_code, ...b } });
        }
        if (req.method === "POST" && u.pathname === "/transaction/initialize") {
          if (!b.email || !Number.isInteger(b.amount)) return send(400, { status: false, message: "Invalid" });
          if (this.txns.has(b.reference)) return send(400, { status: false, message: "Duplicate Transaction Reference" });
          if (b.plan && !this.plans.has(b.plan)) return send(400, { status: false, message: "Plan not found" });
          this.txns.set(b.reference, { reference: b.reference, amount: b.plan ? this.plans.get(b.plan).amount : b.amount, currency: b.currency ?? "NGN", email: b.email, plan: b.plan, metadata: b.metadata, status: "abandoned", id: this.#seq++, customer_code: `CUS_${b.email.split("@")[0]}`, fees: Math.round(b.amount * 0.015) + 10000 });
          return send(200, { status: true, message: "Authorization URL created", data: { authorization_url: `https://checkout.paystack.com/${randomBytes(6).toString("hex")}`, access_code: "acc", reference: b.reference } });
        }
        const verify = u.pathname.match(/^\/transaction\/verify\/(.+)$/);
        if (req.method === "GET" && verify) {
          const t = this.txns.get(decodeURIComponent(verify[1]));
          if (!t) return send(404, { status: false, message: "Transaction reference not found" });
          return send(200, { status: true, message: "Verification successful", data: this.#txnData(t) });
        }
        if (req.method === "POST" && u.pathname === "/subscription/disable") {
          if (!b.code || !b.token) return send(400, { status: false, message: "Invalid" });
          this.disabled.push({ code: b.code, token: b.token });
          return send(200, { status: true, message: "Subscription disabled successfully", data: null });
        }
        if (req.method === "POST" && u.pathname === "/refund") {
          const t = this.txns.get(b.transaction);
          if (!t || t.status !== "success") return send(400, { status: false, message: "Transaction not refundable" });
          const r = { id: this.#seq++, transaction: { reference: t.reference }, amount: b.amount ?? t.amount, status: "pending" };
          this.refunds.push(r);
          return send(200, { status: true, message: "Refund has been queued for processing", data: r });
        }
        send(404, { status: false, message: "Not found" });
      });
    });
    await new Promise<void>((r) => this.#server.listen(0, "127.0.0.1", r));
    const a = this.#server.address() as { port: number };
    this.url = `http://127.0.0.1:${a.port}`;
    return this;
  }

  #txnData(t: FakeTxn) {
    return { id: t.id, status: t.status, reference: t.reference, amount: t.amount, currency: t.currency, channel: "card", fees: t.fees,
      paid_at: t.status === "success" ? new Date().toISOString() : null, gateway_response: t.status === "success" ? "Approved" : "Declined",
      metadata: t.metadata, customer: { email: t.email, customer_code: t.customer_code }, plan: t.plan ?? null, plan_object: t.plan ? { plan_code: t.plan } : {} };
  }

  /** Simulate the customer completing (or failing) payment on the hosted checkout. */
  settle(reference: string, status: "success" | "failed" = "success") { this.txns.get(reference)!.status = status; return this.txns.get(reference)!; }

  /** A renewal charge Paystack creates itself for an existing subscription. */
  renewal(customerCode: string, plan: string, amount: number) {
    const reference = `renew_${randomBytes(6).toString("hex")}`;
    this.txns.set(reference, { reference, amount, currency: "NGN", email: "x@test.example", plan, metadata: {}, status: "success", id: this.#seq++, customer_code: customerCode, fees: 0 });
    return reference;
  }

  sign(raw: string, key = this.secret) { return createHmac("sha512", key).update(raw).digest("hex"); }
  event(event: string, data: unknown) { const raw = JSON.stringify({ event, data }); return { raw, headers: new Headers({ "x-paystack-signature": this.sign(raw), "content-type": "application/json" }) }; }
  chargeSuccess(reference: string) { const t = this.txns.get(reference)!; return this.event("charge.success", { ...this.#txnData(t), plan: t.plan ? { plan_code: t.plan } : {} }); }

  async stop() { await new Promise((r) => this.#server.close(r)); }
}
