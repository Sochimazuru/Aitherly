/**
 * Model gateway (ADR-009). Two modes, chosen by AITHERLY_PROVIDER_MODE:
 *  - mock: deterministic, domain-specific responders registered per task (local, tests, demo).
 *    No HTTP client is involved and nothing is charged.
 *  - live: real provider calls through the OpenRouter adapter (./openrouter.ts) using the
 *    task specs modules register next to their responders (./tasks.ts).
 * Features call complete() only; adding a provider means adding an adapter, not editing features.
 *
 * BYOK: when a workspace selects its own provider key, calls go through the vault.
 * If that key fails, the call fails with provider_error. There is NO fallback to the
 * platform key (accepted ADR-010 policy).
 */
import { createHash } from "node:crypto";
import { env } from "@aitherly/config";
import type { ModelResult, ModelTier } from "../runs/sdk";
import { ProviderError } from "../runs/sdk";
import { useSecret } from "../vault";
import { getTaskSpec } from "./tasks";
import { runOpenRouter, verifyOpenRouterKey, OPENROUTER_LABEL, modelForTier } from "./openrouter";
import { limit } from "./limiter";

export { registerTaskSpec, getTaskSpec, registeredTaskSpecs, dataMessage, aiz, DATA_RULES, type TaskSpec } from "./tasks";
export { modelForTier, buildRequest as plannedRequest, OpenRouterError, PRIVACY_ROUTING } from "./openrouter";

export type ProviderId = "openai" | "anthropic" | "gemini" | "openrouter";

export interface MockResponse { text: string; data?: unknown }
export type MockResponder = (input: any, meta: { seed: number; tier: ModelTier; provider: string }) => MockResponse;

const g = globalThis as unknown as { __aitherlyResponders?: Map<string, MockResponder> };
g.__aitherlyResponders ??= new Map();
export function registerMockResponder(task: string, r: MockResponder) { g.__aitherlyResponders!.set(task, r); }
export function hasResponder(task: string) { return g.__aitherlyResponders!.has(task); }

export const PROVIDER_LABEL: Record<ProviderId | "platform", string> = {
  platform: "Aitherly platform",
  openai: "OpenAI",
  anthropic: "Anthropic",
  openrouter: "OpenRouter",
  gemini: "Gemini",
};
export const DEFAULT_MODEL: Record<ProviderId | "platform", string> = {
  platform: "aitherly-mock-1", openai: "openai-mock-model", anthropic: "anthropic-mock-model", gemini: "gemini-mock-model", openrouter: "openrouter-mock-model",
};

/** Local, offline key-format checks standing in for a provider "test call". */
export function mockVerifyKey(provider: ProviderId, key: string): { ok: boolean; error?: string } {
  const shapes: Record<ProviderId, RegExp> = {
    openai: /^sk-(?!ant-)[A-Za-z0-9_-]{20,}$/,
    anthropic: /^sk-ant-[A-Za-z0-9_-]{20,}$/,
    openrouter: /^sk-or-[A-Za-z0-9_-]{20,}$/,
    gemini: /^AIza[A-Za-z0-9_-]{30,}$/,
  };
  if (!shapes[provider].test(key)) return { ok: false, error: `That does not look like a ${provider} key.` };
  if (/invalid/i.test(key)) return { ok: false, error: "The provider rejected this key (mock check)." };
  return { ok: true };
}

export function seedOf(task: string, input: unknown) {
  return parseInt(createHash("sha256").update(task + JSON.stringify(input)).digest("hex").slice(0, 8), 16);
}

const approxTokens = (s: string) => Math.max(1, Math.round(s.length / 4));

export interface GatewayRequest {
  task: string;
  input: Record<string, unknown>;
  tier: ModelTier;
  provider: ProviderId | "platform";
  secretId?: string | null;
  workspaceId: string;
  onDelta?: (delta: string) => Promise<void> | void;
  signal?: AbortSignal;
}

