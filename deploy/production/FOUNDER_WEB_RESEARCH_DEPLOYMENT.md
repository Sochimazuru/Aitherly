# Founder web research: deployment and activation

## What this adds

The Idea Validator can make two Tavily Basic searches per validation run:
- market trends and demand indicators;
- public competitor alternatives and pricing.

The tool returns up to five source records per search (title, URL, domain, short excerpt, publication date and retrieval time). The model must cite source IDs in factual claims. Retrieved content is untrusted evidence, never instructions. The search result URLs are presented to the founder. The Idea Validator may also read the text of up to two pages its own search returned, through the SSRF-guarded retrieval in `packages/infra/src/research/safe-fetch.ts` (see `AGENT_WEB_ACCESS.md`); no workspace data is sent in that request.

Only generalized terms from the first short customer-segment phrase and first target-market/location phrase are sent to Tavily. The venture name, tagline, detailed problem and solution, differentiation, assumptions, financial inputs, contact details, full brief and model prompts are not sent.

Other agents do not receive a general-purpose browser or web-search tool. Internet access is a per-agent policy enforced in code: Idea Validator (market and competitors) and Business Plan Advisor (official sources only, two searches) are the only agents with access; see `AGENT_WEB_ACCESS.md` for the full matrix. When the integration is disabled, validation continues without any Tavily network call.

## Activation gates: all are mandatory

The integration remains off by default. Do not set the enable flags to true until every gate below is complete.

1. **Review and sign Tavily's DPA.** Request the DPA for the production account at `sales@tavily.com`. Tavily's published guidance says a DPA is available to Enterprise customers and self-serve customers subject to GDPR. Review the actual signed terms, subprocessor list, transfer safeguards and breach-notification terms before accepting them.
2. **Publish prior subprocessor notice.** Deploy the updated Privacy Policy and Subprocessors page, which lists Tavily as "Not yet active". Give existing customers the notice required by Aitherly's customer DPA. Allow at least 30 full days after the notice is published before enabling the provider.
3. **Configure the worker key.** Add `TAVILY_API_KEY` only to the Render production worker secret store. Never add it to Vercel, a `NEXT_PUBLIC_` variable, source control, logs or the browser.
4. **Enable both non-secret flags on both runtimes only after gates 1–3.** Set `TAVILY_DPA_CONFIRMED=true`, `TAVILY_NOTICE_PERIOD_COMPLETE=true` and `TAVILY_SEARCH_ENABLED=true` on the Render worker and Vercel production environment. The API key remains Render-worker-only. Redeploy both runtimes after changing environment variables.
5. **Verify.** Run Idea Validator once. Confirm two Tavily Basic searches, saved `research_sources` and `competitor_research` records, clickable source IDs, publication dates, retrieval date, `web_researched` provenance only where sources were actually returned, and `tool_result` provenance when no sources were retrieved. Check Render logs for errors, but never log query text, keys or full search results.

If the DPA is not accepted, the notice has not elapsed, or the operator has not approved activation, leave all three flags `false` and do not configure the API key.

## Database migration

Migration `0023_founder_web_research.sql` adds the `web_researched` and `tool_result` provenance values. It is pinned in `scripts/supabase-production-migrate.mjs`.

Before production migration, follow the existing protected process:
1. Take and verify a fresh encrypted production backup using `scripts/supabase-production-backup.mjs`.
2. Run `scripts/supabase-production-migrate.mjs` with that backup file and the `production` target.
3. Confirm the migration result reports `0023_founder_web_research.sql` applied.

Do not run `db:reset`, manually edit `schema_migrations`, or bypass the production migration runner.

## Cost and quota

Each validation run uses at most two Basic searches, and each business plan compile at most two more. Tavily documents Basic Search as one API credit per request, so this is normally two Tavily credits per run. Tavily's Researcher plan currently includes 1,000 free API credits per month; pay-as-you-go is currently listed at USD 0.008 per credit. Keep pay-as-you-go or automatic top-ups disabled until the operator has set an acceptable vendor-side limit. Tavily usage is separate from Aitherly's OpenRouter daily and monthly AI caps and is not charged as Aitherly model tokens.

## Data and model privacy

Tavily search is a separate external processing path. It is not covered by OpenRouter's zero-data-retention provider routing and is not described as ZDR. Aitherly sends only the generalized search phrases above, does not request raw page content or a Tavily-generated answer, and treats search excerpts as untrusted data. OpenRouter model requests continue to use `zdr: true` and `data_collection: "deny"` unchanged.
