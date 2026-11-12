import { route, json, requireIdem } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { PROVIDER_LABEL } from "@aitherly/infra";
/** Never returns ciphertext or key material: provider, last4, status, model only. */
export const GET = route({ action: "workspace.read" }, async ({ principal }) => wsTx(principal, "app_core", async (tx) => {
  const ws = await tx.one<{ settings: any }>("SELECT settings FROM core.workspace");
  const keys = await tx.many("SELECT provider, last4, status, default_model, verified_at, last_error, updated_at FROM core.ai_provider_setting ORDER BY provider");
  return { active: ws.settings?.aiProvider ?? "platform", labels: PROVIDER_LABEL, keys };
}));
