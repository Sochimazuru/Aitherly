import "server-only";

/** Evaluates the owner's alert rules (core.admin_alert_rule) against the live health aggregates. Pure, no side effects. */
export interface AlertRule { key: string; label: string; threshold: number; unit: string; enabled: boolean; updated_at: string }
export interface AlertResult extends AlertRule { value: number | null; firing: boolean; detail: string; href: string }

export function evaluateAlerts(h: Record<string, any>): AlertResult[] {
  const rules: AlertRule[] = (h.alert_rules ?? []).map((r: any) => ({ ...r, threshold: Number(r.threshold) }));
  const n = (v: unknown) => Number(v ?? 0);
  const pay = h.payments_7d ?? {}; const runs = h.runs_24h ?? {}; const budget = h.ai_budget;
  const measure: Record<string, { value: number | null; detail: string; href: string; minSample?: boolean }> = {
    payment_failure_rate: { value: n(pay.total) >= 5 ? (n(pay.failed) / n(pay.total)) * 100 : null, detail: `${n(pay.failed)} of ${n(pay.total)} payments failed in 7 days`, href: "/admin/payments" },
    webhook_unprocessed: { value: n(h.webhooks_stale), detail: `${n(h.webhooks_stale)} webhook events unprocessed after 15 minutes`, href: "/admin/system/webhooks" },
    agent_failure_rate: { value: n(runs.total) >= 10 ? (n(runs.failed) / n(runs.total)) * 100 : null, detail: `${n(runs.failed)} of ${n(runs.total)} runs failed in 24 hours`, href: "/admin/ai/agents" },
    queue_backlog: { value: n(h.jobs_waiting_10m), detail: `${n(h.jobs_waiting_10m)} jobs waiting more than 10 minutes`, href: "/admin/system/health" },
    ai_budget_used: { value: budget && n(budget.limit_micros) > 0 ? (n(budget.spent_micros) / n(budget.limit_micros)) * 100 : null, detail: budget ? `${(n(budget.spent_micros) / 1e6).toFixed(2)} of ${(n(budget.limit_micros) / 1e6).toFixed(2)} USD this month` : "No platform AI budget recorded this month", href: "/admin/ai/costs" },
    ai_cost_daily: { value: n(h.ai_cost_24h_micros) / 1e6, detail: `${(n(h.ai_cost_24h_micros) / 1e6).toFixed(2)} USD in 24 hours`, href: "/admin/ai/costs" },
    renewal_failures: { value: n(h.past_due), detail: `${n(h.past_due)} subscriptions past due`, href: "/admin/subscriptions?status=past_due" },
    signup_decline: { value: n(h.signups_prev_7d) >= 10 ? Math.max(0, ((n(h.signups_prev_7d) - n(h.signups_7d)) / n(h.signups_prev_7d)) * 100) : null, detail: `${n(h.signups_7d)} sign-ups this week, ${n(h.signups_prev_7d)} the week before`, href: "/admin/growth/acquisition" },
    email_failures: { value: n(h.email_failed_24h), detail: `${n(h.email_failed_24h)} emails failed in 24 hours`, href: "/admin/system/health" },
  };
  return rules.map((r) => {
    const m = measure[r.key] ?? { value: null, detail: "No measurement available", href: "/admin/system/alerts" };
    const firing = r.enabled && m.value != null && m.value >= r.threshold && (r.unit !== "count" || m.value > 0);
    return { ...r, value: m.value, firing, detail: m.value == null ? `${m.detail} (not enough data to judge)` : m.detail, href: m.href };
  });
}
