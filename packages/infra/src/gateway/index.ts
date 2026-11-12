/**
 * Model gateway (ADR-009). Provider adapters for OpenAI, Anthropic and Gemini exist as
 * ports, but in this build every adapter is a MOCK: none contains an HTTP client and no
 * external endpoint can be called. Mock output is deterministic and domain-specific:
 * modules register "mock responders" per task next to their prompts.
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

export type ProviderId = "openai" | "anthropic" | "gemini";

export interface MockResponse { text: string; data?: unknown }
export type MockResponder = (input: any, meta: { seed: number; tier: ModelTier; provider: string }) => MockResponse;

const g = globalThis as unknown as { __aitherlyResponders?: Map<string, MockResponder> };
g.__aitherlyResponders ??= new Map();
export function registerMockResponder(task: string, r: MockResponder) { g.__aitherlyResponders!.set(task, r); }
export function hasResponder(task: string) { return g.__aitherlyResponders!.has(task); }

export const PROVIDER_LABEL: Record<ProviderId | "platform", string> = {
  platform: "Aitherly platform (mock)",
  openai: "OpenAI adapter (mock)",
  anthropic: "Anthropic adapter (mock)",
  gemini: "Gemini adapter (mock)",
};
export const DEFAULT_MODEL: Record<ProviderId | "platform", string> = {
  platform: "aitherly-mock-1", openai: "openai-mock-model", anthropic: "anthropic-mock-model", gemini: "gemini-mock-model",
};

/** Local, offline key-format checks standing in for a provider "test call". */
export function mockVerifyKey(provider: ProviderId, key: string): { ok: boolean; error?: string } {
  const shapes: Record<ProviderId, RegExp> = {
    openai: /^sk-(?!ant-)[A-Za-z0-9_-]{20,}$/,
    anthropic: /^sk-ant-[A-Za-z0-9_-]{20,}$/,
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

export async function complete(req: GatewayRequest): Promise<ModelResult> {
  if (env().AITHERLY_PROVIDER_MODE !== "mock") throw new Error("Only mock providers exist in this build");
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
