/**
 * OpenRouter adapter (https://openrouter.ai/api/v1, OpenAI-compatible Chat Completions), server-side only.
 *
 * One structured-output request per task: the task's zod schema as JSON Schema with strict mode
 * (`response_format: json_schema`). The reply is parsed and validated against the same zod schema
 * before anything is saved, then the task's own postprocess runs. Malformed JSON is never accepted.
 *
 * Privacy routing on every request (fail closed): `provider.zdr = true` (zero-data-retention endpoints
 * only) and `provider.data_collection = "deny"` (no provider that may store or train on prompts).
 * We deliberately omit `require_parameters`: OpenRouter treats `response_format` as a soft routing
 * preference even without it, so endpoints supporting structured outputs are still preferred, while
 * optional parameters such as reasoning hints do not unnecessarily disqualify an otherwise eligible
 * ZDR endpoint. The JSON Schema is still strict and every response is validated locally. If no ZDR
 * endpoint meets the data policy, OpenRouter refuses the request; there is no fallback outside it.
 *
 * Retries: 408/429/5xx and connection errors, twice, with backoff, within AI_TIMEOUT_MS per attempt.
 * Cost: OpenRouter reports the billed cost per request (`usage.cost`, USD); it is recorded as the
 * actual spend. Nothing about the prompt or the reply is logged, and the key never leaves the server.
 */
import { env } from "@aitherly/config";
import type { ModelResult, ModelTier } from "../runs/sdk";
import { ProviderError } from "../runs/sdk";
import { aiz, dataMessage, TIER_EFFORT, DATA_RULES, type TaskSpec } from "./tasks";

export const OPENROUTER_LABEL = "OpenRouter";
const DEFAULT_BASE = "https://openrouter.ai/api/v1";
/** The data policy every request carries. */
export const PRIVACY_ROUTING = { zdr: true, data_collection: "deny" } as const;

export function modelForTier(tier: ModelTier): string {
  const e = env();
  return tier === "fast" ? e.AI_MODEL_FAST : tier === "deep" ? e.AI_MODEL_DEEP : e.AI_MODEL_STANDARD;
}
const base = () => (env().OPENROUTER_API_BASE ?? DEFAULT_BASE).replace(/\/$/, "");

/** The task's schema as strict JSON Schema: every constraint kept except $schema and zod's vacuous safe-integer bounds. */
export function strictJsonSchema(schema: unknown): unknown {
  const walk = (node: any): any => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== "object") return node;
    const out: any = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "$schema") continue;
      if (node.type === "integer" && ((k === "minimum" && v === -Number.MAX_SAFE_INTEGER) || (k === "maximum" && v === Number.MAX_SAFE_INTEGER))) continue;
      out[k] = walk(v);
    }
    return out;
  };
  return walk(aiz.toJSONSchema(schema as any));
}

/** A request that failed before anything could have been billed (an HTTP error answer without usage). */
export class OpenRouterError extends ProviderError {
  constructor(message: string, readonly unbilled: boolean) { super(OPENROUTER_LABEL, message); }
}

export interface OpenRouterCall {
  spec: TaskSpec; input: Record<string, unknown>; tier: ModelTier; apiKey: string; keySource: "platform" | "byok";
  onDelta?: (delta: string) => Promise<void> | void; signal?: AbortSignal;
}

