import { env } from "@aitherly/config";

export type TavilySearchStatus = "ok" | "not_configured" | "dpa_required" | "notice_required" | "unavailable" | "rate_limited";

export interface WebResearchSource {
  id: string;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  publishedAt: string | null;
  score: number | null;
}

export interface TavilySearchResult {
  status: TavilySearchStatus;
  sources: WebResearchSource[];
  accessedAt: string | null;
  creditsUsed: number;
  /** Provider request reference, when Tavily returns one. */
  requestId?: string | null;
}

export interface TavilySearchOptions {
  maxResults?: number;
  /** Restrict results to these domains (Tavily include_domains). */
  includeDomains?: string[];
  timeRange?: "day" | "week" | "month" | "year";
  /** Tavily country boost for general searches (lower-case English country name). */
  country?: string;
}

/** True only when the key, master switch, signed DPA and 30-day notice gate are all present. */
export function tavilySearchReady(): boolean {
  const config = env();
  return Boolean(config.TAVILY_SEARCH_ENABLED && config.TAVILY_DPA_CONFIRMED && config.TAVILY_NOTICE_PERIOD_COMPLETE && config.TAVILY_API_KEY);
}

/**
 * Server-side Tavily search. It never fetches result URLs itself.
 * Search stays disabled unless the explicit switch, signed-DPA confirmation, 30-day notice flag and worker key all exist.
 * Only source metadata and short excerpts are returned; no raw page or generated answer.
 */
export async function searchTavily(
  query: string,
  sourcePrefix: string,
  options: TavilySearchOptions = {},
): Promise<TavilySearchResult> {
  const config = env();
  if (!config.TAVILY_SEARCH_ENABLED) return { status: "not_configured", sources: [], accessedAt: null, creditsUsed: 0 };
  if (!config.TAVILY_DPA_CONFIRMED) return { status: "dpa_required", sources: [], accessedAt: null, creditsUsed: 0 };
  if (!config.TAVILY_NOTICE_PERIOD_COMPLETE) return { status: "notice_required", sources: [], accessedAt: null, creditsUsed: 0 };
  if (!config.TAVILY_API_KEY) return { status: "not_configured", sources: [], accessedAt: null, creditsUsed: 0 };

  // eslint-disable-next-line no-control-regex -- deliberately strips control characters from third-party or user text
  const cleanQuery = query.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 350);
  if (!cleanQuery) return { status: "unavailable", sources: [], accessedAt: null, creditsUsed: 0 };

  const maxResults = Math.min(Math.max(1, options.maxResults ?? 5), 8);
  const post = () => fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.TAVILY_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        query: cleanQuery,
        topic: "general",
        search_depth: "basic",
        max_results: maxResults,
        ...(options.includeDomains?.length ? { include_domains: options.includeDomains.slice(0, 50) } : {}),
        ...(options.timeRange ? { time_range: options.timeRange } : {}),
        ...(options.country ? { country: options.country } : {}),
        include_answer: false,
        include_raw_content: false,
        include_published_date: true,
        include_usage: true,
        safe_search: true,
        language: "en",
      }),
      signal: AbortSignal.timeout(12_000),
    });
  try {
    // One bounded retry for transient failures (network, 5xx). Rate limits are not retried.
    let response: Response;
    try { response = await post(); } catch { await new Promise((r) => setTimeout(r, 800)); response = await post(); }
    if (response.status >= 500) { await new Promise((r) => setTimeout(r, 800)); response = await post(); }

    if (!response.ok) {
      return {
        status: response.status === 429 || response.status === 432 ? "rate_limited" : "unavailable",
        sources: [],
        accessedAt: null,
        creditsUsed: 0,
      };
    }

    const body = await response.json() as {
      results?: Array<{
        title?: unknown; url?: unknown; content?: unknown; published_date?: unknown; score?: unknown;
      }>;
      usage?: { credits?: unknown };
      request_id?: unknown;
    };
    const accessedAt = new Date().toISOString();
    const sources: WebResearchSource[] = [];
    for (const result of (Array.isArray(body.results) ? body.results : []).slice(0, maxResults)) {
      const title = typeof result.title === "string" ? result.title.trim().slice(0, 180) : "";
      const rawUrl = typeof result.url === "string" ? result.url : "";
      const url = safePublicUrl(rawUrl);
      if (!title || !url) continue;
      let domain = "";
      try { domain = new URL(url).hostname.toLowerCase(); } catch { continue; }
      const snippet = typeof result.content === "string"
        // eslint-disable-next-line no-control-regex -- deliberately strips control characters from third-party or user text
        ? result.content.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 1000)
        : "";
      sources.push({
        id: sourcePrefix + String(sources.length + 1),
        title,
        url,
        domain,
        snippet,
        publishedAt: typeof result.published_date === "string" ? result.published_date.slice(0, 80) : null,
        score: typeof result.score === "number" && Number.isFinite(result.score) ? result.score : null,
      });
    }
    const usage = Number(body.usage?.credits ?? 0);
    return {
      status: "ok",
      sources,
      accessedAt,
      creditsUsed: Number.isFinite(usage) && usage >= 0 ? Math.min(usage, 100) : 0,
      requestId: typeof body.request_id === "string" ? body.request_id.slice(0, 80) : null,
    };
  } catch {
    // Do not leak provider responses, search queries, keys or stack traces to run logs.
    return { status: "unavailable", sources: [], accessedAt: null, creditsUsed: 0 };
  }
}

function safePublicUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (
      !host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host === "::1" || host === "0.0.0.0" ||
      /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host)
    ) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
