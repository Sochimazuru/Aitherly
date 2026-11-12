<!-- Exported 2026-11-11 from the shared doc 'Aitherly Technical Investigation' (rev 13) for Phase 3. Content unchanged; formatting converted. -->

# Report 4: Comparative analysis
The three assets cover consecutive stages of one founder journey: validate the idea (Founder-AI), design and plan the product (VisionPeek), then find and win customers (Prospo, for agency-style businesses). Both apps run on the same Next.js 16 / React 19 canary / Turbopack stack, so a shared TypeScript platform is realistic. Their backends differ sharply: a self-hosted monolith with custom auth (VisionPeek) versus serverless plus Supabase (Prospo).

### Capability matrix

| Capability | VisionPeek | Prospo | Founder-AI | Aitherly decision |
|---|---|---|---|---|
| Core job | Idea → screens, report, agent team | Local leads → sites → outreach | Idea → validated plan | Keep all three as modules |
| User management | Users only, custom auth | Users only, Supabase Auth | None (local) | **REBUILD:** users + workspaces + roles |
| Authentication | Email/password + Google, server actions | Supabase email/password, magic link, Google | — | **REPLACE** both with one managed provider |
| AI agents | 5 fixed role agents (orchestration UNKNOWN) | 1 long-running tool agent with checkpoints | 11 prompt skills, sub-agent fan-out | **ADAPT** Prospo's run model as the platform agent runtime |
| Workflow engine | UNKNOWN | `agent_runs` state machine, stop/nudge | File blackboard, fixed order | **REBUILD** as durable jobs plus run table |
| Model access | Gemini default + BYO keys (encrypted) | UNKNOWN | Host Claude | **ADAPT** VisionPeek's BYO-key vault into a provider gateway |
| Data management | Single DB (engine UNKNOWN) | Supabase Postgres, JSONB state | Markdown/JSON files | **REPLACE** with one Postgres, schema per module |
| Generated artefacts | HTML screens in sandboxed iframe | HTML sites in sandboxed iframe, public slugs | Markdown reports | **REUSE** the sandboxed-HTML renderer, unified |
| External integrations | Dodo, Gemini/OpenAI/Anthropic, Figma plugin | Google Maps, Stripe, Sentry, Vercel, WhatsApp links | None | **ADAPT** behind integration adapters |
| Reporting | PDF project report, paywall report | Usage, opens tracking | Business plan, one-pager, computed verdict | **ADAPT** into one report service (Markdown → PDF) |
| Billing | Dodo MoR, credits, 14-day refunds | Stripe, plan quotas + credits + top-ups | — | **INVESTIGATE:** pick one (see below) |
| Public API | None public | None public | — | **REBUILD** later, not in stage 2 |
| Observability | None visible | Sentry + Vercel | Tests only | **REUSE** Sentry pattern platform-wide |
| i18n | TR/EN | EN | EN | **ADAPT** VisionPeek's i18n approach |

### Unique strengths

- **VisionPeek:** design quality rules ("no lorem ipsum, paywall after the value moment"), the Figma layer export, and transparent credit pricing with BYO keys. It also has the most mature privacy posture of the two apps: export, delete, KVKK/GDPR text and a named LLM processor.

- **Prospo:** a real autonomous agent loop with persistence, human interruption and live progress; public hosting of generated artefacts with custom domains; and production monitoring.

- **Founder-AI:** a rigorous method. Deterministic calculators sit beside LLM judgement, verdicts are computed rather than written, and the prompts state honest limits.

### Weaknesses

- **VisionPeek:** single-VPS hosting, no CDN or monitoring, and an unknown backup posture.

- **Prospo:** a possible anon read path on `websites`, thin privacy terms for a product that processes third-party personal data, and authorization split between functions and RLS.

- **Founder-AI:** tied to the Claude Code runtime, and expensive fan-out.

### Billing: build vs buy
Dodo, as merchant of record, removes VAT and sales-tax handling across countries, which matters for a TR/EU/US audience. Stripe gives more control and has the richer ecosystem for top-ups and usage metering. **Recommendation:** one provider for Aitherly. Choose by the legal entity's location and the tax-handling burden; migrate the other product's subscribers at renewal, not mid-cycle.

### Build, buy or reuse

| Component | Decision | Why |
|---|---|---|
| Auth, sessions, OAuth | Buy (managed) | Neither app's auth is a differentiator; consolidate users |
| Payments, tax | Buy (Stripe or Dodo) | Commodity; MoR is worth paying for if selling globally |
| Postgres, storage, realtime | Buy (managed Postgres) | Prospo already proves Supabase works at this scale |
| Agent runtime and run table | Reuse concept (Prospo), rebuild code | Core platform asset; needs multi-module generalisation |
| LLM gateway, BYO keys | Reuse concept (VisionPeek), rebuild code | Shared by every module |
| HTML artefact renderer and hosting | Reuse both, merge | Same pattern in both apps |
| Founder method | Adapt (MIT) | Prompts and calculators port cleanly |
| Lead data source | Investigate | Licensing of Maps data decides build vs vendor |

**Keep product-specific:** VisionPeek's design generation and Figma export, Prospo's lead pipeline and outreach, Founder's panel and CFO. **Make shared:** identity, workspaces, billing and credits, agent runs, the model gateway, artefact storage and rendering, and notifications.
