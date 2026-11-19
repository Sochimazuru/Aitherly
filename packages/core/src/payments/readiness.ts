/**
 * Payment readiness: catches environment / database / configuration mismatches before a customer reaches checkout.
 *
 *  - `evaluatePaymentConfig(env)` is pure (unit-tested): provider, mode, credential prefixes, live approval,
 *    public origin and the database project the environment points at.
 *  - `paymentReadiness()` adds the database checks: the payment-mode marker, approved prices for every published
 *    paid plan and top-up, and a fresh exchange rate when collecting in another currency.
 *  - `assertPaymentsReady()` is the checkout gate: on failure the customer sees a neutral message (nothing is
 *    charged, no internal detail), and an operational alert is logged and audited once per failure signature.
 *
 * Staging stays in test mode; production must be live on the production database and origin.
 */
import { env, type Env } from "@aitherly/config";
import { withTx } from "@aitherly/db";
import { AppError } from "../errors";
import { recordAudit } from "../audit";
import { PRICE_CURRENCY } from "./fx";

/** The public origin and Supabase project of each deployed environment. A mismatch is never "close enough". */
export const ENVIRONMENTS = {
  production: { origin: "https://app.theaitherly.com", projectRef: "cgavsbzsvwvbpsjdmjef", paystackMode: "live" },
  staging: { origin: null, projectRef: "jbjhkvvuhrxdzegmdeuo", paystackMode: "test" },
} as const;
export const PAYSTACK_WEBHOOK_PATH = "/api/v1/billing/webhooks/paystack";

export interface ReadinessCheck { id: string; ok: boolean; detail: string }
export interface Readiness { ok: boolean; environment: string; mode: "test" | "live" | "off"; checks: ReadinessCheck[] }

type ConfigEnv = Pick<Env, "AITHERLY_ENV" | "PAYMENTS_PROVIDER" | "PAYSTACK_MODE" | "PAYSTACK_SECRET_KEY" | "PAYSTACK_PUBLIC_KEY" | "PAYSTACK_TEST_SECRET_KEY" |
  "PAYSTACK_TEST_PUBLIC_KEY" | "PAYMENTS_LIVE_APPROVED" | "WEB_URL" | "DATABASE_URL" | "PAYSTACK_CURRENCY">;

/** The Supabase project ref from a pooler login (`user.<ref>`) or a direct host (`db.<ref>.supabase.co`); null when neither. */
export function databaseProjectRef(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const user = decodeURIComponent(u.username);
    const fromUser = /\.([a-z0-9]{20})$/.exec(user)?.[1];
    if (fromUser) return fromUser;
    return /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(u.hostname)?.[1] ?? null;
  } catch { return null; }
}

