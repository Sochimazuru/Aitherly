/**
 * Provider-independent payment gateway port. Aitherly's billing engine (credit ledger,
 * subscriptions, entitlements) talks only to this interface; Paystack and Flutterwave are
 * adapters behind it. Switching provider or test/live mode is configuration, not code.
 */
export type PaymentMode = "test" | "live";

export interface InitializeRequest {
  reference: string;
  email: string;
  amountMinor: number;
  currency: string;
  /** Provider plan code for a recurring subscription. */
  planCode?: string;
  callbackUrl: string;
  metadata: Record<string, string>;
}

export interface VerifiedPayment {
  reference: string;
  status: "success" | "failed" | "abandoned" | "pending";
  amountMinor: number;
  currency: string;
  paidAt: string | null;
  providerTxnId: string | null;
  channel: string | null;
  feesMinor: number | null;
  customerCode: string | null;
  customerEmail: string | null;
  planCode: string | null;
  metadata: Record<string, unknown>;
  gatewayResponse: string | null;
}

export type NormalizedEventType =
  | "payment.succeeded" | "payment.failed"
  | "subscription.created" | "subscription.disabled" | "subscription.not_renewing"
  | "invoice.payment_failed"
  | "refund.processed" | "refund.failed" | "refund.pending"
  | "ignored";

export interface NormalizedEvent {
  /** Stable id for idempotency: identical deliveries of the same event share it. */
  id: string;
  providerType: string;
  type: NormalizedEventType;
  reference?: string;
  subscriptionCode?: string;
  customerCode?: string;
  emailToken?: string;
  nextPaymentAt?: string | null;
  planCode?: string;
  refundId?: string;
  amountMinor?: number;
}

export interface PaymentGateway {
  readonly id: "paystack" | "flutterwave";
  readonly mode: PaymentMode;
  /** Public key for client-side checkout, if the provider's checkout needs one. Never the secret. */
  readonly publicKey: string | null;
  ensurePlan(p: { planKey: string; name: string; amountMinor: number; currency: string; interval: "monthly" | "annually" }): Promise<string>;
  initialize(r: InitializeRequest): Promise<{ checkoutUrl: string }>;
  verify(reference: string): Promise<VerifiedPayment>;
  cancelSubscription(code: string, emailToken: string): Promise<void>;
  manageLink(code: string): Promise<string | null>;
  refund(reference: string, amountMinor?: number, note?: string): Promise<{ refundId: string; status: string }>;
  verifyWebhook(rawBody: string, headers: Headers): boolean;
  parseWebhook(rawBody: string): NormalizedEvent;
}

/** Errors from a provider. The message never contains credentials. */
export class GatewayError extends Error {
  constructor(readonly provider: string, message: string, readonly status?: number, readonly retryable = false) {
    super(`${provider}: ${message}`);
    this.name = "GatewayError";
  }
}
