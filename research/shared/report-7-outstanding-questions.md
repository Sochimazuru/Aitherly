<!-- Exported 2026-11-11 from the shared doc 'Aitherly Technical Investigation' (rev 13) for Phase 3. Content unchanged; formatting converted. -->

# Report 7: Outstanding questions and access needed
Source-code access to both apps would resolve most of what is open. Give read access to both repositories plus one test account per product, and the dossiers can move from INFERRED to CONFIRMED in a second pass.

| Question | Product | Access needed | Why it matters |
|---|---|---|---|
| Database engine, ORM, schema, migrations | VisionPeek | Repository; read-only DB replica | Migration plan and data model for Studio |
| How generation and the agent team are orchestrated (prompts, models, tool use, streaming, where it runs) | VisionPeek | Repository | Decides whether any agent code is reusable |
| Backups, restore tests, deployment process, secrets handling | VisionPeek | VPS / ops runbook | Risk #2 |
| Source of competitor ads for the Ad Specialist | VisionPeek | Repository | Legal (ToS) and data-vendor choice |
| Figma plugin code and the `vp:export` tree format | VisionPeek | Plugin repo | Reuse in Studio |
| RLS policies on `websites`, `agent_runs` and other tables | Prospo | Supabase dashboard (read) | Risk #1 |
| Where the agent runner executes; time limits; retry behaviour | Prospo | Repository, Vercel and Supabase config | Basis of the platform agent runtime |
| LLM provider, models, prompts, tool definitions for "bob" | Prospo | Repository | Cost model and reuse |
| Google Maps access method and licence | Prospo | Repository, vendor contracts | Risk #4 |
| Where submissions to generated-site forms go | Prospo | Repository | Data flow and privacy notice |
| Custom-domain mechanism and site hosting limits | Prospo | Repository, Vercel config | Artefact host design |
| Stripe and Dodo webhook handling and reconciliation | Both | Repositories | Billing consolidation |
| User counts, MRR, generation volumes, LLM spend per action | Both | Owner analytics | Sizing, pricing credits in Aitherly, migration order |
| Legal entities and countries of sale | Both | Owners | Picks Dodo vs Stripe; GDPR controller roles |
| Do Founder-AI's tests pass? | Founder-AI | Permission to run its stdlib Python in a sandbox | Confidence before porting calculators |
| Will Aitherly users keep separate VisionPeek and Prospo brands? | Both | Owner decision | Shapes navigation, pricing and migration | No implementation has started, and no original codebase or production system was changed. |
