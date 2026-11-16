import type { NextRequest } from "next/server";
import { env } from "@aitherly/config";
import { adminTx, admin } from "@aitherly/core";
import { providerMode, verifyOpenRouterKey } from "@aitherly/infra";
import { json } from "@/lib/server/api";
import { adminApi } from "@/lib/server/admin-api";

/**
 * Connection test for the platform AI provider, run on the server. It reads the key's own status from
 * OpenRouter (no model call, no cost) and returns only ok/error. The key never leaves the server.
 */
export async function POST(req: NextRequest) {
  return adminApi(req, "view_diagnostics", async (a) => {
    const e = env();
    let result: { ok: boolean; error?: string; mode: string };
    if (providerMode() === "mock") result = { ok: false, mode: "mock", error: "This environment runs the offline mock model (AITHERLY_PROVIDER_MODE=mock); no provider is called." };
    else if (!e.OPENROUTER_API_KEY) result = { ok: false, mode: "live", error: "OPENROUTER_API_KEY is not set for this service." };
    else result = { ...(await verifyOpenRouterKey(e.OPENROUTER_API_KEY)), mode: "live" };
    await adminTx(a, "ai_connection_test", "openrouter", (tx) => admin.logData(tx, a.userId, "ai_connection_test", "openrouter", { ok: result.ok, mode: result.mode }));
    return json({ ...result, testedAt: new Date().toISOString() });
  });
}
