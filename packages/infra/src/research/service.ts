/**
 * Central web research service. Every agent internet request goes through here:
 *
 *   agent tool call → engine permission check → this service (policy, gates, limits, minimisation)
 *     → Tavily search, or safe retrieval of a URL an authorised search returned → evidence → agent
 *
 * The agent's identity is the run's agent key (trusted, from the run record). Nothing in a prompt,
 * model output or tool argument can change the policy, the limits or the destination.
 */
import { env } from "@aitherly/config";
import { AppError } from "@aitherly/core";
import type { ResearchCategory, ToolContext, ToolDefinition } from "../runs/sdk";
import { z } from "zod";
import { canFetch, canSearch, domainAllowed, isOfficialDomain, OFFICIAL_DOMAINS, webPolicyFor } from "./policy";
import { minimiseQuery } from "./minimise";
import { safeFetch, type FetchFailure } from "./safe-fetch";
import { searchTavily, tavilySearchReady, type TavilySearchStatus, type WebResearchSource } from "./tavily";

/** Tools whose results authorise later retrieval of the URLs they returned. */
export const SEARCH_TOOL_KEYS = ["web.search", "founder.web_research"];
export const FETCH_TOOL_KEY = "web.fetch_source";
const CATEGORIES = ["market", "competitors", "customer_discussions", "industry_benchmarks", "official_statistics", "regulation"] as const;

export type SourceType = "official" | "forum" | "news" | "company_or_other";
export interface EvidenceSource extends WebResearchSource {
  sourceType: SourceType;
  retrievedAt: string;
  providerRef: string | null;
  category: ResearchCategory;
}
export interface SearchOutcome {
  category: ResearchCategory;
  status: TavilySearchStatus | "limit_reached";
  /** The minimised phrase actually sent (for the audit trail and the user). */
  query: string | null;
  sources: EvidenceSource[];
}
export interface WebSearchResult {
  provider: "Tavily";
  untrusted: true;
  status: TavilySearchStatus | "limit_reached" | "partial";
  accessedAt: string | null;
  creditsUsed: number;
  /** Number of provider searches made in this call (counted against the task and daily limits). */
  searches: number;
  results: SearchOutcome[];
}

const FORUMS = ["reddit.com", "quora.com", "stackexchange.com", "stackoverflow.com", "news.ycombinator.com", "producthunt.com", "indiehackers.com", "nairaland.com"];
const NEWS = ["reuters.com", "bloomberg.com", "ft.com", "bbc.co.uk", "bbc.com", "techcrunch.com", "theguardian.com", "nytimes.com", "wsj.com", "techcabal.com", "businessday.ng", "punchng.com"];
function sourceType(host: string): SourceType {
  const h = host.replace(/^www\./, "");
  const on = (list: string[]) => list.some((d) => h === d || h.endsWith(`.${d}`));
  if (isOfficialDomain(h)) return "official";
  if (on(FORUMS) || /^(community|forum|forums)\./.test(h)) return "forum";
  if (on(NEWS)) return "news";
  return "company_or_other";
}

const denied = (why: string) => new AppError("forbidden", why);

async function used(ctx: ToolContext, scope: "run" | "workspace_day", what: "searches" | "fetches"): Promise<number> {
  const keys = what === "searches" ? SEARCH_TOOL_KEYS : [FETCH_TOOL_KEY];
  return ctx.db("app_runtime", async (tx) => {
    const row = await tx.one<{ n: string }>(
      `SELECT coalesce(sum(${what === "searches" ? "coalesce((result->'untrusted_data'->>'searches')::int, 0)" : "CASE WHEN result->'untrusted_data'->>'status' = 'ok' THEN 1 ELSE 0 END"}), 0) AS n
         FROM runtime.tool_call
        WHERE status = 'succeeded' AND tool_key = ANY($2)
          AND ${scope === "run" ? "run_id = $1" : "created_at > now() - interval '24 hours' AND $1::uuid IS NOT NULL"}`,
      [scope === "run" ? ctx.run.id : ctx.run.workspaceId, keys]);
    return Number(row.n);
  });
}