/** What the request will look like; also used to size budget reservations before it is sent. */
export function buildRequest(spec: TaskSpec, input: Record<string, unknown>, tier: ModelTier) {
  const user = spec.user ? spec.user(input) : dataMessage(input);
  return {
    model: modelForTier(tier),
    messages: [{ role: "system", content: `${spec.system}\n\n${DATA_RULES}` }, { role: "user", content: user }],
    max_tokens: spec.maxTokens,
    reasoning: { effort: spec.effort ?? TIER_EFFORT[tier] },
    response_format: { type: "json_schema", json_schema: { name: spec.task.replace(/[^A-Za-z0-9_-]/g, "_"), strict: true, schema: strictJsonSchema(spec.schema) } },
    provider: { ...PRIVACY_ROUTING },
    stream: false,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

function httpError(status: number, message: string, keySource: "platform" | "byok"): OpenRouterError {
  const who = keySource === "byok" ? "the workspace's OpenRouter key" : "the Aitherly platform key";
  if (status === 401 || status === 403) return new OpenRouterError(`OpenRouter rejected ${who} (${status}).${keySource === "byok" ? " The run was not retried with the platform key." : ""}`, true);
  if (status === 402) return new OpenRouterError(keySource === "byok" ? "The workspace's OpenRouter key has no credit left." : "Aitherly's AI capacity is temporarily unavailable. Please try again later.", true);
  if (status === 404 && /data policy|zdr|no endpoints/i.test(message)) return new OpenRouterError("No AI provider meets Aitherly's data policy for this model right now, so the request was not sent.", true);
  if (status === 429) return new OpenRouterError("The AI provider is rate limiting requests right now. Try again in a minute.", true);
  if (status === 400 || status === 404 || status === 422) return new OpenRouterError(`OpenRouter could not process this request (${status}).`, true);
  return new OpenRouterError(`OpenRouter returned an error (${status}).`, false);
}

export async function runOpenRouter(call: OpenRouterCall): Promise<ModelResult> {
  const { spec, input, tier } = call;
  const e = env();
  const body = buildRequest(spec, input, tier);
  let json: any = null;
  for (let attempt = 0; ; attempt++) {
    const signals = [AbortSignal.timeout(e.AI_TIMEOUT_MS), ...(call.signal ? [call.signal] : [])];
    let res: Response;
    try {
      res = await fetch(`${base()}/chat/completions`, {
        method: "POST", signal: AbortSignal.any(signals),
        headers: { Authorization: `Bearer ${call.apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
    } catch (err) {
      if (call.signal?.aborted) throw new OpenRouterError("The model call was cancelled.", false);
      if (attempt < 2) { await sleep(400 * 2 ** attempt); continue; }
      throw new OpenRouterError((err as Error)?.name === "TimeoutError" ? "The model call timed out." : "Aitherly could not reach OpenRouter.", false);
    }
    const text = await res.text();
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    const errStatus = !res.ok ? res.status : json?.error ? Number(json.error.code) || 502 : 0;
    if (!errStatus) break;
    if (RETRYABLE.has(errStatus) && attempt < 2) { await sleep(400 * 2 ** attempt); continue; }
    throw httpError(errStatus, String(json?.error?.message ?? ""), call.keySource);
  }

  const choice = json?.choices?.[0];
  const msg = choice?.message ?? {};
  if (msg.refusal || choice?.finish_reason === "content_filter") throw new OpenRouterError("The model declined this request. Nothing was charged in credits; try rephrasing it.", false);
  if (choice?.finish_reason === "length") throw new OpenRouterError("The model reply was cut off before it was complete.", false);
  const raw = typeof msg.content === "string" ? msg.content : Array.isArray(msg.content) ? msg.content.map((p: any) => p?.text ?? "").join("") : "";
  let parsedJson: unknown;
  try { parsedJson = JSON.parse(raw); } catch { throw new OpenRouterError("The model reply did not match the expected format.", false); }
  const parsed = spec.schema.safeParse(parsedJson);
  if (!parsed.success) throw new OpenRouterError("The model reply did not match the expected format.", false);

  let data = parsed.data as any;
  if (spec.postprocess) data = spec.postprocess(data, input);
  const outText = spec.text(data, input);
  if (call.onDelta) {
    // Structured replies arrive whole; stream the derived text in short pieces for the live view.
    const parts = outText.match(/\S+\s*/g) ?? [outText];
    let buf = "";
    for (let i = 0; i < parts.length; i++) {
      if (call.signal?.aborted) break;
      buf += parts[i];
      if (buf.length > 48 || i === parts.length - 1) { await call.onDelta(buf); buf = ""; }
    }
  }
  const u = json?.usage ?? {};
  const cost = typeof u.cost === "number" && Number.isFinite(u.cost) && u.cost >= 0 ? Math.round(u.cost * 1e6) : null;
  return {
    text: outText, data, provider: OPENROUTER_LABEL, model: String(json?.model ?? body.model), keySource: call.keySource,
    tokensIn: Number(u.prompt_tokens ?? 0), tokensOut: Number(u.completion_tokens ?? 0),
    reasoningTokens: Number(u.completion_tokens_details?.reasoning_tokens ?? 0),
    cacheReadTokens: Number(u.prompt_tokens_details?.cached_tokens ?? 0), cacheWriteTokens: Number(u.prompt_tokens_details?.cache_write_tokens ?? 0),
    costUsdMicros: cost, servedProvider: typeof json?.provider === "string" ? json.provider : null,
    requestId: typeof json?.id === "string" ? json.id : null, mock: false,
  };
}

/** Live key check for BYOK: one authenticated read of the key's own status (no model call, no cost). */
export async function verifyOpenRouterKey(apiKey: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await fetch(`${base()}/key`, { headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(10_000) });
    if (r.status === 401 || r.status === 403) return { ok: false, error: "OpenRouter rejected this key." };
    if (!r.ok) return { ok: false, error: "Aitherly could not reach OpenRouter to check the key. Try again." };
    return { ok: true };
  } catch { return { ok: false, error: "Aitherly could not reach OpenRouter to check the key. Try again." }; }
}
