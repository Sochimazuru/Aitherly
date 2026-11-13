import { GatewayError } from "./types";

/**
 * JSON over HTTPS with a timeout and bounded retries. Only idempotent requests (GET, or a
 * POST the caller marks idempotent) are retried, and only on network errors, 429 or 5xx.
 * The Authorization header is never logged or included in an error.
 */
export async function requestJson<T>(provider: string, url: string, init: { method: "GET" | "POST" | "PUT"; auth: string; body?: unknown; idempotent?: boolean; timeoutMs?: number; retries?: number }): Promise<T> {
  const attempts = 1 + (init.method === "GET" || init.idempotent ? (init.retries ?? 2) : 0);
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 250 * 2 ** (i - 1)));
    let res: Response;
    try {
      res = await fetch(url, {
        method: init.method,
        headers: { Authorization: init.auth, "Content-Type": "application/json", Accept: "application/json" },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(init.timeoutMs ?? 15_000),
        redirect: "error",
      });
    } catch (e) {
      last = new GatewayError(provider, `network error (${(e as Error).name})`, undefined, true);
      continue;
    }
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
    if (res.ok) return json as T;
    const msg = typeof json?.message === "string" ? json.message.slice(0, 200) : `HTTP ${res.status}`;
    const retryable = res.status === 429 || res.status >= 500;
    last = new GatewayError(provider, msg, res.status, retryable);
    if (!retryable) break;
  }
  throw last;
}
