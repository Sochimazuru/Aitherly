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

/**
 * Admin roles and what each may do. Today only the platform owner exists (every ADMIN_EMAILS account
 * is an owner); the other roles are defined so support, finance and operations staff can be added
 * later with narrower rights. Every page and API route checks a permission on the server.
 */
export const ADMIN_PERMISSIONS = ["view", "view_people", "export", "manage_users", "adjust_credits", "manage_alerts", "view_finance", "view_diagnostics"] as const;
export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];
export const ADMIN_ROLES: Record<"owner" | "support" | "finance" | "operations", readonly AdminPermission[]> = {
  owner: ADMIN_PERMISSIONS,
  support: ["view", "view_people", "manage_users"],
  finance: ["view", "view_people", "view_finance", "export"],
  operations: ["view", "view_diagnostics", "manage_alerts"],
};
export interface AdminPrincipal { userId: string; email: string; role: keyof typeof ADMIN_ROLES; permissions: ReadonlySet<AdminPermission> }

export function adminCan(a: AdminPrincipal, p: AdminPermission) { return a.permissions.has(p); }
export function assertAdminCan(a: AdminPrincipal, p: AdminPermission) { if (!a.permissions.has(p)) throw new AppError("forbidden", "Your admin role does not allow this."); }

/** Throws unless this user may use the admin area. Re-reads the account; never trusts the caller. Denials by signed-in users are audited. */
export async function requireAdmin(userId: string, path = "/admin"): Promise<AdminPrincipal> {
  const allowed = adminEmails();
  const u = await withTx({ role: "app_auth" }, (tx) => tx.maybe<{ email: string; email_verified_at: string | null; is_demo: boolean; deletion_requested_at: string | null; suspended_at: string | null }>(
    `SELECT email, email_verified_at, is_demo, deletion_requested_at, suspended_at FROM core."user" WHERE id = $1`, [userId]));
  if (!u || !allowed.has(u.email.toLowerCase()) || !u.email_verified_at || u.is_demo || u.deletion_requested_at || u.suspended_at) {
    if (u) await withTx({ role: "app_auth" }, (tx) => tx.query("SELECT core.admin_access_denied($1, $2)", [userId, path])).catch(() => {});
    throw new AppError("forbidden", "Not available.");
  }
  return { userId, email: u.email, role: "owner", permissions: new Set(ADMIN_ROLES.owner) };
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
  // 0022 console
  exec: (tx: Tx, r: Range) => j(tx, "core.admin_exec($1, $2)", [r.from, r.to]),
  userList: (tx: Tx, f: { q?: string; status?: string; plan?: string; from?: Date | null; to?: Date | null; sort?: string; limit: number; offset: number }) =>
    tx.many<Record<string, any>>("SELECT * FROM core.admin_user_list($1, $2, $3, $4, $5, $6, $7, $8)", [f.q ?? null, f.status ?? null, f.plan ?? null, f.from ?? null, f.to ?? null, f.sort ?? null, f.limit, f.offset]),
  userDetail: (tx: Tx, id: string) => j(tx, "core.admin_user_detail($1)", [id]),
  setSuspended: (tx: Tx, adminId: string, userId: string, suspend: boolean, reason: string) =>
    tx.one<{ ok: boolean }>("SELECT core.admin_set_suspended($1, $2, $3, $4) AS ok", [userId, suspend, reason, adminId]).then((r) => r.ok),
  adjustCredits: (tx: Tx, adminId: string, workspaceId: string, amount: number, reason: string, key: string) =>
    tx.one<{ n: number }>("SELECT core.admin_adjust_credits($1, $2, $3, $4, $5) AS n", [workspaceId, amount, reason, adminId, key]).then((r) => Number(r.n)),
  paymentMetrics: (tx: Tx, r: Range) => j(tx, "core.admin_payment_metrics($1, $2)", [r.from, r.to]),
  paymentList: (tx: Tx, r: Range, f: { status?: string; q?: string; limit: number; offset: number }) =>
    tx.many<Record<string, any>>("SELECT * FROM core.admin_payment_list($1, $2, $3, $4, $5, $6)", [r.from, r.to, f.status ?? null, f.q ?? null, f.limit, f.offset]),
  paymentDetail: (tx: Tx, ref: string) => j(tx, "core.admin_payment_detail($1)", [ref]),
  webhooks: (tx: Tx, outcome: string | null, limit: number, offset: number) => tx.many<Record<string, any>>("SELECT * FROM core.admin_webhook_list($1, $2, $3)", [outcome, limit, offset]),
  subscriptions: (tx: Tx, status: string | null, limit = 500) => tx.many<Record<string, any>>("SELECT * FROM core.admin_subscription_list($1, $2)", [status, limit]),
  planChanges: (tx: Tx, r: Range) => j(tx, "core.admin_plan_changes($1, $2)", [r.from, r.to]),
  credits: (tx: Tx, r: Range) => j(tx, "core.admin_credits($1, $2)", [r.from, r.to]),
  ai: (tx: Tx, r: Range) => j(tx, "core.admin_ai($1, $2)", [r.from, r.to]),
  agents: (tx: Tx, r: Range) => j(tx, "core.admin_agents($1, $2)", [r.from, r.to]),
  runList: (tx: Tx, r: Range, f: { status?: string; agent?: string; limit: number; offset: number }) =>
    tx.many<Record<string, any>>("SELECT * FROM core.admin_run_list($1, $2, $3, $4, $5, $6)", [r.from, r.to, f.status ?? null, f.agent ?? null, f.limit, f.offset]),
  runDetail: (tx: Tx, id: string) => j(tx, "core.admin_run_detail($1)", [id]),
  modules: (tx: Tx, r: Range) => j(tx, "core.admin_modules($1, $2)", [r.from, r.to]),
  growth: (tx: Tx, r: Range) => j(tx, "core.admin_growth($1, $2)", [r.from, r.to]),
  health: (tx: Tx) => j(tx, "core.admin_health()", []),
  integrations: (tx: Tx) => j(tx, "core.admin_integrations()", []),
  setAlertRule: (tx: Tx, adminId: string, key: string, threshold: number, enabled: boolean) =>
    tx.one<{ ok: boolean }>("SELECT core.admin_set_alert_rule($1, $2, $3, $4) AS ok", [key, threshold, enabled, adminId]).then((r) => r.ok),
  auditSearch: (tx: Tx, f: { action?: string; actor?: string; from?: Date | null; to?: Date | null; limit: number; offset: number }) =>
    tx.many<Record<string, any>>("SELECT * FROM core.admin_audit_search($1, $2, $3, $4, $5, $6)", [f.action ?? null, f.actor ?? null, f.from ?? null, f.to ?? null, f.limit, f.offset]),
  bpOverview: (tx: Tx, r: Range) => j(tx, "core.admin_bp_overview($1, $2)", [r.from, r.to]),
  bpJobs: (tx: Tx, status: string | null, limit = 100) => j(tx, "core.admin_bp_jobs($1, $2)", [status, limit]),
  bpGrant: (tx: Tx, adminId: string, workspaceId: string, delta: number, note: string) => j(tx, "core.admin_bp_grant($1, $2, $3, $4)", [workspaceId, delta, note, adminId]),
  bpSetAcademy: (tx: Tx, adminId: string, workspaceId: string, seats: number, cap: number, active: boolean) =>
    tx.query("SELECT core.admin_bp_set_academy($1, $2, $3, $4, $5)", [workspaceId, seats, cap, active, adminId]),
  bpAbuse: (tx: Tx, status: string | null) => j(tx, "core.admin_bp_abuse($1)", [status]),
  bpResolveAbuse: (tx: Tx, adminId: string, id: string, status: "actioned" | "dismissed", note: string) =>
    tx.query("SELECT core.admin_bp_resolve_abuse($1, $2, $3, $4)", [id, status, note, adminId]),
  bpPublish: (tx: Tx, adminId: string, blueprintId: string, slug: string, title: string, niche: string, summary: string) =>
    tx.one<{ id: string }>("SELECT core.admin_bp_publish($1, $2, $3, $4, $5, $6) AS id", [blueprintId, slug, title, niche, summary, adminId]).then((r) => r.id),
  logData: (tx: Tx, adminId: string, action: string, target: string, data: Record<string, unknown>) =>
    tx.query("SELECT core.admin_log_data($1, $2, $3, $4)", [adminId, action, target, JSON.stringify(data)]),
};

export interface Range { from: Date; to: Date }
async function j(tx: Tx, call: string, args: unknown[]): Promise<any> {
  const r = await tx.one<{ v: any }>(`SELECT ${call} AS v`, args);
  return r.v;
}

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
