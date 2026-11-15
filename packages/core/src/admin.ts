/**
 * Internal admin (operators of CLASSY-TEK LTD). Access is decided on the server for every
 * request: the signed-in user's email must be in ADMIN_EMAILS, verified and not a demo account.
 * Nothing grants admin automatically. Data comes only through the app_admin definer functions
 * (aggregates and operator fields, never workspace content), and every view or action is
 * written to the audit log.
 */
import { env } from "@aitherly/config";
import { withTx, type Tx } from "@aitherly/db";
import { AppError } from "./errors";

export function adminEmails(): Set<string> {
  return new Set((env().ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
}

/** Throws unless this user may use the admin area. Re-reads the account; never trusts the caller. */
export async function requireAdmin(userId: string): Promise<{ userId: string; email: string }> {
  const allowed = adminEmails();
  if (!allowed.size) throw new AppError("forbidden", "Not available.");
  const u = await withTx({ role: "app_auth" }, (tx) => tx.maybe<{ email: string; email_verified_at: string | null; is_demo: boolean; deletion_requested_at: string | null }>(
    `SELECT email, email_verified_at, is_demo, deletion_requested_at FROM core."user" WHERE id = $1`, [userId]));
  if (!u || !allowed.has(u.email) || !u.email_verified_at || u.is_demo || u.deletion_requested_at) throw new AppError("forbidden", "Not available.");
  return { userId, email: u.email };
}

/** Runs admin reads/actions as app_admin and records the access. */
export async function adminTx<T>(admin: { userId: string }, action: string, target: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withTx({ role: "app_admin" }, async (tx) => {
    await tx.query("SELECT core.admin_log($1, $2, $3)", [admin.userId, action, target]);
    return fn(tx);
  });
}

export const admin = {
  overview: (tx: Tx) => tx.one<{ o: Record<string, any> }>("SELECT core.admin_overview() AS o").then((r) => r.o),
  users: (tx: Tx, q: string, limit = 50, offset = 0) => tx.many("SELECT * FROM core.admin_users($1, $2, $3)", [q, limit, offset]),
  workspaces: (tx: Tx, limit = 100) => tx.many("SELECT * FROM core.admin_workspaces($1)", [limit]),
  margin: (tx: Tx, days = 30) => tx.many<{ feature: string; model: string; calls: string; credits: string; cost_usd_micros: string; tokens_in: string; tokens_out: string }>("SELECT * FROM core.admin_margin($1)", [days]),
  messages: (tx: Tx, status: string | null, limit = 100) => tx.many("SELECT * FROM core.admin_contact_messages($1, $2)", [status, limit]),
  setMessageStatus: (tx: Tx, adminId: string, id: string, status: "new" | "read" | "archived") => tx.one<{ ok: boolean }>("SELECT core.admin_set_contact_status($1, $2, $3) AS ok", [id, status, adminId]).then((r) => r.ok),
  analytics: (tx: Tx, days = 30) => tx.one<{ a: Record<string, any> }>("SELECT core.admin_analytics($1) AS a", [days]).then((r) => r.a),
  audit: (tx: Tx, limit = 100) => tx.many("SELECT * FROM core.admin_audit($1)", [limit]),
};

/** Contribution margin per feature from credits charged and provider cost. Target: 70%. */
export function contributionMargin(rows: { feature: string; model: string; calls: string; credits: string; cost_usd_micros: string }[]) {
  const value = env().AI_CREDIT_NET_USD;
  return rows.map((r) => {
    const revenue = Number(r.credits) * value;
    const cost = Number(r.cost_usd_micros) / 1e6;
    const margin = revenue > 0 ? (revenue - cost) / revenue : cost > 0 ? -1 : null;
    return { feature: r.feature, model: r.model, calls: Number(r.calls), credits: Number(r.credits), revenueUsd: revenue, costUsd: cost, margin, belowTarget: margin !== null && margin < 0.7 };
  });
}

// ── First-party product analytics (no cookies, no IP addresses, no device identifiers).
export const EVENT_NAMES = new Set(["page_view", "signup_completed", "onboarding_completed", "checkout_started", "faq_search", "tour_started", "tour_completed", "tour_skipped", "contact_submitted", "invitation_accepted"]);

export async function trackEvent(tx: Tx, e: { name: string; path?: string | null; referrer?: string | null; userId?: string | null; workspaceId?: string | null; props?: Record<string, string | number | boolean> }) {
  if (!EVENT_NAMES.has(e.name)) return;
  await tx.query("SELECT infra.track_event($1, $2, $3, $4, $5, $6)", [e.name, e.path ?? null, e.referrer ?? null, e.userId ?? null, e.workspaceId ?? null, JSON.stringify(e.props ?? {})]);
}
