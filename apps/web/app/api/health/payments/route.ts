import { paymentReadiness } from "@aitherly/core";

export const dynamic = "force-dynamic";

/**
 * Payment readiness for release checks and monitors. Public, so it reports only check ids and pass/fail:
 * no messages, hosts, keys or database details (those are on the admin integrations page).
 */
export async function GET() {
  const r = await paymentReadiness.paymentReadiness();
  return Response.json({ ok: r.ok, environment: r.environment, mode: r.mode, checks: r.checks.map((c) => ({ id: c.id, ok: c.ok })) },
    { status: r.ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
