import "server-only";
/**
 * THE only AI gateway for the web app (server-side only; never imported by a client component). Typed chat completion
 * over OpenRouter with per-role model routing and an automatic fallback chain (429 / 5xx / timeout), JSON mode where
 * supported, and a ledger row in blueprint.llm_call for every attempt (including fallbacks) with the model actually used.
 * The analysis worker has the same contract in worker/pipeline/clients.py.
 */
import { env } from "@aitherly/config";
import { withTx } from "@aitherly/db";

export type Role = "vision" | "synthesis" | "formatting";
export interface ChatMessage { role: "system" | "user" | "assistant"; content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> }
export interface ChatResult { text: string; model: string; provider: string | null; tokensIn: number; tokensOut: number; costUsd: number; latencyMs: number; attempts: number }
export interface LedgerContext { workspaceId: string; jobId: string; stage: "perception" | "vision" | "synthesis" | "formatting"; template?: string; templateVersion?: string }

const ROLE_ENV: Record<Role, "MODEL_VISION" | "MODEL_SYNTHESIS" | "MODEL_FORMAT"> = { vision: "MODEL_VISION", synthesis: "MODEL_SYNTHESIS", formatting: "MODEL_FORMAT" };
/** Never a provider that trains on prompts; ZDR is not enforced. Synthesis goes to Anthropic directly. */
const NO_TRAINING = { data_collection: "deny" } as const;
const PROVIDER: Partial<Record<Role, object>> = { synthesis: { ...NO_TRAINING, only: ["anthropic"], allow_fallbacks: false } };
const PARAMS: Record<Role, { temperature: number; max_tokens: number }> = { vision: { temperature: 0.2, max_tokens: 4000 }, synthesis: { temperature: 0.4, max_tokens: 14000 }, formatting: { temperature: 0.3, max_tokens: 4000 } };

export function modelsFor(role: Role): string[] { return env()[ROLE_ENV[role]].split(",").map((m) => m.trim()).filter(Boolean); }
/** Retry on the next model only for rate limits, server errors and timeouts; a 4xx from bad input is final. */
export function shouldFallback(status: number | "timeout") { return status === "timeout" || status === 404 || status === 429 || (typeof status === "number" && status >= 500); }

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;
export async function chat(role: Role, messages: ChatMessage[], opts: { json?: boolean; timeoutMs?: number; ledger?: LedgerContext; fetcher?: Fetcher } = {}): Promise<ChatResult> {
  const e = env();
  if (!e.OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY is not configured.");
  const fetcher = opts.fetcher ?? fetch;
  const chain = modelsFor(role);
  let lastError = "no model configured";
  for (let i = 0; i < chain.length; i++) {
    const model = chain[i]; const started = Date.now();
    let status: number | "timeout" = 0;
    try {
      const r = await fetcher("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", signal: AbortSignal.timeout(opts.timeoutMs ?? 120_000),
        headers: { authorization: `Bearer ${e.OPENROUTER_API_KEY}`, "content-type": "application/json", "x-title": "Aitherly Blueprint" },
        body: JSON.stringify({ model, messages, ...PARAMS[role], usage: { include: true }, provider: PROVIDER[role] ?? NO_TRAINING, ...(opts.json ? { response_format: { type: "json_object" } } : {}) }),
      });
      status = r.status;
      const body = await r.json().catch(() => null) as any;
      if (!r.ok) throw Object.assign(new Error(body?.error?.message ?? `HTTP ${r.status}`), { status: r.status });
      const res: ChatResult = { text: body?.choices?.[0]?.message?.content ?? "", model: body?.model ?? model, provider: body?.provider ?? null, tokensIn: body?.usage?.prompt_tokens ?? 0,
        tokensOut: body?.usage?.completion_tokens ?? 0, costUsd: Number(body?.usage?.cost ?? 0), latencyMs: Date.now() - started, attempts: i + 1 };
      await record(opts.ledger, { model: res.model, provider: res.provider, tokensIn: res.tokensIn, tokensOut: res.tokensOut, costUsd: res.costUsd, latencyMs: res.latencyMs, status: i ? "fallback" : "ok" });
      return res;
    } catch (err) {
      if ((err as Error).name === "TimeoutError" || (err as Error).name === "AbortError") status = "timeout";
      else status = (err as { status?: number }).status ?? status;
      lastError = (err as Error).message.slice(0, 300);
      await record(opts.ledger, { model, tokensIn: 0, tokensOut: 0, costUsd: 0, latencyMs: Date.now() - started, status: "error", error: lastError });
      if (!shouldFallback(status) || i === chain.length - 1) break;
    }
  }
  throw new Error(`OpenRouter ${role} failed: ${lastError}`);
}

async function record(l: LedgerContext | undefined, r: { model: string; provider?: string | null; tokensIn: number; tokensOut: number; costUsd: number; latencyMs: number; status: string; error?: string }) {
  if (!l) return;
  await withTx({ role: "app_blueprint", workspaceId: l.workspaceId }, (tx) => tx.query(
    `INSERT INTO blueprint.llm_call(workspace_id, job_id, stage, model, provider, prompt_template, prompt_template_version, tokens_in, tokens_out, cost_usd, latency_ms, status, error)
     VALUES (nullif(current_setting('app.workspace_id', true), '')::uuid, $1, $2, $3, $12, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [l.jobId, l.stage, r.model, l.template ?? null, l.templateVersion ?? null, r.tokensIn, r.tokensOut, r.costUsd, r.latencyMs, r.status, r.error ?? null, r.provider ?? null]));
}
