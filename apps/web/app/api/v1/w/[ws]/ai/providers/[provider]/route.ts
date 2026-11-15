import { route } from "@/lib/server/api";
import { wsTx } from "@/lib/server/auth";
import { AppError, billing, recordAudit } from "@aitherly/core";
import { ProviderId, ProviderKeyBody } from "@aitherly/contracts";
import { vault, verifyProviderKey, DEFAULT_MODEL, providerMode, modelForTier } from "@aitherly/infra";

export const PUT = route({ action: "ai.manage", body: ProviderKeyBody }, async ({ principal, params, body }) => {
  const provider = ProviderId.parse(params.provider);
  const plan = await wsTx(principal, "app_billing", (tx) => billing.currentPlan(tx));
  if (!plan.byok) throw new AppError("plan_required", `Bring-your-own-key needs the Builder or Studio plan. You are on ${plan.name}.`);
  // Live mode: a real authenticated call to the provider with this key (never logged or echoed).
  const check = await verifyProviderKey(provider, body.apiKey);
  if (!check.ok) return { status: "invalid", error: check.error };
  await wsTx(principal, "app_core", async (tx) => {
    const old = await tx.maybe<{ secret_id: string }>("SELECT secret_id FROM core.ai_provider_setting WHERE provider = $1", [provider]);
    const s = await vault.putSecret(tx, `ai:${provider}`, body.apiKey);
    await tx.query(`INSERT INTO core.ai_provider_setting(workspace_id, provider, secret_id, last4, status, default_model, verified_at)
      VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, 'active', $4, now())
      ON CONFLICT (workspace_id, provider) DO UPDATE SET secret_id = EXCLUDED.secret_id, last4 = EXCLUDED.last4, status = 'active', default_model = EXCLUDED.default_model, verified_at = now(), last_error = NULL, updated_at = now()`,
      [provider, s.id, s.last4, body.defaultModel ?? (providerMode() === "live" && provider === "openrouter" ? modelForTier("standard") : DEFAULT_MODEL[provider])]);
    if (old) await vault.revokeSecret(tx, old.secret_id);
    await recordAudit(tx, { action: "ai.key_saved", actorKind: "user", actorId: principal.userId, targetKind: "provider", targetId: provider, data: { last4: s.last4 } });
  });
  return { status: "active" };
});
export const DELETE = route({ action: "ai.manage" }, async ({ principal, params }) => {
  const provider = ProviderId.parse(params.provider);
  await wsTx(principal, "app_core", async (tx) => {
    const row = await tx.maybe<{ secret_id: string }>("UPDATE core.ai_provider_setting SET status = 'revoked', updated_at = now() WHERE provider = $1 RETURNING secret_id", [provider]);
    if (row) await vault.revokeSecret(tx, row.secret_id);
    await tx.query(`UPDATE core.workspace SET settings = settings || '{"aiProvider":"platform"}'::jsonb WHERE settings->>'aiProvider' = $1`, [provider]);
    await recordAudit(tx, { action: "ai.key_revoked", actorKind: "user", actorId: principal.userId, targetKind: "provider", targetId: provider });
  });
  return { ok: true };
});
