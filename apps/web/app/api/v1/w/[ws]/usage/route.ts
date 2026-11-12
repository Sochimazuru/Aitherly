import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { billing } from "@aitherly/core";
import { usageSummary } from "@aitherly/infra";
export const GET = route({ action: "billing.read" }, async ({ principal }) => {
  const b = await wsTx(principal, "app_billing", async (tx) => ({
    balance: await billing.balance(tx),
    buckets: await tx.as("app_billing", () => tx.many("SELECT id, bucket, amount, remaining, expires_at, source, created_at FROM billing.credit_grant ORDER BY expires_at NULLS LAST")),
    quotas: await tx.as("app_billing", () => tx.many("SELECT quota_key, period_start, limit_value, used, reserved FROM billing.quota_usage ORDER BY quota_key")),
    plan: await billing.currentPlan(tx),
  }));
  const daily = await wsTx(principal, "app_runtime", (tx) => usageSummary(tx, 30));
  return { ...b, daily };
});
