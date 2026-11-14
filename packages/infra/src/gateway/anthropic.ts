/**
 * Anthropic adapter (official SDK, server-side only). One structured-output call per task
 * (output_config.format from the task's zod schema); the JSON reply is validated against the
 * same schema, then the task's own postprocess runs. Nothing about the prompt or the reply is logged.
 *
 * - Models per tier come from configuration (AI_MODEL_FAST / _STANDARD / _DEEP).
 * - Thinking is adaptive (the default on these models); depth is set with output_config.effort.
 * - Opus 5.5 and Sonnet 5.5 requests opt into server-side refusal fallbacks ("default"
 *   routing); the model that actually served the reply is reported and priced.
 * - Timeouts and retries: the SDK retries 408/409/429/5xx and connection errors (maxRetries 2)
 *   within AI_TIMEOUT_MS per attempt. Cancellation: the caller's AbortSignal is passed through.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { env } from "@aitherly/config";
import type { ModelResult, ModelTier } from "../runs/sdk";
import { ProviderError } from "../runs/sdk";
import { dataMessage, TIER_EFFORT, DATA_RULES, type TaskSpec } from "./tasks";

export const ANTHROPIC_LABEL = "Anthropic";
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

export function modelForTier(tier: ModelTier): string {
  const e = env();
  return tier === "fast" ? e.AI_MODEL_FAST : tier === "deep" ? e.AI_MODEL_DEEP : e.AI_MODEL_STANDARD;
}

const clients = new Map<string, Anthropic>();
function client(apiKey: string): Anthropic {
  const e = env();
  const k = `${e.ANTHROPIC_API_BASE ?? ""}|${e.AI_TIMEOUT_MS}|${apiKey}`;
  let c = clients.get(k);
  if (!c) {
    c = new Anthropic({ apiKey, baseURL: e.ANTHROPIC_API_BASE, timeout: e.AI_TIMEOUT_MS, maxRetries: 2 });
    if (clients.size > 64) clients.clear(); // BYOK keys: keep the cache bounded
    clients.set(k, c);
  }
  return c;
}

export interface AnthropicCall {
  spec: TaskSpec;
  input: Record<string, unknown>;
  tier: ModelTier;
  apiKey: string;
  keySource: "platform" | "byok";
  onDelta?: (delta: string) => Promise<void> | void;
  signal?: AbortSignal;
}

/** Map SDK errors to a ProviderError with a safe, user-facing message (never the key or prompt). */
function providerError(e: unknown, keySource: "platform" | "byok"): ProviderError {
  const who = keySource === "byok" ? "the workspace's Anthropic key" : "the Aitherly platform key";
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return new ProviderError(ANTHROPIC_LABEL, `Anthropic rejected ${who} (${e.status}).${keySource === "byok" ? " The run was not retried with the platform key." : ""}`);
  if (e instanceof Anthropic.RateLimitError) return new ProviderError(ANTHROPIC_LABEL, "Anthropic is rate limiting requests right now. Try again in a minute.");
  if (e instanceof Anthropic.BadRequestError) return new ProviderError(ANTHROPIC_LABEL, `Anthropic could not process this request (400).`);
  if (e instanceof Anthropic.APIUserAbortError) return new ProviderError(ANTHROPIC_LABEL, "The model call was cancelled.");
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new ProviderError(ANTHROPIC_LABEL, "The model call timed out.");
  if (e instanceof Anthropic.APIConnectionError) return new ProviderError(ANTHROPIC_LABEL, "Aitherly could not reach Anthropic.");
  if (e instanceof Anthropic.APIError) return new ProviderError(ANTHROPIC_LABEL, `Anthropic returned an error (${e.status ?? "unknown"}).`);
  if (e instanceof ProviderError) return e;
  return new ProviderError(ANTHROPIC_LABEL, "The model reply did not match the expected format.");
}

export async function runAnthropic(call: AnthropicCall): Promise<ModelResult> {
  const { spec, input, tier } = call;
  const model = modelForTier(tier);
  const user = spec.user ? spec.user(input) : dataMessage(input);
  let msg, requestId: string | null | undefined;
  try {
    ({ data: msg, request_id: requestId } = await client(call.apiKey).beta.messages.create({
      model,
      max_tokens: spec.maxTokens,
      system: [{ type: "text", text: `${spec.system}\n\n${DATA_RULES}`, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: user }],
      output_config: { effort: spec.effort ?? TIER_EFFORT[tier], format: betaZodOutputFormat(spec.schema as any) },
      ...(FALLBACK_MODELS.has(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    }, { signal: call.signal }).withResponse());
  } catch (e) {
    throw providerError(e, call.keySource);
  }
  if (msg.stop_reason === "refusal") throw new ProviderError(ANTHROPIC_LABEL, "The model declined this request. Nothing was charged; try rephrasing it.");
  if (msg.stop_reason === "max_tokens") throw new ProviderError(ANTHROPIC_LABEL, "The model reply was cut off before it was complete.");
  // Structured outputs constrain the reply to the schema; validate it again before anything is saved.
  const raw = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new ProviderError(ANTHROPIC_LABEL, "The model reply did not match the expected format."); }
  const parsed = spec.schema.safeParse(json);
  if (!parsed.success) throw new ProviderError(ANTHROPIC_LABEL, "The model reply did not match the expected format.");

  let data = parsed.data as any;
  if (spec.postprocess) data = spec.postprocess(data, input);
  const text = spec.text(data, input);
  if (call.onDelta) {
    // Structured replies arrive whole; stream the derived text in short pieces for the live view.
    const parts = text.match(/\S+\s*/g) ?? [text];
    let buf = "";
    for (let i = 0; i < parts.length; i++) {
      if (call.signal?.aborted) break;
      buf += parts[i];
      if (buf.length > 48 || i === parts.length - 1) { await call.onDelta(buf); buf = ""; }
    }
  }
  const u = msg.usage;
  return {
    text, data, provider: ANTHROPIC_LABEL, model: msg.model ?? model, keySource: call.keySource,
    tokensIn: u.input_tokens, tokensOut: u.output_tokens,
    cacheReadTokens: u.cache_read_input_tokens ?? 0, cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    requestId: requestId ?? null, mock: false,
  };
}

/** Live key check for BYOK: one lightweight authenticated call (lists one model). */
export async function verifyAnthropicKey(apiKey: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await client(apiKey).models.list({ limit: 1 });
    return { ok: true };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { ok: false, error: "Anthropic rejected this key." };
    return { ok: false, error: "Aitherly could not reach Anthropic to check the key. Try again." };
  }
}
