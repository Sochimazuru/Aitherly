# Agent-scoped internet access

Least privilege: an agent gets only the web capability its job needs. Policies are typed fields on each
agent definition (`webAccess` in `modules/*/src/agents.ts`), reviewed like any other code. An agent
without a policy, and any unknown agent key, has no internet access.

## Flow

```
agent → ctx.tool("web.search" | "web.fetch_source" | "founder.web_research")
      → run engine: the agent must list the tool AND its web policy must permit it (else forbidden)
      → web research service (packages/infra/src/research/service.ts):
          policy from the run's agent key (trusted run record) · research category check ·
          GDPR gates (fail closed) · per-task and per-workspace-day limits · query minimisation ·
          domain policy (official-only / allow-list)
      → Tavily search (server-side, key never leaves the worker)
      → or safe retrieval of a URL that an authorised search in the SAME run returned
      → evidence (untrusted) → agent → model input marked as untrusted data
```

## Permission matrix (actual registry)

| Agent | Key | Access level | Permitted research | Limits per run | Restrictions |
|---|---|---|---|---|---|
| Idea Validator | `founder.validation` | search and fetch | market, competitors, customer discussions, industry benchmarks | 4 searches, 5 results each, 2 pages read | generalised customer/market terms only; venture name and contacts removed; reads only URLs its own search returned; citations required |
| Business Plan Advisor | `founder.plan_compiler` | official sources only | official statistics, regulation, industry benchmarks | 2 searches, 5 results each, 0 pages | government and international-institution domains only; evidence listed with source, date and URL; no figures written by the model |
| Catalogue specialists (shared runner) | `agents.specialist` | search and fetch | two categories selected by specialist discipline: market, competitors, customer discussions, industry benchmarks, official statistics or regulation | 2 searches, 5 results each, 2 pages read | query includes only specialist role, generalised customer segment and geography; source IDs cited; search and fetch are approved and audited |
| Advisory Board Member | `founder.board_lens` | none | – | – | analytical perspective on saved work |
| Business Advisory Board | `founder.board` | none | – | – | orchestrates lenses |
| Customer Persona | `founder.buyer` | none | – | – | simulated opinion must never look like evidence |
| Customer Insights Analyst | `founder.buyer_panel` | none | – | – | simulated panel |
| Business Strategist | `founder.strategy` | none | – | – | drafts from saved work; candidate for search-only competitor pricing later |
| Product Designer | `design.screen_generator` | none | – | – | – |
| Design Editor | `design.screen_editor` | none | – | – | – |
| Preview Publisher | `design.share_publisher` | none | – | – | – |
| Landing Page Publisher | `growth.page_publisher` | none | – | – | – |
| Outreach Writer | `growth.outreach_writer` | none | – | – | never looks up contacts |
| Landing Page Copywriter | `growth.landing_writer` | none | – | – | – |
| Team channel | `agents.team_router` | none | – | – | – |
| Idea Sprint | `agents.idea_sprint` | none | – | – | – |
| Launch Pipeline | `agents.launch_pipeline` | none | – | – | – |
| Assistant | `agents.assistant` | none | – | – | no general-purpose browsing |
| any other key | – | none | – | – | deny by default |

Catalogue specialists share the `agents.specialist` runner. The code maps each catalogue discipline to two permitted research categories (with narrow specialist-specific overrides); the model cannot choose additional categories. The runner issues no more than two generalised searches and retrieves no more than two URLs returned by those searches. For example, sales and marketing roles use customer discussions and competitor research; finance roles use official statistics and industry benchmarks; security and engineering roles use regulation and industry benchmarks.

Hard ceilings regardless of policy: 6 searches, 8 results, 5 pages per run (`WEB_LIMITS`).
Workspace ceiling: `WEB_RESEARCH_DAILY_SEARCHES` (default 40) searches in any 24 hours, all agents.

## Source retrieval safety (`safe-fetch.ts`)

- Only a URL returned by an authorised search tool in the same run (checked in the database).
- http(s) only, no credentials, default ports, no raw IP hosts, no `localhost`/`.local`/`.internal`.
- Every resolved address must be public: loopback, RFC 1918, link-local and `169.254.169.254`
  metadata, CGNAT, multicast, reserved, IPv6 ULA/link-local/mapped-private are refused. The check
  runs inside the socket's own DNS lookup, so a rebinding answer cannot slip through.
- Redirects followed manually (max 3); each hop re-validated, including the domain policy.
- 10 s total, 1.5 MB, `text/html` / `text/plain` / `application/xhtml+xml` only; scripts, styles and
  markup removed; at most 6,000 characters returned.

## Untrusted content

Search excerpts and page text are third-party data: stored as `untrusted_data` in `runtime.tool_call`,
passed to models inside the data block that `DATA_RULES` tells the model never to obey, with
`untrusted_web_content: true` on the research context. Prompts require exact source IDs for sourced
claims and forbid invented citations. No script from a page is ever executed.

## Gates and keys

Unchanged and off by default: `TAVILY_SEARCH_ENABLED`, `TAVILY_DPA_CONFIRMED`,
`TAVILY_NOTICE_PERIOD_COMPLETE` (all `false`), `TAVILY_API_KEY` on the Render worker only. While any
gate is off, search and retrieval return a status without any network request. Activation steps:
`FOUNDER_WEB_RESEARCH_DEPLOYMENT.md`.

## Audit

Every call is a `runtime.tool_call` row (agent run, arguments, minimised query, result, status,
approval). Searches need the user's approval when the agent's policy requires it (both web agents do),
visible on the run page and in the admin console (Workflow monitoring → run → Actions taken).
