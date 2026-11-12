import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
export const GET = route({ action: "billing.read" }, async ({ principal }) => wsTx(principal, "app_billing", (tx) =>
  tx.many("SELECT l.id, l.kind, l.amount, l.memo, l.at, g.bucket FROM billing.ledger_entry l LEFT JOIN billing.credit_grant g ON g.id = l.grant_id ORDER BY l.at DESC, l.id DESC LIMIT 200")));