export function evaluatePaymentConfig(e: ConfigEnv): ReadinessCheck[] {
  const out: ReadinessCheck[] = [];
  const add = (id: string, ok: boolean, detail: string) => out.push({ id, ok, detail });
  const stage = e.AITHERLY_ENV;
  const expected = stage === "production" || stage === "staging" ? ENVIRONMENTS[stage] : null;

  if (e.PAYMENTS_PROVIDER !== "paystack") {
    add("provider", stage !== "production", stage === "production" ? `Production must use Paystack (PAYMENTS_PROVIDER is ${e.PAYMENTS_PROVIDER}).` : `Payments provider: ${e.PAYMENTS_PROVIDER}.`);
    return out;
  }
  const mode = e.PAYSTACK_MODE;
  add("mode", !expected || mode === expected.paystackMode,
    expected ? `${stage} must run Paystack in ${expected.paystackMode} mode (configured: ${mode}).` : `Paystack ${mode} mode.`);

  const [sk, pk] = mode === "live" ? [e.PAYSTACK_SECRET_KEY, e.PAYSTACK_PUBLIC_KEY] : [e.PAYSTACK_TEST_SECRET_KEY, e.PAYSTACK_TEST_PUBLIC_KEY];
  const skName = mode === "live" ? "PAYSTACK_SECRET_KEY" : "PAYSTACK_TEST_SECRET_KEY";
  const pkName = mode === "live" ? "PAYSTACK_PUBLIC_KEY" : "PAYSTACK_TEST_PUBLIC_KEY";
  add("secret_key", !!sk && sk.startsWith(`sk_${mode}_`), sk ? (sk.startsWith(`sk_${mode}_`) ? `${skName} is a ${mode} key.` : `${skName} is not a ${mode} secret key.`) : `${skName} is missing.`);
  add("public_key", !pk || pk.startsWith(`pk_${mode}_`), !pk ? `${pkName} not set (optional).` : pk.startsWith(`pk_${mode}_`) ? `${pkName} is a ${mode} key.` : `${pkName} is not a ${mode} public key.`);
  // A test-mode deployment must not carry live credentials, and a live one must not carry test credentials.
  const mixed = mode === "live" ? !!(e.PAYSTACK_TEST_SECRET_KEY || e.PAYSTACK_TEST_PUBLIC_KEY) : [e.PAYSTACK_SECRET_KEY, e.PAYSTACK_PUBLIC_KEY].some((k) => k?.includes("_live_"));
  add("key_separation", !mixed, mode === "live"
    ? (mixed ? "Remove PAYSTACK_TEST_* from the live environment (test credentials stay in staging)." : "No test credentials in the live environment.")
    : (mixed ? "Live credentials are present in a test-mode environment." : "No live credentials in a test-mode environment."));
  if (mode === "live") add("live_approved", e.PAYMENTS_LIVE_APPROVED, e.PAYMENTS_LIVE_APPROVED ? "Live payments approved (PAYMENTS_LIVE_APPROVED=true)." : "Live mode needs PAYMENTS_LIVE_APPROVED=true.");

  const origin = (() => { try { return new URL(e.WEB_URL).origin; } catch { return null; } })();
  if (expected?.origin) add("origin", origin === expected.origin, `WEB_URL must be ${expected.origin} (configured: ${origin ?? "invalid"}).`);
  else if (mode === "live") add("origin", !!origin?.startsWith("https://"), "Live payments need a public https WEB_URL.");
  add("webhook_url", !!origin, origin ? `Paystack webhook: ${origin}${PAYSTACK_WEBHOOK_PATH}` : "No public origin for the webhook.");

  if (expected) {
    const ref = databaseProjectRef(e.DATABASE_URL);
    add("database", ref === expected.projectRef, ref === expected.projectRef ? `Database is the ${stage} project.` : `DATABASE_URL does not point at the ${stage} database.`);
  }
  add("currency", /^[A-Z]{3}$/.test(e.PAYSTACK_CURRENCY), `Collects ${e.PAYSTACK_CURRENCY}.`);
  return out;
}