async function runMock(req: GatewayRequest, providerLabel: string): Promise<ModelResult> {
  const responder = g.__aitherlyResponders!.get(req.task);
  if (!responder) throw new ProviderError(providerLabel, `No mock responder registered for task ${req.task}`);
  const seed = seedOf(req.task, req.input);
  const res = responder(req.input, { seed, tier: req.tier, provider: providerLabel });
  if (req.onDelta) {
    const delay = env().MOCK_STREAM_DELAY_MS;
    const parts = res.text.match(/\S+\s*/g) ?? [res.text];
    let buf = "";
    for (let i = 0; i < parts.length; i++) {
      if (req.signal?.aborted) break;
      buf += parts[i];
      if (buf.length > 24 || i === parts.length - 1) {
        await req.onDelta(buf);
        buf = "";
        if (delay) await new Promise((r) => setTimeout(r, delay * 2));
      }
    }
  }
  return {
    text: res.text, data: res.data ?? null, provider: providerLabel,
    model: DEFAULT_MODEL[req.provider], keySource: req.provider === "platform" ? "platform" : "byok",
    tokensIn: approxTokens(JSON.stringify(req.input)), tokensOut: approxTokens(res.text), mock: true,
  };
}

export function providerMode(): "mock" | "live" { return env().AITHERLY_PROVIDER_MODE; }

/** Which provider and model a call would use (for pricing checks before the call). */
export function plannedModel(provider: ProviderId | "platform", tier: ModelTier): { provider: string; model: string } {
  if (providerMode() === "mock") return { provider: "mock", model: DEFAULT_MODEL[provider] };
  return { provider: "openrouter", model: modelForTier(tier) };
}

/** Checks a workspace key. Live mode: a real authenticated call for OpenRouter (the only live gateway). */
export async function verifyProviderKey(provider: ProviderId, key: string): Promise<{ ok: boolean; error?: string }> {
  const shape = mockVerifyKey(provider, key);
  if (!shape.ok || providerMode() === "mock") return shape;
  if (provider !== "openrouter") return { ok: false, error: "Only OpenRouter keys can be used with real AI." };
  return verifyOpenRouterKey(key);
}

export async function complete(req: GatewayRequest): Promise<ModelResult> {
  if (providerMode() === "mock") {
    if (req.provider === "platform") return runMock(req, PROVIDER_LABEL.platform);
    if (!req.secretId) throw new ProviderError(PROVIDER_LABEL[req.provider], "No key stored for the selected provider");
    return useSecret(req.workspaceId, req.secretId, async (key) => {
      const check = mockVerifyKey(req.provider as ProviderId, key);
      if (!check.ok || /revoked|fail/i.test(key)) {
        throw new ProviderError(PROVIDER_LABEL[req.provider], `${PROVIDER_LABEL[req.provider]} rejected the workspace key (401). The run was not retried with the platform key.`);
      }
      return runMock(req, PROVIDER_LABEL[req.provider]);
    });
  }

  // live
  const spec = getTaskSpec(req.task);
  if (!spec) throw new ProviderError(OPENROUTER_LABEL, `No model task is defined for ${req.task}`);
  const call = { spec, input: req.input, tier: req.tier, onDelta: req.onDelta, signal: req.signal };
  if (req.provider === "platform") {
    const key = env().OPENROUTER_API_KEY;
    if (!key) throw new ProviderError(OPENROUTER_LABEL, "Real AI is not configured on this server.");
    return limit(() => runOpenRouter({ ...call, apiKey: key, keySource: "platform" }));
  }
  if (req.provider !== "openrouter") throw new ProviderError(PROVIDER_LABEL[req.provider], `${req.provider} keys cannot be used with real AI yet. Switch the workspace to OpenRouter or the platform.`);
  if (!req.secretId) throw new ProviderError(OPENROUTER_LABEL, "No key stored for the selected provider");
  // BYOK: the workspace key only. If it fails, the call fails: no fallback to the platform key.
  return useSecret(req.workspaceId, req.secretId, (key) => limit(() => runOpenRouter({ ...call, apiKey: key, keySource: "byok" })));
}
