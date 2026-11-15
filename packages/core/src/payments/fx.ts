/**
 * USD → collection-currency conversion (server-side only).
 *
 * Prices are defined and shown in USD (billing.plan_price / topup_price, currency 'USD'). When the
 * payment provider collects in another currency (PAYSTACK_CURRENCY, NGN today), checkout converts:
 *  - Rates come from a reputable public source (FX_PROVIDER), fetched by the server, cached in
 *    billing.fx_rate (shared by every process) and refreshed at most every FX_REFRESH_MINUTES.
 *  - If the source is unreachable, the latest cached rate is used only while it is younger than
 *    FX_MAX_AGE_HOURS; otherwise checkout is refused with a retry message (never a guessed rate).
 *  - A quote names the exact cached rate row. Checkout recomputes the amount from that row, so the
 *    amount shown to the buyer is exactly what is sent to the provider, and it is recorded on the payment.
 *  - Rounding: amount in minor units of the collection currency = USD cents × rate, rounded UP to a
 *    whole major unit (e.g. whole Naira, a multiple of 100 kobo). Integer arithmetic, no floats.
 * Switching collection to USD later is a configuration change (PAYSTACK_CURRENCY=USD): no conversion runs.
 */
import { env } from "@aitherly/config";
import { withTx, type Tx } from "@aitherly/db";
import { AppError } from "../errors";

export const PRICE_CURRENCY = "USD" as const;
/** How long a quote's rate stays valid for checkout after it was shown. */
export const QUOTE_LOCK_MINUTES = 30;
/** A new rate that moves more than this against the cached one is treated as bad data and not used. */
const MAX_JUMP = 0.25;

const SOURCES = {
  // ExchangeRate-API open access endpoint: daily-updated mid-market rates, no key, attribution required.
  "open-er-api": { url: "https://open.er-api.com/v6/latest/USD", label: "ExchangeRate-API (open.er-api.com)", attribution: "https://www.exchangerate-api.com" },
} as const;

export interface FxRate { id: string; provider: string; base: string; quote: string; rate: string; fetchedAt: string; sourceUpdatedAt: string | null }

export function fxSource() { return SOURCES[env().FX_PROVIDER]; }

/** Decimal string → integer scaled by 1e8 (exact). */
function scaled(rate: string): bigint {
  const m = /^(\d+)(?:\.(\d{0,8})\d*)?$/.exec(rate.trim());
  if (!m) throw new AppError("internal", "Invalid exchange rate.");
  return BigInt(m[1]) * 100_000_000n + BigInt((m[2] ?? "").padEnd(8, "0"));
}

/** USD cents → collection minor units at `rate`, rounded up to a whole major unit (minor units per major: 100). */
export function convertUsdCents(usdCents: number, rate: string): number {
  if (!Number.isSafeInteger(usdCents) || usdCents < 0) throw new AppError("internal", "Invalid amount.");
  const exact = BigInt(usdCents) * scaled(rate);              // minor units × 1e8
  const unit = 100n * 100_000_000n;                            // one major unit, ×1e8
  const major = (exact + unit - 1n) / unit;                     // ceil to a whole major unit
  const minor = major * 100n;
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) throw new AppError("internal", "Amount too large.");
  return Number(minor);
}

const latestSql = `SELECT id::text, provider, base, quote, rate::text AS rate, fetched_at, source_updated_at FROM billing.fx_rate
  WHERE base = $1 AND quote = $2 ORDER BY fetched_at DESC LIMIT 1`;
const toRate = (r: any): FxRate => ({ id: r.id, provider: r.provider, base: r.base, quote: r.quote, rate: r.rate, fetchedAt: new Date(r.fetched_at).toISOString(), sourceUpdatedAt: r.source_updated_at ? new Date(r.source_updated_at).toISOString() : null });
const ageMinutes = (r: FxRate) => (Date.now() - Date.parse(r.fetchedAt)) / 60_000;

