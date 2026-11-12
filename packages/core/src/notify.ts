import type { Tx, ModuleRole } from "@aitherly/db";

export interface NotificationInput { kind: string; title: string; body?: string; link?: string; userId?: string | null }

/** In-app notification in the current workspace context. Email delivery is a mock adapter (never sends). */
export async function notify(tx: Tx, n: NotificationInput, role: ModuleRole = "app_core") {
  await tx.as(role, () =>
    tx.query(
      `INSERT INTO core.notification(workspace_id, user_id, kind, title, body, link)
       VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $4, $5)`,
      [n.userId ?? null, n.kind, n.title, n.body ?? "", n.link ?? null],
    ),
  );
}

/**
 * Credit balance warning: when available credits fall below 20% of the plan's monthly
 * allowance (minimum 20), notify the workspace once per 24 hours.
 */
export async function maybeWarnLowCredits(tx: Tx) {
  const b = await tx.as("app_billing", () => tx.maybe<{ available: number; monthly: number }>(
    `SELECT v.available, coalesce(p.monthly_credits, 0) AS monthly
     FROM billing.v_balance v LEFT JOIN billing.subscription s ON true LEFT JOIN billing.plan p ON p.key = s.plan_key LIMIT 1`));
  if (!b) return;
  const threshold = Math.max(20, Math.round(b.monthly * 0.2));
  if (b.available >= threshold) return;
  const recent = await tx.as("app_core", () => tx.maybe(
    "SELECT 1 FROM core.notification WHERE kind = 'credits.low' AND created_at > now() - interval '24 hours' LIMIT 1"));
  if (recent) return;
  await notify(tx, {
    kind: "credits.low", title: "Credit balance is running low",
    body: `${b.available} credits available. Runs that need more than this will not start. Top up or change plan in Usage and billing.`,
    link: "/billing",
  });
}