/** Terms that identify the venture: removed from every outbound query, whatever the agent asked. */
async function ventureTerms(ctx: ToolContext): Promise<string[]> {
  if (!ctx.run.projectId) return [];
  const p = await ctx.db("app_core", (tx) => tx.maybe<{ name: string; tagline: string | null }>("SELECT name, tagline FROM core.project WHERE id = $1", [ctx.run.projectId]));
  return [p?.name, p?.tagline].filter((x): x is string => !!x && x.trim().length >= 3);
}

export interface SearchRequest { category: ResearchCategory; query: string; geography?: string; timeRange?: "day" | "week" | "month" | "year" }

/**
 * Runs up to a few searches for one agent task. Throws (forbidden) when the agent may not search or asks
 * for a category outside its policy; returns a fail-closed status when the provider is not enabled.
 */
export async function webSearch(ctx: ToolContext, requests: SearchRequest[], opts: { prefixes?: string[]; exclude?: string[] } = {}): Promise<WebSearchResult> {
  const policy = webPolicyFor(ctx.run.agentKey);
  if (!canSearch(policy.accessLevel)) throw denied("This agent has no internet access.");
  for (const r of requests) if (!policy.allowedResearchCategories.includes(r.category)) throw denied(`This agent may not research ${r.category.replace(/_/g, " ")}.`);
  const base: WebSearchResult = { provider: "Tavily", untrusted: true, status: "ok", accessedAt: null, creditsUsed: 0, searches: 0, results: [] };

  if (!tavilySearchReady()) {
    const gate = await searchTavily("", "S"); // returns the precise gate status without any network call
    return { ...base, status: gate.status, results: requests.map((r) => ({ category: r.category, status: gate.status, query: null, sources: [] })) };
  }

  const exclude = [...(await ventureTerms(ctx)), ...(opts.exclude ?? [])];
  let runUsed = await used(ctx, "run", "searches");
  const dayUsed = await used(ctx, "workspace_day", "searches");
  const dayCap = env().WEB_RESEARCH_DAILY_SEARCHES;
  const includeDomains = policy.accessLevel === "official_sources_only" ? [...OFFICIAL_DOMAINS, ...policy.allowedDomains] : policy.allowedDomains.length ? policy.allowedDomains : undefined;

  for (const [i, r] of requests.entries()) {
    const query = minimiseQuery(`${r.query} ${r.geography ?? ""}`, { exclude });
    if (!query) { base.results.push({ category: r.category, status: "unavailable", query: null, sources: [] }); continue; }
    if (runUsed >= policy.maxQueriesPerTask || dayUsed + base.searches >= dayCap) {
      base.results.push({ category: r.category, status: "limit_reached", query, sources: [] });
      continue;
    }
    const res = await searchTavily(query, opts.prefixes?.[i] ?? `S${i + 1}-`, { maxResults: policy.maxResultsPerQuery, includeDomains, timeRange: r.timeRange });
    base.searches++; runUsed++;
    base.creditsUsed += res.creditsUsed;
    base.accessedAt ??= res.accessedAt;
    const retrievedAt = res.accessedAt ?? new Date().toISOString();
    const sources: EvidenceSource[] = res.sources
      .filter((s) => domainAllowed(policy, s.domain))
      .map((s, n) => ({ ...s, id: opts.prefixes?.[i] ? s.id : `S${i + 1}.${n + 1}`, sourceType: sourceType(s.domain), retrievedAt, providerRef: res.requestId ?? null, category: r.category }));
    base.results.push({ category: r.category, status: res.status, query, sources });
  }
  const statuses = base.results.map((r) => r.status);
  const withSources = base.results.filter((r) => r.sources.length).length;
  base.status = withSources === base.results.length && withSources > 0 ? "ok" : withSources > 0 ? "partial"
    : statuses.includes("rate_limited") ? "rate_limited" : statuses.every((s) => s === "limit_reached") ? "limit_reached" : "unavailable";
  return base;
}

