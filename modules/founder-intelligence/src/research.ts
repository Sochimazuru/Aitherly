import { searchTavily, type TavilySearchStatus, type WebResearchSource } from "@aitherly/infra";

export interface FounderWebResearch {
  provider: "Tavily";
  status: "available" | "partial" | "not_configured" | "dpa_required" | "unavailable";
  accessedAt: string | null;
  creditsUsed: number;
  marketSources: WebResearchSource[];
  competitorSources: WebResearchSource[];
}

/**
 * Search only with generalized market/customer descriptors. In particular, do not
 * pass the venture name, tagline, exact problem/solution, differentiation, assumptions,
 * financial inputs, contact details or full brief to the search provider.
 */
export function buildFounderSearchQueries(input: { customer?: string; market?: string }) {
  const customer = safeTopic(input.customer ?? "");
  const market = safeTopic(input.market ?? "");
  const context = [customer, market].filter(Boolean).join(" ").slice(0, 180);
  if (!context) return null;
  return {
    market: `${context} market trends demand indicators industry data`.slice(0, 350),
    competitors: `${context} existing products alternatives competitors public pricing`.slice(0, 350),
  };
}

export async function researchFounderMarket(input: { customer?: string; market?: string }): Promise<FounderWebResearch> {
  const queries = buildFounderSearchQueries(input);
  if (!queries) {
    return { provider: "Tavily", status: "unavailable", accessedAt: null, creditsUsed: 0, marketSources: [], competitorSources: [] };
  }

  // Two bounded Basic searches per validation run. Search result URLs/snippets are
  // treated as untrusted evidence by the model; raw page content is never requested.
  const market = await searchTavily(queries.market, "M");
  const competitors = await searchTavily(queries.competitors, "C");
  const status = combineStatus(market.status, competitors.status);
  return {
    provider: "Tavily",
    status,
    accessedAt: market.accessedAt ?? competitors.accessedAt,
    creditsUsed: market.creditsUsed + competitors.creditsUsed,
    marketSources: market.sources,
    competitorSources: competitors.sources,
  };
}

function safeTopic(value: string): string {
  return value
    .replace(/https?:\\/\\/[^\\s]+/gi, " ")
    .replace(/[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}/g, " ")
    .replace(/(?:\\+?\\d[\\d ().-]{6,}\\d)/g, " ")
    .toLowerCase()
    .replace(/[^\\p{L}\\p{N}\\s-]/gu, " ")
    .split(/\\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .slice(0, 10)
    .join(" ");
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "into", "that", "this", "who", "are", "was",
  "without", "have", "has", "their", "they", "your", "our", "its", "you", "can",
  "all", "any", "who", "particularly", "especially", "starting",
]);

function combineStatus(a: TavilySearchStatus, b: TavilySearchStatus): FounderWebResearch["status"] {
  if (a === "dpa_required" || b === "dpa_required") return "dpa_required";
  if (a === "not_configured" || b === "not_configured") return "not_configured";
  if (a === "ok" && b === "ok") return "available";
  if (a === "ok" || b === "ok") return "partial";
  return "unavailable";
}
