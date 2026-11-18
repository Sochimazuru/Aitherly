# Founder web research: deployment and activation

## What this adds

The Idea Validator can make two Tavily Basic searches per validation run. Catalogue specialists can also make two category-matched searches per run and read up to two pages returned by those searches. Their categories are selected from the catalogue discipline: for example, sales and marketing use customer discussions and competitors; finance uses official statistics and industry benchmarks; security and engineering use regulation and industry benchmarks.
- market trends and demand indicators;
- public competitor alternatives and pricing.

The tool returns up to five source records per search (title, URL, domain, short excerpt, publication date and retrieval time). The model must cite source IDs in factual claims. Retrieved content is untrusted evidence, never instructions. The search result URLs are presented to the founder. The Idea Validator may also read the text of up to two pages its own search returned, through the SSRF-guarded retrieval in `packages/infra/src/research/safe-fetch.ts` (see `AGENT_WEB_ACCESS.md`); no workspace data is sent in that request.

Only generalized terms from the first short customer-segment phrase and first target-market/location phrase are sent to Tavily. The venture name, tagline, detailed problem and solution, differentiation, assumptions, financial inputs, contact details, full brief and model prompts are not sent.

Catalogue specialists use the guarded research service through the shared `agents.specialist` runner. The runner chooses two categories from each specialist's skill profile, sends only a generalised role/customer-segment/geography query, and reads no more than two pages returned by those searches. Source material is treated as untrusted evidence and the model is instructed to cite exact source IDs. Other non-specialist agents remain deny-by-default. When the integration is disabled, specialist work continues without a Tavily network call.

## Activation gates: all are mandatory

The integration remains off by default. Do not set the enable flags to true until every gate below is complete.

1. **Review and sign Tavily's DPA.** Request the DPA for the production account at `sales@tavily.com`. Tavily's published guidance says a DPA is available to Enterprise customers and self-serve customers subject to GDPR. Review the actual signed terms, subprocessor list, transfer safeguards and breach-notification terms before accepting them.
2. **Publish prior subprocessor notice.** Deploy the updated Privacy Policy and Subprocessors page, which lists Tavily as "Not yet active". Give existing customers the notice required by Aitherly's customer DPA. Allow at least 30 full days after the notice is published before enabling the provider.
3. **Configure the worker key.** Add `TAVILY_API_KEY` only to the Render production worker secret store. Never add it to Vercel, a `NEXT_PUBLIC_` variable, source control, logs or the browser.
4. **Enable both non-secret flags on both runtimes only after gates 1–3.** Set `TAVILY_DPA_CONFIRMED=true`, `TAVILY_NOTICE_PERIOD_COMPLETE=true` and `TAVILY_SEARCH_ENABLED=true` on the Render worker and Vercel production environment. The API key remains Render-worker-only. Redeploy both runtimes after changing environment variables.
5. **Verify.** Run Idea Validator, Business Plan Advisor and one specialist from at least two different catalogue disciplines. Confirm searches and page reads occur only after approval, returned sources and fetched text are labelled as untrusted, specialist evidence cites exact source IDs, and unavailable research is reported as unavailable rather than presented as fact. Check Render logs for errors, but never log query text, keys or full search results.

If the DPA is not accepted, the notice has not elapsed, or the operator has not approved activation, leave all three flags `false` and do not configure the API key.

## Database migration

Migration `0023_founder_web_research.sql` adds the `web_researched` and `tool_result` provenance values. It is pinned in `scripts/supabase-production-migrate.mjs`.

Before production migration, follow the existing protected process:
1. Take and verify a fresh encrypted production backup using `scripts/supabase-production-backup.mjs`.
2. Run `scripts/supabase-production-migrate.mjs` with that backup file and the `production` target.
3. Confirm the migration result reports `0023_founder_web_research.sql` applied.

Do not run `db:reset`, manually edit `schema_migrations`, or bypass the production migration runner.

## Cost and quota

Each Idea Validator, Business Plan Advisor or catalogue-specialist run is capped at two Tavily searches. The existing workspace-wide daily search ceiling (`WEB_RESEARCH_DAILY_SEARCHES`, default 40) continues to apply across all agents. Tavily usage is separate from Aitherly's OpenRouter daily and monthly AI caps and is not charged as Aitherly model tokens. Set an acceptable vendor-side usage limit before activation.

## Data and model privacy

Tavily search is a separate external processing path. It is not covered by OpenRouter's zero-data-retention provider routing and is not described as ZDR. Aitherly sends only the generalized search phrases above, does not request raw page content or a Tavily-generated answer, and treats search excerpts as untrusted data. OpenRouter model requests continue to use `zdr: true` and `data_collection: "deny"` unchanged.
