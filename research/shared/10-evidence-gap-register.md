# Consolidated evidence-gap register

2026-11-11. Each gap names the cheapest evidence that would close it.

* **Owner repository:** read-only access to the owners' repository closes almost every row below.
* **HAR:** a redacted capture from a test account, per the [HAR capture protocol](har-capture-protocol.md), closes the runtime rows.

| ID | Product | Question | Current label | Closes with | Blocks Aitherly decision? |
|---|---|---|---|---|---|
| G-VP-1 | VisionPeek | How are editor changes (`onChanged`) persisted: endpoint, debounce, versioning, undo? | UNKNOWN | studio chunk, or HAR of an edit | Yes (screen versioning model) |
| G-VP-2 | VisionPeek | Generation transport (SSE, stream, polling) and the endpoint for generate, edit and AI element edit | UNKNOWN | HAR of a generation | Yes (job/run model) |
| G-VP-3 | VisionPeek | `.visionpeek.json` wrapper schema and versioning | UNKNOWN | HAR or download sample | Medium |
| G-VP-4 | VisionPeek | Figma plugin source: reconstruction, fonts, images, coordinates | UNKNOWN | `figma-plugin/` folder from the owners | Yes (export reuse) |
| G-VP-5 | VisionPeek | BYOK storage: KEK location, IV, rotation, redaction in logs and errors | UNKNOWN | server code | Yes (key vault design) |
| G-VP-6 | VisionPeek | Server-side credit ledger: atomicity, refunds, the BYOK bypass, plan gates | INFERRED | server code and DB schema | Yes |
| G-VP-7 | VisionPeek | Reference-site fetcher: SSRF guards, robots handling, timeouts | UNKNOWN | server code | Medium (security) |
| G-VP-8 | VisionPeek | Database engine and schema behind `/api/health` `db:"up"` | UNKNOWN | server config | Yes (data migration) |
| G-VP-9 | VisionPeek | Team-agent orchestration: routing, handoffs, tasks, outputs storage | UNKNOWN (UI strings only) | studio chunk and server | Yes (agent runtime unification) |
| G-PR-1 | Prospo | How the live agent view updates | UNKNOWN | `/agent` chunk, or HAR incl. WS frames | Yes (runtime update design) |
| G-PR-2 | Prospo | `agent_runs` DDL, RLS policies, status enum, the `user_id` column | INFERRED / UNKNOWN | Supabase schema dump (owners) | **Yes, and security-critical** (PR-S1) |
| G-PR-3 | Prospo | Executor model: in-request, background (`waitUntil`), queue or cron; tool catalogue | UNKNOWN | server code | Yes |
| G-PR-4 | Prospo | `state.log` / `items` / `current` element schemas | UNKNOWN | `/agent` chunk or HAR | Medium |
| G-PR-5 | Prospo | Whether the `/agent` page and `/api/agent/*` honour `AGENT_LOCKED` | UNKNOWN | server code | Low |
| G-PR-6 | Prospo | Server-side enforcement of plan limits and edit cost | UNKNOWN | server code | Yes |
| G-PR-7 | Prospo | Leads scraping (Google Maps), WhatsApp outreach, custom domains | UNKNOWN | route chunks and server | Yes (compliance and scope) |
| G-PR-8 | Prospo | `websites` RLS: is anon read limited to published rows? | OBSERVED partial | RLS dump | Yes (security) |
| G-FA-1 | Founder-AI | Test-suite results | **CLOSED (Phase 3.1): 29/29 pass**, Python 3.10.12, network-less sandbox | — | — |

**Closed in Phase 2:**

| Item | Now |
|---|---|
| VisionPeek editor op semantics | CONFIRMED |
| Figma export mechanism (proprietary JSON → dev plugin) | CONFIRMED by UI copy |
| Layer-tree schema | CONFIRMED |
| Credit costs per action | CONFIRMED (client constants) |
| BYOK endpoints and entitlement UI | CONFIRMED |
| Thread model in Prospo | CONFIRMED |
| Run-list refresh | CONFIRMED |
| `AGENT_LOCKED` definition and scope (client) | CONFIRMED |
| Prospo plans and top-ups | CONFIRMED |