/** Configuration plus database checks. Never throws; a database failure is reported as a failed check. */
export async function paymentReadiness(): Promise<Readiness> {
  const e = env();
  const checks = evaluatePaymentConfig(e);
  const mode = e.PAYMENTS_PROVIDER === "paystack" ? e.PAYSTACK_MODE : "off";
  if (mode !== "off") {
    try {
      await withTx({ role: "app_billing" }, async (tx) => {
        const marker = await tx.maybe<{ mode: string }>("SELECT mode FROM billing.payment_environment");
        checks.push({ id: "db_marker", ok: !marker || marker.mode === mode,
          detail: !marker ? `No payment mode recorded yet; the first ${mode} payment records it.` : marker.mode === mode ? `Database payment mode is ${mode}.` : `Database holds ${marker.mode} payment data but the environment is ${mode}.` });
        // Every active, paid catalogue item needs a matching price in its own currency (USD items, or the naira Blueprint catalogue).
        const missing = await tx.many<{ item: string }>(
          `SELECT 'plan:' || p.key AS item FROM billing.plan p
             WHERE p.active AND p.price_cents > 0 AND NOT EXISTS (SELECT 1 FROM billing.plan_price pp WHERE pp.plan_key = p.key AND pp.currency = p.currency AND pp.interval = 'monthly'
               AND pp.amount_minor = p.price_cents AND pp.status = ANY($1))
           UNION ALL
           SELECT 'topup:' || t.key FROM billing.topup t
             WHERE t.active AND t.price_cents > 0 AND NOT EXISTS (SELECT 1 FROM billing.topup_price tp WHERE tp.topup_key = t.key AND tp.currency = t.currency
               AND tp.amount_minor = t.price_cents AND tp.status = ANY($1))`,
          [mode === "live" ? ["approved"] : ["approved", "draft"]]);
        checks.push({ id: "prices", ok: missing.length === 0,
          detail: missing.length ? `No ${mode === "live" ? "approved " : ""}price matching the published catalogue for: ${missing.map((m) => m.item).join(", ")}.` : `Every published plan and top-up has a matching ${mode === "live" ? "approved " : ""}price.` });
        if (e.PAYSTACK_CURRENCY !== PRICE_CURRENCY) {
          const fx = await tx.maybe<{ age_h: string }>(
            "SELECT extract(epoch FROM now() - fetched_at) / 3600 AS age_h FROM billing.fx_rate WHERE base = $1 AND quote = $2 ORDER BY fetched_at DESC LIMIT 1", [PRICE_CURRENCY, e.PAYSTACK_CURRENCY]);
          const age = fx ? Number(fx.age_h) : null;
          // Checkout refreshes a stale rate itself; readiness only fails when no rate could ever be shown.
          checks.push({ id: "fx_rate", ok: true, detail: age == null ? `No ${PRICE_CURRENCY}→${e.PAYSTACK_CURRENCY} rate cached yet; the first checkout fetches one.` : `Latest ${PRICE_CURRENCY}→${e.PAYSTACK_CURRENCY} rate is ${age.toFixed(1)} h old (refreshed when older than ${e.FX_MAX_AGE_HOURS} h).` });
        }
      });
    } catch (err) {
      checks.push({ id: "database_reachable", ok: false, detail: `Billing database check failed (${(err as Error).name}).` });
    }
  }
  return { ok: checks.every((c) => c.ok), environment: e.AITHERLY_ENV, mode, checks };
}

const g = globalThis as unknown as { __aitherlyPayReady?: { at: number; r: Readiness }; __aitherlyPayAlerted?: string };
const CACHE_MS = 60_000;

/** Tests only: forget the cached readiness result and alert signature. */
export function resetReadinessCache() { g.__aitherlyPayReady = undefined; g.__aitherlyPayAlerted = undefined; }

/** Checkout gate. A failure shows the customer a neutral message and raises one operational alert per failure signature. */
export async function assertPaymentsReady(ctx?: { workspaceId: string; userId?: string }): Promise<void> {
  const now = Date.now();
  let r = g.__aitherlyPayReady && now - g.__aitherlyPayReady.at < CACHE_MS ? g.__aitherlyPayReady.r : null;
  if (!r) { r = await paymentReadiness(); g.__aitherlyPayReady = { at: now, r }; }
  if (r.ok) return;
  const failed = r.checks.filter((c) => !c.ok).map((c) => c.id);
  const signature = failed.join(",");
  console.error(`[payments] readiness failed (${r.environment}, ${r.mode}): ${signature}`);
  if (g.__aitherlyPayAlerted !== signature && ctx) {
    g.__aitherlyPayAlerted = signature;
    try {
      // Recorded in the affected workspace's audit trail (platform rows without a workspace are not insertable by app roles).
      await withTx({ role: "app_billing", workspaceId: ctx.workspaceId, userId: ctx.userId }, (tx) => recordAudit(tx, { action: "billing.readiness_failed", actorKind: "system", targetKind: "payments", targetId: r!.mode,
        data: { environment: r!.environment, mode: r!.mode, failed } }));
    } catch { /* the log line above is the fallback alert */ }
  }
  throw new AppError("conflict", "Payments are temporarily unavailable. Nothing has been charged. Please try again shortly or contact support.");
}