export interface FetchResult {
  untrusted: true;
  status: "ok" | "not_configured" | "limit_reached" | "not_from_search" | FetchFailure;
  url: string;
  finalUrl?: string;
  title?: string | null;
  /** Plain text of the page, scripts and markup removed, truncated. Untrusted third-party content. */
  text?: string;
  truncated?: boolean;
  retrievedAt?: string;
}

/** Retrieves one page, only if an authorised search in this run returned that exact URL. */
export async function fetchSource(ctx: ToolContext, url: string): Promise<FetchResult> {
  const policy = webPolicyFor(ctx.run.agentKey);
  if (!canFetch(policy.accessLevel)) throw denied("This agent may not retrieve web pages.");
  if (!tavilySearchReady()) return { untrusted: true, status: "not_configured", url };
  if ((await used(ctx, "run", "fetches")) >= policy.maxSourcesPerTask) return { untrusted: true, status: "limit_reached", url };
  const fromSearch = await ctx.db("app_runtime", (tx) => tx.maybe<{ id: string }>(
    `SELECT id FROM runtime.tool_call WHERE run_id = $1 AND status = 'succeeded' AND tool_key = ANY($2) AND position($3 in result::text) > 0 LIMIT 1`,
    [ctx.run.id, SEARCH_TOOL_KEYS, JSON.stringify(url)]));
  if (!fromSearch) return { untrusted: true, status: "not_from_search", url };
  const page = await safeFetch(url, (host) => domainAllowed(policy, host));
  if (!page.ok) return { untrusted: true, status: page.reason, url };
  return { untrusted: true, status: "ok", url, finalUrl: page.finalUrl, title: page.title, text: page.text.slice(0, 6000), truncated: page.truncated || page.text.length > 6000, retrievedAt: new Date().toISOString() };
}

// ── Shared tools. An agent gets them only by listing them AND holding a web policy that permits them.
const SearchArgs = z.object({
  objective: z.string().trim().min(3).max(200),
  searches: z.array(z.object({
    category: z.enum(CATEGORIES),
    query: z.string().trim().min(2).max(200),
    geography: z.string().trim().max(80).optional(),
    timeRange: z.enum(["day", "week", "month", "year"]).optional(),
  })).min(1).max(3),
});

export const webSearchTool: ToolDefinition<z.infer<typeof SearchArgs>, WebSearchResult> = {
  key: "web.search", module: "platform", title: "Search public sources",
  description: "Searches public web sources for a stated research objective, within the agent's permitted categories and domains. Queries are generalised before sending.",
  argsSchema: SearchArgs, permissions: ["network_fetch"], untrustedOutput: true,
  needsApproval: async () => tavilySearchReady(),
  approvalSummary: (a) => ({ summary: `Search public web sources (Tavily) to ${a.objective.toLowerCase()}. Search terms are shortened and generalised first; your venture's name is never sent.`, proposed: { searches: a.searches.map((s) => `${s.category.replace(/_/g, " ")}: ${s.query}${s.geography ? ` (${s.geography})` : ""}`) } }),
  async execute(a, ctx) { return webSearch(ctx, a.searches); },
};

export const webFetchTool: ToolDefinition<{ url: string }, FetchResult> = {
  key: FETCH_TOOL_KEY, module: "platform", title: "Read a found source",
  description: "Reads the text of a page that an earlier authorised search in the same task returned. Any other URL is refused.",
  argsSchema: z.object({ url: z.string().url().max(2000) }), permissions: ["network_fetch"], untrustedOutput: true,
  // Covered by the approval of the search that returned the URL; fetchSource re-checks that link.
  needsApproval: async () => false,
  async execute(a, ctx) { return fetchSource(ctx, a.url); },
};

export const webTools = [webSearchTool, webFetchTool];