async function fetchFromSource(quote: string): Promise<{ rate: number; sourceUpdatedAt: string | null }> {
  const e = env();
  const url = e.FX_API_BASE ? `${e.FX_API_BASE.replace(/\/$/, "")}/v6/latest/USD` : fxSource().url;
  const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`exchange-rate source returned ${res.status}`);
  const j = (await res.json()) as { result?: string; base_code?: string; rates?: Record<string, number>; time_last_update_unix?: number };
  const rate = j?.rates?.[quote];
  if (j?.result !== "success" || j.base_code !== "USD" || typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) throw new Error("exchange-rate source returned no usable rate");
  return { rate, sourceUpdatedAt: j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000).toISOString() : null };
}

/**
 * The rate to quote now: the cached row if fresh, otherwise a newly fetched (and stored) one, otherwise
 * the cached row if still within FX_MAX_AGE_HOURS. Network calls never run inside a database transaction.
 */
export async function currentRate(quote: string): Promise<FxRate> {
  const e = env();
  const cached = await withTx({ role: "app_billing" }, async (tx) => { const r = await tx.maybe(latestSql, [PRICE_CURRENCY, quote]); return r ? toRate(r) : null; });
  if (cached && ageMinutes(cached) < e.FX_REFRESH_MINUTES) return cached;
  try {
    const fresh = await fetchFromSource(quote);
    if (cached) {
      const prev = Number(cached.rate);
      if (Math.abs(fresh.rate - prev) / prev > MAX_JUMP) throw new Error("new rate moved implausibly far from the cached rate");
    }
    const rate = fresh.rate.toFixed(8);
    return await withTx({ role: "app_billing" }, async (tx) => toRate(await tx.one(
      `INSERT INTO billing.fx_rate(provider, base, quote, rate, source_updated_at) VALUES ($1, $2, $3, $4::numeric, $5)
       RETURNING id::text, provider, base, quote, rate::text AS rate, fetched_at, source_updated_at`,
      [e.FX_PROVIDER, PRICE_CURRENCY, quote, rate, fresh.sourceUpdatedAt])));
  } catch (err) {
    if (cached && ageMinutes(cached) < e.FX_MAX_AGE_HOURS * 60) {
      console.warn(`[fx] using cached ${PRICE_CURRENCY}/${quote} rate from ${cached.fetchedAt}: ${(err as Error).message}`);
      return cached;
    }
    throw new AppError("provider_error", "Checkout is temporarily unavailable because the current exchange rate could not be confirmed. Please try again in a few minutes.");
  }
}

/** The exact rate row a quote referred to, if it may still be used for checkout. */
export async function lockedRate(tx: Tx, id: string, quote: string): Promise<FxRate> {
  if (!/^\d{1,18}$/.test(id)) throw new AppError("validation_failed", "Invalid price quote.");
  const r = await tx.as("app_billing", () => tx.maybe(`SELECT id::text, provider, base, quote, rate::text AS rate, fetched_at, source_updated_at FROM billing.fx_rate WHERE id = $1`, [id]));
  if (!r || r.base !== PRICE_CURRENCY || r.quote !== quote) throw new AppError("conflict", "This price quote is no longer valid. Please review the updated amount.");
  const rate = toRate(r), e = env();
  const latest = await tx.as("app_billing", () => tx.maybe<{ id: string }>(`SELECT id::text FROM billing.fx_rate WHERE base = $1 AND quote = $2 ORDER BY fetched_at DESC LIMIT 1`, [PRICE_CURRENCY, quote]));
  // A quote stays usable for QUOTE_LOCK_MINUTES after the rate could have been replaced; while the source is
  // down the newest cached rate stays usable up to FX_MAX_AGE_HOURS. Never beyond the maximum age.
  const window = latest?.id === rate.id ? e.FX_MAX_AGE_HOURS * 60 : Math.min(e.FX_MAX_AGE_HOURS * 60, e.FX_REFRESH_MINUTES + QUOTE_LOCK_MINUTES);
  if (ageMinutes(rate) > window) throw new AppError("conflict", "The exchange rate for this quote has expired. Please review the updated amount.");
  return rate;
}
