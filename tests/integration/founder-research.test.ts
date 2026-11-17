import { afterEach, describe, expect, it, vi } from "vitest";
import { resetEnvForTests } from "@aitherly/config";
import { searchTavily, tavilySearchReady } from "@aitherly/infra";
import { buildFounderSearchQueries } from "../../modules/founder-intelligence/src/research";
import { founderWebResearchTool } from "../../modules/founder-intelligence/src/agents";

const keys = ["TAVILY_API_KEY", "TAVILY_SEARCH_ENABLED", "TAVILY_DPA_CONFIRMED", "TAVILY_NOTICE_PERIOD_COMPLETE"] as const;

function setTavilyEnv(values: Partial<Record<(typeof keys)[number], string>>) {
  for (const key of keys) {
    const value = values[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetEnvForTests();
}

afterEach(() => {
  setTavilyEnv({});
  vi.unstubAllGlobals();
});

describe("Founder web research", () => {
  it("accepts a long market description (regression: market > 300 failed validation) and still sends a short query", () => {
    const market = "Small and medium-sized independent restaurants, cafés and bakeries across Lagos, Abuja and Port Harcourt, ".repeat(16).slice(0, 1990);
    const customer = "Owner-operators who run the kitchen themselves and order supplies weekly by phone or WhatsApp, ".repeat(12).slice(0, 1100);
    expect(market.length).toBeGreaterThan(1500);
    expect(() => founderWebResearchTool.argsSchema.parse({ customer, market, ventureName: "Kitchen Ledger" })).not.toThrow();
    const q = buildFounderSearchQueries({ customer, market, ventureName: "Kitchen Ledger" })!;
    expect(q.market.length).toBeLessThanOrEqual(350);
    expect(q.competitors.length).toBeLessThanOrEqual(350);
    expect(q.market).toContain("owner-operators");
    // Beyond the brief's own limit the tool reports a clear validation error instead of a silent cut.
    expect(() => founderWebResearchTool.argsSchema.parse({ customer, market: "x".repeat(2001), ventureName: "K" })).toThrow(/2000/);
  });

  it("sends only a shortened segment and market phrase, not the full venture brief", () => {
    const q = buildFounderSearchQueries({
      customer: "First-time founders Secret Venture; contact jane@example.com and call +234 801 234 5678",
      market: "Nigeria; launch later in Lagos and across the world",
      ventureName: "Secret Venture",
      solution: "Sensitive product details",
    } as any);

    expect(q).not.toBeNull();
    expect(q!.market).toContain("first-time founders nigeria");
    expect(q!.competitors).toContain("first-time founders nigeria");
    expect(q!.market).not.toContain("jane");
    expect(q!.market).not.toContain("234");
    expect(q!.market).not.toContain("Secret Venture");
    expect(q!.market).not.toContain("Sensitive product details");
    expect(q!.market.length).toBeLessThanOrEqual(350);
    expect(q!.competitors.length).toBeLessThanOrEqual(350);
  });

  it("does not call Tavily while the master switch is off", async () => {
    setTavilyEnv({
      TAVILY_API_KEY: "fake-tavily-key",
      TAVILY_SEARCH_ENABLED: "false",
      TAVILY_DPA_CONFIRMED: "true",
      TAVILY_NOTICE_PERIOD_COMPLETE: "true",
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(tavilySearchReady()).toBe(false);
    await expect(searchTavily("general founders Nigeria", "M")).resolves.toMatchObject({ status: "not_configured", sources: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed until the DPA and 30-day notice gates are complete", async () => {
    setTavilyEnv({
      TAVILY_API_KEY: "fake-tavily-key",
      TAVILY_SEARCH_ENABLED: "true",
      TAVILY_DPA_CONFIRMED: "false",
      TAVILY_NOTICE_PERIOD_COMPLETE: "false",
    });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(searchTavily("general founders Nigeria", "M")).resolves.toMatchObject({ status: "dpa_required" });

    setTavilyEnv({
      TAVILY_API_KEY: "fake-tavily-key",
      TAVILY_SEARCH_ENABLED: "true",
      TAVILY_DPA_CONFIRMED: "true",
      TAVILY_NOTICE_PERIOD_COMPLETE: "false",
    });
    await expect(searchTavily("general founders Nigeria", "M")).resolves.toMatchObject({ status: "notice_required" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requests only basic metadata and filters non-public result URLs", async () => {
    setTavilyEnv({
      TAVILY_API_KEY: "fake-tavily-key",
      TAVILY_SEARCH_ENABLED: "true",
      TAVILY_DPA_CONFIRMED: "true",
      TAVILY_NOTICE_PERIOD_COMPLETE: "true",
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [
        { title: "Public market report", url: "https://example.org/report", content: "A short public excerpt.", published_date: "2026-10-20", score: 0.91 },
        { title: "Local address", url: "http://127.0.0.1/private", content: "Must be rejected." },
      ],
      usage: { credits: 1 },
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await searchTavily("first time founders Nigeria market trends", "M");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.tavily.com/search");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer fake-tavily-key");
    const body = JSON.parse(String(init.body));
    expect(body.search_depth).toBe("basic");
    expect(body.max_results).toBe(5);
    expect(body.include_answer).toBe(false);
    expect(body.include_raw_content).toBe(false);
    expect(result).toMatchObject({ status: "ok", creditsUsed: 1 });
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0]).toMatchObject({ id: "M1", domain: "example.org", publishedAt: "2026-10-20" });
  });
});
