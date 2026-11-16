import type { NextRequest } from "next/server";
import { z } from "zod";
import { AppError, admin, adminTx } from "@aitherly/core";
import { json } from "@/lib/server/api";
import { adminApi } from "@/lib/server/admin-api";

/** Updates one alert rule's threshold or switches it off. Audited in the database function. */
export async function POST(req: NextRequest) {
  return adminApi(req, "manage_alerts", async (a) => {
    const b = z.object({ key: z.string().regex(/^[a-z_]{3,40}$/), threshold: z.number().min(0).max(1_000_000), enabled: z.boolean() }).parse(await req.json());
    const ok = await adminTx(a, "alert_rule", b.key, (tx) => admin.setAlertRule(tx, a.userId, b.key, b.threshold, b.enabled));
    if (!ok) throw new AppError("not_found", "Unknown alert rule");
    return json({ ok: true });
  });
}
