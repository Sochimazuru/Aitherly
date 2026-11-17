import { tavilySearchReady, webSearch, type EvidenceSource, type ToolContext, type WebSearchResult } from "@aitherly/infra";

/** Used by the tool approval gate: no approval interruption when the integration is off. */
export function founderWebResearchEnabled(): boolean { return tavilySearchReady(); }

export interface FounderWebResearch {
  provider: "Tavily";
  status: "available" | "partial" | "not_configured" | "dpa_required" | "notice_required" | "rate_limited" | "unavailable";
  accessedAt: string | null;
  creditsUsed: number;
  /** Provider searches made (counted against the agent's per-task and the workspace's daily limits). */
  searches: number;
  marketSources: EvidenceSource[];
  competitorSources: EvidenceSource[];
}

/**
 * Search only with generalized market/customer descriptors.
 * Never pass venture name, tagline, solution, differentiation, assumptions,
 * financial inputs, contacts or the full brief to the search provider.
 */
export function buildFounderSearchQueries(input: { customer?: string; market?: string; ventureName?: string }) {
  const customer = safeTopic(input.customer ?? "", input.ventureName ?? "");
  const market = safeTopic(input.market ?? "", input.ventureName ?? "");
  const context = [customer, market].filter(Boolean).join(" ").slice(0, 180);
  if (!context) return null;
  return {
    market: (context + " market trends demand indicators industry data").slice(0, 350),
    competitors: (context + " existing products alternatives competitors public pricing").slice(0, 350),
  };
}

/** Runs through the central web research service, under the calling agent's own web policy. */
export async function researchFounderMarket(input: { customer?: string; market?: string; ventureName?: string }, ctx: ToolContext): Promise<FounderWebResearch> {
  const queries = buildFounderSearchQueries(input);
  if (!queries) {
    return { provider: "Tavily", status: "unavailable", accessedAt: null, creditsUsed: 0, searches: 0, marketSources: [], competitorSources: [] };
  }
  const r = await webSearch(ctx, [{ category: "market", query: queries.market }, { category: "competitors", query: queries.competitors }],
    { prefixes: ["M", "C"], exclude: input.ventureName ? [input.ventureName] : [] });
  const [market, competitors] = r.results;
  return {
    provider: "Tavily",
    status: combineStatus(market, competitors),
    accessedAt: r.accessedAt,
    creditsUsed: r.creditsUsed,
    searches: r.searches,
    marketSources: market?.sources ?? [],
    competitorSources: competitors?.sources ?? [],
  };
}

/** A short generic phrase for other research (same scrubbing as the validator's queries). */
export function generalTopic(value: string, ventureName = ""): string { return safeTopic(value, ventureName); }

function safeTopic(value: string, excludedName: string): string {
  // Strip contact details and the venture name before reducing the text to one short phrase.
  let scrubbed = value
    .replace(/https?:\/\/[^\s]+/gi, " ")
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, " ")
    .replace(/(?:\+?\d[\d ().-]{6,}\d)/g, " ");
  const name = excludedName.trim().toLowerCase();
  if (name.length >= 3) {
    const at = scrubbed.toLowerCase().indexOf(name);
    if (at >= 0) scrubbed = scrubbed.slice(0, at) + " " + scrubbed.slice(at + name.length);
  }
  const firstClause = scrubbed.split(/[;,.\n]|\b(?:who|without|especially|particularly|including|such as|for example)\b/i)[0] ?? "";
  return firstClause
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .slice(0, 6)
    .join(" ");
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "into", "that", "this", "who", "are", "was",
  "without", "have", "has", "their", "they", "your", "our", "its", "you", "can",
  "all", "any", "particularly", "especially", "starting",
]);

type Outcome = WebSearchResult["results"][number] | undefined;
function combineStatus(market: Outcome, competitors: Outcome): FounderWebResearch["status"] {
  if (!market || !competitors) return "unavailable";
  if (market.status === "dpa_required" || competitors.status === "dpa_required") return "dpa_required";
  if (market.status === "notice_required" || competitors.status === "notice_required") return "notice_required";
  if (market.status === "not_configured" || competitors.status === "not_configured") return "not_configured";
  const hasMarket = market.sources.length > 0;
  const hasCompetitors = competitors.sources.length > 0;
  if (hasMarket && hasCompetitors) return "available";
  if (hasMarket || hasCompetitors) return "partial";
  if (market.status === "rate_limited" || competitors.status === "rate_limited") return "rate_limited";
  return "unavailable";
}
