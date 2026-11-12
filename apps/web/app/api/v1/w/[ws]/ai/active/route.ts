import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { AppError, recordAudit } from "@aitherly/core";
import { ActiveProviderBody } from "@aitherly/contracts";
/** Choose which key runs use. A failing workspace key fails the run; there is no fallback. */
export const PATCH = route({ action: "ai.manage", body: ActiveProviderBody }, async ({ principal, body }) => {
  await wsTx(principal, "app_core", async (tx) => {
    if (body.provider !== "platform") {
      const k = await tx.maybe("SELECT 1 FROM core.ai_provider_setting WHERE provider = $1 AND status = 'active'", [body.provider]);
      if (!k) throw new AppError("validation_failed", "Add a working key for that provider first");
    }
    await tx.query("UPDATE core.workspace SET settings = settings || $1::jsonb", [JSON.stringify({ aiProvider: body.provider })]);
    await recordAudit(tx, { action: "ai.active_provider_changed", actorKind: "user", actorId: principal.userId, data: { provider: body.provider } });
  });
  return { ok: true };
});
